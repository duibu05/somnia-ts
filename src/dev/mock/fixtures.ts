import { MockProvider } from './provider.js';
import type { ScriptItem } from './types.js';

const scenarios: Record<string, ScriptItem[]> = {
  default: [{ type: 'text', content: 'Hi! I am Somnia mock AI.\nTry /help for commands. Use Read/Bash to see tools work.' }],
  read: [{ type: 'tool_calls', calls: [{ name: 'Read', arguments: { file_path: '/etc/hostname' } }] }, { type: 'text', content: 'I just read /etc/hostname.' }],
  'read-then-text': [{ type: 'tool_calls', calls: [{ name: 'Read', arguments: { file_path: '/etc/hostname' } }] }, { type: 'text', content: 'Got it.' }],
  'write-deny': [{ type: 'tool_calls', calls: [{ name: 'Write', arguments: { file_path: '/tmp/somnia-demo.txt', content: 'mock content' } }] }, { type: 'text', content: 'OK, I will not write it then.' }],
  'multi-tool': [{ type: 'tool_calls', calls: [{ name: 'Bash', arguments: { command: 'echo A' } }, { name: 'Bash', arguments: { command: 'echo B' } }] }, { type: 'text', content: 'All done.' }],
};

export function createMockProvider(scenario = 'default'): MockProvider {
  return new MockProvider({ script: scenarios[scenario] ?? scenarios.default! });
}
