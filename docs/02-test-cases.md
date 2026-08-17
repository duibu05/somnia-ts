# Somnia CLI — 测试用例文档

> 对应 PRD:FREQ-* / US-* 条目编号一一映射。覆盖 **单元 / 功能集成 / E2E** 三层。

## 0. 总览

| 层次 | 数量 | 覆盖目标 |
|---|---|---|
| 单元测试 | 30+ | helper 纯函数、工具内部逻辑、parse |
| 功能集成 | 12+ | Agent Loop 编排、Provider ↔ Tools 协同、持久化往返 |
| E2E | 5+ | CLI 启动 → Mock 对话 → 工具调用 → 退出 |
| **合计** | **47+** | |

测试框架:**Vitest** + `ink-testing-library`。
运行:`npm test`。

---

## 1. 单元测试 (Unit Tests)

### 1.1 Token 估算 & 上下文管理 (`src/context/tokens.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-T-01 | 估算空消息列表 | `[]` | `0` | FREQ-5.1 |
| UT-T-02 | 估算单条 user 文本 | `[{role:"user", content:"hi"}]` | `≈ 1` (2chars/4) | FREQ-5.1 |
| UT-T-03 | 估算多条混合 | 5 条合计 400 字符 | `≈ 100` | FREQ-5.1 |
| UT-T-04 | 估算 assistant tool_use | 含 tool_calls 字段 | 不抛错,值 ≥ 0 | FREQ-5.1 |
| UT-T-05 | 估算 tool_result | role=tool 的内容 | 计入总数 | FREQ-5.1 |

### 1.2 压缩算法 (`src/context/compact.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-C-01 | 不触发压缩(在阈值内) | 200 tok 消息 | 原样返回 | FREQ-5.2 |
| UT-C-02 | 触发压缩:保留 system + 最近 N | 15000 tok 消息 | 至少包含 system + 最近 N 条,长度 < 原 | FREQ-5.3 |
| UT-C-03 | 压缩时构造 summary 请求 | 任何非空 messages 列表 | 调用 provider.chat(messages, [], {prompt:"summarize"}) | FREQ-5.3 |
| UT-C-04 | 压缩后对话可继续 | 压缩后 append user 消息 | provider 再次被调用,messages 序列有效 | FREQ-5.4 |
| UT-C-05 | 总结内容做单条 user 文本插入 | mock 返回 "SUMMARY" | 新列表含 role=user, content 含 "SUMMARY" | FREQ-5.3 |

### 1.3 斜杠命令解析 (`src/commands/parse.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-P-01 | 普通文本不是命令 | `"hello"` | `{kind:"text"}` | FREQ-8.1 |
| UT-P-02 | `/help` | `"/help"` | `{kind:"cmd", name:"help"}` | FREQ-8.1 |
| UT-P-03 | `/resume a3f2` | `"/resume a3f2"` | `{kind:"cmd", name:"resume", args:"a3f2"}` | US-7 |
| UT-P-04 | `/compact extra` | `"/compact extra"` | `{kind:"cmd", name:"compact", args:"extra"}` | US-7 |
| UT-P-05 | 空字符串 | `""` | `{kind:"text", content:""}`(视作未输入) | FREQ-8.1 |
| UT-P-06 | `/unknown` | `"/foo"` | `{kind:"cmd", name:"foo"}`(运行时再报"未知命令") | US-7 |

### 1.4 工具 — Read (`src/tools/read.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-R-01 | 读已存在文件 | 临时 file "hi\n" | 返回 `{content:"hi\n"}` | FREQ-2.2 |
| UT-R-02 | 读不存在文件 | `/no/such/path` | 抛 `ToolError`,message 含 "ENOENT" | NFR-3 |
| UT-R-03 | 二进制文件 > 1MB | 1MB+ 随机字节 | 抛 `ToolError: too large` | FREQ-2.4 |
| UT-R-04 | 参数校验 | `{}` | 抛 `ValidationError`(Zod / 手写检查) | FREQ-2.3 |
| UT-R-05 | 工具元数据 name/description/schema | — | `name==="Read"`,schema 含 `file_path` 必填 | FREQ-2.1,2.3 |

### 1.5 工具 — Write (`src/tools/write.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-W-01 | 写新文件 | `{file_path:"/tmp/x", content:"abc"}` | 文件落盘,内容==="abc" | FREQ-2.2 |
| UT-W-02 | 覆盖已有文件 | pre-existing file | 内容被覆盖 | FREQ-2.2 |
| UT-W-03 | 父目录不存在 | `/no/such/dir/x` | 抛 `ToolError` | NFR-3 |
| UT-W-04 | 工具元数据标记为 destructive | — | `tool.requiresPermission === true` | FREQ-4.1 |

### 1.6 工具 — Edit (`src/tools/edit.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-E-01 | 成功替换 | file "abc", edit abc→x | file "x" | FREQ-2.2 |
| UT-E-02 | old_string 不存在 | file "abc", edit z→x | 抛 `ToolError: old_string not found` | FREQ-2.2 |
| UT-E-03 | old_string 出现多次 | file "abcabc", edit abc→x | 抛 `ToolError: not unique` | FREQ-2.2 |
| UT-W-04 等同 | destructive 标记 | — | true | FREQ-4.1 |

