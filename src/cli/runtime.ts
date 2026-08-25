import * as readline from 'node:readline';
import type { Config } from '../config.js';
import { defaultToolRegistry } from '../tools/index.js';
import { StdioPermissionGate } from '../permission/gate.js';
import { SimpleContextManager } from '../context/compact.js';
import { AgentLoop } from '../agent/loop.js';
import type { LoopEvent, LoopEventSink, Provider } from '../types.js';

class TerminalSink implements LoopEventSink {
  private streaming = false;

  emit(event: LoopEvent): void {
    switch (event.type) {
      case 'message_snapshot':
        if (event.message.role === 'user') process.stdout.write(`\nuser> ${event.message.content}\n`);
        if (event.message.role === 'assistant' && !event.message.tool_calls) {
          if (!this.streaming) process.stdout.write(`assistant> ${event.message.content}\n`);
          else process.stdout.write('\n');
          this.streaming = false;
        }
        break;
      case 'text_delta':
        if (!this.streaming) { process.stdout.write('assistant> '); this.streaming = true; }
        process.stdout.write(event.text);
        break;
      case 'tool_call_start':
        if (this.streaming) { process.stdout.write('\n'); this.streaming = false; }
        process.stdout.write(`tool> ${event.call.name} ${event.call.arguments}\n`);
        break;
      case 'tool_call_end':
        process.stdout.write(`tool-result> ${event.result.is_error ? 'error: ' : ''}${event.result.content}\n`);
        break;
      case 'compaction':
        process.stdout.write(`context> compacted ${event.beforeTokens} → ${event.afterTokens} tokens\n`);
        break;
      case 'permission_request':
        break;
      case 'error':
        process.stderr.write(`error> ${event.error.message}\n`);
        break;
    }
  }
}

/** Minimal terminal host around the AgentLoop. */
export async function runCli(cfg: Config, provider: Provider): Promise<void> {
  const tools = defaultToolRegistry({ bash: { defaultTimeoutMs: cfg.bashTimeoutMs } });
  const permission = new StdioPermissionGate({ autoAllow: cfg.autoAllowTools });
  const context = new SimpleContextManager({ maxTokens: cfg.maxTokens, keepLastN: cfg.keepLastN });
  const loop = new AgentLoop({ provider, tools, permission, context, sink: new TerminalSink(), config: { maxIterations: cfg.maxIterations } });
  const input = readline.createInterface({ input: process.stdin, terminal: process.stdin.isTTY });

  for await (const line of input) {
    const trimmed = line.trim();
    if (trimmed === '/exit' || trimmed === '/quit') break;
    if (!trimmed) continue;
    try { await loop.runOnce(line); }
    catch (error) { process.stderr.write(`error> ${(error as Error).message}\n`); }
  }
  input.close();
}
