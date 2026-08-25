import React from 'react';
import * as readline from 'node:readline';
import { render } from 'ink';
import type { ParsedArgs } from './argv.js';
import type { Config } from '../config.js';
import { FsSessionStore } from '../session/store.js';
import { defaultToolRegistry } from '../tools/index.js';
import { StdioPermissionGate } from '../permission/gate.js';
import { SimpleContextManager } from '../context/compact.js';
import { AgentLoop } from '../agent/loop.js';
import { App, buildDefaultRegistry } from '../ui/App.js';
import { ConsoleSink } from '../ui/console-sink.js';
import type { CommandUI } from '../commands/types.js';
import { parseInput } from '../commands/parse.js';
import type { LoopEventSink, Message, Provider } from '../types.js';

/** Shared CLI runtime. Provider construction deliberately happens in an entry point. */
export async function runCli(args: ParsedArgs, cfg: Config, provider: Provider): Promise<void> {
  const session = new FsSessionStore({ dir: cfg.sessionDir, id: args.resume });
  let resumedMessages: Message[] = [];
  if (args.resume) {
    try {
      resumedMessages = await session.load(args.resume);
      console.log(`(resumed session ${args.resume}, ${resumedMessages.length} prior messages)`);
    } catch {
      console.log(`(no prior session with id ${args.resume}, starting fresh)`);
    }
  }
  const tools = defaultToolRegistry({ bash: { defaultTimeoutMs: cfg.bashTimeoutMs } });
  const permission = new StdioPermissionGate({ autoAllow: cfg.autoAllowTools });
  const context = new SimpleContextManager({ maxTokens: cfg.maxTokens, keepLastN: cfg.keepLastN });
  if (args.headless) {
    const sink: LoopEventSink = new ConsoleSink();
    const loop = new AgentLoop({ provider, tools, permission, session, context, sink, config: { maxIterations: cfg.maxIterations } });
    loop.messages = resumedMessages;
    const registry = buildDefaultRegistry();
    const ui: CommandUI = {
      pushSystemMessage: (text) => process.stdout.write(`${text}\n`),
      pushUserMessage: () => {}, clear: () => {}, exit: () => {},
      loadSession: async (id) => { loop.messages = await session.resume(id); },
    };
    const rl = readline.createInterface({ input: process.stdin });
    for await (const line of rl) {
      const trimmed = line.trim();
      if (trimmed === '/exit' || trimmed === '/quit' || trimmed === 'exit' || trimmed === 'quit') break;
      const parsed = parseInput(line);
      try {
        if (parsed.kind === 'cmd') {
          const handler = registry.get(parsed.name ?? '');
          if (!handler) { process.stderr.write(`unknown command: /${parsed.name ?? ''}\n`); continue; }
          await handler.run(parsed.args ?? '', { loop, session, context, ui, registry });
        } else await loop.runOnce(parsed);
      } catch (error) {
        process.stderr.write(`error: ${(error as Error).message}\n`);
      }
    }
    rl.close();
    return;
  }
  const sink: LoopEventSink = { emit: () => {} };
  const loop = new AgentLoop({ provider, tools, permission, session, context, sink, config: { maxIterations: cfg.maxIterations } });
  loop.messages = resumedMessages;
  const app = render(<App loop={loop} sessionId={session.currentId()} commands={buildDefaultRegistry()} />);
  await app.waitUntilExit();
}
