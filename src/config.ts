import * as os from 'node:os';
import * as path from 'node:path';

export interface Config {
  maxTokens: number;
  keepLastN: number;
  maxIterations: number;
  bashTimeoutMs: number;
  readMaxBytes: number;
  sessionDir: string;
  autoAllowTools: string[];
  providerKind: 'mock';
}

export const defaults: Config = {
  maxTokens: 8000,
  keepLastN: 10,
  maxIterations: 25,
  bashTimeoutMs: 30_000,
  readMaxBytes: 1_048_576,
  sessionDir: path.join(os.homedir(), '.somnia', 'sessions'),
  autoAllowTools: ['Read', 'Glob', 'Grep'],
  providerKind: 'mock',
};

function num(envName: string, fallback: number): number {
  const raw = process.env[envName];
  if (!raw) return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}

export function loadConfig(): Config {
  const envSession = process.env.SOMNIA_SESSION_DIR;
  const envAllow = process.env.SOMNIA_AUTO_ALLOW;

  return {
    ...defaults,
    maxTokens: num('SOMNIA_MAX_TOKENS', defaults.maxTokens),
    sessionDir: envSession ?? defaults.sessionDir,
    autoAllowTools: envAllow ? envAllow.split(',').map(s => s.trim()).filter(Boolean) : defaults.autoAllowTools,
  };
}
