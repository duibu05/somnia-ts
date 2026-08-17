# Somnia CLI

> A minimal Agent CLI built to learn **Claude Code's underlying design philosophy**.

Somnia is a learning-focused clone of Anthropic's [Claude Code](https://docs.claude.com/claude-code). It implements the core **agent loop** — `user input → LLM thinks → tool calls → execute → loop` — with a strict focus on *one thing done right*: the orchestration of Provider ⇄ Tools ⇄ Permission Gate ⇄ Session.

The actual LLM is replaced by a **Mock Provider** so the project has zero external dependencies and 100% deterministic test runs.

## Features

- 💬 Interactive terminal UI (Ink + React)
- 🔧 6 built-in tools: **Read**, **Write**, **Edit**, **Bash**, **Glob**, **Grep**
- 🔐 Permission system: destructive tools ask for `y/n`
- 🗜️ Context compaction when conversation exceeds token budget
- 💾 Session persistence to `~/.somnia/sessions/<id>.json`
- 🎛️ Slash commands: `/help`, `/clear`, `/tools`, `/compact`, `/resume`, `/cost`, `/exit`
- 🧪 96 tests passing (unit + integration + e2e)
- 🚫 No external LLM required — Mock provider gives scripted responses

## Quickstart

```bash
npm install
npm run build
node dist/index.js --help
```

## Try it

### Headless (scripted, no Ink UI)
```bash
# Default mock scenario
echo "hello
/exit" | node dist/index.js --headless

# A Read-tool scenario
echo "go
/exit" | node dist/index.js --headless --mock-scenario=read

# Permission flow: AI tries to Write, you press n
echo "go
n
/exit" | node dist/index.js --headless --mock-scenario=write-deny
```

### Interactive (with Ink UI)
```bash
node dist/index.js
# or pick a scenario
node dist/index.js --mock-scenario=read-then-text
```

### Tests

```bash
npm test            # all
npm test -- test/unit/   # unit only
npm test -- test/integration/  # integration
npm test -- test/e2e/        # spawn child process
```

## Architecture

```
User ──► UI (Ink) ──► AgentLoop ──► Provider (Mock)
                       │     │     │
                       ▼     ▼     ▼
                    Tools  Perm.  Session
                   (Read…)(Gate)  (Store)
```

The single source of truth is a `Message[]` array:
- UI renders it.
- Loop mutates it (append user → ask provider → append tool results).
- Provider consumes it.
- Session stores it.

### Module map

| Path | Responsibility |
|---|---|
| `src/types.ts` | Core types (Message, Tool, Provider, …) |
| `src/agent/loop.ts` | **The heart**: orchestrates the loop |
| `src/providers/mock.ts` | Deterministic script-driven LLM |
| `src/tools/{read,write,edit,bash,glob,grep}.ts` | The 6 built-in tools |
| `src/permission/{gate,fake}.ts` | Permission system |
| `src/context/{tokens,compact}.ts` | Token estimation & compression |
| `src/session/store.ts` | JSON-on-disk persistence |
| `src/commands/parse.ts` | `/command` parsing |
| `src/commands/handlers/*` | Built-in slash commands |
| `src/ui/App.tsx` | Ink React UI |
| `src/ui/console-sink.ts` | Non-Ink event sink for headless/CI |
| `src/index.tsx` | CLI entry + argv + headless mode |

## Design Philosophy

> Why is the agent loop a single function? Why is permission a separate module? Why are tools registered by name?

The answers are in [`docs/`](docs/):

1. **[PRD](docs/01-PRD.md)** — what we built and why (and what we *didn't*)
2. **[Test cases](docs/02-test-cases.md)** — what correctness means
3. **[Design overview](docs/03-design-overview.md)** — how subsystems fit together
4. **[Detailed design](docs/04-design-detail/)** — per-module design docs
5. **[Tasks](docs/05-tasks.md)** — the implementation plan

## Mock Scenarios

| Name | What it does |
|---|---|
| `default` | Greet |
| `read` | Call `Read` on `/etc/hostname` then reply |
| `write-deny` | Call `Write` (triggers permission prompt), then reply |
| `multi-tool` | Two Bash calls in series |
| `read-then-text` | Read followed by text |

## Environment Variables

| Var | Default | Effect |
|---|---|---|
| `SOMNIA_SESSION_DIR` | `~/.somnia/sessions` | Where sessions persist |
| `SOMNIA_MAX_TOKENS` | `8000` | Compaction threshold |
| `SOMNIA_AUTO_ALLOW` | `Read,Glob,Grep` | Tools not requiring y/n |

## License

MIT
