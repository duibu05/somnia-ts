import { describe, it, expect } from 'vitest';
import { BashTool } from '../../src/tools/bash.js';

describe('Bash tool (UT-B)', () => {
  it('UT-B-01: echo command returns stdout', async () => {
    const t = new BashTool({ defaultTimeoutMs: 5000 });
    const r = await t.execute({ command: 'echo hi' }, {});
    expect(r.content).toContain('hi');
    expect(r.is_error).toBeFalsy();
  });

  it('UT-B-02: non-zero exit sets is_error', async () => {
    const t = new BashTool({ defaultTimeoutMs: 5000 });
    const r = await t.execute({ command: 'exit 7' }, {});
    expect(r.is_error).toBe(true);
    expect(r.content).toMatch(/Exit: 7/);
  });

  it('UT-B-03: timeout aborts long command', async () => {
    const t = new BashTool({ defaultTimeoutMs: 200 });
    const r = await t.execute({ command: 'sleep 30', timeout: 200 }, {});
    expect(r.is_error).toBe(true);
    expect(r.content.toLowerCase()).toMatch(/timeout|aborted|killed/);
  });

  it('UT-B-04: nonexistent command → error', async () => {
    const t = new BashTool({ defaultTimeoutMs: 5000 });
    const r = await t.execute({ command: '__somnia_no_such_cmd_123__' }, {});
    expect(r.is_error).toBe(true);
  });

  it('UT-B-05: destructive', () => {
    const t = new BashTool({ defaultTimeoutMs: 5000 });
    expect(t.requiresPermission).toBe(true);
  });

  it('UT-B-06: missing command → validation', async () => {
    const t = new BashTool({ defaultTimeoutMs: 100 });
    const r = await t.execute({}, {});
    expect(r.is_error).toBe(true);
    expect(r.content.toLowerCase()).toMatch(/command/);
  });
});
