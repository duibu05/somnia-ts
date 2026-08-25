import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import * as path from 'node:path';

function runMock(scenario: string, lines: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('node', [path.resolve('dist/dev/mock.js'), `--mock-scenario=${scenario}`]);
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.on('close', () => resolve(output));
    child.on('error', reject);
    child.stdin.end(`${lines.join('\n')}\n`);
  });
}

describe('E2E: core CLI', () => {
  it('shows a streamed assistant response', async () => {
    const output = await runMock('default', ['hello', '/exit']);
    expect(output).toContain('user> hello');
    expect(output).toContain('assistant> Hi! I am Somnia mock AI');
  });

  it('shows a tool call, asks permission, and returns the result', async () => {
    const output = await runMock('bash', ['go', 'y', '/exit']);
    expect(output).toContain('tool> Bash');
    expect(output).toContain('Allow Bash');
    expect(output).toContain('tool-result>');
    expect(output).toContain('assistant> The command completed.');
  });
});