### 1.7 工具 — Bash (`src/tools/bash.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-B-01 | 跑 `echo hi` | `{command:"echo hi"}` | stdout="hi\n", exit=0 | FREQ-2.2 |
| UT-B-02 | 跑 `exit 7` | `{command:"exit 7"}` | exit=7,stdout 可空 | FREQ-2.2 |
| UT-B-03 | 跑 `sleep 60` timeout=1s | `{command:"sleep 60", timeout:1000}` | 抛 "timeout" | FREQ-2.4 |
| UT-B-04 | 不存在的命令 | `{command:"__nope__"}` | 抛 ENOENT 类 error,stderr 非空 | NFR-3 |
| UT-B-05 | destructive 标记 | — | true | FREQ-4.1 |

### 1.8 工具 — Glob / Grep (`src/tools/glob.ts`, `grep.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-G-01 | Glob 匹配 `*.md` | tmpdir 含 a.md / b.txt | 返回含 `a.md`,不含 `b.txt` | FREQ-2.2 |
| UT-G-02 | Glob 无匹配 | tmpdir 空 | 返回 `[]` | FREQ-2.2 |
| UT-G-03 | Grep 命中 | file "hello world", pattern "world" | 含 `file:line: text` | FREQ-2.2 |
| UT-G-04 | Grep 无命中 | file "x", pattern "y" | 返回字符串 "no matches" | FREQ-2.2 |
| UT-G-05 | Glob/Grep 标记为 safe | — | requiresPermission === false | FREQ-4.1 |

### 1.9 Provider Mock (`src/providers/mock.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-M-01 | 脚本空抛错 | `script:[]` | 抛 "empty script" | FREQ-3.2 |
| UT-M-02 | 顺序消费 | script=[r1, r2], 连续调 2 次 | 第二次返回 r2 | FREQ-3.2 |
| UT-M-03 | 流式输出文本 | text response | AsyncIterable 按 token 输出 | FREQ-3.1 |
| UT-M-04 | 工具调用 stream | tool_use response | 至少 1 个 tool_call event | FREQ-3.1 |
| UT-M-05 | 模拟延迟 | `{delayMs: 100}` 单 token | 100ms 内不返回 | FREQ-3.2 |

### 1.10 权限 Gate (`src/permission/gate.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-PG-01 | safe 工具自动 allow | Read, gate | 直接 allow | FREQ-4.1 |
| UT-PG-02 | destructive + ask=y | Write, fakePrompt("y") | allow | FREQ-4.2 |
| UT-PG-03 | destructive + ask=n | Write, fakePrompt("n") | deny | FREQ-4.2 |
| UT-PG-04 | destructive + ask=空字符串 | Write, fakePrompt("") | 默认 deny(等价 n) | FREQ-4.3 |

### 1.11 Session 存储 (`src/session/store.ts`)

| ID | 用例 | 输入 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| UT-S-01 | save → load 往返 | {id, messages:[3条]} | load 得同内容 | FREQ-6.1 |
| UT-S-02 | load 不存在 id | "no-such-id" | 抛 NotFound | FREQ-6.1 |
| UT-S-03 | list 列出全部 | 3 个保存 session | 3 个 id | FREQ-6.3 |
| UT-S-04 | atomic write 落盘 | save 大 content | tmpdir 中存在 .json 文件,且 tmp file 不残留 | FREQ-6.2 |

---

## 2. 功能/集成测试 (Integration Tests)

> 用 fake provider + fake permission gate,验证 Loop 编排。

### 2.1 Agent Loop (`src/agent/loop.ts`)

| ID | 用例 | 场景 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| IT-AL-01 | 单轮纯文本 | provider 回纯文本 | messages += [user, assistant(无 tool_calls)],循环终止 | FREQ-1.1 |
| IT-AL-02 | 单工具调用 | provider 回"Read README" → 执行 → provider 再回文本 | messages 包含 assistant(tool_call) + tool(result) + assistant(text) | FREQ-1.1 |
| IT-AL-03 | 多个工具调用并行 | provider 回 3 个 Read | 3 个 tool 结果都以 role=tool 添加 | FREQ-1.1 |
| IT-AL-04 | 权限拒绝 | provider 回 Write,gate=deny | tool_result 内容 == "denied by user",loop 继续 | FREQ-4.2, US-3 |
| IT-AL-05 | 工具抛错 | provider 回 Read 不存在文件 | tool_result 描述错误,loop 不崩,继续 | NFR-3 |
| IT-AL-06 | 触发压缩 | mock 超阈值 token | 进入 compact 子流程,messages 长度大幅减少 | FREQ-5.3 |
| IT-AL-07 | 最大轮数截断 | provider 永远吐 tool_call(>25 次) | 25 轮后抛 `MaxIterationsError` | FREQ-1.2 |
| IT-AL-08 | provider 流式取消 | abort signal 中途触发 | partial 流停止,不抛未捕获 | FREQ-2.4 |

