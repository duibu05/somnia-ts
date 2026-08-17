import type { CommandHandler } from '../types.js';

export const compact: CommandHandler = {
  name: 'compact',
  description: 'Trigger context compaction now',
  async run(_args, ctx) {
    const loop: any = ctx.loop;
    if (typeof loop?.compactNow !== 'function') {
      ctx.ui.pushSystemMessage('loop does not support compact');
      return;
    }
    const { before, after } = await loop.compactNow();
    ctx.ui.pushSystemMessage(`compacted: ${before} → ${after} tokens`);
  },
};
