import { parseArgs } from 'node:util';

export interface ParsedArgs {
  help: boolean;
  version: boolean;
  resume?: string;
  mockScenario?: string;
  headless: boolean;
}

export function parseCli(argv: string[]): ParsedArgs {
  const { values } = parseArgs({
    args: argv,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      resume: { type: 'string' },
      'mock-scenario': { type: 'string' },
      headless: { type: 'boolean', default: false },
    },
    allowPositionals: false,
    strict: false,
  });
  return {
    help: !!values.help,
    version: !!values.version,
    resume: typeof values.resume === "string" ? values.resume : undefined,
    mockScenario: typeof values["mock-scenario"] === "string" ? values["mock-scenario"] : undefined,
    headless: !!values.headless,
  };
}

export function printHelp(): string {
  return `Somnia CLI - learn-from-Claude-Code MVP

Usage:
  somnia [options]

Options:
  -h, --help                show this help
  -v, --version             show version
  --resume <id>             resume a past session
  --mock-scenario <name>    pick a mock provider script (default: default, read, write-deny, compact)
  --headless                run without Ink UI (use for tests/CI)

In-app slash commands:
  /help                     list slash commands
  /clear                    reset session
  /exit                     quit (alias: /quit)
  /tools                    list available tools
  /compact                  trigger context compression
  /resume [id]              list or switch sessions
  /cost                     show estimated token usage
`;
}