### 2.2 上下文压缩集成 (`src/context/compact.ts` + Loop)

| ID | 用例 | 场景 | 期望 |
|---|---|---|---|
| IT-CO-01 | 真实 Loop 触发压缩 | messages 注入 15000 tok 文本后调 runOnce | 内部调用 provider.summarize,messages 缩小到 < 4000 tok |
| IT-CO-02 | 压缩失败 fallback | provider.summarize 抛错 | 退化为简单 truncate,继续 |

### 2.3 Session 集成 (`src/session/*.ts`)

| ID | 用例 | 场景 | 期望 |
|---|---|---|---|
| IT-SS-01 | 完整 runOnce 后落盘 | tmp sessiondir + runOnce | store.load(id) 返回的 messages 与运行时一致 |
| IT-SS-02 | resume | load 后再 runOnce | 消息历史延续 |

### 2.4 权限 + 工具集成

| ID | 用例 | 场景 | 期望 |
|---|---|---|---|
| IT-PT-01 | safe 工具全程无 prompt | gate 计数器=0 时,provider 回 Read | 直接执行,tool_result 是真实内容 |
| IT-PT-02 | destructive 被拒绝后 AI 改口 | provider 先 Write denied → 再 Read → 再答文本 | 第二次 AI 回复含 "denied" 字样的上下文 |

---

## 3. 端到端测试 (E2E)

> 实际启动 CLI 进程,从 stdin 发指令,断言 stdout / 退出码。
> 工具:E2E 用 vitest + 子进程 `node dist/index.js`,把 UI 切到 **Headless Mode**(标志 `--headless` 关闭 Ink 实时框,只输出纯文本)。

### 3.1 CLI 启动与退出

| ID | 用例 | 步骤 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| E2E-01 | `--help` | `node dist/index.js --help` | stdout 含 "Somnia" 与 "Usage:" | (CLI 通用) |
| E2E-02 | `--version` | `node dist/index.js --version` | stdout == "0.1.0" | (CLI 通用) |
| E2E-03 | `/exit` | headless 模式 + stdin="/exit\n" | exit code 0 | US-7 |

### 3.2 完整 happy path (Mock Scenario)

| ID | 用例 | 步骤 | 期望 | 覆盖 PRD |
|---|---|---|---|---|
| E2E-10 | 读文件 → 回答 | headless 启动,stdin 喂一段 script "1) text 'list files', 2) tool Glob('*'), 3) text '共 N 个'" | stdout 含 AI text、Glob 调用记录、最终回答 | US-1, US-2, FR-1 |
| E2E-11 | 权限拒绝路径 | script 中包含 Write + 拒绝 | stdout 含 "denied",退出 0 | US-3 |
| E2E-12 | 会话 resume | 第一次 E2E-10 完成后,`--resume <id>` 启动,空 stdin | stdout 显示历史消息头,无新内容(等输入) | US-5 |
| E2E-13 | `/help` | stdin="/help\n" | stdout 含 "/clear /exit /tools /compact /resume" | US-7 |
| E2E-14 | 上下文压缩显式触发 | stdin="/compact\n" 后退出 | stdout 含 "[compacted]" 日志 | US-6 |

---

## 4. 测试组织 / 命名约定

```
test/
├── unit/
│   ├── tokens.test.ts
│   ├── compact.test.ts
│   ├── parse.test.ts
│   ├── read.test.ts
│   ├── write.test.ts
│   ├── edit.test.ts
│   ├── bash.test.ts
│   ├── glob.test.ts
│   ├── grep.test.ts
│   ├── mock-provider.test.ts
│   ├── permission-gate.test.ts
│   └── session-store.test.ts
├── integration/
│   ├── agent-loop.test.ts
│   ├── compact-integration.test.ts
│   ├── session-integration.test.ts
│   └── permission-integration.test.ts
└── e2e/
    ├── cli-help.test.ts
    ├── happy-path.test.ts
    ├── permission-flow.test.ts
    ├── resume.test.ts
    ├── help-command.test.ts
    └── compact-command.test.ts
```

每个文件用 `describe('Module', () => { it('case', ...) })`,case 编号与本表 ID 对应,便于 trace。

## 5. 测试辅助工具 (Test Utilities)

在 `test/helpers/` 维护:

- `fakeProvider(script: Response[])` — 提供与 MockProvider 等价的最小 Provider
- `fakePermissionGate(decision: 'allow'|'deny')` — 注入确定答案
- `tmpSessionDir()` — 自动清理的 session 目录
- `mkTmpFile(content)` — 自动清理的临时文件
- `captureStdout(cmd, args, stdin)` — 子进程跑 CLI 并收集输出

---

## 6. 通过准则

- `npm test` 全绿
- 单元 + 集成覆盖率 helpers + agent/tools/providers/session ≥ 80%
- E2E 全绿(headless 模式)

