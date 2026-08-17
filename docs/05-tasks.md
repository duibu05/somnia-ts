# Somnia CLI — Tasks 任务拆分

> 把详细设计分解成**可独立 commit 的 task**。每个 task 一个 PR,有一个明确的"完成"标准。

## Task 概览

| ID | 模块 | 主要交付 | 估时 | 依赖 |
|---|---|---|---|---|
| T-01 | Bootstrap | package.json + tsconfig + vitest + ink + react;`npm test` 空跑 | 30m | — |
| T-02 | Config | `src/config.ts` + 单元测试覆盖默认值 | 30m | T-01 |
| T-03 | Types | `src/types.ts` 定义 `Message` `ToolCall` `Tool` `ToolResult` `StreamEvent` 等核心类型 | 20m | T-01 |
| T-04 | Tokens | `src/context/tokens.ts` + UT-T-01~05 | 1h | T-03 |
| T-05 | MockProvider | `src/providers/mock.ts` + UT-M-01~05 + fixtures | 2h | T-03 |
| T-06 | Permission Gate | `src/permission/gate.ts` + UT-PG-01~04 (+ FakePermission) | 1h | T-03 |
| T-07 | Tool Registry + Read | `src/tools/{types,registry,read}.ts` + UT-R-01~05 | 2h | T-03 |
| T-08 | Tool Write | `src/tools/write.ts` + UT-W-01~04 | 1h | T-07 |
| T-09 | Tool Edit | `src/tools/edit.ts` + UT-E-01~03 | 1h | T-08 |
| T-10 | Tool Bash | `src/tools/bash.ts` + UT-B-01~05 (用 execa) | 1.5h | T-07 |
| T-11 | Tool Glob | `src/tools/glob.ts` + UT-G-01~02 | 1h | T-07 |
| T-12 | Tool Grep | `src/tools/grep.ts` + UT-G-03~05 | 1h | T-07 |
| T-13 | Compact | `src/context/compact.ts` + UT-C-01~05 | 2h | T-04, T-05 |
| T-14 | Session Store | `src/session/store.ts` + UT-S-01~04 | 1.5h | T-03 |
| T-15 | Parse Input | `src/commands/parse.ts` + UT-P-01~06 | 30m | T-03 |
| T-16 | Command Registry | `src/commands/registry.ts` + 7 个内置命令(每命令一个文件) | 2h | T-15, T-13, T-14 |
| T-17 | Agent Loop | `src/agent/loop.ts` + IT-AL-01~08 | 3h | T-04, T-05, T-06, T-07, T-13, T-14 |
| T-18 | UI Ink | `src/ui/{App,HistoryView,StreamingView,InputBox}.tsx` + `ink-testing-library` 集成测试 | 3h | T-17 |
| T-19 | CLI Entry | `src/index.tsx` + `src/cli/argv.ts` + 头无 Ink 模式 | 1.5h | T-17, T-18 |
| T-20 | E2E Headless | `test/e2e/*.test.ts` 5+ 用例 | 2h | T-19 |
| T-21 | Build Script | `scripts/build.mjs` + package.json scripts;`npm run build` 通过 | 1h | T-19 |
| T-22 | README + Final pass | 顶部 README + 更新所有 doc 内 ref + 不必要文件清理 | 1h | T-21 |

**总计**:~30 小时(单人)

---

## Task 详细说明

### T-01 Bootstrap (基础设施)

**目标**:工程能跑 `npm test`,显示空绿。

**步骤**:
1. `npm init -y`
2. 安装:
   - runtime: `ink@^5`, `react@^18`, `execa@^8`, `fast-glob@^3`, `uuid@^9`
   - dev: `typescript@^5`, `vitest@^1`, `@vitest/coverage-v8`, `@types/react`, `@types/uuid`, `@types/node`, `ink-testing-library`
