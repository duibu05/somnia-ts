# Somnia CLI — 产品需求文档 (PRD)

> **代号**: Somnia(拉丁语 "梦")——一个学习 Claude Code 设计哲学的低配版 CLI
> **目标读者**: 本项目的开发者 / 学习 Agent 架构的工程师
> **核心约束**: 必须体现 Claude Code 的核心设计思想,但实现复杂度可控

---

## 0. 背景与目标

Claude Code 是 Anthropic 推出的终端 Agent:用户在终端里和 LLM 对话,LLM 通过**工具调用**直接读写本地文件系统、执行命令,从而把 LLM 从"聊天机器人"提升为"真正的 Agent"。

我们要做的 Somnia 是它的**学习用最小可行版本(MVP)**。不追求功能完整,而是**把核心抽象做对**,让阅读代码的人能拎起一行:"哦,Claude Code 本质就是这样的"。

### 学习目标(Why)

学完这个项目后应该能回答:

1. Agent Loop 这个循环究竟长什么样?(不是伪代码,是真实可运行的循环)
2. 工具系统为什么是"LLM 主动调用",而不是"程序主动调用"?
3. 权限系统如何区分"读操作"与"写操作"?
4. 上下文窗口满了之后会发生什么?(压缩 vs 截断)
5. 一个看似很"AI 魔法"的产品,如何被拆成可测试的纯函数?

### 非目标(Non-Goals)

明确**不做**的事情,避免 scope 蔓延:

- ❌ 真正接入商用 LLM(全部走 **Mock Provider**)
- ❌ MCP / Plugin 市场
- ❌ SubAgent / 多 Agent 协作
- ❌ 真正的 IDE 集成(VS Code Extension)
- ❌ 复杂的 IDE-style diff 视图(简单的 pre/post 文本对比足够)
- ❌ 语音 / 图片多模态输入(MVP 只支持文本)
- ❌ 网络搜索 / Web Fetch

---

## 1. 用户故事 (User Stories)

### US-1: 基础对话
**As a** 开发者,**I want** 在终端里和"AI"对话,**so that** 我能完成代码相关的任务。

**Acceptance**:
- 输入框支持多行(回车发送,显式 `\n` 换行)
- LLM 回复以 token 流式输出(MVP 中 mock 成"每次输出一段")
- 历史消息向上滚动,最新消息始终在底部

### US-2: 工具调用
**As a** 用户,**I want** 让 AI 读本地文件,**so that** 它能基于我的代码回答问题。

**Acceptance**:
- AI 可以"选择"调用 `Read` 工具,传入 `file_path` 参数
- 工具执行结果回传给 AI,AI 据此继续推理
- 整个过程对用户可见("AI 决定读 `src/foo.ts` → 读到了什么 → AI 继续说...")

### US-3: 写文件(带权限)
**As a** 用户,**I want** AI 帮我写一个新文件,**so that** 但我必须**先看到确认**,避免误操作。

**Acceptance**:
- 遇到 `Write` / `Edit` / `Bash` 等"写操作"时,**必须**弹权限确认
- 用户输入 `y` 同意、`n` 拒绝
- 拒绝时,工具返回 "denied by user" 结果,AI 据此调整(而不是直接崩溃)

### US-4: 执行命令
**As a** 用户,**I want** 让 AI 跑命令(比如 `npm test`),**so that** 我不用离开终端。

**Acceptance**:
- `Bash` 工具真实调用 `child_process` 执行 shell 命令
- 30 秒超时(可配置)
- stdout/stderr 全部回传给 AI
- 权限确认总是触发(写操作)

### US-5: 会话保存与恢复
**As a** 用户,**I want** 退出后下次打开能继续上次对话,**so that** 我不用重述背景。

**Acceptance**:
- 每次用户输入 / AI 回复 / 工具执行结果都写入 `~/.somnia/sessions/<id>.json`
- `somnia --resume <id>` 重新加载
- 不主动传 LLM,只加载上下文

### US-6: 上下文压缩
**As a** 用户,**I want** 当对话太长时自动压缩早先历史,**so that** 不会超出 LLM 上下文上限。

**Acceptance**:
- 跟踪当前消息列表的**估算 token 数**(粗略:字符数 / 4)
- 超过 8k token 阈值(MVP 阈值,可配置)时触发压缩
- 压缩策略(MVP):保留 system prompt + 最近 N 条,把更早的内容摘要成一段(摘要本身也用 Mock LLM 生成)

