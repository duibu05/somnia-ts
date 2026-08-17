import type { CommandHandler } from '../types.js';

export const tools: CommandHandler = {
  name: 'tools',
  description: 'List registered tools and whether they need permission',
  run(_args, ctx) {
    // loop.tools is available via the AgentLoop; we access through duck-typing
    const loop: any = ctx.loop;
    const list: any[] = loop?.tools?.toArray?.() ?? [];
    const lines = list.map(t => `  ${t.name.padEnd(8)} ${t.requiresPermission ? '⚠ destructive' : '✓ safe'} — ${t.description.slice(0, 60)}`);
    ctx.ui.pushSystemMessage(lines.length ? lines.join('\n') : '(no tools)');
  },
};
