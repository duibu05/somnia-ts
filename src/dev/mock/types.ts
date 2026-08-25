export type ScriptItem =
  | { type: 'text'; content: string }
  | { type: 'tool_calls'; calls: Array<{ name: string; arguments: unknown }> }
  | { type: 'error'; error: Error };

export interface MockProviderOptions {
  script: ScriptItem[];
  delayMs?: number;
  chunkSize?: number;
}
