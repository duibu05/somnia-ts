# 详细设计:Permission Gate (S6)

## 1. 接口

```ts
// src/permission/gate.ts
export type Decision = { kind: 'allow' } | { kind: 'deny'; reason?: string };

export interface PermissionGate {
  ask(toolName: string, args: any): Promise<Decision>;
}
```

**为什么** 单方法而不暴露 `gate.isAllowed(toolName)`?
- 因为权限判断是"现场评估"——可能带上下文(比如 args 中文件路径、命令内容)。一次调用返回决定,简单明确。

## 2. 默认实现 — `StdioPermissionGate`

```ts
export class StdioPermissionGate implements PermissionGate {
  constructor(private opts: { autoAllow?: string[] } = {}) {}

  async ask(toolName: string, args: any): Promise<Decision> {
    // safe 工具短路
    if (this.opts.autoAllow?.includes(toolName)) {
      return { kind: 'allow' };
    }

    // 渲染提示到 stderr(避免干扰 Ink 主屏)
    process.stderr.write(`\nAllow ${toolName}? ` + this.preview(args) + ' (y/n): ');

    const line = await this.readLine();
    const v = line.trim().toLowerCase();
    if (v === 'y' || v === 'yes') return { kind: 'allow' };
    return { kind: 'deny', reason: 'user denied' };
  }

  private readLine(): Promise<string> {
    return new Promise((resolve, reject) => {
      const rl = readline.createInterface({ input: process.stdin });
      rl.once('line', (line) => { rl.close(); resolve(line); });
      rl.once('close', () => resolve(''));    // EOF → 默认 deny
    });
  }

  private preview(args: any): string {
    // Edit/Write 显示文件路径,Bash 显示命令
    if (args.file_path) return args.file_path;
    if (args.command) return JSON.stringify(args.command);
    return '';
  }
}
```

## 3. Fake / Auto Gate(测试用)

```ts
export class FakePermissionGate implements PermissionGate {
  constructor(private plan: Decision[] = []) {}
  // .next(d) 推进。空时永远 deny。
  // .ask() 返回 plan[0] or deny
}
```

测试中:
```ts
const gate = new FakePermissionGate();
gate.plan = [{kind:'allow'}, {kind:'deny'}];
```

## 4. 集成点

`AgentLoop` 调用点(伪代码,见 agent-loop 文档):

```ts
if (tool.requiresPermission) {
  sink.emit({type:'permission_request', tool, args});
  const decision = await permission.ask(tool, args);
  if (decision.kind === 'deny') {
    result = { content: `denied by user${decision.reason?`: ${decision.reason}`:''}`, is_error: true };
  } else {
    result = await tool.execute(args, ctx);
  }
} else {
  result = await tool.execute(args, ctx);
}
```

## 5. 关于 "remembers decision"

PRD 明确 MVP 默认每次都问。未来版本可加:
- 用户输入 `a` = allow-this-session
- 加缓存层:session id × tool name

MCP/Claude Code 真实版本支持四种 prompt:`y / n / always / never`。我们 MVP 只支持 `y/n`,**这是有意识的简化**。

## 6. 安全:deny 时不重试

deny 决定的本质是"用户反对"——**loop 不应该再次询问同样的事**。当前实现:`deny` 一次性,直接写 `tool_result(is_error:true, content:'denied')`,loop 进下一轮时 LLM 看到结果自己调整。

## 7. 测试策略

- `FakePermissionGate` 用 vitest mock timer / 确定性序列,确保单元层快速。
- `StdioPermissionGate` 在 e2e 层用真 stdin 验证——`stdin.write('y\n')`。

## 8. 未来:模式识别

真实实现可以根据 `command` 内容识别"已知安全模式"(比如 `ls` → auto allow)。MVP 简化不做。
