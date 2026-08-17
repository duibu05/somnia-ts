import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import { mkdtemp, rm, writeFile as wf } from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { GlobTool } from '../../src/tools/glob.js';
import { GrepTool } from '../../src/tools/grep.js';

describe('Glob tool (UT-G1)', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 's-g-'));
    await fs.mkdir(path.join(dir, 'sub'), { recursive: true });
    await wf(path.join(dir, 'a.md'), '# a');
    await wf(path.join(dir, 'b.txt'), 'hi');
    await wf(path.join(dir, 'sub', 'c.md'), '# c');
  });
  afterEach(async () => { await rm(dir, { recursive: true }); });

  it('UT-G-01: *.md matches .md files only', async () => {
    const t = new GlobTool();
    const r = await t.execute({ pattern: '*.md', cwd: dir }, {});
    expect(r.is_error).toBeFalsy();
    expect(r.content).toContain('a.md');
    expect(r.content).not.toContain('b.txt');
  });

  it('UT-G-02: unmatched pattern → empty content', async () => {
    const t = new GlobTool();
    const r = await t.execute({ pattern: '*.nope', cwd: dir }, {});
    expect(r.content.trim()).toBe('');
    expect(r.is_error).toBeFalsy();
  });
});

describe('Grep tool (UT-G2)', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 's-gr-'));
    await wf(path.join(dir, 'a.txt'), 'hello world\ngoodbye');
  });
  afterEach(async () => { await rm(dir, { recursive: true }); });

  it('UT-G-03: pattern matches a line', async () => {
    const t = new GrepTool();
    const r = await t.execute({ pattern: 'hello', cwd: dir }, {});
    expect(r.content).toContain('hello');
    expect(r.is_error).toBeFalsy();
  });

  it('UT-G-04: no matches → friendly message', async () => {
    const t = new GrepTool();
    const r = await t.execute({ pattern: 'nonexistent_xyz', cwd: dir }, {});
    expect(r.content).toMatch(/no match/i);
  });

  it('UT-G-05: safe (no permission required)', () => {
    expect(new GlobTool().requiresPermission).toBe(false);
    expect(new GrepTool().requiresPermission).toBe(false);
  });
});