### US-7: 斜杠命令
**As a** 用户,**I want** 用 `/help` `/clear` `/exit` 等命令管理会话,**so that** 我不用记快捷键。

**Acceptance**:
- `/help` 列出所有命令
- `/clear` 清空当前会话(内存 + 磁盘)
- `/exit` / `/quit` 退出
- `/tools` 列出可用工具
- `/compact` 手动触发压缩
- `/resume [id]` 切换会话
- `/cost` 显示当前会话估算 token 使用

---

## 2. 功能需求 (Functional Requirements)

### FR-1: Agent Loop 引擎 (核心)
**FREQ-1.1** 系统实现一个明确的循环:
```
loop:
  messages.append(userInput or empty)
  while True:
    reply = await provider.chat(messages, tools)
    messages.append(reply)
    if reply.hasToolCalls:
      for call in reply.toolCalls:
        result = await permissionGate(tool.execute(call), tool)
        messages.append(toolResultFor(call, result))
      continue  # 再让 LLM 看结果继续思考
    else:
      break  # 没工具调用了,本轮结束
```

**FREQ-1.2** 单次回复最大工具调用轮数 ≤ 25(MVP,防死循环)。

**FREQ-1.3** 整个 loop 对外暴露 `runOnce(messages) → messages`,便于测试。

### FR-2: 工具系统 (Tool Registry)
**FREQ-2.1** 工具以**注册表**形式管理:每个工具有 `name`/`description`(JSON Schema,告诉 LLM 怎么调)/`execute(args)`。

**FREQ-2.2** MVP 必须实现 6 个工具:

| 工具 | 输入 | 副作用 |
|---|---|---|
| `Read` | `{file_path: string}` | 读文件 |
| `Write` | `{file_path, content}` | 写文件(权限门) |
| `Edit` | `{file_path, old_string, new_string}` | 局部替换(权限门) |
| `Bash` | `{command, timeout?}` | 执行 shell(权限门) |
| `Glob` | `{pattern}` | 列文件 |
| `Grep` | `{pattern, path?}` | 在文件中搜 |

**FREQ-2.3** 工具描述**必须是 OpenAI/Anthropic 兼容的 JSON Schema**——这是 LLM "懂"怎么调用的关键。

**FREQ-2.4** 所有 IO 操作 `async`,支持 `AbortSignal`,超时被取消能传播。

### FR-3: Provider 抽象 + Mock
**FREQ-3.1** `Provider` 接口:
```ts
interface Provider {
  chat(messages, tools, options?): AsyncIterable<StreamEvent>;
}
```

**FREQ-3.2** 实现 `MockProvider`,从预录制脚本(`script` 字段)按顺序返回响应:
- 纯文本回复(模拟普通对话)
- 工具调用回复(模拟"AI 决定读文件")
- 模拟"延迟"(可配置,纯函数式,无真实 IO)

**FREQ-3.3** 未来可插拔 `AnthropicProvider` / `OpenAIProvider`,但 MVP 不实现。

### FR-4: 权限系统
**FREQ-4.1** 工具分两类:
- **Safe**: Read, Glob, Grep(默认放行,可配)
- **Destructive**: Write, Edit, Bash(必须确认)

**FREQ-4.2** 权限门 `PermissionGate` 接收"要执行什么"并返回 `Promise<Decision>`:
- `allow`: 执行
- `deny`: 不执行,工具结果为 "denied by user"

**FREQ-4.3** 在 CLI 下,通过 stdin 接收 `y/n`;在测试中,注入 fake gate。

**FREQ-4.4** 决策**记忆**:MVP 默认每次都问,不做"记住上次同意"——避免意外。

### FR-5: 上下文管理 & 压缩
**FREQ-5.1** Token 估算:`estimatedTokens(messages) ≈ Σ charCount(content) / 4`(简化版)。

**FREQ-5.2** 阈值 `MAX_TOKENS = 8000`(默认),可在配置中改。

**FREQ-5.3** 压缩算法 `compactMessages(messages)`:
- 保留 `system` + 最后 `KEEP_LAST_N` 条
- 把其余组装成一条 `role: "user"` 的"summary request"调一次 MockProvider,得到摘要
- 用 `[summary] + 保留消息` 替换原 messages

**FREQ-5.4** 压缩后可继续对话。

### FR-6: 持久化 (Session)
**FREQ-6.1** 消息以 JSON 序列化保存到 `~/.somnia/sessions/<uuid>.json`,字段:
```
{ id, createdAt, updatedAt, messages: [...] }
```

