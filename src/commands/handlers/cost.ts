import type { CommandHandler } from '../types.js';

export const cost: CommandHandler = {
  name: 'cost',
  description: 'Show estimated token usage for current session',
  run(_args, ctx) {
    const loop: any = ctx.loop;
    const msgs = loop?.messages ?? [];
    const tokens = ctx.context.estimate(msgs);
    const sysTok = ctx.context.estimate(msgs.filter((m: any) => m.role === 'system'));
    ctx.ui.pushSystemMessage(`≈ ${tokens} tokens  (system: ${sysTok})  in ${msgs.length} messages`);
  },
};
