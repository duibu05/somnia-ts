import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';

function runScriptWith(args: string[], lines: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('node', ['dist/dev/mock.js', ...args], {
      env: { ...process.env, SOMNIA_SESSION_DIR: process.env.TEST_SESSION_DIR },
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

describe('E2E: Resume session', () => {
  it('E2E-12: session file persists across runs', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'somnia-e2e-resume-'));
    process.env.TEST_SESSION_DIR = dir;
    try {
      // First run: just say "hello"
      await runScriptWith(['--headless', '--mock-scenario=default', '--resume=test-1'], ['hi', '/exit']);
      const files1 = await fs.readdir(dir);
      expect(files1.some(f => f.includes('test-1'))).toBe(true);
      // Second run with same session id should load it
      const out = await runScriptWith(['--headless', '--mock-scenario=default', '--resume=test-1'], ['/exit']);
      expect(out).toContain('resumed session test-1');
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
