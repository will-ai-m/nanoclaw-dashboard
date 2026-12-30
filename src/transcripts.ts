/**
 * Transcript index — per-file usage and trigger summaries of the Claude Code
 * JSONL transcripts under <dataDir>/v2-sessions/<agentGroupId>/.claude-shared.
 *
 * Transcripts only grow, and the dashboard runs inside the NanoClaw process, so
 * each file is read once and then only for the bytes appended since. A file
 * that shrank or was replaced (new inode) is read again from the start.
 */
import { closeSync, openSync, readSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

import { trackEntry, unescapeXml, type Run, type TranscriptEntry } from './runs.js';

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
}

export interface RawUsage {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
}

/** What woke the agent: a chat message (named by destination) or a scheduled task. */
export type Trigger = { kind: 'message'; from: string } | { kind: 'task'; prompt: string };

export interface ApiCall {
  model: string;
  timestamp: string;
  usage: Usage;
}

export interface Transcript {
  agentGroupId: string;
  /** Claude Code session id (the transcript's own, not NanoClaw's `sess-…`). */
  sessionId: string;
  /** Set for subagent transcripts. */
  subagentId: string | null;
  startTime: string;
  endTime: string;
  /** Distinct triggers, in order of first appearance. */
  triggers: Trigger[];
  /**
   * API calls by message id. Claude Code writes one `assistant` entry per
   * content block, repeating the call's usage on each; while streaming, early
   * entries can carry partial counts, so the last entry wins.
   */
  calls: Map<string, ApiCall>;
  /** Oldest first. A subagent has one. */
  runs: Run[];
}

interface CacheEntry {
  ino: number;
  offset: number;
  triggerKeys: Set<string>;
  transcript: Transcript;
}

const PROJECT_DIR = '-workspace-agent';
const READ_CHUNK_BYTES = 1024 * 1024;

const cache = new Map<string, CacheEntry>();

export function sessionsRoot(dataDir: string): string {
  return join(dataDir, 'v2-sessions');
}

export function transcriptsDir(dataDir: string, agentGroupId: string): string {
  return join(sessionsRoot(dataDir), agentGroupId, '.claude-shared', 'projects', PROJECT_DIR);
}

export function toUsage(u: RawUsage | undefined): Usage {
  return {
    inputTokens: u?.input_tokens ?? 0,
    outputTokens: u?.output_tokens ?? 0,
    cacheReadTokens: u?.cache_read_input_tokens ?? 0,
    cacheCreationTokens: u?.cache_creation_input_tokens ?? 0,
  };
}

export function sumUsage(calls: Iterable<{ usage: Usage }>): Usage {
  const total = toUsage(undefined);
  for (const { usage } of calls) {
    total.inputTokens += usage.inputTokens;
    total.outputTokens += usage.outputTokens;
    total.cacheReadTokens += usage.cacheReadTokens;
    total.cacheCreationTokens += usage.cacheCreationTokens;
  }
  return total;
}

/** Calls `onLine` for each complete line from `start`; returns the offset after the last newline. */
export function readLines(file: string, start: number, onLine: (line: string) => void): number {
  const fd = openSync(file, 'r');
  try {
    const buf = Buffer.alloc(READ_CHUNK_BYTES);
    let pending: Buffer[] = [];
    let pos = start;
    let consumed = start;
    for (;;) {
      const n = readSync(fd, buf, 0, buf.length, pos);
      if (n === 0) return consumed;
      const chunk = buf.subarray(0, n);
      let from = 0;
      for (let nl = chunk.indexOf(10); nl !== -1; nl = chunk.indexOf(10, from)) {
        const tail = chunk.subarray(from, nl);
        onLine((pending.length ? Buffer.concat([...pending, tail]) : tail).toString('utf8'));
        pending = [];
        from = nl + 1;
        consumed = pos + from;
      }
      if (from < n) pending.push(Buffer.from(chunk.subarray(from)));
      pos += n;
    }
  } finally {
    closeSync(fd);
  }
}

