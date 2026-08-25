import type { ChatOptions, Message, Provider, StreamEvent, Tool } from '../types.js';

export interface OpenAICompatibleProviderOptions {
  apiUrl: string;
  apiKey: string;
  model: string;
  fetch?: typeof globalThis.fetch;
}

type OpenAIToolCall = { index?: number; id?: string; type?: 'function'; function?: { name?: string; arguments?: string } };

/**
 * Provider for the OpenAI Chat Completions streaming protocol. It also works
 * with services that expose an OpenAI-compatible `/chat/completions` endpoint.
 */
export class OpenAICompatibleProvider implements Provider {
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(private readonly opts: OpenAICompatibleProviderOptions) {
    if (!opts.apiUrl || !opts.apiKey || !opts.model) {
      throw new Error('OpenAICompatibleProvider requires apiUrl, apiKey, and model');
    }
    this.fetchImpl = opts.fetch ?? globalThis.fetch;
  }

  async *chat(messages: Message[], tools: Tool[], options: ChatOptions = {}): AsyncIterable<StreamEvent> {
    const response = await this.fetchImpl(this.opts.apiUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.opts.apiKey}` },
      body: JSON.stringify({
        model: this.opts.model,
        stream: true,
        messages: messages.map(toOpenAIMessage),
        tools: tools.map(tool => ({
          type: 'function',
          function: { name: tool.name, description: tool.description, parameters: tool.inputSchema },
        })),
      }),
      signal: options.signal,
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`LLM request failed (${response.status}): ${body.slice(0, 500)}`);
    }
    if (!response.body) throw new Error('LLM response did not include a stream body');

    const calls = new Map<number, { id: string; name: string; arguments: string }>();
    let finishReason: 'stop' | 'tool_use' = 'stop';
    const decoder = new TextDecoder();
    let buffer = '';
    const reader = response.body.getReader();

    const consumeLine = (line: string): StreamEvent | undefined => {
      if (!line.startsWith('data:')) return undefined;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') return undefined;
      let payload: any;
      try { payload = JSON.parse(data); } catch { throw new Error(`invalid SSE payload from LLM: ${data.slice(0, 200)}`); }
      const choice = payload.choices?.[0];
      if (!choice) return undefined;
      if (choice.finish_reason === 'tool_calls') finishReason = 'tool_use';
      const delta = choice.delta ?? {};
      if (typeof delta.content === 'string' && delta.content) return { kind: 'text_delta', text: delta.content };
      for (const part of (delta.tool_calls ?? []) as OpenAIToolCall[]) {
        const index = part.index ?? 0;
        const current = calls.get(index) ?? { id: '', name: '', arguments: '' };
        if (part.id) current.id = part.id;
        if (part.function?.name) current.name += part.function.name;
        if (part.function?.arguments) current.arguments += part.function.arguments;
        calls.set(index, current);
      }
      return undefined;
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const event = consumeLine(line);
          if (event) yield event;
        }
        if (done) break;
      }
      if (buffer) {
        const event = consumeLine(buffer);
        if (event) yield event;
      }
    } finally {
      reader.releaseLock();
    }

    for (const call of calls.values()) {
      if (!call.id || !call.name) throw new Error('LLM returned an incomplete tool call');
      yield { kind: 'tool_call', call: { id: call.id, name: call.name, arguments: call.arguments || '{}' } };
    }
    yield { kind: 'done', finish_reason: calls.size > 0 ? 'tool_use' : finishReason };
  }
}

function toOpenAIMessage(message: Message): Record<string, unknown> {
  if (message.role === 'tool') return { role: 'tool', tool_call_id: message.tool_call_id, content: message.content };
  if (message.role === 'assistant') {
    return {
      role: 'assistant', content: message.content || null,
      ...(message.tool_calls ? { tool_calls: message.tool_calls.map(call => ({ type: 'function', id: call.id, function: { name: call.name, arguments: call.arguments } })) } : {}),
    };
  }
  return { role: message.role, content: message.content };
}
