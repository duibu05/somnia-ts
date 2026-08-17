import type { CommandHandler, CommandHandler as CH } from '../types.js';

export const help: CommandHandler = {
  name: 'help',
  description: 'List all slash commands',
  run(_args, ctx) {
    const all: CH[] = ctx.registry.all();
    const lines = all.map(c => `  /${c.name.padEnd(8)} ${c.description}`);
    ctx.ui.pushSystemMessage(lines.join('\n'));
  },
};
