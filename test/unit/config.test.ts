import { describe, expect, it } from 'vitest';
import { defaults, loadConfig } from '../../src/config.js';

describe('Config', () => {
  it('uses small, agent-focused defaults', () => {
    expect(defaults).toMatchObject({ maxTokens: 8_000, keepLastN: 10, maxIterations: 25, bashTimeoutMs: 30_000, autoAllowTools: ['Read'] });
  });

  it('reads LLM configuration and environment overrides without network access', async () => {
    const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
    const path = await import('node:path');
    const os = await import('node:os');
    const dir = await mkdtemp(path.join(os.tmpdir(), 'somnia-config-'));
    const configPath = path.join(dir, 'somnia.config.json');
    try {
      await writeFile(configPath, JSON.stringify({ llm: { apiUrl: 'https://llm.example/chat', model: 'core-model' }, maxTokens: 100 }));
      const config = loadConfig({ configPath, env: { SOMNIA_LLM_API_KEY: 'test-key', SOMNIA_MAX_TOKENS: '200' }, requireLlm: true });
      expect(config.llm).toEqual({ apiUrl: 'https://llm.example/chat', apiKey: 'test-key', model: 'core-model' });
      expect(config.maxTokens).toBe(200);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('rejects an incomplete production LLM configuration', () => {
    expect(() => loadConfig({ configPath: '/missing-config.json', env: {}, requireLlm: true })).toThrow(/apiUrl/);
  });
});
