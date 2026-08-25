import * as fs from 'node:fs/promises';
import type { Tool, ToolResult, ExecutionContext } from '../types.js';

export interface ReadToolOptions {
  maxBytes?: number;
}

export class ReadTool implements Tool {
  name = 'Read';
  description = 'Reads the contents of a file. Use for inspecting any text file the user wants to discuss or edit. Outputs the file content (truncated to maxBytes).';
  inputSchema = {
    type: 'object' as const,
    required: ['file_path'],
    properties: { file_path: { type: 'string' as const, description: 'Absolute or relative path to the file to read.' } },
  };
  requiresPermission = false;

  constructor(private readonly opts: ReadToolOptions = {}) {}

  async execute(args: any, ctx: ExecutionContext): Promise<ToolResult> {
    try {
      if (typeof args?.file_path !== 'string' || !args.file_path) {
        return { content: 'ValidationError: missing required parameter "file_path"', is_error: true };
      }
      const filePath = args.file_path;
      const stat = await fs.stat(filePath);
      if (!stat.isFile()) {
        return { content: `not a file: ${filePath}`, is_error: true };
      }
      const max = this.opts.maxBytes ?? 1_048_576;
      if (stat.size > max) {
        return { content: `file too large: ${stat.size} bytes exceeds limit ${max}`, is_error: true };
      }
      const content = await fs.readFile(filePath, { encoding: 'utf8', signal: ctx.signal });
      return { content };
    } catch (err) {
      const e = err as Error;
      return { content: `${e.name}: ${e.message}`, is_error: true };
    }
  }
}
