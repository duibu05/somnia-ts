import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { FsSessionStore, NotFoundError } from '../../src/session/store.js';
import { InMemorySessionStore } from '../../src/dev/fakes/in-memory-session.js';

describe('Session Store (UT-S)', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 's-sess-'));
  });
  afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }); });

  it('UT-S-01: save then load round-trip', async () => {
    const store = new FsSessionStore({ dir });
    const messages = [
      { role: 'user' as const, content: 'hi' },
      { role: 'assistant' as const, content: 'hello' },
    ];
    await store.save(messages);
    const loaded = await store.load(store.currentId());
    expect(loaded).toEqual(messages);
  });

  it('UT-S-02: load non-existent id → NotFoundError', async () => {
    const store = new FsSessionStore({ dir });
    await expect(store.load('does-not-exist')).rejects.toThrow(NotFoundError);
  });

  it('UT-S-03: list returns stored session ids', async () => {
    const a = new FsSessionStore({ dir });
    const b = new FsSessionStore({ dir });
    await a.save([{ role: 'user', content: 'a' }]);
    await b.save([{ role: 'user', content: 'b' }]);
    const list = await new FsSessionStore({ dir }).list();
    const ids = list.map(s => s.id);
    expect(ids).toContain(a.currentId());
    expect(ids).toContain(b.currentId());
  });

  it('UT-S-04: atomic write does not leave tmp behind', async () => {
    const store = new FsSessionStore({ dir });
    await store.save([{ role: 'user', content: 'x' }]);
    const entries = await fs.readdir(dir);
    expect(entries.some(e => e.endsWith('.tmp'))).toBe(false);
    expect(entries.some(e => e.endsWith('.json'))).toBe(true);
  });

  it('UT-S-05: InMemorySessionStore works', async () => {
    const store = new InMemorySessionStore();
    await store.save([{ role: 'user', content: 'mem' }]);
    const m = await store.load(store.currentId());
    expect(m[0]!.content).toBe('mem');
  });

  it('UT-S-06: resume loads a session and makes it current for future saves', async () => {
    const first = new FsSessionStore({ dir });
    await first.save([{ role: 'user', content: 'saved' }]);
    const second = new FsSessionStore({ dir });
    await expect(second.resume(first.currentId())).resolves.toEqual([{ role: 'user', content: 'saved' }]);
    expect(second.currentId()).toBe(first.currentId());
    await second.save([{ role: 'user', content: 'continued' }]);
    await expect(first.load(first.currentId())).resolves.toEqual([{ role: 'user', content: 'continued' }]);
  });
});
