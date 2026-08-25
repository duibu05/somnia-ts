# Somnia CLI

> A minimal Agent CLI built to learn **Claude Code's underlying design philosophy**.

Somnia is a learning-focused clone of Anthropic's [Claude Code](https://docs.claude.com/claude-code). It implements the core **agent loop** — `user input → LLM thinks → tool calls → execute → loop` — with a strict focus on *one thing done right*: the orchestration of Provider ⇄ Tools ⇄ Permission Gate ⇄ Session.

The production CLI connects to an OpenAI-compatible streaming API. A separate Mock Provider is kept strictly for development and automated tests.

## Features

- 💬 Interactive terminal UI (Ink + React)
- 🔧 6 built-in tools: **Read**, **Write**, **Edit**, **Bash**, **Glob**, **Grep**
- 🔐 Permission system: destructive tools ask for `y/n`
- 🗜️ Context compaction when conversation exceeds token budget
- 💾 Session persistence to `~/.somnia/sessions/<id>.json`
- 🎛️ Slash commands: `/help`, `/clear`, `/tools`, `/compact`, `/resume`, `/cost`, `/exit`
- 🧪 Deterministic Mock Provider isolated to development and tests

## Quickstart

```bash
npm install
npm run build
cp somnia.config.example.json somnia.config.json
# Set a real key in the config or SOMNIA_LLM_API_KEY, then:
node dist/index.js
```

## Try it

### Development Mock CLI (scripted, no real API)
```bash
# Default mock scenario
echo "hello
/exit" | node dist/dev/mock.js --headless

# A Read-tool scenario
echo "go
/exit" | node dist/dev/mock.js --headless --mock-scenario=read

# Permission flow: AI tries to Write, you press n
echo "go
n
/exit" | node dist/dev/mock.js --headless --mock-scenario=write-deny
```

### Interactive (with Ink UI)
```bash
node dist/index.js
# Development-only Mock UI
npm run dev:mock -- --mock-scenario=read-then-text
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
User ──► UI (Ink) ──► AgentLoop ──► Provider (OpenAI-compatible)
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
| `src/providers/openai.ts` | Production OpenAI-compatible streaming provider |
| `src/dev/mock/` | Development/test-only scripted provider |
| `src/tools/{read,write,edit,bash,glob,grep}.ts` | The 6 built-in tools |
| `src/permission/gate.ts` | Production terminal permission system |
| `src/dev/fakes/` | Development/test-only permission and session fakes |
| `src/context/{tokens,compact}.ts` | Token estimation & compression |
| `src/session/store.ts` | JSON-on-disk persistence |
| `src/commands/parse.ts` | `/command` parsing |
| `src/commands/handlers/*` | Built-in slash commands |
| `src/ui/App.tsx` | Ink React UI |
| `src/ui/console-sink.ts` | Non-Ink event sink for headless/CI |
| `src/index.tsx` | Production CLI entry |
| `src/dev/mock.tsx` | Development/test-only Mock CLI entry |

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
| `SOMNIA_CONFIG` | `./somnia.config.json` | Alternate config-file path |
| `SOMNIA_LLM_API_KEY` | — | Overrides `llm.apiKey` without storing it in the config file |

## Real LLM configuration

Copy [`somnia.config.example.json`](somnia.config.example.json) to `somnia.config.json`, then set the endpoint, key, and model. The endpoint must implement the OpenAI Chat Completions streaming protocol.

```json
{
  "providerKind": "openai",
  "llm": {
    "apiUrl": "https://api.openai.com/v1/chat/completions",
    "apiKey": "replace-with-your-key",
    "model": "gpt-4.1-mini"
  }
}
```

`somnia.config.json` is gitignored. Prefer `SOMNIA_LLM_API_KEY` for the secret. The production CLI has no Mock fallback; missing real-LLM configuration is a startup error. Mock scenarios are available only through `npm run dev:mock` and are what automated tests use.

## License

MIT
