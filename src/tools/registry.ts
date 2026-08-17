import type { Tool, ToolSchema } from '../types.js';
import { UnknownToolError } from '../types.js';

/**
 * ToolRegistry — central catalog of available tools.
 * Provides lookup-by-name and projection to LLM-shaped schemas.
 */
export class ToolRegistry {
  private map = new Map<string, Tool>();

  register(tool: Tool): void {
    if (this.map.has(tool.name)) {
      throw new Error(`duplicate tool registration: ${tool.name}`);
    }
    this.map.set(tool.name, tool);
  }

  get(name: string): Tool {
    const t = this.map.get(name);
    if (!t) throw new UnknownToolError(name);
    return t;
  }

  has(name: string): boolean { return this.map.has(name); }

  names(): string[] { return [...this.map.keys()]; }

  toArray(): Tool[] { return [...this.map.values()]; }

  /** Schema suitable for LLM providers */
  listForProvider(): ToolSchema[] {
    return this.toArray().map(t => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.inputSchema,
      },
    }));
  }
}
