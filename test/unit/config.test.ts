import { describe, it, expect, beforeEach } from 'vitest';
import { defaults, loadConfig } from '../../src/config.js';

describe('Config (UT-CFG)', () => {
  beforeEach(() => {
    delete process.env.SOMNIA_MAX_TOKENS;
    delete process.env.SOMNIA_SESSION_DIR;
    delete process.env.SOMNIA_AUTO_ALLOW;
  });

  it('UT-CFG-01: defaults expose sane values', () => {
    expect(defaults.maxTokens).toBe(8000);
    expect(defaults.keepLastN).toBe(10);
    expect(defaults.maxIterations).toBe(25);
    expect(defaults.bashTimeoutMs).toBe(30_000);
    expect(defaults.autoAllowTools).toContain('Read');
    expect(defaults.providerKind).toBe('openai');
  });

  it('UT-CFG-02: loadConfig returns defaults when no env set', () => {
    const c = loadConfig();
    expect(c.maxTokens).toBe(8000);
    expect(c.sessionDir).toContain('.somnia');
    expect(c.sessionDir).toContain('sessions');
  });

  it('UT-CFG-03: SOMNIA_MAX_TOKENS overrides', () => {
    process.env.SOMNIA_MAX_TOKENS = '12345';
    const c = loadConfig();
    expect(c.maxTokens).toBe(12345);
  });

  it('UT-CFG-04: SOMNIA_SESSION_DIR overrides', () => {
    process.env.SOMNIA_SESSION_DIR = '/tmp/somnia-test';
    const c = loadConfig();
    expect(c.sessionDir).toBe('/tmp/somnia-test');
  });

  it('UT-CFG-05: loads an OpenAI-compatible provider from a config file without reading the network', async () => {
    const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
    const path = await import('node:path');
    const os = await import('node:os');
    const dir = await mkdtemp(path.join(os.tmpdir(), 'somnia-config-'));
    const configPath = path.join(dir, 'somnia.config.json');
    try {
      await writeFile(configPath, JSON.stringify({ providerKind: 'openai', llm: { apiUrl: 'https://llm.example/chat', apiKey: 'file-key', model: 'test-model' } }));
      const config = loadConfig({ configPath, env: {} });
      expect(config.providerKind).toBe('openai');
      expect(config.llm).toEqual({ apiUrl: 'https://llm.example/chat', apiKey: 'file-key', model: 'test-model' });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('UT-CFG-06: missing real-provider credentials fail before a provider can make a request', async () => {
    const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
    const path = await import('node:path');
    const os = await import('node:os');
    const dir = await mkdtemp(path.join(os.tmpdir(), 'somnia-config-'));
    const configPath = path.join(dir, 'somnia.config.json');
    try {
      await writeFile(configPath, JSON.stringify({ providerKind: 'openai', llm: { apiUrl: 'https://llm.example/chat', model: 'test-model' } }));
      expect(() => loadConfig({ configPath, env: {}, requireLlm: true })).toThrow(/apiKey/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