**FREQ-6.2** 每次消息列表变更都 atomic write(`fs.writeFile` + rename)。

**FREQ-6.3** Session id 在首次启动时生成,可由 `/resume <id>` 指定。

### FR-7: 交互式 UI (Ink)
**FREQ-7.1** 屏幕布局:
```
┌─────────────────────────────────────┐
│  Somnia CLI · session: a3f2...      │  ← status bar
├─────────────────────────────────────┤
│  > 你好                            │  ← user bubble
│  ◉ AI 决定:Read("README.md")        │  ← tool call (collapsed)
│  ◉ AI: 这是一个 ...                 │  ← AI reply
│  > 帮我写一个新文件                  │  ← user bubble
├─────────────────────────────────────┤
│  █                                 │  ← input box (multiline)
└─────────────────────────────────────┘
```

**FREQ-7.2** 流式渲染:AI 回复未完成时显示光标动画,完成后定格。

**FREQ-7.3** 历史消息用 `<Static>` 静态显示,只有当前正在生成的 stream 是动态的(Ink 最佳实践)。

### FR-8: 命令系统 (Slash Commands)
**FREQ-8.1** `/` 前缀的命令在 `parseInput` 阶段识别,不进入 Agent Loop。

**FREQ-8.2** MVP 命令清单(见 US-7)。

---

## 3. 非功能需求 (NFR)

### NFR-1: 可测试性
- 所有"非 IO"逻辑纯函数化(`compactMessages`, `estimateTokens`, `parseSlashCommand`)
- IO 边界(Ink, fs, child_process)通过接口注入,测试不依赖真实文件系统
- 单元测试覆盖核心 helper ≥ 80%

### NFR-2: 可移植性
- 纯 Node.js,无 C++ native binding
- 仅依赖:`ink`, `react`, `@types/*`, `vitest`, `ink-testing-library`

### NFR-3: 错误处理
- 工具执行抛错 → 转为 tool_result with error,不崩溃
- Provider 错误 → 进入"AI 反馈错误,继续"路径,不静默
- 权限输入 EOF (Ctrl-D) → 拒绝,继续

### NFR-4: 性能 (MVP 级别)
- 启动时间 < 500ms
- 单次消息往返 mock 提供,无真实网络,所以纯 CPU bound

---

## 4. 系统边界 & 外部依赖

```
┌─────────────────────┐
│      用户 (Terminal) │
└──────────┬──────────┘
           │ stdin/stdout
           ▼
┌─────────────────────┐
│     Somnia CLI      │
│  ┌──────────────┐   │
│  │   UI (Ink)    │   │
│  └──────┬───────┘   │
│         ▼           │
│  ┌──────────────┐   │
│  │  Agent Loop  │   │
│  │  (orchestrator)│  │
│  └─┬────┬────┬──┘   │
│    ▼    ▼    ▼       │
│ Tools  Provider Permission
└────┴────┴────┴─────────┘
     │    │    │
     ▼    ▼    ▼
   fs / stdin-   child_process
       (mock)
```

**外部依赖清单**:
- `ink` ^5 — React-for-CLI
- `react` ^18 — Ink 依赖
- `ink-testing-library` — 测试
- `vitest` ^1 — 测试框架
- `typescript` ^5 — 类型

---

## 5. 验收标准 (Definition of Done)

- [ ] PRD 中的 FR-1 ~ FR-8 全部实现
- [ ] 6 个核心工具全部能用 mock provider 跑通一次 e2e 流程
- [ ] 单元测试覆盖率 helper 模块 ≥ 80%
- [ ] `npm run build` 无错误
- [ ] `npm test` 全绿
- [ ] 启动后能看到 mock 对话 + mock 工具调用的可见输出

---

## 6. 风险 & 决策记录

| 决策 | 选项 | 选择 | 理由 |
|---|---|---|---|
| UI 框架 | Ink / blessed / 自写 ANSI | **Ink** | 用户指定;React 心智模型对前端熟悉 |
| 测试框架 | Jest / Vitest / Node test | **Vitest** | 启动快,TS 支持原生,Ink 兼容 |
| 压缩算法 | LLM 摘要 / 截断 / 滑动窗口 | **LLM 摘要** | 真实场景最常用,体现"调用 LLM 处理上下文"的设计 |
| Provider | 接真 API / Mock | **Mock** | 用户指定;MVP 不涉及 key 管理 |
| 持久化格式 | JSON / SQLite / Markdown | **JSON** | 简单可读,debug 友好 |
