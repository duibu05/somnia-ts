import { describe, it, expect } from 'vitest';
import { reducer, initialUiState } from '../../src/ui/state.js';

describe('UI Reducer (UT-U)', () => {
  it('UT-U-01: PUSH_USER adds a user bubble', () => {
    const s = reducer(initialUiState, { type: 'PUSH_USER', content: 'hi' });
    expect(s.history).toHaveLength(1);
    expect(s.history[0]!.kind).toBe('user');
    expect((s.history[0] as any).content).toBe('hi');
  });

  it('UT-U-02: STREAMING_APPEND accumulates', () => {
    const s = reducer(initialUiState, { type: 'STREAMING_APPEND', text: 'a' });
    const s2 = reducer(s, { type: 'STREAMING_APPEND', text: 'b' });
    expect(s2.streamingText).toBe('ab');
  });

  it('UT-U-03: STREAMING_FINALIZE promotes to history', () => {
    let s = reducer(initialUiState, { type: 'STREAMING_APPEND', text: 'hi' });
    s = reducer(s, { type: 'STREAMING_FINALIZE' });
    expect(s.streamingText).toBe('');
    expect(s.history).toHaveLength(1);
    expect(s.history[0]!.kind).toBe('assistant');
  });

  it('UT-U-04: TOOL_START → TOOL_END creates a tool_call item', () => {
    let s = reducer(initialUiState, { type: 'TOOL_START', tool: 'Read', args: { file_path: 'x' }, toolCallId: 't1' });
    s = reducer(s, { type: 'TOOL_END', toolCallId: 't1', result: { content: 'ok' } });
    expect(s.history).toHaveLength(1);
    expect(s.history[0]!.kind).toBe('tool_call');
    expect((s.history[0] as any).result.content).toBe('ok');
  });

  it('UT-U-05: CLEAR resets state', () => {
    let s = reducer(initialUiState, { type: 'PUSH_USER', content: 'x' });
    s = reducer(s, { type: 'CLEAR' });
    expect(s.history).toHaveLength(0);
  });

  it('UT-U-06: RUNNING toggles', () => {
    const s = reducer(initialUiState, { type: 'RUNNING', value: true });
    expect(s.running).toBe(true);
    const s2 = reducer(s, { type: 'RUNNING', value: false });
    expect(s2.running).toBe(false);
  });

  it('UT-U-07: PERMISSION_REQUEST set + clear', () => {
    let s = reducer(initialUiState, { type: 'PERMISSION_REQUEST', tool: 'Write', args: { file_path: '/x' } });
    expect(s.pendingPermission?.tool).toBe('Write');
    s = reducer(s, { type: 'PERMISSION_RESOLVE' });
    expect(s.pendingPermission).toBeUndefined();
  });
});
