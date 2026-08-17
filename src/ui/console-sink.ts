import type { LoopEventSink } from '../types.js';

/**
 * A non-Ink sink used by headless mode and tests.
 * Streams events as JSON lines to a writer (default: stdout).
 */
export class ConsoleSink implements LoopEventSink {
  private buffer: string[] = [];
  constructor(private readonly write: (s: string) => void = (s) => process.stdout.write(s)) {}

  emit(event: any): void {
    this.buffer.push(JSON.stringify(event));
    this.write(`${JSON.stringify(event)}\n`);
  }
  drained(): string[] { return [...this.buffer]; }
}
