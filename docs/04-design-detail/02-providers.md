# 详细设计:Provider (S4)

## 1. 接口回顾

```ts
export interface Provider {
  chat(
    messages: Message[],
    tools: Tool[],
    options?: { signal?: AbortSignal; summarize?: boolean }
  ): AsyncIterable<StreamEvent>;
}
```

`options.summarize=true` 时,provider **忽略 user 内容**转而执行"摘要"语义。这是给 `compact` 用的,**和正常 chat 共用同一个 Provider 实例**。

## 2. StreamEvent 设计

```ts
export type StreamEvent =
  | { kind: 'text_delta'; text: string }
  | { kind: 'tool_call'; call: ToolCall }
  | { kind: 'done'; finish_reason: 'stop' | 'tool_use' }
  | { kind: 'error'; error: Error };
```

为什么不直接 yield 一个完整 assistant 消息?
- 流式渲染需要"逐 token"emit
- 测试断言简单:订阅 `text_delta` 就能验证流式顺序
- 真实 provider 也是这么 emit 的(Anthropic SSE/OpenAI SSE 的产物)

## 3. MockProvider 设计 (`src/providers/mock.ts`)

### 3.1 用法

```ts
const mock = new MockProvider({
  script: [
    { type: 'text', content: 'Hello!' },
    { type: 'tool_calls', calls: [{ name: 'Read', arguments: {file_path:'README.md'}}] },
    { type: 'text', content: 'I read it.' },
  ],
  delayMs: 5,                // 每个 event 之间的延迟(可选)
  throwAfter: undefined,     // 测试错误用
});
```

### 3.2 内部状态

```ts
class MockProvider {
  private queue: ScriptItem[];
  private callCount = 0;

  async *chat(messages, tools, opts?) {
    const item = this.queue[this.callCount++];
    if (!item) throw new Error('mock script exhausted');

    // 1. summarize 模式:把 user 拼成"summary of ..."请求,固定回 "summary"
    if (opts?.summarize) {
      yield* this.emitText('summary', opts.signal);
      yield { kind: 'done', finish_reason: 'stop' };
      return;
    }

    // 2. 普通模式:按 item 类型 emit
    if (item.type === 'text') {
      yield* this.emitText(item.content, opts?.signal);
      yield { kind: 'done', finish_reason: 'stop' };
    } else if (item.type === 'tool_calls') {
      for (const c of item.calls) {
        yield { kind: 'tool_call', call: { id: randomUUID(), name: c.name, arguments: JSON.stringify(c.arguments) }};
      }
      yield { kind: 'done', finish_reason: 'tool_use' };
    } else if (item.type === 'error') {
      yield { kind: 'error', error: item.error };
    }
  }

  private async *emitText(s: string, signal?: AbortSignal) {
    for (const ch of chunkBy(s, 5)) {   // 每 5 个字符 yield 一次
      if (signal?.aborted) return;
      yield { kind: 'text_delta', text: ch };
      if (this.delayMs) await sleep(this.delayMs);
    }
  }
}
```

### 3.3 script 模板:fixtures 文件

为了让 e2e 友好,把常用 scenario 写成文件 (`src/providers/fixtures/*.json`):

```json
// fixtures/read-and-answer.json
{
  "script": [
    { "type": "tool_calls", "calls": [{"name":"Read", "arguments":{"file_path":"README.md"}}] },
    { "type": "text", "content": "I see the README. Done." }
  ]
}
```

CLI 启动 `--mock-scenario=read-and-answer` 时自动用。

## 4. 为什么 `tool_call.id` 是 randomUUID

它必须**唯一**且在 `tool_result` 中能反查。UUID 是最稳的方案,与 Anthropic API 完全一致。

## 5. 怎么支持 summarize?

`runOnce` 在 `context.compact` 时**用同一个 provider 实例**,加 `{summarize:true}` 选项。Mock 判断后走总结分支。MOCK 返回的 `"summary"` 是一个字面量,真实版本会调 LLM 摘要。

## 6. 可测试性

`MockProvider` 本身在单元测试中用:

```ts
it('yields text_delta then done', async () => {
  const p = new MockProvider({script:[{type:'text',content:'hi'}]});
  const events = [];
  for await (const ev of p.chat([], [])) events.push(ev);
  expect(events).toMatchObject([
    {kind:'text_delta', text:'hi'},
    {kind:'done', finish_reason:'stop'},
  ]);
});
```

## 7. 未来扩展

```ts
// src/providers/anthropic.ts  (不实现)
export class AnthropicProvider implements Provider {
  async *chat(messages, tools, opts) {
    // 1. 用 fetch 调用 https://api.anthropic.com/v1/messages
    // 2. 解析 SSE 流
    // 3. 映射 Anthropic 事件类型到 StreamEvent
  }
}
```

接口稳定,实现可换。

## 8. 不在本模块

- 命令解析、循环编排、UI、文件 IO。
