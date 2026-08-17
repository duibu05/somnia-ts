/**
 * Somnia CLI — central type definitions.
 *
 * The whole system revolves around Message[].
 * - UI renders it.
 * - Agent Loop mutates it.
 * - Provider consumes it.
 * - Tools produce results appended to it.
 * - Session Store serializes it.
 */

// ─── Messages ────────────────────────────────────────────────────────────────

export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface ToolCall {
  id: string;                 // unique within assistant message
  name: string;               // matches Tool.name in registry
  arguments: string;          // ALWAYS JSON-encoded string (matches real LLM APIs)
}

export interface MessageSystem {
  role: 'system';
  content: string;
}

export interface MessageUser {
  role: 'user';
  content: string;
}

export interface MessageAssistant {
  role: 'assistant';
  content: string;            // visible text delta accumulation
  tool_calls?: ToolCall[];    // present iff LLM decided to invoke tools
}

export interface MessageTool {
  role: 'tool';
  tool_call_id: string;       // matches ToolCall.id from assistant
  content: string;            // stringified tool result
  is_error?: boolean;
}

export type Message = MessageSystem | MessageUser | MessageAssistant | MessageTool;

// ─── Tools ───────────────────────────────────────────────────────────────────

export interface JSONSchema {
  type: 'object';
  required?: string[];
  properties: Record<string, { type: 'string' | 'number' | 'boolean'; description?: string }>;
}

export interface ExecutionContext {
  signal?: AbortSignal;
  cwd?: string;
}

export interface ToolResult {
  content: string;
  is_error?: boolean;
}

export interface Tool {
  name: string;
  description: string;
  inputSchema: JSONSchema;
  requiresPermission: boolean;
  execute(args: any, ctx: ExecutionContext): Promise<ToolResult>;
}

// JSON-Schema for Provider (OpenAI/Anthropic compatible tool format)
export interface ToolSchema {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: JSONSchema;
  };
}

// ─── Provider ────────────────────────────────────────────────────────────────

export type StreamEvent =
  | { kind: 'text_delta'; text: string }
  | { kind: 'tool_call'; call: ToolCall }
  | { kind: 'done'; finish_reason: 'stop' | 'tool_use' }
  | { kind: 'error'; error: Error };

export interface ChatOptions {
  signal?: AbortSignal;
  /** When true, provider should produce a short summary of the conversation. */
  summarize?: boolean;
}

export interface Provider {
  chat(
    messages: Message[],
    tools: Tool[],
    options?: ChatOptions
  ): AsyncIterable<StreamEvent>;
}

// ─── Agent Loop events (to UI) ───────────────────────────────────────────────

export type LoopEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call_start'; call: ToolCall }
  | { type: 'tool_call_end'; callId: string; result: ToolResult }
  | { type: 'message_snapshot'; message: Message }
  | { type: 'compaction'; beforeTokens: number; afterTokens: number }
  | { type: 'permission_request'; tool: string; args: any }
  | { type: 'error'; error: Error };

export interface LoopEventSink {
  emit(event: LoopEvent): void;
}

// ─── Permission ───────────────────────────────────────────────────────────────

export type Decision = { kind: 'allow' } | { kind: 'deny'; reason?: string };

export interface PermissionGate {
  ask(toolName: string, args: any): Promise<Decision>;
}

// ─── Commands ─────────────────────────────────────────────────────────────────

export interface ParsedInput {
  kind: 'text' | 'cmd';
  content?: string;   // when kind === 'text'
  name?: string;      // when kind === 'cmd'
  args?: string;      // when kind === 'cmd'
}

// ─── Errors ───────────────────────────────────────────────────────────────────

export class ToolError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
    this.name = 'ToolError';
  }
}

export class ValidationError extends ToolError {
  constructor(message: string) { super(message, 'VALIDATION'); this.name = 'ValidationError'; }
}

export class UnknownToolError extends ToolError {
  constructor(name: string) { super(`unknown tool: ${name}`, 'UNKNOWN_TOOL'); this.name = 'UnknownToolError'; }
}

export class MaxIterationsError extends Error {
  constructor(public readonly limit: number) {
    super(`agent loop exceeded ${limit} iterations`);
    this.name = 'MaxIterationsError';
  }
}
