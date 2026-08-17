import type { ParsedInput } from '../types.js';

/**
 * Parses user raw input into either a plain text or a slash command.
 * Slash commands start with "/" (after trim).
 */
export function parseInput(raw: string): ParsedInput {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { kind: 'text', content: '' };
  if (!trimmed.startsWith('/')) return { kind: 'text', content: raw };

  const firstSpace = trimmed.indexOf(' ');
  const head = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
  const name = head.slice(1);
  const args = firstSpace === -1 ? '' : trimmed.slice(firstSpace + 1).trim();
  return { kind: 'cmd', name, args };
}
