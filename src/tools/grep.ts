import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Tool, ToolResult, ExecutionContext } from '../types.js';

const MAX_RESULTS = 100;

export class GrepTool implements Tool {
  name = 'Grep';
  description = 'Searches files for a literal string pattern. Returns matching lines. Safe.';
  inputSchema = {
    type: 'object' as const,
    required: ['pattern'],
    properties: {
      pattern: { type: 'string' as const },
      cwd: { type: 'string' as const },
      include: { type: 'string' as const },
    },
  };
  requiresPermission = false;

  async execute(args: any, ctx: ExecutionContext): Promise<ToolResult> {
    try {
      const pattern = typeof args?.pattern === 'string' && args.pattern ? args.pattern : '';
      if (!pattern) return { content: 'ValidationError: missing required parameter "pattern"', is_error: true };
      const cwd = typeof args?.cwd === 'string' && args.cwd ? args.cwd : (ctx.cwd ?? process.cwd());
      const include = typeof args?.include === 'string' && args.include ? args.include : null;

      const files = await this.walk(cwd, include);
      const out: string[] = [];
      for (const f of files) {
        if (ctx.signal?.aborted) return { content: 'AbortError: operation aborted', is_error: true };
        let text: string;
        try { text = await fs.readFile(f, { encoding: 'utf8', signal: ctx.signal }); } catch (err) {
          if (ctx.signal?.aborted) return { content: 'AbortError: operation aborted', is_error: true };
          continue;
        }
        const lines = text.split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (lines[i]!.includes(pattern)) {
            out.push(`${f}:${i + 1}:${lines[i]}`);
            if (out.length >= MAX_RESULTS) break;
          }
        }
        if (out.length >= MAX_RESULTS) break;
      }
      if (out.length === 0) return { content: 'no matches' };
      return { content: out.join('\n') };
    } catch (err) {
      return { content: (err as Error).message, is_error: true };
    }
  }

  private async walk(root: string, include: string | null): Promise<string[]> {
    const out: string[] = [];
    const skip = new Set(['node_modules', '.git', 'dist', '.somnia']);
    async function recurse(dir: string) {
      let entries;
      try { entries = await fs.readdir(dir, { withFileTypes: true }); }
      catch { return; }
      for (const e of entries) {
        if (e.isDirectory()) {
          if (skip.has(e.name)) continue;
          await recurse(path.join(dir, e.name));
        } else if (e.isFile()) {
          if (!include || e.name.endsWith(include) || e.name.match(include)) {
            out.push(path.join(dir, e.name));
          } else if (!include) {
            out.push(path.join(dir, e.name));
          }
        }
      }
    }
    await recurse(root);
    return out;
  }
}
