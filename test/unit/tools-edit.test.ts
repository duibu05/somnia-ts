import { describe, it, expect } from 'vitest';
import { mkdtemp, rm, readFile, writeFile as wf } from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { EditTool } from '../../src/tools/edit.js';

describe('Edit tool (UT-E)', () => {
  it('UT-E-01: successful replacement', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 's-e-'));
    const file = path.join(dir, 'a.txt');
    await wf(file, 'hello world');
    try {
      const t = new EditTool();
      const r = await t.execute({ file_path: file, old_string: 'hello', new_string: 'howdy' }, {});
      expect(r.is_error).toBeFalsy();
      expect(await readFile(file, 'utf8')).toBe('howdy world');
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it('UT-E-02: old_string not found', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 's-e-'));
    const file = path.join(dir, 'a.txt');
    await wf(file, 'hello');
    try {
      const t = new EditTool();
      const r = await t.execute({ file_path: file, old_string: 'xyz', new_string: 'howdy' }, {});
      expect(r.is_error).toBe(true);
      expect(r.content).toMatch(/not found/i);
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it('UT-E-03: old_string not unique', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 's-e-'));
    const file = path.join(dir, 'a.txt');
    await wf(file, 'abcabc');
    try {
      const t = new EditTool();
      const r = await t.execute({ file_path: file, old_string: 'abc', new_string: 'x' }, {});
      expect(r.is_error).toBe(true);
      expect(r.content).toMatch(/not unique|multiple/i);
    } finally {
      await rm(dir, { recursive: true });
    }
  });

  it('UT-E-04: destructive', () => {
    const t = new EditTool();
    expect(t.requiresPermission).toBe(true);
  });
});
