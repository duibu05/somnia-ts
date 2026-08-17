# 详细设计:Commands (S9)

## 1. 接口

```ts
// src/commands/types.ts
export interface ParsedInput {
  kind: 'text' | 'cmd';
  content?: string;
  name?: string;       // if cmd
  args?: string;       // if cmd
}

export interface CommandContext {
  loop: AgentLoop;
  session: SessionStore;
  ui: CommandUI;       // callbacks to push a system message
}

export interface CommandHandler {
  name: string;
  description: string;
  run(args: string, ctx: CommandContext): Promise<void>;
}

// src/commands/parse.ts
export function parseInput(raw: string): ParsedInput {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return { kind: 'text', content: raw };
  const firstSpace = trimmed.indexOf(' ');
  const name = (firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace)).slice(1);
  const args = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1).trim();
  return { kind: 'cmd', name, args };
}
```

## 2. 注册表

```ts
// src/commands/registry.ts
export class CommandRegistry {
  private map = new Map<string, CommandHandler>();
  register(c: CommandHandler) { /* ... */ }
  has(name: string) { return this.map.has(name); }
  get(name: string) { return this.map.get(name)!; }
  names() { return [...this.map.keys()]; }
}
```

## 3. MVP 命令清单

| name | 实现 |
|---|---|
| `help` | 遍历 registry.names() 输出 `name — description` |
| `clear` | 删除当前 session 文件 + ui.clear() |
| `exit`, `quit` | ui.exit() |
| `tools` | 遍历 tool registry 输出 `name — requiresPermission` |
| `compact` | loop.compactNow()(显式压缩) |
| `resume` | args 是 session id,切换 + load |
| `cost` | `context.estimate(msgs)` + 输出 |

## 4. AgentLoop 与 Command 的协作

`runOnce(parseInput(raw), signal)`:
- 若返回 `kind:'cmd'` → 调用 `commandRegistry.get(name).run(args, ctx)`,不入消息流
- 若 `kind:'text'` → 走正常 Loop

> 设计取舍:命令消息**不**进 messages 历史——它们是"meta action",不是"对话内容"。但 `/help` 等的输出**应该显示**给用户。这通过 `CommandUI.pushSystemMessage(text)` 实现——UI 把它当作"系统气泡"插入渲染流。

## 5. CommandContext 中的回调

```ts
interface CommandUI {
  pushSystemMessage(text: string): void;
  clear(): void;
  exit(): void;
}
```

UI 实现这些方法。

## 6. Slash 命令解析的边角案例

- `/  hello` → name=`""`,args=`hello`(视为无效,提示)
- `//comment` → name=`"/comment"`(让我们的 parser 不会死循环)
- `/helpme` → name=`"helpme"`,不是 `help`(精确匹配)
- ` /help`(前导空格)→trim 后正常处理

## 7. 测试

- `parseInput` UT-P-01~06
- 命令 handler 单元测试:execute 模拟 CommandContext 检查分支
