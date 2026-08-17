import { ToolRegistry } from './registry.js';
import { ReadTool, type ReadToolOptions } from './read.js';
import { WriteTool } from './write.js';
import { EditTool } from './edit.js';
import { BashTool, type BashToolOptions } from './bash.js';
import { GlobTool } from './glob.js';
import { GrepTool } from './grep.js';

export { ToolRegistry } from './registry.js';
export type { ReadToolOptions, BashToolOptions };

export interface DefaultRegistryOptions {
  read?: ReadToolOptions;
  bash?: BashToolOptions;
}

export function defaultToolRegistry(opts: DefaultRegistryOptions = {}): ToolRegistry {
  const reg = new ToolRegistry();
  reg.register(new ReadTool(opts.read));
  reg.register(new WriteTool());
  reg.register(new EditTool());
  reg.register(new BashTool(opts.bash));
  reg.register(new GlobTool());
  reg.register(new GrepTool());
  return reg;
}
