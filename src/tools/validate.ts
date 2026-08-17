import { ValidationError } from '../types.js';

export function requireString(args: any, name: string): string {
  if (!args || typeof args[name] !== 'string' || args[name].length === 0) {
    throw new ValidationError(`missing or invalid required parameter "${name}"`);
  }
  return args[name]!;
}

export function safeHandle(fn: () => Promise<{ content: string; is_error?: boolean }>): Promise<{ content: string; is_error?: boolean }> {
  return fn().catch((err: Error) => ({ content: `${err.name}: ${err.message}`, is_error: true }));
}
