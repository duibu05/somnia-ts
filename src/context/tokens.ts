import type { Message } from '../types.js';

/**
 * Estimate tokens for a single message.
 * Simplified: ceil(contentLength / 4) plus a small overhead for tool_calls.
 * Not accurate but good enough for triggering compaction decisions.
 */
export function estimateOne(msg: Message): number {
  let chars = 0;

  switch (msg.role) {
    case 'system':
    case 'user':
      chars += msg.content.length;
      break;

    case 'assistant': {
      chars += msg.content.length;
      if (msg.tool_calls) {
        for (const c of msg.tool_calls) {
          chars += c.name.length + c.arguments.length + 16;   // wrapper overhead
        }
      }
      break;
    }

    case 'tool':
      chars += msg.content.length + 24;   // wrapper metadata
      break;
  }

  return Math.ceil(chars / 4);
}

export function estimate(messages: readonly Message[]): number {
  let total = 0;
  for (const m of messages) total += estimateOne(m);
  return total;
}
