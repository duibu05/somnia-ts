# 详细设计:Session Store (S8)

## 1. 接口

```ts
// src/session/store.ts
export interface SessionStore {
  save(messages: Message[]): Promise<void>;          // upsert current session
  load(id: string): Promise<Message[]>;
  list(): Promise<{id: string; updatedAt: string}[]>;
  delete(id: string): Promise<void>;
  currentId(): string;
}

export interface SessionData {
  id: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
}
```

## 2. 文件系统布局

```
~/.somnia/
└── sessions/
    ├── a3f2c1e4-....json
    ├── b9e7d2f8-....json
    └── ...
```

每文件 = 一个完整 session。

## 3. `FsSessionStore` 实现

```ts
export class FsSessionStore implements SessionStore {
  private id: string;
  private path: string;

  constructor(opts: { dir: string; id?: string }) {
    fs.mkdirSync(opts.dir, { recursive: true });
    this.id = opts.id ?? randomUUID();
    this.path = path.join(opts.dir, `${this.id}.json`);
  }

  async save(messages: Message[]): Promise<void> {
    const data: SessionData = {
      id: this.id,
      createdAt: this.createdAt ?? (this.createdAt = new Date().toISOString()),
      updatedAt: new Date().toISOString(),
      messages,
    };
    // atomic write
    const tmp = `${this.path}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2));
    await fs.rename(tmp, this.path);
  }

  async load(id: string): Promise<Message[]> {
    const p = path.join(this.dir, `${id}.json`);
    try {
      const raw = await fs.readFile(p, 'utf8');
      const data = JSON.parse(raw);
      return data.messages;
    } catch (e: any) {
      if (e.code === 'ENOENT') throw new NotFoundError(id);
      throw e;
    }
  }

  async list(): Promise<{id:string; updatedAt:string}[]> {
    const entries = await fs.readdir(this.dir);
    const out = [];
    for (const e of entries) {
      if (!e.endsWith('.json')) continue;
      try {
        const data = JSON.parse(await fs.readFile(path.join(this.dir, e), 'utf8'));
        out.push({ id: data.id, updatedAt: data.updatedAt });
      } catch { /* skip corrupt */ }
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  currentId() { return this.id; }
  delete(id) { return fs.unlink(path.join(this.dir, `${id}.json`)).catch(() => {}); }
}
```

## 4. InMemorySessionStore(测试用)

```ts
export class InMemorySessionStore implements SessionStore {
  private sessions = new Map<string, Message[]>();
  private id = randomUUID();
  async save(m: Message[]) { this.sessions.set(this.id, m); }
  async load(id: string) {
    const m = this.sessions.get(id);
    if (!m) throw new NotFoundError(id);
    return m;
  }
  currentId() { return this.id; }
}
```

## 5. 启动时的 session 决策

`CLI entry` 决定 session id:

```ts
const sessionId = argv.resume
  ? argv.resume
  : (env.SOMNIA_SESSION_ID ?? randomUUID());

const sessionDir = path.join(os.homedir(), '.somnia', 'sessions');
const store = new FsSessionStore({ dir: sessionDir, id: sessionId });
```

如果 `--resume` 但 session 不存在 → 启动新 session 并警告。

## 6. Atomic write 行为

`writeFile`+`rename` 失败的两个风险:
- `rename` 跨设备:我们只在本机目录运行,所以 OK
- 进程在两次之间 kill:tmp 文件残留 → 下次启动清理

清理可以在 CLI 启动时 `readdir` 删 `*.json.tmp`。

## 7. JSON 编码风险

`Message` 中 `content: string` 安全。`tool_calls` 内 `arguments` 是 string(JSON-encoded)安全。
唯一坑:`Date` 不能直接 JSON 序列化,我们**用 ISO string**。

## 8. 不在本模块

- 消息可视化
- 多 session 切换(用 S9 命令做)