/** Triggers in a prompt built by NanoClaw's formatter (`<message from=…>`, `<task …>`). */
export function parseTriggers(prompt: string): Trigger[] {
  const found: { at: number; trigger: Trigger }[] = [];
  for (const m of prompt.matchAll(/<message\b[^>]*?\sfrom="([^"]+)"/g)) {
    found.push({ at: m.index, trigger: { kind: 'message', from: unescapeXml(m[1]) } });
  }
  // The formatter escapes `<` inside the prompt, so the first `</task>` closes the block.
  for (const m of prompt.matchAll(/<task\b[^>]*>(?:[\s\S]*?\n)?Instructions:\n([^<]*)<\/task>/g)) {
    found.push({ at: m.index, trigger: { kind: 'task', prompt: unescapeXml(m[1]) } });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.trigger);
}

function indexLine(entry: CacheEntry, line: string): void {
  // Most of a transcript's bytes are tool results and request blobs; skip them unparsed.
  if (
    !line.includes('"type":"assistant"') &&
    !line.includes('"type":"user"') &&
    !line.includes('"type":"queue-operation"') &&
    !line.includes('"type":"queued_command"')
  ) return;

  let e: TranscriptEntry & {
    uuid?: string;
    operation?: string;
    content?: unknown;
    message?: { id?: string; usage?: RawUsage };
  };
  try { e = JSON.parse(line); } catch { return; }

  const t = entry.transcript;
  if (e.type === 'attachment') {
    if (e.attachment?.type === 'queued_command') trackEntry(t.runs, e, t.subagentId !== null);
    return;
  }
  if (e.type !== 'assistant' && e.type !== 'user' && e.type !== 'queue-operation') return;
  trackEntry(t.runs, e, t.subagentId !== null);

  if (e.timestamp) {
    if (!t.startTime) t.startTime = e.timestamp;
    t.endTime = e.timestamp;
  }

  if (e.type === 'queue-operation' && e.operation === 'enqueue' && typeof e.content === 'string') {
    for (const trigger of parseTriggers(e.content)) {
      const key = trigger.kind === 'message' ? `m:${trigger.from}` : `t:${trigger.prompt}`;
      if (entry.triggerKeys.has(key)) continue;
      entry.triggerKeys.add(key);
      t.triggers.push(trigger);
    }
  }

  if (e.type === 'assistant' && e.message) {
    const id = e.message.id ?? e.uuid;
    // `<synthetic>` entries are local error notices, not API calls.
    if (!id || e.message.model === '<synthetic>') return;
    t.calls.set(id, {
      model: e.message.model ?? 'unknown',
      timestamp: e.timestamp ?? '',
      usage: toUsage(e.message.usage),
    });
  }
}

function refresh(file: string, agentGroupId: string, sessionId: string, subagentId: string | null): Transcript | null {
  try {
    const st = statSync(file);
    let entry = cache.get(file);
    if (!entry || entry.ino !== st.ino || st.size < entry.offset) {
      entry = {
        ino: st.ino,
        offset: 0,
        triggerKeys: new Set(),
        transcript: { agentGroupId, sessionId, subagentId, startTime: '', endTime: '', triggers: [], calls: new Map(), runs: [] },
      };
      cache.set(file, entry);
    }
    if (st.size > entry.offset) {
      const current = entry;
      entry.offset = readLines(file, entry.offset, (line) => indexLine(current, line));
    }
    return entry.transcript;
  } catch {
    return null; // unreadable, or removed since it was listed
  }
}

function list(dir: string): string[] {
  try { return readdirSync(dir); } catch { return []; }
}

/** Every transcript on disk, subagents included. */
export function loadTranscripts(dataDir: string): Transcript[] {
  const out: Transcript[] = [];
  const seen = new Set<string>();

  const add = (file: string, agentGroupId: string, sessionId: string, subagentId: string | null): void => {
    seen.add(file);
    const t = refresh(file, agentGroupId, sessionId, subagentId);
    if (t) out.push(t);
  };

  for (const agentGroupId of list(sessionsRoot(dataDir))) {
    const dir = transcriptsDir(dataDir, agentGroupId);
    for (const name of list(dir)) {
      if (name.endsWith('.jsonl')) {
        add(join(dir, name), agentGroupId, name.slice(0, -6), null);
        continue;
      }
      const subDir = join(dir, name, 'subagents');
      for (const sub of list(subDir)) {
        if (sub.endsWith('.jsonl')) add(join(subDir, sub), agentGroupId, name, sub.slice(0, -6));
      }
    }
  }

  for (const file of cache.keys()) if (!seen.has(file)) cache.delete(file);
  return out;
}
