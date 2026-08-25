import { describe, expect, it, vi } from 'vitest';
import { OpenAICompatibleProvider } from '../../src/providers/openai.js';
import type { Tool } from '../../src/types.js';

async function collect<T>(stream: AsyncIterable<T>): Promise<T[]> {
  const events: T[] = [];
  for await (const event of stream) events.push(event);
  return events;
}

function sseResponse(lines: string[]): Response {
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) {
      for (const line of lines) controller.enqueue(encoder.encode(`data: ${line}\n\n`));
      controller.close();
    },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

const readTool: Tool = {
  name: 'Read', description: 'read a file', requiresPermission: false,
  inputSchema: { type: 'object', required: ['file_path'], properties: { file_path: { type: 'string' } } },
  async execute() { return { content: '' }; },
};

describe('OpenAICompatibleProvider', () => {
  it('streams text and sends OpenAI-compatible messages and tools without network access', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => sseResponse([
      JSON.stringify({ choices: [{ delta: { content: 'hello ' }, finish_reason: null }] }),
      JSON.stringify({ choices: [{ delta: { content: 'world' }, finish_reason: 'stop' }] }),
      '[DONE]',
    ]));
    const provider = new OpenAICompatibleProvider({ apiUrl: 'https://llm.example/v1/chat/completions', apiKey: 'test-key', model: 'test-model', fetch: fetchMock as unknown as typeof fetch });

    const events = await collect(provider.chat([{ role: 'user', content: 'hi' }], [readTool]));

    expect(events).toEqual([
      { kind: 'text_delta', text: 'hello ' },
      { kind: 'text_delta', text: 'world' },
      { kind: 'done', finish_reason: 'stop' },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://llm.example/v1/chat/completions');
    expect((init?.headers as Record<string, string>).authorization).toBe('Bearer test-key');
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ model: 'test-model', stream: true, messages: [{ role: 'user', content: 'hi' }] });
    expect(body.tools[0].function.name).toBe('Read');
  });

  it('assembles streamed tool-call fragments before emitting them', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => sseResponse([
      JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call-1', type: 'function', function: { name: 'Read', arguments: '{"file_' } }] }, finish_reason: null }] }),
      JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'path":"a.txt"}' } }] }, finish_reason: 'tool_calls' }] }),
      '[DONE]',
    ]));
    const provider = new OpenAICompatibleProvider({ apiUrl: 'https://llm.example/v1/chat/completions', apiKey: 'test-key', model: 'test-model', fetch: fetchMock as unknown as typeof fetch });

    const events = await collect(provider.chat([], [readTool]));
    expect(events).toEqual([
      { kind: 'tool_call', call: { id: 'call-1', name: 'Read', arguments: '{"file_path":"a.txt"}' } },
      { kind: 'done', finish_reason: 'tool_use' },
    ]);
  });

  it('throws a useful error for a non-success API response', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('bad key', { status: 401 }));
    const provider = new OpenAICompatibleProvider({ apiUrl: 'https://llm.example/v1/chat/completions', apiKey: 'test-key', model: 'test-model', fetch: fetchMock as unknown as typeof fetch });
    await expect(collect(provider.chat([], []))).rejects.toThrow(/401.*bad key/);
  });
});
