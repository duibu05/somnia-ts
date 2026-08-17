import { describe, it, expect } from 'vitest';
import { estimateOne, estimate } from '../../src/context/tokens.js';

describe('Token Estimator (UT-T)', () => {
  it('UT-T-01: empty list -> 0', () => {
    expect(estimate([])).toBe(0);
  });

  it('UT-T-02: single user message "hi"', () => {
    expect(estimate([{ role: 'user', content: 'hi' }])).toBe(1);  // 2 chars / 4 = 0.5 -> 1
  });

  it('UT-T-03: 5 messages totaling ~400 chars', () => {
    const msgs = Array.from({ length: 5 }, (_, i) => ({ role: 'user' as const, content: 'x'.repeat(80) }));
    const total = msgs.reduce((acc, m) => acc + m.content.length, 0);   // 400
    expect(estimate(msgs)).toBe(Math.ceil(total / 4));
  });

  it('UT-T-04: assistant with tool_calls contributes', () => {
    const m = {
      role: 'assistant' as const,
      content: 'reading',
      tool_calls: [{ id: 'a', name: 'Read', arguments: '{"file_path":"/etc/hostname"}' }],
    };
    const v = estimateOne(m);
    expect(v).toBeGreaterThan(0);
  });

  it('UT-T-05: tool result contributes to total', () => {
    const msgs = [
      { role: 'tool' as const, tool_call_id: 'x', content: 'result with some text' },
    ];
    const v = estimate(msgs);
    expect(v).toBeGreaterThan(0);
  });

  it('UT-T-06: function sums correctly across heterogeneous messages', () => {
    const msgs = [
      { role: 'system' as const, content: 'sys '.repeat(20) },                 // 80 chars
      { role: 'user' as const, content: 'hello ' },                              // 6 chars
    ];
    expect(estimate(msgs)).toBe(Math.ceil((80 + 6) / 4));
  });
});