3. `tsconfig.json`:
   ```json
   { "compilerOptions": {
       "target": "ES2022", "module": "ESNext", "moduleResolution": "Bundler",
       "lib": ["ES2022", "DOM"], "jsx": "react",
       "strict": true, "esModuleInterop": true,
       "skipLibCheck": true, "outDir": "dist",
       "rootDir": "src",
       "resolveJsonModule": true,
       "noUncheckedIndexedAccess": true
   },
   "include": ["src/**/*", "test/**/*"]
   }
   ```
4. `vitest.config.ts`:node environment
5. 一个空 `test/smoke.test.ts`
6. `package.json` scripts: `test`, `build`, `start`

**完成**: `npm test` 跑通 1 个 green test。

### T-02 Config

- `src/config.ts` 导出 `defaults` / `loadConfig` / `Config` 类型
- `test/unit/config.test.ts` UT-CFG-01~03:默认、env 覆盖、sessionDir 展开

**完成**:测试通过 + `npm test` 全绿。

### T-03 Types

- `src/types.ts` 集中所有类型:`Message`, `Role`, `ToolCall`, `Tool`, `ToolResult`, `StreamEvent`, `Provider`, `ParsedInput`, `LoopEvent`, `LoopEventSink`
- 0 测试(纯类型)

**完成**:`npm run build` 编译过(只要其他模块 import 它)。

### T-04 Tokens

- `src/context/tokens.ts` 实现 `estimateOne` / `estimate`
- UT-T-01 ~ UT-T-05

**完成**:5 测试通过。

### T-05 MockProvider

- `src/providers/types.ts` Provider 接口
- `src/providers/mock.ts` MockProvider 类
- `src/providers/fixtures/*.json` 默认场景 + e2e 场景
- UT-M-01 ~ UT-M-05

**完成**:5 测试通过 + 可以用一个 `it('demo')` 跑出 streamed text。

### T-06 Permission Gate

- `src/permission/types.ts` Decision / PermissionGate 接口
- `src/permission/gate.ts` StdioPermissionGate
- `src/permission/fake.ts` FakePermissionGate (用于测试)
- `src/permission/errors.ts` (可选)
- UT-PG-01 ~ UT-PG-04

**完成**:4 测试通过(其中 StdioPermissionGate 1 个通过 fd 注入 stdin 测)。

### T-07 Tool Registry + Read

- `src/tools/registry.ts`
- `src/tools/read.ts`(实现 + schema)
- `src/tools/index.ts` `defaultToolRegistry()` 工厂
- UT-R-01 ~ UT-R-05

**完成**:5 测试通过。

### T-08 Tool Write

- `src/tools/write.ts` + UT-W-01 ~ UT-W-04
- 复用 T-07 的测试 helpers(`tmpFile` / `tmpDir`)

**完成**:4 测试通过 + `requiresPermission === true`。

### T-09 Tool Edit

- `src/tools/edit.ts` + UT-E-01 ~ UT-E-03(包含 destructive 标记)

**完成**:3 测试通过。

### T-10 Tool Bash

- 安装 `execa@^8`(如果 T-01 已装)
- `src/tools/bash.ts` + UT-B-01 ~ UT-B-05

**完成**:5 测试通过(注意 bash timeout 测试要 ≤1s)。

### T-11 Tool Glob

- `src/tools/glob.ts` 用 `fast-glob`
- UT-G-01, UT-G-02

**完成**:2 测试通过。

### T-12 Tool Grep

- `src/tools/grep.ts`:用 Node `readdirSync` 简易递归 + `readFileSync` + `String.prototype.match`(不引 ripgrep)
- UT-G-03, UT-G-04, UT-G-05

**完成**:3 测试通过。

### T-13 Compact

- `src/context/compact.ts` `ContextManager` 接口 + `SimpleContextManager` 类
- 用 `provider.chat(...,{summarize:true})` 调 MockProvider
- UT-C-01 ~ UT-C-05
- IT-CO-01, IT-CO-02(放 T-17 之前先有)

**完成**:5 测试通过。

### T-14 Session Store

