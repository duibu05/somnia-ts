import * as os from 'node:os';
import * as path from 'node:path';
import * as fs from 'node:fs';

export type ProviderKind = 'openai';

export interface LlmConfig {
  /** Full OpenAI-compatible chat-completions endpoint. */
  apiUrl: string;
  apiKey: string;
  model: string;
}

export interface Config {
  maxTokens: number;
  keepLastN: number;
  maxIterations: number;
  bashTimeoutMs: number;
  readMaxBytes: number;
  sessionDir: string;
  autoAllowTools: string[];
  providerKind: ProviderKind;
  llm?: LlmConfig;
}

export const defaults: Config = {
  maxTokens: 8000,
  keepLastN: 10,
  maxIterations: 25,
  bashTimeoutMs: 30_000,
  readMaxBytes: 1_048_576,
  sessionDir: path.join(os.homedir(), '.somnia', 'sessions'),
  autoAllowTools: ['Read', 'Glob', 'Grep'],
  providerKind: 'openai',
};

interface FileConfig {
  providerKind?: ProviderKind;
  llm?: Partial<LlmConfig>;
  maxTokens?: number;
  keepLastN?: number;
  maxIterations?: number;
  bashTimeoutMs?: number;
  readMaxBytes?: number;
  sessionDir?: string;
  autoAllowTools?: string[];
}

function num(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
}

export function loadConfig(opts: { configPath?: string; env?: NodeJS.ProcessEnv; requireLlm?: boolean } = {}): Config {
  const env = opts.env ?? process.env;
  const configPath = opts.configPath ?? env.SOMNIA_CONFIG ?? path.join(process.cwd(), 'somnia.config.json');
  let file: FileConfig = {};
  if (fs.existsSync(configPath)) {
    try {
      file = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FileConfig;
    } catch (error) {
      throw new Error(`invalid Somnia config at ${configPath}: ${(error as Error).message}`);
    }
  }

  if (file.providerKind !== undefined && file.providerKind !== 'openai') {
    throw new Error(`invalid providerKind in ${configPath}: ${String(file.providerKind)}`);
  }

  const fileLlm = file.llm;
  const apiKey = env.SOMNIA_LLM_API_KEY ?? fileLlm?.apiKey;
  const llm = fileLlm && {
    apiUrl: fileLlm.apiUrl ?? '',
    apiKey: apiKey ?? '',
    model: fileLlm.model ?? '',
  };
  const providerKind = file.providerKind ?? defaults.providerKind;
  if (opts.requireLlm && (!llm?.apiUrl || !llm.apiKey || !llm.model)) {
    throw new Error('openai provider requires llm.apiUrl, llm.apiKey (or SOMNIA_LLM_API_KEY), and llm.model');
  }

  const envSession = env.SOMNIA_SESSION_DIR;
  const envAllow = env.SOMNIA_AUTO_ALLOW;

  return {
    ...defaults,
    maxTokens: num(env.SOMNIA_MAX_TOKENS, file.maxTokens ?? defaults.maxTokens),
    keepLastN: file.keepLastN ?? defaults.keepLastN,
    maxIterations: file.maxIterations ?? defaults.maxIterations,
    bashTimeoutMs: file.bashTimeoutMs ?? defaults.bashTimeoutMs,
    readMaxBytes: file.readMaxBytes ?? defaults.readMaxBytes,
    sessionDir: envSession ?? file.sessionDir ?? defaults.sessionDir,
    autoAllowTools: envAllow ? envAllow.split(',').map(s => s.trim()).filter(Boolean) : (file.autoAllowTools ?? defaults.autoAllowTools),
    providerKind,
    ...(llm ? { llm } : {}),
  };
}
