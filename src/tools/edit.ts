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

  async execute(args: any, _ctx: ExecutionContext): Promise<ToolResult> {
    try {
      const filePath = requireString(args, 'file_path');
      const oldString = requireString(args, 'old_string');
      const newString = typeof args.new_string === 'string' ? args.new_string : '';
      const original = await fs.readFile(filePath, 'utf8');
      const occurrences = original.split(oldString).length - 1;
      if (occurrences === 0) {
        return { content: `old_string not found in ${filePath}`, is_error: true };
      }
      if (occurrences > 1) {
        return { content: `old_string is not unique (appears ${occurrences} times)`, is_error: true };
      }
      const updated = original.replace(oldString, newString);
      await fs.writeFile(filePath, updated, 'utf8');
      return { content: `replaced 1 occurrence in ${filePath}` };
    } catch (err) {
      const e = err as Error;
      return { content: `${e.name}: ${e.message}`, is_error: true };
    }
  }
}
