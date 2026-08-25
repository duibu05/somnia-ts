import { parseArgs } from 'node:util';

export interface ParsedArgs {
  help: boolean;
  version: boolean;
}

export function parseCli(argv: string[]): ParsedArgs {
  const { values } = parseArgs({
    args: argv,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
    allowPositionals: false,
    strict: false,
  });
  return {
    help: !!values.help,
    version: !!values.version,
  };
}

export function printHelp(): string {
  return `Somnia CLI - learn-from-Claude-Code MVP

Usage:
  somnia [options]

Options:
  -h, --help                show this help
  -v, --version             show version

`;
}
