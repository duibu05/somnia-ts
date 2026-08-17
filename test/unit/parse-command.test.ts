import { describe, it, expect } from 'vitest';
import { parseInput } from '../../src/commands/parse.js';

describe('parseInput (UT-P)', () => {
  it('UT-P-01: plain text → text', () => {
    expect(parseInput('hello')).toEqual({ kind: 'text', content: 'hello' });
  });

  it('UT-P-02: /help → cmd', () => {
    expect(parseInput('/help')).toEqual({ kind: 'cmd', name: 'help', args: '' });
  });

  it('UT-P-03: /resume abcd', () => {
    expect(parseInput('/resume abcd')).toEqual({ kind: 'cmd', name: 'resume', args: 'abcd' });
  });

  it('UT-P-04: /compact extra', () => {
    expect(parseInput('/compact extra')).toEqual({ kind: 'cmd', name: 'compact', args: 'extra' });
  });

  it('UT-P-05: empty string → text with empty content', () => {
    expect(parseInput('')).toEqual({ kind: 'text', content: '' });
  });

  it('UT-P-06: unknown slash', () => {
    expect(parseInput('/foo bar')).toEqual({ kind: 'cmd', name: 'foo', args: 'bar' });
  });

  it('UT-P-07: leading whitespace ignored', () => {
    expect(parseInput('   /help   ')).toEqual({ kind: 'cmd', name: 'help', args: '' });
  });
});
