import type { CommandHandler } from '../types.js';

export const exit: CommandHandler = {
  name: 'exit',
  description: 'Quit Somnia (alias: /quit)',
  run(_args, ctx) { ctx.ui.exit(); },
};

export const quit: CommandHandler = {
  name: 'quit',
  description: 'Alias for /exit',
  run(_args, ctx) { ctx.ui.exit(); },
};
