import { describe, it, expect } from 'vitest';
import { CommandRegistry } from '../../src/commands/registry.js';
import * as H from '../../src/commands/handlers/index.js';

function makeCtx(overrides: any = {}): any {
  const ui = {
    pushSystemMessage: (s: string) => {},
    pushUserMessage: (s: string) => {},
    clear: () => {},
    exit: () => {},
    loadSession: async (_id: string) => {},
    ...overrides.ui,
  };
  const session = {
    currentId: () => 'test-id',
    delete: async (_id: string) => {},
    list: async () => [{ id: 'a', updatedAt: '2025-01-01' }],
    save: async () => {},
    ...overrides.session,
  };
  const context = { estimate: () => 42, ...overrides.context };
  const loop = { messages: [], clearMessages: () => {}, ...overrides.loop };
  const registry = overrides.registry ?? { names: () => [], all: () => Object.values(H) };
  return { ui, session, context, loop, registry };
}

describe('Command Registry', () => {
  it('lists registered commands', () => {
    const r = new CommandRegistry();
    r.register(H.help);
    r.register(H.exit);
    expect(r.has('help')).toBe(true);
    expect(r.has('nope')).toBe(false);
    expect(r.names()).toEqual(expect.arrayContaining(['help', 'exit']));
  });
});

describe('Command handlers', () => {
  it('help prints known commands', () => {
    const msgs: string[] = [];
    const ctx = makeCtx({ ui: { pushSystemMessage: (s: string) => msgs.push(s) } });
    H.help.run('', ctx);
    expect(msgs.join('\n')).toContain('/help');
    expect(msgs.join('\n')).toContain('/exit');
  });

  it('exit calls ui.exit', async () => {
    let exited = false;
    const ctx = makeCtx({ ui: { exit: () => { exited = true; } } });
    await H.exit.run('', ctx);
    expect(exited).toBe(true);
  });

  it('clear calls ui.clear and deletes session', async () => {
    let cleared = false;
    let deletedId = '';
    let clearedMessages = false;
    const ctx = makeCtx({
      ui: { clear: () => { cleared = true; } },
      session: { delete: async (id: string) => { deletedId = id; } },
      loop: { clearMessages: () => { clearedMessages = true; } },
    });
    await H.clear.run('', ctx);
    expect(cleared).toBe(true);
    expect(deletedId).toBe('test-id');
    expect(clearedMessages).toBe(true);
  });

  it('cost reports estimate', () => {
    let out = '';
    const ctx = makeCtx({
      ui: { pushSystemMessage: (s: string) => { out += s; } },
      loop: { messages: [{ role: 'user', content: 'hello' }] },
      context: { estimate: () => 17 },
    });
    H.cost.run('', ctx);
    expect(out.toLowerCase()).toContain('tokens');
    expect(out).toContain('17');
  });

  it('resume with no args lists sessions', async () => {
    let out = '';
    const ctx = makeCtx({
      ui: { pushSystemMessage: (s: string) => { out += s; } },
      session: { list: async () => [{ id: 'aaa', updatedAt: '2025-01-01' }, { id: 'bbb', updatedAt: '2026-01-01' }] },
    });
    await H.resume.run('', ctx);
    expect(out).toContain('aaa');
    expect(out).toContain('bbb');
  });

  it('resume with id calls loadSession', async () => {
    let loaded: string | null = null;
    const ctx = makeCtx({
      ui: { loadSession: async (id: string) => { loaded = id; } },
    });
    await H.resume.run('xyz', ctx);
    expect(loaded).toBe('xyz');
  });
});
