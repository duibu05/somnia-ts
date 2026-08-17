# 详细设计:Context Manager (S7)

## 1. 接口

```ts
// src/context/types.ts
export interface ContextManager {
  /** 是否需要压缩 */
  needsCompaction(messages: Message[]): boolean;
  /** 估算 token 数 */
  estimate(messages: Message[]): number;
  /**
   * 压缩。如果已 < 阈值,原样返回。
   * 返回值会替换整个 messages 数组。
   */
  compact(messages: Message[], provider: Provider): Promise<Message[]>;
}

export const ContextDefaults = {
  maxTokens: 8000,
  keepLastN: 10,
  keepSystem: true,
};
```

## 2. 估算算法

```ts
function estimateOne(msg: Message): number {
  let chars = 0;
  if (typeof msg.content === 'string') chars += msg.content.length;
  if (msg.role === 'assistant' && msg.tool_calls) {
    chars += msg.tool_calls.reduce((acc, c) => acc + c.name.length + c.arguments.length + 16, 0);
  }
  if (msg.role === 'tool') chars += (msg.content?.length ?? 0) + 24;
  return Math.ceil(chars / 4);   // 1 token ≈ 4 chars (English)
}
```

返回 `Σ estimateOne(msg)`。

**简化假设**:本 MVP 不处理 tiktoken。Mermaid 项目中远端 LLM 还会再算一次,但即便粗估够用——目的是"知道什么时候触发压缩",不是精准计费。

## 3. 压缩算法

### 3.1 输入/输出

- **输入**:`Message[]`(超阈值)
- **输出**:`Message[]`(短得多)

### 3.2 算法

```ts
async function compact(messages, provider) {
  if (estimate(messages) <= maxTokens) return messages;

  // 1. 拆:保留 system + 最后 N 条;其它归入 toSummarize
  const sys = keepSystem ? messages.filter(m => m.role === 'system') : [];
  const rest = messages.filter(m => m.role !== 'system');
  const keep = rest.slice(-keepLastN);          // 最近 N 条
  const drop = rest.slice(0, -keepLastN);        // 老的

  if (drop.length === 0) return messages;

  // 2. 摘要请求:调一次 provider
  const summaryEvents: string[] = [];
  for await (const ev of provider.chat(
    [
      { role: 'system', content: 'You are a concise conversation summarizer.' },
      { role: 'user', content: formatForSummary(drop) }
    ],
    [],
    { summarize: true }
  )) {
    if (ev.kind === 'text_delta') summaryEvents.push(ev.text);
  }
  const summary = summaryEvents.join('').trim() || '(empty summary)';

  // 3. 重组:system + 一条摘要 user + keep
  const summaryMsg: Message = {
    role: 'user',
    content: `[Conversation Summary]\n${summary}\n[End Summary]`
  };
  const asstAck: Message = {
    role: 'assistant',
    content: 'Understood. I will use this summary as context.'
  };

  return [...sys, summaryMsg, asstAck, ...keep];
}
```

> 设计取舍:用 `user`+`assistant` 配对存放"摘要上下文",**比塞进 system 更稳**(很多 LLM 对 system 注入更敏感)。

### 3.3 fallback

如果 `provider.chat` 在 summarize 模式抛错,我们**不退化到截断**(用户少看到一次失败)。改成:重新尝试一次不带 `summarize` 的 chat。如果还失败,把 `drop` 折叠成一句 `"[Earlier conversation elided]"`。

## 4. 触发时机

`AgentLoop.runOnce` 在调用 provider 之前**先调 `needsCompaction`**。这意味着:
- 第 1 轮(任何长度都不压缩,因为 conversations 刚开始)
- 第 2 轮开始,只要超阈值就在每轮开始压缩

## 5. 测试

- **estimate**:UT-T-01 ~ 05
- **compact 算法**:UT-C-01 ~ 05
- **集成**:IT-CO-01, IT-CO-02

## 6. 不在本模块

- Provider 的实际摘要能力(它返回固定 mock 字符串,真实 LLM 时再换)
- UI 上的 token 显示(用 `estimate` 函数即可,在 S2 做)
