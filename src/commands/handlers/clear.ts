import type { CommandHandler } from '../types.js';

export const clear: CommandHandler = {
  name: 'clear',
  description: 'Clear current session (memory + disk)',
  async run(_args, ctx) {
    await ctx.session.delete(ctx.session.currentId());
    ctx.loop.clearMessages();
    ctx.ui.clear();
    ctx.ui.pushSystemMessage('session cleared.');
  },
};
