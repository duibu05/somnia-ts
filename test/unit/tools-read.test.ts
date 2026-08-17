import { describe, it, expect } from 'vitest';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { ReadTool } from '../../src/tools/read.js';

describe('Read tool (UT-R)', () => {
  it('UT-R-01: reads existing file', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 's-r-'));
    const file = path.join(dir, 'a.txt');
    await writeFile(file, 'hi\n');
    try {
      const t = new ReadTool();
      const r = await t.execute({ file_path: file }, {});
      expect(r.content).toBe('hi\n');
      expect(r.is_error).toBeFalsy();
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it('UT-R-02: ENOENT yields tool error', async () => {
    const t = new ReadTool();
    const r = await t.execute({ file_path: '/__no_such_file_anywhere__/x' }, {});
    expect(r.is_error).toBe(true);
    expect(r.content).toMatch(/ENOENT|no such/i);
  });

  it('UT-R-03: too-large file rejected', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 's-r-'));
    const big = path.join(dir, 'big.bin');
    // 2MB of zeros (exceeds default 1MB)
    await writeFile(big, Buffer.alloc(2 * 1024 * 1024).toString('binary'));
    try {
      const t = new ReadTool({ maxBytes: 1024 * 1024 });
      const r = await t.execute({ file_path: big }, {});
      expect(r.is_error).toBe(true);
      expect(r.content).toMatch(/too large|exceeds/i);
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it('UT-R-04: missing file_path throws validation error', async () => {
    const t = new ReadTool();
    const r = await t.execute({}, {});
    expect(r.is_error).toBe(true);
    expect(r.content).toMatch(/file_path|validation/i);
  });

  it('UT-R-05: tool metadata correct', () => {
    const t = new ReadTool();
    expect(t.name).toBe('Read');
    expect(t.requiresPermission).toBe(false);
    expect(t.inputSchema.required).toContain('file_path');
    expect(t.description.length).toBeGreaterThan(10);
  });
});
