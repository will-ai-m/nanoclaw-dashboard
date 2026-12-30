/**
 * Trace parser — reads Claude Code JSONL session transcripts.
 * Files live at: <dataDir>/v2-sessions/<agentGroupId>/.claude-shared/projects/-workspace-agent/<sessionId>.jsonl
 */
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

import { loadTranscripts, readLines, sumUsage, toUsage, transcriptsDir, type RawUsage, type Transcript, type Usage } from './transcripts.js';

// ---- Public types ----

export interface TraceSessionSummary extends Usage {
  agentGroupId: string;
  sessionId: string;
  startTime: string;
  endTime: string;
  turnCount: number;
  subagentCount: number;
}

export interface TraceToolCall {
  id: string;
  name: string;
  input: string;
  output: string;
  durationMs: number | null;
}

export interface TraceTurn {
  uuid: string;
  requestId: string | null;
  timestamp: string;
  /** From the prompt or tool result that triggered the call to its last content block. */
  durationMs: number | null;
  model: string;
  stopReason: string | null;
  usage: Usage;
  toolCalls: TraceToolCall[];
  outputText: string | null;
  thinking: string | null;
  /** The prompt that triggered this call; null when tool results did. */
  triggerText: string | null;
}

export interface ParsedSession {
  agentGroupId: string;
  sessionId: string;
  turns: TraceTurn[];
}

export interface SubagentSummary extends Usage {
  subagentId: string;
  description: string | null;
  agentType: string | null;
  startTime: string;
  endTime: string;
  turnCount: number;
}

// ---- Internal JSONL types ----

type RawContent =
  | { type: 'text'; text: string }
  | { type: 'thinking'; thinking: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'tool_result'; tool_use_id: string; content: unknown }
  | { type: string };

interface RawEntry {
  type: string;
  uuid?: string;
  parentUuid?: string | null;
  timestamp?: string;
  requestId?: string;
  toolUseResult?: unknown;
  message?: {
    id?: string;
    role?: string;
    model?: string;
    content?: RawContent[] | string;
    stop_reason?: string;
    usage?: RawUsage;
  };
}

// ---- Helpers ----

function parseLines(filePath: string): RawEntry[] {
  const entries: RawEntry[] = [];
  readLines(filePath, 0, (line) => {
    try { entries.push(JSON.parse(line) as RawEntry); } catch { /* skip */ }
  });
  return entries;
}

function safeStr(val: unknown, maxLen = 50000): string {
  if (val === undefined || val === null) return '';
  const s = typeof val === 'string' ? val : JSON.stringify(val, null, 2);
  return s.length > maxLen ? s.slice(0, maxLen) + '\n… [truncated]' : s;
}

/** Prompt text of a user entry, or null when it only carries tool results. */
function promptText(e: RawEntry): string | null {
  const content = e.message?.content;
  if (typeof content === 'string') return content.trim() ? content : null;
  const text = (content ?? [])
    .filter((c): c is Extract<RawContent, { type: 'text' }> => c.type === 'text')
    .map((c) => c.text)
    .join('\n');
  return text.trim() ? text : null;
}

// ---- Public API ----

/** Main transcripts with at least one API call, most recent first. */
export function listTraceSessions(dataDir: string): { transcript: Transcript; summary: TraceSessionSummary }[] {
  const all = loadTranscripts(dataDir);
  const subagents = new Map<string, number>();
  for (const t of all) {
    if (t.subagentId) subagents.set(t.sessionId, (subagents.get(t.sessionId) ?? 0) + 1);
  }
  return all
    .filter((t) => !t.subagentId && t.calls.size > 0)
    .sort((a, b) => b.endTime.localeCompare(a.endTime))
    .map((t) => ({
      transcript: t,
      summary: {
        agentGroupId: t.agentGroupId,
        sessionId: t.sessionId,
        startTime: t.startTime,
        endTime: t.endTime,
        turnCount: t.calls.size,
        subagentCount: subagents.get(t.sessionId) ?? 0,
        ...sumUsage(t.calls.values()),
      },
    }));
}

