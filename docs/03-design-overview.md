# Somnia CLI — 概要设计文档 (HLD)

> 对应 PRD 第 2 节 "功能需求" — 在不陷实现细节的前提下,把系统切成可独立开发的子系统,并讲清楚**为什么这样切**。

---

## 1. 设计原则 (Design Principles)

### 1.1 单一真相原则 — Message 是核心数据
整个系统流转的**唯一核心数据结构**是 `Message[]`(消息数组)。所有子系统都只是"对它做某种变换"。

```
User input ───┐
              ▼
          ┌──────────┐
Provider  │ Messages │  Tool execution
gateway   │  []      │  adds results
──────────►│          │────────────────►fs / shell
          └──────────┘
              │
              ▼
           UI render
```

**好处**:可序列化、可持久化、可注入测试、可重放。

### 1.2 依赖方向 (Dependency Direction)
下层不依赖上层,所有跨层调用通过接口:

```
UI        ───► Agent Loop
Agent Loop ───► Provider
            ──► Tools (via Registry)
            ──► Permission Gate
            ──► Session Store
            ──► Context Manager
Tools     ──► Node fs / child_process (only at execution boundary)
Provider  ──► Network (only at execution boundary)
```

**好处**:测试时把真实 fs / network 替换成 fake,无需 mock 整个世界。

### 1.3 副作用收敛到边界 (Effect Boundary)
- 读文件、写文件、执行命令:**只在 Tool 内部**。
- 调网络:**只在 Provider 内部**。
- Agent Loop 和 UI **完全无副作用**——它们只做组合。

**这条原则是为了可测性**。任何"我先跑测试再实现"的过程都依赖于此。

---

## 2. 子系统划分

| # | 子系统 | 职责 | 主文件 |
|---|---|---|---|
| S1 | **CLI Entry** | 解析 argv,初始化 ctx,挂载 UI | `src/index.tsx` |
| S2 | **UI (Ink)** | 屏幕布局、输入框、流式渲染 | `src/ui/App.tsx` 及其子组件 |
| S3 | **Agent Loop** | 中央编排循环 | `src/agent/loop.ts` |
| S4 | **Provider** | LLM 抽象 + Mock 实现 | `src/providers/{types,mock}.ts` |
| S5 | **Tool Registry** | 工具注册表 + 6 个工具 | `src/tools/{registry,read,write,edit,bash,glob,grep,types}.ts` |
| S6 | **Permission Gate** | allow/deny 决策 | `src/permission/gate.ts` |
| S7 | **Context Manager** | token 估算 + 压缩 | `src/context/{tokens,compact}.ts` |
| S8 | **Session Store** | JSON 持久化 | `src/session/store.ts` |
| S9 | **Commands** | 斜杠命令注册 & 执行 | `src/commands/{parse,registry}.ts` |

---

## 3. 子系统交互图

```
                          ┌──────────┐
                          │  CLI     │ (argv 解析)
                          └────┬─────┘
                               │
                       ┌───────▼────────┐
                       │      UI        │ (Ink render)
                       │   (Screen)     │
                       └─┬───────────┬──┘
                         │input      │output
                         ▼           ▲
   ┌────────────────────────────────────────────┐
   │             Agent Loop (S3)                │
   │   runOnce(messages, userInput?) → msgs     │
   └─┬─────────┬──────────┬──────────┬────────┬─┘
     │         │          │          │        │
     ▼         ▼          ▼          ▼        ▼
  Context   Provider   Permission   Tools  Session
  Manager   (S4)        Gate         (S5)   Store
  (S7)                  (S6)                (S8)
                          │
                          ▼ in CLI mode
                      stdin/y-n prompt
```

### 3.1 关键交互序列 — 单轮对话

```
[User] input "hello"
    │
    ▼
[UI] parseSlashCommand("hello") → {kind:"text"}
    │ (slash command? then dispatch to Commands, skip Loop)
    ▼
[AgentLoop] runOnce(msgs, {kind:"text", content:"hello"})
    │ 1. msgs.push(userMessage)
    │ 2. loop: provider.chat(msgs) → stream[text "world"]
    │ 3. msgs.push(assistantMessage)
    │ 4. no tool_calls → break
    │
    ▼ emits events to UI
[UI] re-render: history + streaming text → finalize
```

### 3.2 关键交互序列 — 工具调用

```
[User] "read package.json"
    │
    ▼ AgentLoop runOnce
    │ provider.chat returns tool_call(Read, "package.json")
    │ msgs.push(assistant(tool_call))
    │
    ▼ permissionGate(tool.Read, args)
    │ Read is safe → allow immediately
    │
    ▼ tool.Read.execute(args) → fs.readFile
    │ returns {content:"{...}"}
    │
    ▼ msgs.push(tool_result(content))
    │
    │ continue loop: provider.chat(msgs)  ← LLM now sees the file
    │   returns text "I see your deps are ..."
    ▼
[UI] render: tool_call line + result line + text
```

### 3.3 关键交互序列 — 写文件被拒

