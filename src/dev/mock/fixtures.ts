import { MockProvider } from './provider.js';
import type { ScriptItem } from './types.js';

const scenarios: Record<string, ScriptItem[]> = {
  default: [{ type: 'text', content: 'Hi! I am Somnia mock AI. Try Read or Bash.' }],
  read: [{ type: 'tool_calls', calls: [{ name: 'Read', arguments: { file_path: '/etc/hostname' } }] }, { type: 'text', content: 'I read the file.' }],
  bash: [{ type: 'tool_calls', calls: [{ name: 'Bash', arguments: { command: 'echo core' } }] }, { type: 'text', content: 'The command completed.' }],
};

export function createMockProvider(scenario = 'default'): MockProvider {
  return new MockProvider({ script: scenarios[scenario] ?? scenarios.default! });
}
