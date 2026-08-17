import type { CommandHandler } from './types.js';

export class CommandRegistry {
  private map = new Map<string, CommandHandler>();

  register(c: CommandHandler): void {
    if (this.map.has(c.name)) throw new Error(`duplicate command: ${c.name}`);
    this.map.set(c.name, c);
  }

  get(name: string): CommandHandler | undefined { return this.map.get(name); }

  has(name: string): boolean { return this.map.has(name); }

  names(): string[] { return [...this.map.keys()]; }

  all(): CommandHandler[] { return [...this.map.values()]; }
}
