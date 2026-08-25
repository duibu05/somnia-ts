# Somnia CLI

一个用于理解 Claude Code 核心设计的最小 Agent CLI。

它只保留一条主线：

```text
用户输入 → Provider 决定回复或调用工具 → 权限确认 → 工具执行 → 结果回灌 Provider
```

对话状态始终是同一份 `Message[]`：Provider 消费它，AgentLoop 追加它，工具结果也回写其中。

## 保留的核心

- `AgentLoop`：有界的 Provider → Tool → Provider 循环
- Provider 抽象与 OpenAI-compatible 流式实现
- `Read`（自动允许）与 `Bash`（每次确认）
- 自动上下文压缩
- 纯 stdin/stdout 交互

刻意不包含 UI、slash commands、会话持久化/恢复和非核心工具。

## 配置与运行

```bash
npm install
npm run build
cp somnia.config.example.json somnia.config.json
# 配置 apiUrl、apiKey、model；也可通过 SOMNIA_LLM_API_KEY 提供 key
node dist/index.js
```

`apiUrl` 必须是完整的 OpenAI-compatible Chat Completions 地址，例如 `https://api.openai.com/v1/chat/completions`。输入 `/exit` 或 `/quit` 退出。

配置文件中的可选运行参数：`maxTokens`、`keepLastN`、`maxIterations`、`bashTimeoutMs`、`autoAllowTools`。默认仅自动允许 `Read`。

## 开发与测试

真实 CLI 没有 Mock 回退。Mock 与 Fake 仅位于 `src/dev/`，自动化测试不会调用真实 LLM。

```bash
printf 'go\ny\n/exit\n' | node dist/dev/mock.js --mock-scenario=bash
npm test
```

## 阅读顺序

1. `src/types.ts` — Message、Tool、Provider 合同
2. `src/agent/loop.ts` — 核心编排循环
3. `src/tools/` 与 `src/permission/gate.ts` — 能力与用户控制
4. `src/providers/openai.ts` — 真实 API 适配
5. `src/context/compact.ts` — 上下文边界

更完整的边界说明见 [docs/core-flow.md](docs/core-flow.md)。
