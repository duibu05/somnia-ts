import { describe, expect, it } from 'vitest';
import { AgentLoop } from '../../src/agent/loop.js';
import { MockProvider } from '../../src/dev/mock/provider.js';
import { FakePermissionGate } from '../../src/dev/fakes/permission.js';
import { SimpleContextManager } from '../../src/context/compact.js';
import { defaultToolRegistry } from '../../src/tools/index.js';

function makeLoop(opts: any = {}) {
  const events: any[] = [];
  const loop = new AgentLoop({
    provider: opts.provider ?? new MockProvider({ script: [{ type: 'text', content: 'hi' }] }),
    tools: opts.tools ?? defaultToolRegistry(),
    permission: opts.permission ?? new FakePermissionGate(),
    context: opts.context ?? new SimpleContextManager({ maxTokens: 8_000, keepLastN: 10 }),
    sink: { emit: (event: any) => events.push(event) },
    config: opts.config,
  });
  return { loop, events };
}

describe('AgentLoop', () => {
  it('keeps user and assistant messages in one conversation', async () => {
    const { loop, events } = makeLoop({ provider: new MockProvider({ script: [{ type: 'text', content: 'reply' }] }) });
    await loop.runOnce('hi');
    expect(loop.messages).toEqual([{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'reply', tool_calls: undefined }]);
    expect(events.some(event => event.type === 'text_delta')).toBe(true);
  });

  it('executes a requested tool and returns its result to the Provider', async () => {
    const permission = new FakePermissionGate();
    permission.plan = [{ kind: 'allow' }];
    const { loop } = makeLoop({ permission, provider: new MockProvider({ script: [
      { type: 'tool_calls', calls: [{ name: 'Bash', arguments: { command: 'echo core' } }] },
      { type: 'text', content: 'done' },
    ] }) });
    await loop.runOnce('go');
    expect(loop.messages.some(message => message.role === 'tool' && message.content.includes('core'))).toBe(true);
    expect(loop.messages.at(-1)).toMatchObject({ role: 'assistant', content: 'done' });
  });

  it('turns a denied destructive tool into an error result and continues', async () => {
    const permission = new FakePermissionGate();
    permission.plan = [{ kind: 'deny' }];
    const { loop } = makeLoop({ permission, provider: new MockProvider({ script: [
      { type: 'tool_calls', calls: [{ name: 'Bash', arguments: { command: 'echo blocked' } }] },
      { type: 'text', content: 'understood' },
    ] }) });
    await loop.runOnce('go');
    expect(loop.messages.find(message => message.role === 'tool')).toMatchObject({ is_error: true, content: expect.stringMatching(/denied/) });
  });

  it('returns malformed and unknown tool calls as tool errors', async () => {
    const provider = { calls: 0, async *chat() {
      if (this.calls++ === 0) {
        yield { kind: 'tool_call' as const, call: { id: 'bad', name: 'Read', arguments: '{' } };
        yield { kind: 'tool_call' as const, call: { id: 'missing', name: 'Missing', arguments: '{}' } };
        yield { kind: 'done' as const, finish_reason: 'tool_use' as const };
      } else { yield { kind: 'text_delta' as const, text: 'recovered' }; yield { kind: 'done' as const, finish_reason: 'stop' as const }; }
    } } as any;
    const { loop } = makeLoop({ provider });
    await loop.runOnce('go');
    expect(loop.messages.filter(message => message.role === 'tool' && message.is_error)).toHaveLength(2);
  });

  it('compacts long histories before asking the Provider', async () => {
    const { loop, events } = makeLoop({
      provider: new MockProvider({ script: [{ type: 'text', content: 'done' }] }),
      context: new SimpleContextManager({ maxTokens: 50, keepLastN: 1 }),
    });
    loop.messages = [{ role: 'user', content: 'x'.repeat(800) }, { role: 'assistant', content: 'y'.repeat(800) }];
    await loop.runOnce('continue');
    expect(events.some(event => event.type === 'compaction')).toBe(true);
  });
});
