import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import * as path from 'node:path';

function run(args: string[]): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve) => {
    const bin = path.resolve('dist/index.js');
    const child = spawn('node', [bin, ...args], { env: { ...process.env, SOMNIA_SESSION_DIR: '/tmp/somnia-e2e-' + Date.now() } });
    let stdout = '', stderr = '';
    child.stdout.on('data', d => stdout += d);
    child.stderr.on('data', d => stderr += d);
    child.on('close', code => resolve({ stdout, stderr, code: code ?? -1 }));
  });
}

describe('E2E: CLI flags', () => {
  it('E2E-01: --help prints usage', async () => {
    const r = await run(['--help']);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Somnia');
    expect(r.stdout).toContain('Usage');
  });

  it('E2E-02: --version prints 0.1.0', async () => {
    const r = await run(['--version']);
    expect(r.code).toBe(0);
    expect(r.stdout.trim()).toBe('0.1.0');
  });
});
