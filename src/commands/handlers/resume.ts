import type { CommandHandler } from '../types.js';

export const resume: CommandHandler = {
  name: 'resume',
  description: 'List or switch sessions. Usage: /resume [session-id]',
  async run(args, ctx) {
    if (!args) {
      const list = await ctx.session.list();
      if (list.length === 0) {
        ctx.ui.pushSystemMessage('(no sessions yet)');
        return;
      }
      const lines = list.slice(0, 10).map(s => `  ${s.id}  ${s.updatedAt}`);
      ctx.ui.pushSystemMessage(lines.join('\n'));
      return;
    }
    if (typeof ctx.ui.loadSession === 'function') {
      await ctx.ui.loadSession(args);
      ctx.ui.pushSystemMessage(`resumed ${args}`);
    } else {
      ctx.ui.pushSystemMessage('resume not supported in this environment');
    }
  },
};
