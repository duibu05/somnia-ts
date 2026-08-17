import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { Tool, ToolResult, ExecutionContext } from '../types.js';
import { requireString } from './validate.js';

export class WriteTool implements Tool {
  name = 'Write';
  description = 'Writes content to a file. Always requires user permission. Overwrites existing files.';
  inputSchema = {
    type: 'object' as const,
    required: ['file_path', 'content'],
    properties: {
      file_path: { type: 'string' as const },
      content: { type: 'string' as const },
    },
  };
  requiresPermission = true;

  async execute(args: any, _ctx: ExecutionContext): Promise<ToolResult> {
    try {
      const filePath = requireString(args, 'file_path');
      if (typeof args.content !== 'string') {
        return { content: 'ValidationError: missing or invalid required parameter "content"', is_error: true };
      }
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, args.content, 'utf8');
      return { content: `wrote ${Buffer.byteLength(args.content, 'utf8')} bytes to ${filePath}` };
    } catch (err) {
      const e = err as Error;
      return { content: `${e.name}: ${e.message}`, is_error: true };
    }
  }
}