- `src/session/store.ts` 导出 `SessionStore` interface + `FsSessionStore` + `InMemorySessionStore`
- `src/session/errors.ts` `NotFoundError`
- UT-S-01 ~ UT-S-04(用 `os.tmpdir()` + `mkdtemp`)

**完成**:4 测试通过。

### T-15 Parse Input

- `src/commands/parse.ts` + UT-P-01 ~ UT-P-06

**完成**:6 测试通过。

### T-16 Command Registry

- `src/commands/registry.ts`
- `src/commands/handlers/{help,clear,exit,tools,compact,resume,cost}.ts` 各一个文件
- `test/unit/commands.test.ts` 用 `FakeCommandContext` 验证每个 handler
- IT-CMD-01 ~ IT-CMD-04

**完成**:每个 handler 1+ 测试通过 + 输入 `/help` 有正确答案。

### T-17 Agent Loop (核心)

- `src/agent/loop.ts` 实现 `AgentLoop` + `consumeStream`
- `src/agent/sink.ts` 定义 `LoopEvent` / `LoopEventSink`
- IT-AL-01 ~ IT-AL-08
- 用所有 fake: `FakePermissionGate`, `InMemorySessionStore`, `MockProvider`

**完成**:8 测试通过,**这是项目最关键一步**,完成后基本就是 Claude Code 的精神复刻了。

### T-18 UI Ink

- `src/ui/state.ts` UiState 类型 + reducer
- `src/ui/App.tsx` 总装
- `src/ui/Header.tsx`, `HistoryView.tsx`, `StreamingView.tsx`, `InputBox.tsx`, `MessageBubble.tsx`
- `test/integration/ui.test.ts` 用 `ink-testing-library` 至少 2 个用例
  - App 渲染 state 初始
  - dispatch USER_SUBMIT 后显示用户气泡

**完成**:integration 测试通过,Ink 启动不崩。

### T-19 CLI Entry

- `src/cli/argv.ts` parseArgs 包装
- `src/index.tsx` bootstrap + headless 模式 + Ink
- IT-ENTRY-01 ~ IT-ENTRY-03 (不入 e2e,作为 smoke)

**完成**:`node dist/index.js --help` 输出 help。

### T-20 E2E Headless

- `test/e2e/cli-help.test.ts` E2E-01, E2E-02, E2E-03
- `test/e2e/happy-path.test.ts` E2E-10
- `test/e2e/permission-flow.test.ts` E2E-11
- `test/e2e/help-command.test.ts` E2E-13
- `test/e2e/compact-command.test.ts` E2E-14
- E2E-12(resume)推到下一个 task,因为需要 build artifacts

**完成**:5 e2e 测试通过。

### T-21 Build

- 安装 `tsup`(单文件 ESM bundle)+ `tsx`(开发运行时)
- `npm run build` = tsup
- `npm start` = tsx src/index.tsx
- `npm test` = vitest run

**完成**:`npm run build` 后 `node dist/index.js --help` 工作。

### T-22 README + 收尾

- 顶部 README:架构图、运行方法、测试方法
- 链接所有 doc
- E2E-12(resume)补完,因为现在 build 完了
- 整理 docs 里 TODO 标记

**完成**:所有 FR 满足 PRD §5 DoD。

---

## 关键路径(Critical Path)

```
T-01 → T-03 → T-05 → T-17 → T-18 → T-19 → T-20 → T-21 → T-22
                              ↑
T-06,T-07,T-13,T-14 ─────────┘ (并行)
```

## 风险预警

| 风险 | 缓解 |
|---|---|
| Ink 5 在某 Node 版本对 React 18 不兼容 | T-01 跑 smoke test 提前发现 |
| `execa` 在 macOS 子进程路径含特殊字符崩溃 | T-10 测试时覆盖 |
| MockProvider 与真实 LLM event 顺序不一致 | T-05 单元严格按文档实现 |
| Session 文件多进程竞争 | MVP 单进程,不做锁 |
| Vitest 与 Ink 异步 setState 抖动 | 用 `findByText` 而非 `getByText` |
