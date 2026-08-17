import * as readline from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import type { Decision, PermissionGate } from '../types.js';

export interface StdioGateOptions {
  /** Custom stdin; defaults to process.stdin. Useful for tests. */
  stdin?: Readable;
  /** Where to render the prompt. Defaults to process.stderr (avoids Ink overlap). */
  stdout?: Writable | false;
  /** Tool names that auto-allow without prompting. */
  autoAllow?: string[];
}

/**
 * Default permission gate: writes a y/n prompt to stderr (so it doesn't
 * fight Ink's TTY rendering), reads one line, decides allow/deny.
 */
export class StdioPermissionGate implements PermissionGate {
  private readonly stdin: Readable;
  private readonly out: Writable | false;
  private readonly autoAllow: Set<string>;

  constructor(opts: StdioGateOptions = {}) {
    this.stdin = opts.stdin ?? process.stdin;
    this.out = opts.stdout === false ? false : (opts.stdout ?? process.stderr);
    this.autoAllow = new Set(opts.autoAllow ?? ['Read', 'Glob', 'Grep']);
  }

  async ask(toolName: string, args: any): Promise<Decision> {
    if (this.autoAllow.has(toolName)) {
      return { kind: 'allow' };
    }
    const preview = this.preview(toolName, args);
    if (this.out) {
      (this.out as Writable).write(`\n  Allow ${toolName}${preview} ? (y/n): `);
    }

    const line = await this.readLine(this.stdin);
    const v = line.trim().toLowerCase();
    if (v === 'y' || v === 'yes') return { kind: 'allow' };
    return { kind: 'deny', reason: 'user denied' };
  }

  private preview(toolName: string, args: any): string {
    if (args && typeof args.file_path === 'string') return ` ${args.file_path}`;
    if (args && typeof args.command === 'string') return ` '${args.command.length > 30 ? args.command.slice(0, 27) + '...' : args.command}'`;
    if (args && typeof args.pattern === 'string') return ` '${args.pattern}'`;
    return '';
  }

  private readLine(stream: Readable): Promise<string> {
    return new Promise((resolve) => {
      // If the stream is already closed/ended, resolve immediately with empty.
      if ((stream as any).destroyed || (stream as any).readableEnded) {
        resolve('');
        return;
      }
      const rl = readline.createInterface({ input: stream, terminal: false });
      let gotLine = false;
      rl.once('line', (line) => {
        gotLine = true;
        rl.close();
        resolve(line);
      });
      rl.once('close', () => {
        if (!gotLine) resolve('');
      });
    });
  }
}
