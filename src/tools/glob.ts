import fg from 'fast-glob';
import type { Tool, ToolResult, ExecutionContext } from '../types.js';

const LIMIT = 50;

export class GlobTool implements Tool {
  name = 'Glob';
  description = 'Lists files matching a glob pattern. Safe (read-only).';
  inputSchema = {
    type: 'object' as const,
    required: ['pattern'],
    properties: {
      pattern: { type: 'string' as const },
      cwd: { type: 'string' as const },
    },
  };
  requiresPermission = false;

  async execute(args: any, _ctx: ExecutionContext): Promise<ToolResult> {
    try {
      const pattern = typeof args?.pattern === 'string' && args.pattern ? args.pattern : '**/*';
      const cwd = typeof args?.cwd === 'string' && args.cwd ? args.cwd : process.cwd();
      const matches = await fg(pattern, { cwd, dot: false, onlyFiles: true, deep: 5 });
      const clipped = matches.slice(0, LIMIT);
      const banner = matches.length > clipped.length ? `\n(showing first ${LIMIT} of ${matches.length})` : '';
      return { content: clipped.join('\n') + banner };
    } catch (err) {
      return { content: (err as Error).message, is_error: true };
    }
  }
}
