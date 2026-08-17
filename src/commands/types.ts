import type { AgentLoop } from '../agent/loop.js';
import type { SessionStore } from '../session/store.js';
import type { ContextManager } from '../context/compact.js';

export interface CommandUI {
  pushSystemMessage(text: string): void;
  pushUserMessage(text: string): void;
  clear(): void;
  exit(): void;
  loadSession?(id: string): Promise<void>;
}

export interface CommandContext {
  loop: AgentLoop;
  session: SessionStore;
  context: ContextManager;
  ui: CommandUI;
  registry: any;     // self-reference (to support /help listing)
}

export interface CommandHandler {
  name: string;
  description: string;
  run(args: string, ctx: CommandContext): Promise<void> | void;
}
