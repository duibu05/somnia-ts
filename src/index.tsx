#!/usr/bin/env node
import { parseCli, printHelp } from './cli/argv.js';
import { runCli } from './cli/runtime.js';
import { loadConfig } from './config.js';
import { OpenAICompatibleProvider } from './providers/openai.js';

const VERSION = '0.1.0';

async function main() {
  const args = parseCli(process.argv.slice(2));
  if (args.help) { console.log(printHelp()); return; }
  if (args.version) { console.log(VERSION); return; }
  const cfg = loadConfig({ requireLlm: true });
  await runCli(args, cfg, new OpenAICompatibleProvider(cfg.llm!));
}

main().catch((error) => {
  console.error('somnia: fatal error:', (error as Error).message);
  process.exit(2);
});
