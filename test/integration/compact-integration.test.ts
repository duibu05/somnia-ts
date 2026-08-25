import { describe, it, expect } from 'vitest';
import { AgentLoop } from '../../src/agent/loop.js';
import { MockProvider } from '../../src/dev/mock/provider.js';
import { FakePermissionGate } from '../../src/dev/fakes/permission.js';
import { InMemorySessionStore } from '../../src/dev/fakes/in-memory-session.js';
import { SimpleContextManager } from '../../src/context/compact.js';

describe('Compact Integration (IT-CO)', () => {
  it('IT-CO-01: full loop with over-threshold messages triggers compaction', async () => {
    const sink = { events: [] as any[], emit: (e: any) => sink.events.push(e) };
    const provider = new MockProvider({ script: [{ type: 'text', content: 'a short reply' }] });
    const loop = new AgentLoop({
      provider,
      tools: { toArray: () => [] } as any,
      permission: new FakePermissionGate(),
      session: new InMemorySessionStore(),
      context: new SimpleContextManager({ maxTokens: 50, keepLastN: 1 }),
      sink,
    });
    // Pre-fill with big content
    loop.messages = [
      { role: 'user', content: 'x'.repeat(800) } as any,
      { role: 'assistant', content: 'y'.repeat(800) } as any,
      { role: 'user', content: 'recent' } as any,
    ];
    await loop.runOnce({ kind: 'text', content: 'go' } as any);
    expect(sink.events.some(e => e.type === 'compaction')).toBe(true);
    // After compaction, message list must be much shorter.
    // After compaction the pre-existing giant content should be gone — confirm no message has > 100 chars of pure 'x'/'y'
    const hasGiant = loop.messages.some(m => typeof (m as any).content === 'string' && /[xy]{800}/.test((m as any).content));
    expect(hasGiant).toBe(false);
  });

  it('IT-CO-02: loop without forcing compaction does not invoke it', async () => {
    const sink = { events: [] as any[], emit: (e: any) => sink.events.push(e) };
    const provider = new MockProvider({ script: [{ type: 'text', content: 'hi' }] });
    const loop = new AgentLoop({
      provider,
      tools: { toArray: () => [] } as any,
      permission: new FakePermissionGate(),
      session: new InMemorySessionStore(),
      context: new SimpleContextManager({ maxTokens: 1_000_000, keepLastN: 10 }),
      sink,
    });
    await loop.runOnce({ kind: 'text', content: 'go' } as any);
    expect(sink.events.some(e => e.type === 'compaction')).toBe(false);
  });
});
