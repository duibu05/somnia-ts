import React, { useReducer, useState, useEffect } from 'react';
import { Box, Text, useInput, useApp } from 'ink';
import { reducer, initialUiState, type UiState } from './state.js';
import type { AgentLoop } from '../agent/loop.js';
import type { CommandUI } from '../commands/types.js';
import { parseInput } from '../commands/parse.js';
import { CommandRegistry } from '../commands/registry.js';
import * as H from '../commands/handlers/index.js';

export interface AppProps {
  loop: AgentLoop;
  sessionId: string;
  /** A registry of available commands — defaults to built-ins */
  commands?: CommandRegistry;
}

export const buildDefaultRegistry = (): CommandRegistry => {
  const r = new CommandRegistry();
  r.register(H.help);
  r.register(H.exit);
  r.register(H.quit);
  r.register(H.clear);
  r.register(H.tools);
  r.register(H.compact);
  r.register(H.resume);
  r.register(H.cost);
  return r;
};

export const App: React.FC<AppProps> = ({ loop, sessionId, commands }) => {
  const [state, dispatch] = useReducer(reducer, initialUiState);
  const [input, setInput] = useState('');
  const { exit } = useApp();
  const registry = commands ?? buildDefaultRegistry();

  // Build a CommandUI that talks back into our reducer
  const ui: CommandUI = {
    pushSystemMessage: (s) => { dispatch({ type: 'PUSH_SYSTEM', content: s }); },
    pushUserMessage: (s) => { dispatch({ type: 'PUSH_USER', content: s }); },
    clear: () => { dispatch({ type: 'CLEAR' }); },
    exit,
    loadSession: async () => { /* not supported in inline UI */ },
  };

  // Inject our reducer as the loop's sink
  useEffect(() => {
    const sink = (loop as any).sink as { emit: (e: any) => void };
    const origEmit = sink.emit;
    sink.emit = (e: any) => {
      switch (e.type) {
        case 'text_delta':           dispatch({ type: 'STREAMING_APPEND', text: e.text }); break;
        case 'message_snapshot':
          if (e.message.role === 'user') {
            dispatch({ type: 'PUSH_USER', content: (e.message as any).content });
          } else if (e.message.role === 'assistant') {
            // Will be filled by streaming finalize; suppress here
          } else if (e.message.role === 'tool') {
            // tool snapshot emitted after TOOL_END; handled by TOOL_END
          } else if (e.message.role === 'system') {
            // ignore for now
          }
          break;
        case 'tool_call_start':      dispatch({ type: 'TOOL_START', tool: e.call.name, args: JSON.parse(e.call.arguments), toolCallId: e.call.id }); break;
        case 'tool_call_end':        dispatch({ type: 'TOOL_END', toolCallId: e.callId, result: e.result }); break;
        case 'permission_request':   dispatch({ type: 'PERMISSION_REQUEST', tool: e.tool, args: e.args }); break;
        case 'compaction':           /* no-op for display */ break;
        case 'error':                dispatch({ type: 'ERROR', error: e.error.message }); break;
      }
      origEmit?.(e);
    };
    return () => { sink.emit = origEmit; };
  }, []);

  const submit = async (raw: string) => {
    if (raw.trim().length === 0) return;
    setInput('');
    const parsed = parseInput(raw);
    if (parsed.kind === 'cmd' && parsed.name) {
      const handler = registry.get(parsed.name);
      if (handler) {
        try { await handler.run(parsed.args ?? '', { loop: loop as any, session: loop.session, context: loop.context, ui, registry: registry as any }); }
        catch (e) { dispatch({ type: 'ERROR', error: (e as Error).message }); }
        return;
      } else {
        dispatch({ type: 'PUSH_SYSTEM', content: `unknown command: /${parsed.name}` });
        return;
      }
    }
    // text → loop
    try {
      dispatch({ type: 'PUSH_USER', content: parsed.content ?? '' });
      dispatch({ type: 'RUNNING', value: true });
      dispatch({ type: 'STREAMING_APPEND', text: '' }); // start streaming for visibility
      await loop.runOnce(parsed);
      dispatch({ type: 'STREAMING_FINALIZE' });
    } catch (e) {
      dispatch({ type: 'ERROR', error: (e as Error).message });
    } finally {
      dispatch({ type: 'RUNNING', value: false });
    }
  };

  useInput((input, key) => {
    if (key.return) { submit(input); setInput(''); return; }
    if (key.backspace || key.delete) { setInput(v => v.slice(0, -1)); return; }
    if (key.ctrl && input === 'c') { exit(); return; }
    if (input) { setInput(v => v + input); }
  });

  return (
    <Box flexDirection="column" paddingX={1}>
      <Text color="gray">Somnia · session <Text color="cyan">{sessionId.slice(0, 8)}</Text> · /help for commands</Text>
      <Box flexDirection="column" marginY={1}>
        {state.history.map(item => {
          if (item.kind === 'user') return <Text key={item.id}><Text color="green">❯ </Text>{item.content}</Text>;
          if (item.kind === 'assistant') return <Text key={item.id}><Text color="blue">◉ </Text>{item.content}</Text>;
          if (item.kind === 'tool_call') return <Text key={item.id}><Text color="yellow">⚙ {item.tool}</Text>{item.result ? (item.result.is_error ? <Text color="red"> → error</Text> : <Text color="gray"> → ok</Text>) : null}</Text>;
          if (item.kind === 'system') return <Text key={item.id} dimColor>· {item.content}</Text>;
          return null;
        })}
        {state.streamingText ? <Text><Text color="blue">◉ </Text>{state.streamingText}<Text color="gray">▌</Text></Text> : null}
        {state.errorMessage ? <Text color="red">! {state.errorMessage}</Text> : null}
      </Box>
      <Box borderStyle="round" paddingX={1}>
        <Text color="cyan">❯ </Text>
        <Text>{input}</Text>
        <Text color="gray">▌</Text>
      </Box>
    </Box>
  );
};

export default App;
