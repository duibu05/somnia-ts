import { v4 as uuid } from 'uuid';
import type { Message, Provider, StreamEvent, Tool, ChatOptions } from '../../types.js';
import type { MockProviderOptions } from './types.js';

const SUMMARY_FALLBACK = 'Earlier conversation summary (mock).';

/** Test/development-only scripted Provider implementation. */
export class MockProvider implements Provider {
  private queue;
  private cursor = 0;
  private readonly delayMs: number;
  private readonly chunkSize: number;

  constructor(opts: MockProviderOptions) {
    if (!opts.script?.length) throw new Error('MockProvider: empty script');
    this.queue = [...opts.script];
    this.delayMs = opts.delayMs ?? 0;
    this.chunkSize = opts.chunkSize ?? 8;
  }

  async *chat(_messages: Message[], _tools: Tool[], options?: ChatOptions): AsyncIterable<StreamEvent> {
    const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    if (options?.summarize) {
      for (let i = 0; i < SUMMARY_FALLBACK.length; i += this.chunkSize) {
        if (options.signal?.aborted) return;
        yield { kind: 'text_delta', text: SUMMARY_FALLBACK.slice(i, i + this.chunkSize) };
        if (this.delayMs) await sleep(this.delayMs);
      }
      yield { kind: 'done', finish_reason: 'stop' };
      return;
    }
    if (this.cursor >= this.queue.length) { yield { kind: 'error', error: new Error('mock script exhausted') }; return; }
    const item = this.queue[this.cursor++]!;
    if (item.type === 'text') {
      for (let i = 0; i < item.content.length; i += this.chunkSize) {
        if (options?.signal?.aborted) return;
        yield { kind: 'text_delta', text: item.content.slice(i, i + this.chunkSize) };
        if (this.delayMs) await sleep(this.delayMs);
      }
      yield { kind: 'done', finish_reason: 'stop' };
    } else if (item.type === 'tool_calls') {
      for (const call of item.calls) {
        if (options?.signal?.aborted) return;
        yield { kind: 'tool_call', call: { id: uuid(), name: call.name, arguments: JSON.stringify(call.arguments) } };
        if (this.delayMs) await sleep(this.delayMs);
      }
      yield { kind: 'done', finish_reason: 'tool_use' };
    } else yield { kind: 'error', error: item.error };
  }
}