```
[User] "create foo.ts"
    ▼ AgentLoop
    │ provider.chat → tool_call(Write, "foo.ts", "...")
    │
    ▼ permissionGate(tool.Write, ...) → ask user
    │ UI: ⎡ Allow Write foo.ts? (y/n) ⎤
    │ stdin: "n"
    │ → decision: deny
    │
    ▼ tool.execute SKIPPED, return {denied:true, reason:"user denied"}
    │ msgs.push(tool_result("denied by user"))
    │
    │ continue loop: provider.chat(msgs)  ← AI sees denial
    │   returns text "ok, I won't create it"
    ▼
[UI] render: tool_call line + "denied" badge + AI text
```

---

## 4. 数据流合同 (Data Contract)

### 4.1 Message 结构

```ts
type Role = 'system' | 'user' | 'assistant' | 'tool';

type Message =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content: string;            // visible text
      tool_calls?: ToolCall[];    // may be empty
    }
  | {
      role: 'tool';
      tool_call_id: string;       // matches a ToolCall.id
      content: string;            // stringified result
      is_error?: boolean;
    };

type ToolCall = {
  id: string;                     // unique within assistant msg
  name: string;                   // tool name (matches registry)
  arguments: string;              // JSON-encoded, ★always string
};
```

设计决策:**`arguments` 是 JSON 字符串,不是 object**。原因:
- 与 Anthropic/OpenAI 真实 API 一致
- 序列化无歧义
- 反序列化用 `JSON.parse` 单独处理,工具自己负责 schema validation

### 4.2 Tool 接口

```ts
interface Tool {
  name: string;
  description: string;
  inputSchema: JSONSchema;       // OpenAI function schema
  requiresPermission: boolean;
  execute(args: any, ctx: ExecutionContext): Promise<ToolResult>;
}

type ToolResult = { content: string; is_error?: boolean };
```

### 4.3 Provider 接口

```ts
interface Provider {
  /**
   * 发起一轮对话,返回流式事件。
   * 调用方负责把流聚合成完整的 assistant 消息。
   */
  chat(
    messages: Message[],
    tools: Tool[],
    options?: { signal?: AbortSignal; summarize?: boolean }
  ): AsyncIterable<StreamEvent>;
}

type StreamEvent =
  | { kind: 'text_delta'; text: string }
  | { kind: 'tool_call'; call: ToolCall }
  | { kind: 'done'; finish_reason: 'stop' | 'tool_use' }
  | { kind: 'error'; error: Error };
```

### 4.4 Session 文件格式

```json
{
  "id": "uuid-v4",
  "createdAt": "2026-08-17T00:00:00Z",
  "updatedAt": "2026-08-17T01:23:45Z",
  "messages": [ /* Message[] */ ]
}
```

---

## 5. 关键时序 / 并发模型

### 5.1 串行优先
- 同一轮内的多个工具调用**串行**执行(MVP 简化;真实 Claude Code 可并行)。
- 一次只允许一个 user input。

### 5.2 可中止 (Abort)
- `AgentLoop.runOnce` 接收可选 `AbortSignal`。
- bash 超时通过 `AbortSignal.timeout` 实现,取消命令。
- Provider 流可被外部中断(实现留口,MVP 不强制)。

---

## 6. 错误处理策略

| 错误源 | 表现 | 处理 |
|---|---|---|
| 工具执行抛错 | `Tool.execute` rejects | 转成 `tool_result(is_error:true, content:err.message)` |
| Provider 抛错 | Stream `error` event | Loop 终止本次 run,UI 显示错误,等待下次 user input |
| 权限输入 EOF | stdin 关闭 | 默认 deny,继续 |
| 压缩失败 | provider.summarize 抛错 | fallback 到前 K 条截断 |
| JSON 解析错 | 启动时 session.json 损坏 | 备份旧文件 + 新建 session |

---

## 7. 测试策略 (与 02-test-cases 对齐)

- **单元** = 纯函数 / 工具内部:no fs, no clock, no network
- **集成** = Agent Loop ↔ Provider/Tools:用 fake provider + fake gate
- **E2E** = spawn 真实进程:headless mode 不开 Ink

---

## 8. 跨子系统的"胶水" — Configuration

`src/config.ts`:

```ts
export const Config = {
  maxTokens: 8000,            // 压缩阈值
  keepLastN: 10,              // 压缩保留条数
  maxIterations: 25,          // 单次 runOnce 工具调用轮上限
  bashTimeoutMs: 30_000,
  readMaxBytes: 1_048_576,    // 1MB
  sessionDir: ~/.somnia/sessions,
  providerKind: 'mock',       // 'mock' | 'anthropic' (future)
};
```

所有可调常量都集中在一处,便于 e2e / 单测通过 env 覆盖。

---

## 9. 演进路径 (MVP → 完整版)

| 模块 | 当前(MVP) | 未来 |
|---|---|---|
| Provider | Mock only | Anthropic / OpenAI 真实实现 |
| Context | Mock 摘要 | 真 LLM 摘要 |
| 并发工具 | 串行 | 并行 |
| SubAgent | 无 | Task 工具委派 |
| MCP | 无 | 客户端实现 |
| Plan Mode | 无 | 进入"先规划再执行"的双阶段循环 |
| Slash 命令 | 7 个 | /init, /model, /mcp, /config 等 |

