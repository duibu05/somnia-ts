import { v4 as uuid } from 'uuid';
import type { Message, Provider, StreamEvent, Tool, ChatOptions } from '../types.js';

/**
 * Script item describes one step in a pre-recorded mock conversation.
 */
export type ScriptItem =
  | { type: 'text'; content: string }
  | { type: 'tool_calls'; calls: Array<{ name: string; arguments: any }> }
  | { type: 'error'; error: Error };

export interface MockProviderOptions {
  script: ScriptItem[];
  delayMs?: number;
  chunkSize?: number;
}

const SUMMARY_FALLBACK = 'Earlier conversation summary (mock).';

/**
 * MockProvider — deterministic, script-driven Provider.
 *
 * Each call to chat() consumes the next script item in FIFO order.
 * When the script is exhausted, emits a single {kind:'error'} event.
 */
export class MockProvider implements Provider {
  private queue: ScriptItem[];
  private cursor = 0;
  private readonly delayMs: number;
  private readonly chunkSize: number;

  constructor(opts: MockProviderOptions) {
    if (!opts.script || opts.script.length === 0) {
      throw new Error('MockProvider: empty script');
    }
    this.queue = [...opts.script];
    this.delayMs = opts.delayMs ?? 0;
    this.chunkSize = opts.chunkSize ?? 8;
  }

  async *chat(
    _messages: Message[],
    _tools: Tool[],
    options?: ChatOptions
  ): AsyncIterable<StreamEvent> {
    const signal = options?.signal;
    const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

    if (options?.summarize) {
      const summary = SUMMARY_FALLBACK;
      for (let i = 0; i < summary.length; i += this.chunkSize) {
        if (signal?.aborted) return;
        yield { kind: 'text_delta', text: summary.slice(i, i + this.chunkSize) };
        if (this.delayMs) await sleep(this.delayMs);
      }
      yield { kind: 'done', finish_reason: 'stop' };
      return;
    }

    if (this.cursor >= this.queue.length) {
      yield { kind: 'error', error: new Error('mock script exhausted') };
      return;
    }
    const item = this.queue[this.cursor++]!;

    if (item.type === 'text') {
      for (let i = 0; i < item.content.length; i += this.chunkSize) {
        if (signal?.aborted) return;
        yield { kind: 'text_delta', text: item.content.slice(i, i + this.chunkSize) };
        if (this.delayMs) await sleep(this.delayMs);
      }
      yield { kind: 'done', finish_reason: 'stop' };
      return;
    }

    if (item.type === 'tool_calls') {
      for (const c of item.calls) {
        if (signal?.aborted) return;
        yield {
          kind: 'tool_call',
          call: { id: uuid(), name: c.name, arguments: JSON.stringify(c.arguments) },
        };
        if (this.delayMs) await sleep(this.delayMs);
      }
      yield { kind: 'done', finish_reason: 'tool_use' };
      return;
    }

    if (item.type === 'error') {
      yield { kind: 'error', error: item.error };
      return;
    }
  }
}
