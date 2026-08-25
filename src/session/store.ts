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
  /** Load an existing session and make it the target for future saves. */
  resume(id: string): Promise<Message[]>;
}

export class NotFoundError extends Error {
  constructor(public readonly id: string) { super(`session not found: ${id}`); this.name = 'NotFoundError'; }
}

export class FsSessionStore implements SessionStore {
  private id: string;
  private readonly dir: string;

  constructor(opts: { dir: string; id?: string }) {
    this.dir = opts.dir;
    this.id = opts.id ?? uuid();
  }

  private get path() { return path.join(this.dir, `${this.id}.json`); }

  currentId() { return this.id; }

  async save(messages: Message[]): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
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
    const p = path.join(this.dir, `${id}.json`);
    try {
      const raw = await fs.readFile(p, 'utf8');
      const data = JSON.parse(raw) as SessionData;
      return data.messages;
    } catch (e: any) {
      if (e.code === 'ENOENT') throw new NotFoundError(id);
      throw e;
    }
  }

  async resume(id: string): Promise<Message[]> {
    const messages = await this.load(id);
    this.id = id;
    return messages;
  }

  async list(): Promise<{ id: string; updatedAt: string }[]> {
    let entries: string[];
    try { entries = await fs.readdir(this.dir); } catch { return []; }
    const out: { id: string; updatedAt: string }[] = [];
    for (const e of entries) {
      if (!e.endsWith('.json') || e.endsWith('.tmp')) continue;
      try {
        const data = JSON.parse(await fs.readFile(path.join(this.dir, e), 'utf8')) as SessionData;
        out.push({ id: data.id, updatedAt: data.updatedAt });
      } catch { /* skip corrupt */ }
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async delete(id: string): Promise<void> {
    const p = path.join(this.dir, `${id}.json`);
    await fs.unlink(p).catch(() => {});
  }
}
