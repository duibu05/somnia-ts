import { describe, it, expect } from 'vitest';
import { FakePermissionGate } from '../../src/dev/fakes/permission.js';
import { StdioPermissionGate } from '../../src/permission/gate.js';
import { Readable } from 'node:stream';

describe('Permission Gate (UT-PG)', () => {
  describe('FakePermissionGate', () => {
    it('UT-PG-01: returns preset allow', async () => {
      const g = new FakePermissionGate();
      g.plan = [{ kind: 'allow' }];
      const d = await g.ask('Write', { file_path: '/x' });
      expect(d.kind).toBe('allow');
    });

    it('UT-PG-02: returns preset deny', async () => {
      const g = new FakePermissionGate();
      g.plan = [{ kind: 'deny', reason: 'no' }];
      const d = await g.ask('Write', { file_path: '/x' });
      expect(d.kind).toBe('deny');
      if (d.kind !== 'allow') expect(d.reason!).toBe('no');
    });

    it('UT-PG-04: empty plan defaults to deny', async () => {
      const g = new FakePermissionGate();
      const d = await g.ask('Write', {});
      expect(d.kind).toBe('deny');
    });
  });

  describe('StdioPermissionGate (autoAllow)', () => {
    it('UT-PG-S1: autoAllow list short-circuits to allow without reading stdin', async () => {
      const fakeStdin = Readable.from([]);
      const g = new StdioPermissionGate({ stdin: fakeStdin, stdout: false, autoAllow: ['Read'] });
      const d = await g.ask('Read', { file_path: '/x' });
      expect(d.kind).toBe('allow');
    });

    it('UT-PG-S2: prompt answer "y" → allow', async () => {
      const fakeStdin = Readable.from(['y\n']);
      const g = new StdioPermissionGate({ stdin: fakeStdin, stdout: false, autoAllow: [] });
      const d = await g.ask('Write', { file_path: '/x' });
      expect(d.kind).toBe('allow');
    });

    it('UT-PG-S3: prompt answer "n" → deny', async () => {
      const fakeStdin = Readable.from(['n\n']);
      const g = new StdioPermissionGate({ stdin: fakeStdin, stdout: false, autoAllow: [] });
      const d = await g.ask('Write', { file_path: '/x' });
      expect(d.kind).toBe('deny');
    });

    it('UT-PG-S4: prompt empty / EOF → deny (safe default)', async () => {
      const fakeStdin = Readable.from([]);   // EOF immediately
      const g = new StdioPermissionGate({ stdin: fakeStdin, stdout: false, autoAllow: [] });
      const d = await g.ask('Write', {});
      expect(d.kind).toBe('deny');
    });
  });
});
