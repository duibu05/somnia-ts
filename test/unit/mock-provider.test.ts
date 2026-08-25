import { describe, it, expect } from 'vitest';
import { MockProvider } from '../../src/dev/mock/provider.js';
import type { Message } from '../../src/types.js';

async function collect<T>(iter: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const x of iter) out.push(x);
  return out;
}

describe('MockProvider (UT-M)', () => {
  it('UT-M-01: empty script rejected at construction', () => {
    expect(() => new MockProvider({ script: [] })).toThrow(/empty script/);
  });

  it('UT-M-01b: script exhausted yields an error event', async () => {
    const p = new MockProvider({ script: [{ type: 'text', content: 'x' }] });
    await collect(p.chat([], []));
    const second = collect(p.chat([], []));
    const events = await second;
    expect(events.some(e => e.kind === 'error')).toBe(true);
  });

  it('UT-M-02: scripts are consumed in order', async () => {
    const p = new MockProvider({
      script: [
        { type: 'text', content: 'A' },
        { type: 'text', content: 'B' },
      ],
    });
    const a = await collect(p.chat([], []));
    const b = await collect(p.chat([], []));
    const getText = (evts: any[]) => evts.filter(e => e.kind === 'text_delta').map((e: any) => e.text).join('');
    expect(getText(a)).toBe('A');
    expect(getText(b)).toBe('B');
  });

  it('UT-M-03: text response streams via text_delta', async () => {
    const p = new MockProvider({ script: [{ type: 'text', content: 'hi' }] });
    const events = await collect(p.chat([], []));
    const text = events.filter(e => e.kind === 'text_delta').map((e: any) => e.text).join('');
    expect(text).toBe('hi');
    expect(events.some(e => e.kind === 'done' && (e as any).finish_reason === 'stop')).toBe(true);
  });

  it('UT-M-04: tool_calls response yields tool_call events', async () => {
    const p = new MockProvider({
      script: [{ type: 'tool_calls', calls: [{ name: 'Read', arguments: { file_path: 'a' } }] }],
    });
    const events = await collect(p.chat([], []));
    const toolEvts = events.filter(e => e.kind === 'tool_call') as any[];
    expect(toolEvts.length).toBe(1);
    expect(toolEvts[0].call.name).toBe('Read');
    expect(toolEvts[0].call.arguments).toContain('"file_path"');
    expect(events.some(e => e.kind === 'done' && (e as any).finish_reason === 'tool_use')).toBe(true);
  });

  it('UT-M-05: delayMs makes chat take ≥ delayMs', async () => {
    const p = new MockProvider({
      script: [{ type: 'text', content: 'slow' }],
      delayMs: 80,
    });
    const t0 = Date.now();
    await collect(p.chat([], []));
    expect(Date.now() - t0).toBeGreaterThanOrEqual(70);
  });

  it('UT-M-06: summarize mode emits summary without consuming script', async () => {
    const p = new MockProvider({
      script: [{ type: 'text', content: 'should-not-consume' }],
    });
    const events = await collect(p.chat([], [], { summarize: true }));
    const text = events.filter(e => e.kind === 'text_delta').map((e: any) => e.text).join('');
    expect(text.length).toBeGreaterThan(0);
    // Now consume the actual script
    const next = await collect(p.chat([], []));
    expect(next.some(e => e.kind === 'text_delta' && (e as any).text === 's' || (e as any).text.includes('should'))).toBe(true);
  });

  it('UT-M-07: long content is yielded in chunks (streaming)', async () => {
    const p = new MockProvider({
      script: [{ type: 'text', content: 'abcdefghij' }],
      chunkSize: 3,
    });
    const events = await collect(p.chat([], []));
    const parts = events.filter(e => e.kind === 'text_delta') as any[];
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.map(p => p.text).join('')).toBe('abcdefghij');
  });
});
