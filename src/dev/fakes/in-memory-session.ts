import { v4 as uuid } from 'uuid';
import type { Message } from '../../types.js';
import { NotFoundError, type SessionStore } from '../../session/store.js';

/** Test/development-only SessionStore implementation that never touches disk. */
export class InMemorySessionStore implements SessionStore {
  private sessions = new Map<string, Message[]>();
  private id = uuid();

  currentId() { return this.id; }
  async save(messages: Message[]): Promise<void> { this.sessions.set(this.id, [...messages]); }
  async load(id: string): Promise<Message[]> {
    const messages = this.sessions.get(id);
    if (!messages) throw new NotFoundError(id);
    return [...messages];
  }
  async resume(id: string): Promise<Message[]> {
    const messages = await this.load(id);
    this.id = id;
    return messages;
  }
  async list(): Promise<{ id: string; updatedAt: string }[]> {
    return [...this.sessions.keys()].map(id => ({ id, updatedAt: new Date().toISOString() }));
  }
  async delete(id: string): Promise<void> { this.sessions.delete(id); }
}
