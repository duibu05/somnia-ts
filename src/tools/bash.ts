import { execa, ExecaError } from 'execa';
import type { Tool, ToolResult, ExecutionContext } from '../types.js';

export interface BashToolOptions {
  defaultTimeoutMs?: number;
}

export class BashTool implements Tool {
  name = 'Bash';
  description = 'Executes a shell command. Returns combined stdout/stderr with exit code. Always requires user permission.';
  inputSchema = {
    type: 'object' as const,
    required: ['command'],
    properties: {
      command: { type: 'string' as const },
      timeout: { type: 'number' as const },
    },
  };
  requiresPermission = true;

  constructor(private readonly opts: BashToolOptions = {}) {}

  async execute(args: any, ctx: ExecutionContext): Promise<ToolResult> {
    try {
      const command = typeof args?.command === 'string' ? args.command : '';
      if (!command) {
        return { content: 'ValidationError: missing required parameter "command"', is_error: true };
      }
      const timeout = typeof args.timeout === 'number' ? args.timeout : (this.opts.defaultTimeoutMs ?? 30_000);

      const sub = execa(command, {
        shell: true,
        timeout,
        reject: false,
        signal: ctx.signal,
      });
      const result = await sub;
      const out = `${result.stdout ?? ''}${result.stderr ? '\n' + result.stderr : ''}`.trim();

      if (result.timedOut) {
        return { content: `timeout: command aborted after ${timeout}ms${out ? '\n' + out : ''}`, is_error: true };
      }

      const exit = result.exitCode;
      const body = (out ? out + '\n' : '') + `Exit: ${exit ?? 'unknown'}`;
      return { content: body, is_error: (exit ?? 0) !== 0 };
    } catch (err) {
      const e = err as ExecaError | Error;
      const msg = (e as Error).message || String(e);
      const lower = msg.toLowerCase();
      if (lower.includes('timed out') || lower.includes('aborted')) {
        return { content: `timeout: command aborted`, is_error: true };
      }
      return { content: msg, is_error: true };
    }
  }
}
