export type UiItem =
  | { id: string; kind: 'user'; content: string }
  | { id: string; kind: 'assistant'; content: string }
  | { id: string; kind: 'tool_call'; tool: string; args: any; result?: { content: string; is_error?: boolean } }
  | { id: string; kind: 'system'; content: string };

export interface ActiveTool {
  tool: string;
  args: any;
  toolCallId: string;
}

export interface UiState {
  history: UiItem[];
  streamingText: string;
  activeTool?: ActiveTool;
  pendingPermission?: { tool: string; args: any };
  running: boolean;
  errorMessage?: string;
}

export const initialUiState: UiState = {
  history: [],
  streamingText: '',
  running: false,
};

let counter = 0;
export const newId = (): string => `i-${++counter}`;

export type UiAction =
  | { type: 'SUBMIT' }
  | { type: 'STREAMING_APPEND'; text: string }
  | { type: 'STREAMING_FINALIZE' }
  | { type: 'TOOL_START'; tool: string; args: any; toolCallId: string }
  | { type: 'TOOL_END'; toolCallId: string; result: { content: string; is_error?: boolean } }
  | { type: 'PUSH_USER'; content: string }
  | { type: 'PUSH_ASSISTANT'; content: string }
  | { type: 'PUSH_SYSTEM'; content: string }
  | { type: 'PUSH_TOOL_CALL'; tool: string; args: any }
  | { type: 'PERMISSION_REQUEST'; tool: string; args: any }
  | { type: 'PERMISSION_RESOLVE' }
  | { type: 'CLEAR' }
  | { type: 'ERROR'; error: string }
  | { type: 'RUNNING'; value: boolean };

function mkUser(content: string): UiItem   { return { id: newId(), kind: 'user',       content }; }
function mkAssistant(content: string): UiItem { return { id: newId(), kind: 'assistant',  content }; }
function mkSystem(content: string): UiItem  { return { id: newId(), kind: 'system',     content }; }
function mkToolCall(tool: string, args: any, result?: { content: string; is_error?: boolean }): UiItem {
  return { id: newId(), kind: 'tool_call', tool, args, ...(result !== undefined ? { result } : {}) };
}

export function reducer(state: UiState, action: UiAction): UiState {
  switch (action.type) {
    case 'SUBMIT':
      return { ...state, running: true };
    case 'STREAMING_APPEND':
      return { ...state, streamingText: state.streamingText + action.text };
    case 'STREAMING_FINALIZE': {
      const items: UiItem[] = state.streamingText.length > 0
        ? [...state.history, mkAssistant(state.streamingText)]
        : [...state.history];
      return { ...state, history: items, streamingText: '', activeTool: undefined };
    }
    case 'TOOL_START':
      return { ...state, activeTool: { tool: action.tool, args: action.args, toolCallId: action.toolCallId } };
    case 'TOOL_END': {
      if (!state.activeTool || state.activeTool.toolCallId !== action.toolCallId) {
        return state;
      }
      const items: UiItem[] = [...state.history, mkToolCall(state.activeTool.tool, state.activeTool.args, action.result)];
      return { ...state, history: items, activeTool: undefined };
    }
    case 'PUSH_USER':
      return { ...state, history: [...state.history, mkUser(action.content)] };
    case 'PUSH_ASSISTANT':
      return { ...state, history: [...state.history, mkAssistant(action.content)] };
    case 'PUSH_SYSTEM':
      return { ...state, history: [...state.history, mkSystem(action.content)] };
    case 'PUSH_TOOL_CALL':
      return { ...state, history: [...state.history, mkToolCall(action.tool, action.args)] };
    case 'PERMISSION_REQUEST':
      return { ...state, pendingPermission: { tool: action.tool, args: action.args } };
    case 'PERMISSION_RESOLVE':
      return { ...state, pendingPermission: undefined };
    case 'CLEAR':
      return { ...state, history: [], streamingText: '', activeTool: undefined, pendingPermission: undefined, errorMessage: undefined };
    case 'ERROR':
      return { ...state, errorMessage: action.error, running: false };
    case 'RUNNING':
      return { ...state, running: action.value };
  }
}
