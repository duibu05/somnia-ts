#!/usr/bin/env node
import { parseCli, printHelp } from '../cli/argv.js';
import { runCli } from '../cli/runtime.js';
import { loadConfig } from '../config.js';
import { createMockProvider } from './mock/index.js';

function mockScenario(argv: string[]): string {
  const arg = argv.find(value => value.startsWith('--mock-scenario='));
  return arg?.slice('--mock-scenario='.length) || 'default';
}

async function main() {
  const args = parseCli(process.argv.slice(2));
  if (args.help) { console.log(`${printHelp()}\nDevelopment-only: --mock-scenario=<name>`); return; }
  if (args.version) { console.log('0.1.0'); return; }
  await runCli(args, loadConfig(), createMockProvider(mockScenario(process.argv.slice(2))));
}

main().catch(error => { console.error('somnia mock: fatal error:', (error as Error).message); process.exit(2); });
