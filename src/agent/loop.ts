import type {
  Provider, Tool, ToolCall, ToolResult, Message,
  ParsedInput, LoopEvent, LoopEventSink, Decision, PermissionGate, JSONSchema, ToolSchema,
} from '../types.js';
import { MaxIterationsError } from '../types.js';
import { SimpleContextManager, ContextManager } from '../context/compact.js';
import { defaultToolRegistry, ToolRegistry } from '../tools/index.js';

export interface AgentLoopDeps {
  provider: Provider;
  tools: ToolRegistry;
  permission: PermissionGate;
  session: import('../session/store.js').SessionStore;
  context?: ContextManager;
  sink: LoopEventSink;
  config?: Partial<{ maxIterations: number }>;
}

/**
 * AgentLoop — the central orchestrator.
 *
 * Heart of Somnia. Reads user input → asks Provider for response →
 * if response has tool_calls, executes them (with permission gate) →
 * feeds tool results back to Provider → repeats until Provider says "done".
 *
 * Pure orchestration: no IO of its own except calling tools.
 */
export class AgentLoop {
  readonly provider: Provider;
  readonly tools: ToolRegistry;
  readonly permission: PermissionGate;
  readonly session: import('../session/store.js').SessionStore;
  readonly context: ContextManager;
  readonly sink: LoopEventSink;
  readonly maxIterations: number;

  /** In-memory cumulative message list (mirrors what's saved to session). */
  messages: Message[] = [];

  constructor(deps: AgentLoopDeps) {
    this.provider = deps.provider;
    this.tools = deps.tools;
    this.permission = deps.permission;
    this.session = deps.session;
    this.context = deps.context ?? new SimpleContextManager({ maxTokens: 8000, keepLastN: 10 });
    this.sink = deps.sink;
    this.maxIterations = deps.config?.maxIterations ?? 25;
  }

  async runOnce(input: ParsedInput, signal?: AbortSignal): Promise<void> {
    // Command dispatch belongs to the caller. Never let a meta command consume
    // a provider script or become a conversation turn.
    if (input.kind === 'cmd') return;

    // ── text input: append user message ────────────────────────────────
    if (input.kind === 'text') {
      const userMsg: Message = { role: 'user', content: input.content ?? '' };
      this.messages.push(userMsg);
      this.sink.emit({ type: 'message_snapshot', message: userMsg });
      await this.safeSave();
    }

    // ── iteration loop ─────────────────────────────────────────────────
    for (let iteration = 0; iteration < this.maxIterations; iteration++) {
      if (signal?.aborted) return;

      // Compaction check
      if (this.context.needsCompaction(this.messages)) {
        const before = this.context.estimate(this.messages);
        this.messages = await this.context.compact(this.messages, this.provider);
        const after = this.context.estimate(this.messages);
        this.sink.emit({ type: 'compaction', beforeTokens: before, afterTokens: after });
      }

      // Stream response from provider
      let assistantMsg: Message;
      try {
        assistantMsg = await this.consumeStream(signal);
      } catch (err) {
        this.sink.emit({ type: 'error', error: err as Error });
        throw err;
      }
      this.messages.push(assistantMsg);
      this.sink.emit({ type: 'message_snapshot', message: assistantMsg });
      await this.safeSave();

      const calls: ToolCall[] = (assistantMsg.role === 'assistant' ? (assistantMsg.tool_calls ?? []) : []);
      if (calls.length === 0) {
        return;     // no tools → done
      }

      // ── execute each tool call serially ───────────────────────────
      for (const call of calls) {
        if (signal?.aborted) return;
        this.sink.emit({ type: 'tool_call_start', call });

        let result: ToolResult;
        try {
          const tool = this.tools.get(call.name);
          const args = this.safeParseArgs(call.arguments);
          if (tool.requiresPermission) {
            this.sink.emit({ type: 'permission_request', tool: call.name, args });
            const decision: Decision = await this.permission.ask(call.name, args);
            if (decision.kind === 'deny') {
              result = {
                content: `denied by user${decision.reason ? `: ${decision.reason}` : ''}`,
                is_error: true,
              };
            } else {
              result = await tool.execute(args, { signal });
            }
          } else {
            result = await tool.execute(args, { signal });
          }
        } catch (err) {
          result = {
            content: `${(err as Error).name}: ${(err as Error).message}`,
            is_error: true,
          };
        }

        this.sink.emit({ type: 'tool_call_end', callId: call.id, result });
        const toolMsg: Message = {
          role: 'tool',
          tool_call_id: call.id,
          content: result.content,
          is_error: result.is_error,
        };
        this.messages.push(toolMsg);
        this.sink.emit({ type: 'message_snapshot', message: toolMsg });
        await this.safeSave();
      }
      // loop continues with LLM seeing tool results
    }

    throw new MaxIterationsError(this.maxIterations);
  }

  /** Manual compaction (driven by /compact command). */
  async compactNow(): Promise<{ before: number; after: number }> {
    const before = this.context.estimate(this.messages);
    this.messages = await this.context.compact(this.messages, this.provider);
    const after = this.context.estimate(this.messages);
    await this.safeSave();
    this.sink.emit({ type: 'compaction', beforeTokens: before, afterTokens: after });
    return { before, after };
  }

  /** Clear the in-memory conversation; persistence is handled by the caller. */
  clearMessages(): void {
    this.messages = [];
  }

  private async consumeStream(signal?: AbortSignal): Promise<Message> {
    let content = '';
    const tool_calls: ToolCall[] = [];

    const stream = this.provider.chat(
      this.messages,
      this.tools.toArray(),
      signal ? { signal } : {},
    );

    for await (const ev of stream) {
      if (signal?.aborted) break;
      switch (ev.kind) {
        case 'text_delta':
          content += ev.text;
          this.sink.emit({ type: 'text_delta', text: ev.text });
          break;
        case 'tool_call':
          tool_calls.push(ev.call);
          break;
        case 'done':
          // nothing to do — finish_reason informs outer code
          break;
        case 'error':
          throw ev.error;
      }
    }

    return {
      role: 'assistant',
      content,
      tool_calls: tool_calls.length ? tool_calls : undefined,
    };
  }

  private safeParseArgs(s: string): any {
    try {
      return JSON.parse(s);
    } catch (e) {
      throw new Error(`ToolArgsParseError: ${(e as Error).message}`);
    }
  }

  private async safeSave(): Promise<void> {
    try { await this.session.save(this.messages); }
    catch { /* swallow — disk failure shouldn't block conversation */ }
  }
}
