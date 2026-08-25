import { ToolRegistry } from './registry.js';
import { ReadTool, type ReadToolOptions } from './read.js';
import { BashTool, type BashToolOptions } from './bash.js';

export { ToolRegistry } from './registry.js';
export type { ReadToolOptions, BashToolOptions };

export interface DefaultRegistryOptions {
  read?: ReadToolOptions;
  bash?: BashToolOptions;
}

export function defaultToolRegistry(opts: DefaultRegistryOptions = {}): ToolRegistry {
  const reg = new ToolRegistry();
  reg.register(new ReadTool(opts.read));
  reg.register(new BashTool(opts.bash));
  return reg;
}