function parseEntriesFile(filePath: string, agentGroupId: string, sessionId: string): ParsedSession {
  const entries = parseLines(filePath);

  const byUuid = new Map<string, RawEntry>();
  const results = new Map<string, { output: string; timestamp: string }>();
  // One API call spans several `assistant` entries, one per content block.
  const calls = new Map<string, RawEntry[]>();

  for (const e of entries) {
    if (e.uuid) byUuid.set(e.uuid, e);
    if (e.type === 'assistant' && e.uuid && e.timestamp) {
      const id = e.message?.id ?? e.uuid;
      const blocks = calls.get(id);
      if (blocks) blocks.push(e);
      else calls.set(id, [e]);
    }
    if (e.type === 'user' && Array.isArray(e.message?.content)) {
      for (const c of e.message.content) {
        if (c.type !== 'tool_result') continue;
        const tr = c as Extract<RawContent, { type: 'tool_result' }>;
        results.set(tr.tool_use_id, {
          output: safeStr(e.toolUseResult !== undefined ? e.toolUseResult : tr.content),
          timestamp: e.timestamp ?? '',
        });
      }
    }
  }

  /** Nearest user entry above; `attachment` and `system` entries sit in between. */
  const triggerOf = (e: RawEntry): RawEntry | null => {
    let parent = e.parentUuid ? byUuid.get(e.parentUuid) : undefined;
    while (parent && parent.type !== 'user' && parent.type !== 'assistant') {
      parent = parent.parentUuid ? byUuid.get(parent.parentUuid) : undefined;
    }
    return parent?.type === 'user' ? parent : null;
  };

  const turns: TraceTurn[] = [];
  for (const blocks of calls.values()) {
    const first = blocks[0];
    const last = blocks[blocks.length - 1]; // carries the final usage and stop reason
    const content = blocks.flatMap((b) => (Array.isArray(b.message?.content) ? b.message.content : []));
    const trigger = triggerOf(first);

    const startedAt = new Map<string, string>();
    for (const b of blocks) {
      for (const c of Array.isArray(b.message?.content) ? b.message.content : []) {
        if (c.type === 'tool_use') startedAt.set((c as Extract<RawContent, { type: 'tool_use' }>).id, b.timestamp!);
      }
    }

    turns.push({
      uuid: first.uuid!,
      requestId: first.requestId ?? null,
      timestamp: first.timestamp!,
      durationMs: trigger?.timestamp ? Date.parse(last.timestamp!) - Date.parse(trigger.timestamp) : null,
      model: last.message?.model ?? 'unknown',
      stopReason: last.message?.stop_reason ?? null,
      usage: toUsage(last.message?.usage),
      toolCalls: content
        .filter((c): c is Extract<RawContent, { type: 'tool_use' }> => c.type === 'tool_use')
        .map((tc) => {
          const result = results.get(tc.id);
          return {
            id: tc.id,
            name: tc.name,
            input: safeStr(tc.input),
            output: result?.output ?? '',
            durationMs: result?.timestamp ? Date.parse(result.timestamp) - Date.parse(startedAt.get(tc.id)!) : null,
          };
        }),
      outputText:
        content
          .filter((c): c is Extract<RawContent, { type: 'text' }> => c.type === 'text')
          .map((c) => c.text)
          .join('\n') || null,
      thinking:
        content
          .filter((c): c is Extract<RawContent, { type: 'thinking' }> => c.type === 'thinking')
          .map((c) => c.thinking)
          .join('\n') || null,
      triggerText: trigger ? promptText(trigger) : null,
    });
  }

  turns.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return { agentGroupId, sessionId, turns };
}

export function parseSession(dataDir: string, agentGroupId: string, sessionId: string): ParsedSession | null {
  const filePath = join(transcriptsDir(dataDir, agentGroupId), `${sessionId}.jsonl`);
  if (!existsSync(filePath)) return null;
  return parseEntriesFile(filePath, agentGroupId, sessionId);
}

function subagentsDir(dataDir: string, agentGroupId: string, sessionId: string): string {
  return join(transcriptsDir(dataDir, agentGroupId), sessionId, 'subagents');
}

export function listSubagents(dataDir: string, agentGroupId: string, sessionId: string): SubagentSummary[] {
  const dir = subagentsDir(dataDir, agentGroupId, sessionId);
  return loadTranscripts(dataDir)
    .filter((t) => t.subagentId && t.agentGroupId === agentGroupId && t.sessionId === sessionId && t.calls.size > 0)
    .sort((a, b) => b.startTime.localeCompare(a.startTime))
    .map((t) => {
      let meta: { description?: string; agentType?: string } = {};
      try { meta = JSON.parse(readFileSync(join(dir, `${t.subagentId}.meta.json`), 'utf8')); } catch { /* no metadata */ }
      return {
        subagentId: t.subagentId!,
        description: meta.description ?? null,
        agentType: meta.agentType ?? null,
        startTime: t.startTime,
        endTime: t.endTime,
        turnCount: t.calls.size,
        ...sumUsage(t.calls.values()),
      };
    });
}

export function parseSubagent(dataDir: string, agentGroupId: string, sessionId: string, subagentId: string): ParsedSession | null {
  const filePath = join(subagentsDir(dataDir, agentGroupId, sessionId), `${subagentId}.jsonl`);
  if (!existsSync(filePath)) return null;
  return parseEntriesFile(filePath, agentGroupId, sessionId);
}
