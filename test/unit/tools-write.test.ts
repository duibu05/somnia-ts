import { describe, it, expect } from 'vitest';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { WriteTool } from '../../src/tools/write.js';

describe('Write tool (UT-W)', () => {
  it('UT-W-01: writes new file', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 's-w-'));
    const file = path.join(dir, 'new.txt');
    try {
      const t = new WriteTool();
      const r = await t.execute({ file_path: file, content: 'abc' }, {});
      expect(r.is_error).toBeFalsy();
      expect((await readFile(file, 'utf8'))).toBe('abc');
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it('UT-W-02: overwrites existing file', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 's-w-'));
    const file = path.join(dir, 'o.txt');
    try {
      await writeFile(file, 'old');
      const t = new WriteTool();
      await t.execute({ file_path: file, content: 'NEW' }, {});
      expect(await readFile(file, 'utf8')).toBe('NEW');
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it('UT-W-03: parent dir missing → tool error', async () => {
    const t = new WriteTool();
    const r = await t.execute({ file_path: '/__no_dir__/x.txt', content: 'x' }, {});
    expect(r.is_error).toBe(true);
    expect(r.is_error).toBe(true);
  });

  it('UT-W-04: destructive flag set', () => {
    const t = new WriteTool();
    expect(t.requiresPermission).toBe(true);
    expect(t.name).toBe('Write');
  });

  it('UT-W-05: validation when content missing', async () => {
    const t = new WriteTool();
    const r = await t.execute({ file_path: '/tmp/x' }, {});
    expect(r.is_error).toBe(true);
    expect(r.content.toLowerCase()).toMatch(/content/);
  });
});

// local helper since this file only
import { writeFile as _wf } from 'node:fs/promises';
async function writeFile(p: string, c: string) { return _wf(p, c, 'utf8'); }
