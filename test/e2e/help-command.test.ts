import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';

function runScript(scenario: string, lines: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('node', ['dist/dev/mock.js', '--headless', `--mock-scenario=${scenario}`], {
      env: { ...process.env, SOMNIA_SESSION_DIR: '/tmp/somnia-e2e-' + Date.now() },
    });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('close', () => resolve(out));
    child.on('error', reject);
    child.stdin.write(lines.join('\n') + '\n');
    child.stdin.end();
  });
}

describe('E2E: Help command', () => {
  it('E2E-13: /help lists commands', async () => {
    const out = await runScript('default', ['/help', '/exit']);
    expect(out).toContain('/help');
    expect(out).toContain('/exit');
  });
});
