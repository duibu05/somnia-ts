import type { Message, Provider } from '../types.js';
import { estimate } from './tokens.js';

export interface ContextManagerOptions {
  maxTokens: number;
  keepLastN: number;
  /** Pre-fill summary message — for tests. */
  summaryPrompt?: string;
}

export interface ContextManager {
  needsCompaction(messages: readonly Message[]): boolean;
  estimate(messages: readonly Message[]): number;
  compact(messages: readonly Message[], provider: Provider): Promise<Message[]>;
}

const DEFAULT_PROMPT = `You are a concise conversation summarizer. Produce a short, faithful summary of the following messages. Preserve important facts (file paths, error messages, decisions). Do not introduce new information.`;

/**
 * Default ContextManager.
 * - Trigger: tokens > maxTokens
 * - Strategy: keep system prompt + last N; summarize the rest via provider;
 *   if summarize fails, fall back to a static "[Earlier conversation elided]" stub.
 */
export class SimpleContextManager implements ContextManager {
  constructor(private readonly opts: ContextManagerOptions) {}

  needsCompaction(messages: readonly Message[]): boolean {
    return this.estimate(messages) > this.opts.maxTokens;
  }

  estimate(messages: readonly Message[]): number {
    return estimate(messages);
  }

  async compact(messages: readonly Message[], provider: Provider): Promise<Message[]> {
    if (!this.needsCompaction(messages)) return [...messages];

    const sys = messages.filter(m => m.role === 'system');
    const rest = messages.filter(m => m.role !== 'system');
    const keep = rest.slice(-this.opts.keepLastN);
    const drop = rest.slice(0, -this.opts.keepLastN);

    if (drop.length === 0) return [...messages];

    let summary = '';
    try {
      const droppedText = drop
        .map(m => `[${m.role}] ${typeof (m as any).content === 'string' ? (m as any).content : JSON.stringify((m as any).content)}`)
        .join('\n');
      const stream = provider.chat(
        [
          { role: 'system', content: DEFAULT_PROMPT },
          { role: 'user', content: `Summarize:\n\n${droppedText.slice(0, 10000)}` },
        ],
        [],
        { summarize: true },
      );
      for await (const ev of stream) {
        if (ev.kind === 'text_delta') summary += ev.text;
        if (ev.kind === 'error') throw ev.error;
      }
    } catch (e) {
      summary = `[Earlier conversation elided due to summarization error: ${(e as Error).message}]`;
    }

    const summaryMsg: Message = {
      role: 'user',
      content: `[Conversation Summary]\n${summary.trim() || '(empty)'}\n[End Summary]`,
    };
    const ack: Message = { role: 'assistant', content: 'Understood. I will use this summary as context.' };

    return [...sys, summaryMsg, ack, ...keep];
  }
}
