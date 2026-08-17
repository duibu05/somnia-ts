# 详细设计:Tools & Registry (S5)

## 1. Tool 接口

```ts
export interface ExecutionContext {
  signal?: AbortSignal;
  cwd?: string;
  env?: Record<string, string>;
}

export interface ToolResult {
  content: string;
  is_error?: boolean;
}

export interface Tool {
  name: string;
  description: string;            // 给人/LLM 读的描述
  inputSchema: JSONSchema;        // OpenAI function calling schema
  requiresPermission: boolean;
  execute(args: any, ctx: ExecutionContext): Promise<ToolResult>;
}
```

## 2. Registry (`src/tools/registry.ts`)

```ts
export class ToolRegistry {
  private map = new Map<string, Tool>();

  register(t: Tool) {
    if (this.map.has(t.name)) throw new Error(`duplicate tool: ${t.name}`);
    this.map.set(t.name, t);
  }

  get(name: string): Tool {
    const t = this.map.get(name);
    if (!t) throw new UnknownToolError(name);
    return t;
  }

  /** 给 Provider 用的"工具清单",映射成 OpenAI tool schema */
  listForProvider(): ToolSchema[];
}
```

## 3. 工具实现规范 (6 个工具)

所有工具共享:**参数手工校验**(MVP 不引 zod),**错误统一抛 `ToolError`**,执行层 try/catch 后转 `ToolResult`。

### 3.1 Read
- name: `"Read"`
- schema: `{type:"object", required:["file_path"], properties:{file_path:{type:"string"}}}`
- requiresPermission: `false`
- 行为:
  1. validate args
  2. `fs.stat(file_path)` → 必须是文件,size ≤ `readMaxBytes`(1MB)
  3. `fs.readFile(file_path, 'utf8')`
  4. return `{content: fileContent}`
- 错误:ENOENT / EISDIR / TOO_LARGE → 抛 `ToolError`

### 3.2 Write
- name: `"Write"`
- schema: `required:[file_path, content]`
- requiresPermission: `true`
- 行为:
  1. parent dir 检查
  2. `fs.writeFile(file_path, content, 'utf8')`(覆盖)
  3. return `{content: "wrote <N> bytes"}`
- 错误:ENOENT(父目录) → `ToolError`

### 3.3 Edit
- name: `"Edit"`
- schema: `required:[file_path, old_string, new_string]`
- requiresPermission: `true`
- 行为:
  1. `fs.readFile(file_path)` → `original`
  2. 在 `original` 中查 `old_string`:
     - 0 处:抛 `ToolError("old_string not found")`
     - >1 处:抛 `ToolError("old_string not unique")`
  3. `replace(old_string, new_string)` → `updated`
  4. `fs.writeFile(file_path, updated)`
  5. return `{content:"ok"}`

### 3.4 Bash
- name: `"Bash"`
- schema: `properties:{command:{type:"string"}, timeout:{type:"number"}}`
- requiresPermission: `true`
- 行为:
  1. 用 `execa` 跑 command
  2. `AbortSignal.timeout(timeout ?? config.bashTimeoutMs)`
  3. 拼接 stdout/stderr,加 `Exit: <code>` 行
  4. return `{content: combined, is_error: exitCode !== 0}`

### 3.5 Glob
- name: `"Glob"`
- schema: `required:[pattern]`
- requiresPermission: `false`
- 行为:用 `fast-glob` 找匹配 pattern 的相对路径列表,按 mtime 排序,只返回前 50 条,join 成 `"path1\npath2\n..."`

### 3.6 Grep
- name: `"Grep"`
- schema: `required:[pattern], properties:{pattern, path:{type:"string"}, include?:{type:"string"}}`
- requiresPermission: `false`
- 行为:用 `ripgrep` 的 npm 包装 `tiny-ripgrep`,或自己用 nodejs 写一个极简实现(只支持字面)。返回 `"path:lineno: text"` 行格式,limit 100 条。

## 4. 参数校验工具

```ts
// src/tools/validate.ts
export function requireString(args: any, name: string): string {
  if (typeof args?.[name] !== 'string' || args[name].length === 0) {
    throw new ValidationError(`missing or invalid "${name}"`);
  }
  return args[name];
}
```

每个工具入口先调用,避免下游混乱。

## 5. 测试策略(已经在 test-cases.md 列出)

每个工具的 5+ 用例,模式一致:
- **错误路径**:不传参数 / 文件不存在 / 没权限
- **正常路径**:小文件正常返回
- **元数据**:name/description/schema/requiresPermission

## 6. 安全边界

- 文件操作都限制在 `cwd` 和 `cwd` 之内(防御性:检查 `path.resolve(file_path)` 必须 `startsWith(cwd)`),除非路径以 `/` 开头显式越界。
- `Bash` 默认不进入 docker 容器(避免 sandbox 复杂度)。

## 7. 不在本模块

- 工具的 orchestration(Agent Loop 做)
- 权限提示语(UI / Permission Gate 做)
