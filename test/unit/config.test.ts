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
    expect(defaults.providerKind).toBe('mock');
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
});
