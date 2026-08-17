import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { v4 as uuid } from 'uuid';
import type { Message } from '../types.js';

export interface SessionData {
  id: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
}

export interface SessionStore {
  save(messages: Message[]): Promise<void>;
  load(id: string): Promise<Message[]>;
  list(): Promise<{ id: string; updatedAt: string }[]>;
  delete(id: string): Promise<void>;
  currentId(): string;
}

export class NotFoundError extends Error {
  constructor(public readonly id: string) { super(`session not found: ${id}`); this.name = 'NotFoundError'; }
}

export class FsSessionStore implements SessionStore {
  private readonly path: string;
  private readonly id: string;

  constructor(opts: { dir: string; id?: string }) {
    fs.mkdir(opts.dir, { recursive: true }).catch(() => {});
    this.id = opts.id ?? uuid();
    this.path = path.join(opts.dir, `${this.id}.json`);
  }

  currentId() { return this.id; }

  async save(messages: Message[]): Promise<void> {
    let createdAt: string;
    try {
      const raw = await fs.readFile(this.path, 'utf8');
      createdAt = JSON.parse(raw).createdAt;
    } catch {
      createdAt = new Date().toISOString();
    }
    const data: SessionData = {
      id: this.id,
      createdAt,
      updatedAt: new Date().toISOString(),
      messages,
    };
    const tmp = `${this.path}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2));
    await fs.rename(tmp, this.path);
  }

  async load(id: string): Promise<Message[]> {
    const p = path.join(path.dirname(this.path), `${id}.json`);
    try {
      const raw = await fs.readFile(p, 'utf8');
      const data = JSON.parse(raw) as SessionData;
      return data.messages;
    } catch (e: any) {
      if (e.code === 'ENOENT') throw new NotFoundError(id);
      throw e;
    }
  }

  async list(): Promise<{ id: string; updatedAt: string }[]> {
    const dir = path.dirname(this.path);
    let entries: string[];
    try { entries = await fs.readdir(dir); } catch { return []; }
    const out: { id: string; updatedAt: string }[] = [];
    for (const e of entries) {
      if (!e.endsWith('.json') || e.endsWith('.tmp')) continue;
      try {
        const data = JSON.parse(await fs.readFile(path.join(dir, e), 'utf8')) as SessionData;
        out.push({ id: data.id, updatedAt: data.updatedAt });
      } catch { /* skip corrupt */ }
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async delete(id: string): Promise<void> {
    const p = path.join(path.dirname(this.path), `${id}.json`);
    await fs.unlink(p).catch(() => {});
  }
}

/** In-memory store — used by tests and as a drop-in replacement. */
export class InMemorySessionStore implements SessionStore {
  private sessions = new Map<string, Message[]>();
  private id = uuid();

  currentId() { return this.id; }

  async save(messages: Message[]): Promise<void> {
    this.sessions.set(this.id, [...messages]);
  }

  async load(id: string): Promise<Message[]> {
    const m = this.sessions.get(id);
    if (!m) throw new NotFoundError(id);
    return [...m];
  }

  async list(): Promise<{ id: string; updatedAt: string }[]> {
    return Array.from(this.sessions.keys()).filter(Boolean).map(id => ({ id, updatedAt: new Date().toISOString() }));
  }

  async delete(id: string): Promise<void> { this.sessions.delete(id); }
}
