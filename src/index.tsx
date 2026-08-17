#!/usr/bin/env node
import React from 'react';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import { render, Box, Text } from 'ink';
import { parseCli, printHelp } from './cli/argv.js';
import { loadConfig, defaults } from './config.js';
import { FsSessionStore } from './session/store.js';
import { defaultToolRegistry } from './tools/index.js';
import { MockProvider } from './providers/mock.js';
import { loadScenario } from './providers/fixtures.js';
import { StdioPermissionGate } from './permission/gate.js';
import { SimpleContextManager } from './context/compact.js';
import { AgentLoop } from './agent/loop.js';
import { App, buildDefaultRegistry } from './ui/App.js';
import { ConsoleSink } from './ui/console-sink.js';
import type { LoopEventSink } from './types.js';
import { parseInput } from './commands/parse.js';

const VERSION = '0.1.0';

async function main() {
  const args = parseCli(process.argv.slice(2));

  if (args.help) { console.log(printHelp()); return; }
  if (args.version) { console.log(VERSION); return; }

  const cfg = loadConfig();
  const sessionDir = process.env.SOMNIA_SESSION_DIR ?? cfg.sessionDir;
  const session = new FsSessionStore({ dir: sessionDir, id: args.resume });

  // load existing messages if resuming
  if (args.resume) {
    try {
      const loaded = await session.load(args.resume);
      console.log(`(resumed session ${args.resume}, ${loaded.length} prior messages)`);
    } catch {
      console.log(`(no prior session with id ${args.resume}, starting fresh)`);
    }
  }

  const tools = defaultToolRegistry({ bash: { defaultTimeoutMs: cfg.bashTimeoutMs } });
  const provider = new MockProvider({ script: loadScenario(args.mockScenario ?? 'default') });
  const permission = new StdioPermissionGate({ autoAllow: cfg.autoAllowTools });
  const context = new SimpleContextManager({ maxTokens: cfg.maxTokens, keepLastN: cfg.keepLastN });

  if (args.headless) {
    // Plain stdin→loop mode (E2E and CI)
    const sink: LoopEventSink = new ConsoleSink();
    const loop = new AgentLoop({ provider, tools, permission, session, context, sink, config: { maxIterations: cfg.maxIterations } });

    const rl = readline.createInterface({ input: process.stdin });
    for await (const line of rl) {
      const raw = line + '';   // include newline semantics from input
      const trimmed = raw.trim();
      if (trimmed === '/exit' || trimmed === '/quit' || trimmed === 'exit' || trimmed === 'quit') break;
      const parsed = parseInput(raw);
      try {
        await loop.runOnce(parsed);
      } catch (e) {
        process.stderr.write(`error: ${(e as Error).message}\n`);
      }
    }
    rl.close();
    return;
  }

  // Ink mode
  const sink: LoopEventSink = { emit: () => {} };   // UI subscribes directly via dispatch in App
  const loop = new AgentLoop({ provider, tools, permission, session, context, sink, config: { maxIterations: cfg.maxIterations } });

  const app = render(<App loop={loop} sessionId={session.currentId()} commands={buildDefaultRegistry()} />);
  await app.waitUntilExit();
}

main().catch((e) => {
  console.error('somnia: fatal error:', (e as Error).message);
  process.exit(2);
});
