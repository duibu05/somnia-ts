import { describe, it, expect } from 'vitest';
import { SimpleContextManager } from '../../src/context/compact.js';
import { MockProvider } from '../../src/dev/mock/provider.js';

const sys = { role: 'system' as const, content: 'You are helpful.' };

describe('Compact (UT-C)', () => {
  it('UT-C-01: under threshold → returns input unchanged', async () => {
    const cm = new SimpleContextManager({ maxTokens: 8000, keepLastN: 10 });
    const msgs = [sys, { role: 'user' as const, content: 'short' }];
    const p = new MockProvider({ script: [{ type: 'text', content: 'x' }] });   // not even hit
    const out = await cm.compact(msgs, p);
    expect(out).toEqual(msgs);
  });

  it('UT-C-02: triggers compaction with sum-request to provider', async () => {
    const cm = new SimpleContextManager({ maxTokens: 100, keepLastN: 2 });
    const big = 'x'.repeat(800);
    const old = Array.from({ length: 5 }, () => ({ role: 'user' as const, content: big }));
    const recent = [
      { role: 'user' as const, content: 'recent1' },
      { role: 'assistant' as const, content: 'a' },
    ];
    const msgs = [sys, ...old, ...recent];
    let summarizeCalled = false;
    const p = new MockProvider({ script: [{ type: 'text', content: 'compressed' }] });
    const originalChat = p.chat.bind(p);
    (p as any).chat = function (...args: any[]) {
      if ((args[2] as any)?.summarize) summarizeCalled = true;
      return (originalChat as any)(...(args as any[]));
    };
    const out = await cm.compact(msgs, p);
    expect(summarizeCalled).toBe(true);
    expect(out.length).toBeLessThan(msgs.length);
    expect(out[0]).toEqual(sys);
    expect(out.some(m => m.role === 'user' && (m.content ?? '').includes('Summary'))).toBe(true);
  });

  it('UT-C-03: needsCompaction returns true only above threshold', () => {
    const cm = new SimpleContextManager({ maxTokens: 10, keepLastN: 2 });
    expect(cm.needsCompaction([{ role: 'user', content: 'tiny' }])).toBe(false);
    expect(cm.needsCompaction(Array.from({ length: 100 }, () => ({ role: 'user' as const, content: 'x'.repeat(80) })))).toBe(true);
  });

  it('UT-C-04: fallback when provider fails', async () => {
    const cm = new SimpleContextManager({ maxTokens: 50, keepLastN: 2 });
    const msgs = [sys, ...Array.from({ length: 10 }, (_, i) => ({ role: 'user' as const, content: 'msg' + i + ' '.repeat(20) }))];
    const failingProvider = {
      async *chat() { yield { kind: 'error' as const, error: new Error('boom') }; },
    } as any;
    const out = await cm.compact(msgs, failingProvider);
    expect(out.length).toBeLessThan(msgs.length);
  });
});
