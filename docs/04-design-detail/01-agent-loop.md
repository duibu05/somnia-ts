# 详细设计:Agent Loop (S3)

> 对应概要设计 S3。本模块是 Somnia 的"心脏"。

## 1. 接口

```ts
// src/agent/loop.ts
export class AgentLoop {
  constructor(
    deps: {
      provider: Provider;
      tools: ToolRegistry;
      permission: PermissionGate;
      session: SessionStore;
      context: ContextManager;
      sink: LoopEventSink;        // 推流到 UI
      config?: Partial<Config>;
    }
  );

  /**
   * 跑一轮用户输入。返回本轮结束后 messages 长度(增量信息)。
   */
  runOnce(
    userInput: ParsedInput,
    abortSignal?: AbortSignal
  ): Promise<void>;
}

export type LoopEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call_start'; call: ToolCall }
  | { type: 'tool_call_end'; callId: string; result: ToolResult }
  | { type: 'message_snapshot'; message: Message }   // 完整消息已加入
  | { type: 'compaction'; before: number; after: number }
  | { type: 'permission_request'; tool: string; args: any }
  | { type: 'error'; error: Error };
```

## 2. 主循环算法

```
async function runOnce(userInput):
  if userInput.kind === 'cmd':
    commands.dispatch(userInput)
    return

  msgs.push({ role: 'user', content: userInput.content })
  sink.emit({type:'message_snapshot', message: userMsg})
  session.save(msgs)

  for iteration in 0..config.maxIterations:
    if abortSignal.aborted: throw AbortError

    // 1. 压缩:可能修改 msgs
    if context.needsCompaction(msgs):
      sink.emit({type:'compaction', before: msgs.length})
      msgs = await context.compact(msgs, provider)
      sink.emit({type:'compaction', after: msgs.length})

    // 2. 调 provider,流式 emit
    let assistantMsg = await consumeStream(provider.chat(msgs, tools), sink, abortSignal)
    msgs.push(assistantMsg)
    session.save(msgs)

    // 3. 若无工具调用,结束
    if !assistantMsg.tool_calls?.length:
      return

    // 4. 串行执行每个工具调用,都转成 tool_result
    for call of assistantMsg.tool_calls:
      sink.emit({type:'tool_call_start', call})
      const tool = tools.get(call.name)
      const args = safeParse(call.arguments)               // JSON.parse + try/catch
      let result: ToolResult

      if tool.requiresPermission:
        sink.emit({type:'permission_request', tool: call.name, args})
        const decision = await permission.ask(call.name, args)
        if decision.kind === 'deny':
          result = { content: 'denied by user', is_error: true }
        else:
          result = await tool.execute(args, { signal: abortSignal })
      else:
        result = await tool.execute(args, { signal: abortSignal })

      sink.emit({type:'tool_call_end', callId: call.id, result})
      msgs.push({ role:'tool', tool_call_id: call.id, content: result.content, is_error: result.is_error })
      session.save(msgs)

  // 迭代耗尽
  throw new MaxIterationsError(config.maxIterations)
```

**注意**:`provider.chat` 始终流式返回;`consumeStream` 边收边 `sink.emit` `text_delta`,收到 `done` 时构造最终的 `assistant` 消息。

## 3. `consumeStream` 子例程

```ts
async function consumeStream(stream, sink, signal): Promise<AssistantMessage> {
  let content = '';
  const tool_calls: ToolCall[] = [];
  let finish_reason: 'stop' | 'tool_use' = 'stop';

  try {
    for await (const ev of stream) {
      if (signal?.aborted) break;
      switch (ev.kind) {
        case 'text_delta': content += ev.text; sink.emit({type:'text_delta', text: ev.text}); break;
        case 'tool_call':  tool_calls.push(ev.call); break;
        case 'done':       finish_reason = ev.finish_reason; break;
        case 'error':      throw ev.error;
      }
    }
  } catch (err) {
    sink.emit({type:'error', error: err});
    throw err;
  }

  return { role:'assistant', content, tool_calls: tool_calls.length ? tool_calls : undefined };
}
```

## 4. 为什么 `safeParse`

`call.arguments` 是 JSON 字符串(参考数据合同)。解析失败时,LLM 模型出了错——我们把异常转换为 `ToolResult{is_error:true}`,**不崩溃循环**,把问题反馈给 LLM 让它重试。

```ts
function safeParse(s: string): any {
  try { return JSON.parse(s); }
  catch (e) { throw new ToolArgsParseError(s, e as Error); }
}
```

抛出的 `ToolArgsParseError` 在 `tool.execute` 外层 catch,返回 `{content:'failed to parse: ...', is_error:true}`。

## 5. 错误路径

| 抛错位置 | 处理 |
|---|---|
| `provider.chat` 抛 / emit error | 整个 runOnce reject;UI 显示错误 |
| 单个 `tool.execute` 抛 | 转 `tool_result(is_error:true)`;loop 继续 |
| `permission.ask` 抛 | 同上 |
| `session.save` 失败 | 警告 + 继续(写入失败不阻塞对话) |
| 超过 `maxIterations` | 抛 `MaxIterationsError`;UI 提示"卡在工具循环了" |

## 6. 可测试性

`AgentLoop` 接受所有依赖作为构造器注入。集成测试典型模式:

```ts
const provider = new MockProvider([textReply, toolReadCall, textFinalReply]);
const permission = new FakePermission({ allow: true });
const session = new InMemorySessionStore();
const sink = new TestSink();

const loop = new AgentLoop({ provider, tools, permission, session, context, sink });
await loop.runOnce({ kind: 'text', content: 'readme' });

expect(sink.events).toContainEqual({type:'tool_call_start', call: ...});
expect(session.last.messages.length).toBeGreaterThan(0);
```

`InMemorySessionStore` 用同样的 interface 实现、但只存 Map——不写盘。

## 7. 不在本模块做

- UI 渲染(S2)
- 命令解析(S9)
- Tools 实现(S5)

## 8. 关键 edge case:中途 abort

若 `signal` 在某次 `tool.execute` 期间被触发:
1. `execa`/`AbortController` 应让命令中止
2. 返回 `{content:'aborted', is_error:true}`
3. loop 跳出当前 runOnce

`AbortSignal.any([external, AbortSignal.timeout(bashTimeout)])` 把超时与外部取消合并。
