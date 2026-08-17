# 详细设计:CLI Entry & Config (S1)

## 1. 入口文件 `src/index.tsx`

```ts
#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { loadConfig } from './config.js';
import { AgentLoop } from './agent/loop.js';
import { MockProvider } from './providers/mock.js';
// ...

const { values: argv } = parseArgs({
  options: {
    help: { type: 'boolean', short: 'h' },
    version: { type: 'boolean', short: 'v' },
    resume: { type: 'string' },
    'mock-scenario': { type: 'string' },
    headless: { type: 'boolean', default: false },
  },
  allowPositionals: false,
});

if (argv.help) { printHelp(); process.exit(0); }
if (argv.version) { console.log('0.1.0'); process.exit(0); }

const cfg = loadConfig();                       // env + defaults
const provider = new MockProvider(loadScenario(argv['mock-scenario'] ?? 'default'));
const tools = defaultToolRegistry();
const session = new FsSessionStore({ dir: cfg.sessionDir, id: argv.resume });
const permission = new StdioPermissionGate({ autoAllow: cfg.autoAllowTools });
const context = new SimpleContextManager(cfg);
const sink = /* either Ink dispatch OR console sink */;

const loop = new AgentLoop({ provider, tools, permission, session, context, sink, config: cfg });

if (argv.headless) {
  // stdin 一行一行读,exit on /exit
  for await (const line of stdinLines()) {
    if (line.trim() === '/exit') break;
    await loop.runOnce(parseInput(line));
  }
  process.exit(0);
} else {
  // Ink app
  render(<App loop={loop} session={session} ... />);
}
```

## 2. Config (`src/config.ts`)

```ts
export interface Config {
  maxTokens: number;
  keepLastN: number;
  maxIterations: number;
  bashTimeoutMs: number;
  readMaxBytes: number;
  sessionDir: string;
  autoAllowTools: string[];
  providerKind: 'mock';
}

export const defaults: Config = {
  maxTokens: 8000,
  keepLastN: 10,
  maxIterations: 25,
  bashTimeoutMs: 30_000,
  readMaxBytes: 1_048_576,
  sessionDir: path.join(os.homedir(), '.somnia', 'sessions'),
  autoAllowTools: ['Read', 'Glob', 'Grep'],
  providerKind: 'mock',
};

export function loadConfig(): Config {
  // env 覆盖: SOMNIA_MAX_TOKENS=20000 等
  // 测试时直接传 Partial<Config>
  return {
    ...defaults,
    maxTokens: num('SOMNIA_MAX_TOKENS', defaults.maxTokens),
    sessionDir: process.env.SOMNIA_SESSION_DIR ?? defaults.sessionDir,
  };
}
```

## 3. Help & Version 文本

```ts
function printHelp() {
  console.log(`Somnia CLI - learn-from-Claude-Code MVP

Usage:
  somnia [options]

Options:
  -h, --help                show this help
  -v, --version             show version
  --resume <id>             resume a past session
  --mock-scenario <name>    pick a mock provider script
  --headless                run without Ink UI

Inside the app:
  /help                     list slash commands
  /clear                    reset session
  /exit                     quit
  /tools                    list tools
  /compact                  trigger context compression
  /resume [id]              list or switch sessions
  /cost                     show estimated token usage
`);
}
```

## 4. 默认 mock scenario(`mock-scenario=default`)

```json
{
  "script": [
    { "type": "text", "content": "Hi! I'm a mock AI.\nTry `Read` of `/etc/hostname` or write a file." }
  ]
}
```

## 5. 退出码

| code | 含义 |
|---|---|
| 0 | 正常 / 用户 /exit |
| 1 | 未知命令 |
| 2 | 配置错误 |
| 130 | SIGINT / Ctrl-C |

## 6. 不在本模块

- 命令系统(已经在 S9 拆)
- UI(S2)
