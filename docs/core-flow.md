# Core Flow

Somnia 的教学目标只有一个：看清 CLI Agent 如何让模型在用户控制下使用本地工具。

```text
stdin
  → AgentLoop adds { role: 'user' }
  → Provider streams text or tool calls
  → AgentLoop appends assistant message
  → PermissionGate approves destructive tools
  → Tool executes and returns ToolResult
  → AgentLoop appends { role: 'tool' }
  → Provider sees the result and continues
```

`Message[]` 是唯一的会话状态。Provider、工具结果和上下文压缩都围绕它工作。

## Boundaries

- `AgentLoop` 只编排，不知道 HTTP、终端格式或具体工具实现。
- `Provider` 把外部模型协议转换成统一的流式事件。
- `ToolRegistry` 将模型可调用的能力集中注册。
- `PermissionGate` 在执行 Bash 前要求用户确认；模型不能绕过它。
- `ContextManager` 在消息过长时生成摘要，再继续同一循环。

Mock Provider 和 Fake Permission Gate 仅存在于 `src/dev/`，用于测试这条流程，不属于生产 CLI。
