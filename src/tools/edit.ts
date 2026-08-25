import * as fs from 'node:fs/promises';
import type { Tool, ToolResult, ExecutionContext } from '../types.js';
import { requireString } from './validate.js';

export class EditTool implements Tool {
  name = 'Edit';
  description = 'Replaces a unique substring in a file. The old_string must appear exactly once. Always requires user permission.';
  inputSchema = {
    type: 'object' as const,
    required: ['file_path', 'old_string', 'new_string'],
    properties: {
      file_path: { type: 'string' as const },
      old_string: { type: 'string' as const },
      new_string: { type: 'string' as const },
    },
  };
  requiresPermission = true;

  async execute(args: any, ctx: ExecutionContext): Promise<ToolResult> {
    try {
      const filePath = requireString(args, 'file_path');
      const oldString = requireString(args, 'old_string');
      if (typeof args?.new_string !== 'string') {
        return { content: 'ValidationError: missing or invalid required parameter "new_string"', is_error: true };
      }
      const newString = args.new_string;
      const original = await fs.readFile(filePath, { encoding: 'utf8', signal: ctx.signal });
      const occurrences = original.split(oldString).length - 1;
      if (occurrences === 0) {
        return { content: `old_string not found in ${filePath}`, is_error: true };
      }
      if (occurrences > 1) {
        return { content: `old_string is not unique (appears ${occurrences} times)`, is_error: true };
      }
      const updated = original.replace(oldString, newString);
      await fs.writeFile(filePath, updated, { encoding: 'utf8', signal: ctx.signal });
      return { content: `replaced 1 occurrence in ${filePath}` };
    } catch (err) {
      const e = err as Error;
      return { content: `${e.name}: ${e.message}`, is_error: true };
    }
  }
}
