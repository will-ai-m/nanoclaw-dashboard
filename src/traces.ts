/**
 * Trace parser — reads Claude Code JSONL session transcripts.
 * Files live at: <dataDir>/v2-sessions/<agentGroupId>/.claude-shared/projects/-workspace-agent/<sessionId>.jsonl
 */
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';

// ---- Public types ----

export interface TraceSessionSummary {
  agentGroupId: string;
  agentGroupName?: string;
  sessionId: string;
  startTime: string;
  endTime: string;
  turnCount: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
  subagentCount: number;
  channelName: string | null;
  channelType: string | null;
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
  durationMs: number | null;
  model: string;
  stopReason: string | null;
  usage: {
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheCreationTokens: number;
  };
  toolCalls: TraceToolCall[];
  outputText: string | null;
  thinking: string | null;
  /** Raw content of the parent user entry — populated when it's a plain message (not tool results) */
  triggerText: string | null;
}

export interface ParsedSession {
  agentGroupId: string;
  sessionId: string;
  turns: TraceTurn[];
}

export interface SubagentSummary {
  subagentId: string;
  description: string | null;
  agentType: string | null;
  startTime: string;
  endTime: string;
  turnCount: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheCreationTokens: number;
}

// ---- Internal JSONL types ----

interface RawUsage {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
}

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
    role?: string;
    model?: string;
    content?: RawContent[] | string;
    stop_reason?: string;
    usage?: RawUsage;
  };
}

// ---- Helpers ----

function sessionFilePath(dataDir: string, agentGroupId: string, sessionId: string): string {
  return join(dataDir, 'v2-sessions', agentGroupId, '.claude-shared', 'projects', '-workspace-agent', `${sessionId}.jsonl`);
}

function parseLines(filePath: string): RawEntry[] {
  const text = readFileSync(filePath, 'utf8');
  const entries: RawEntry[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try { entries.push(JSON.parse(line) as RawEntry); } catch { /* skip */ }
  }
  return entries;
}

function safeStr(val: unknown, maxLen = 50000): string {
  if (val === undefined || val === null) return '';
  const s = typeof val === 'string' ? val : JSON.stringify(val, null, 2);
  return s.length > maxLen ? s.slice(0, maxLen) + '\n… [truncated]' : s;
}

// ---- Helpers ----

const CHANNEL_PREFIXES: [string, string][] = [
  ['discord', 'discord'],
  ['telegram', 'telegram'],
  ['whatsapp', 'whatsapp'],
  ['slack', 'slack'],
  ['teams', 'teams'],
  ['signal', 'signal'],
  ['matrix', 'matrix'],
  ['imessage', 'imessage'],
  ['email', 'email'],
  ['github', 'github'],
  ['linear', 'linear'],
];

function inferChannelType(name: string): string | null {
  const lower = name.toLowerCase();
  for (const [prefix, type] of CHANNEL_PREFIXES) {
    if (lower.startsWith(prefix)) return type;
  }
  return null;
}

// ---- Public API ----

export function listTraceSessions(dataDir: string): TraceSessionSummary[] {
  const sessionsDir = join(dataDir, 'v2-sessions');
  if (!existsSync(sessionsDir)) return [];

  const summaries: TraceSessionSummary[] = [];

  let agentGroupDirs: string[];
  try { agentGroupDirs = readdirSync(sessionsDir); } catch { return []; }

  for (const agentGroupId of agentGroupDirs) {
    const projectsDir = join(sessionsDir, agentGroupId, '.claude-shared', 'projects', '-workspace-agent');
    if (!existsSync(projectsDir)) continue;

    let files: string[];
    try { files = readdirSync(projectsDir); } catch { continue; }

    for (const fname of files) {
      if (!fname.endsWith('.jsonl')) continue;
      const sessionId = fname.slice(0, -6);
      const filePath = join(projectsDir, fname);

      try {
        const text = readFileSync(filePath, 'utf8');
        const lines = text.split('\n');

        let startTime = '';
        let endTime = '';
        let turnCount = 0;
        let inputTokens = 0, outputTokens = 0, cacheReadTokens = 0, cacheCreationTokens = 0;
        let channelName: string | null = null;
        let channelType: string | null = null;

        for (const line of lines) {
          if (!line.trim()) continue;
          let e: RawEntry;
          try { e = JSON.parse(line); } catch { continue; }
          if (!startTime && e.timestamp) startTime = e.timestamp;
          if (e.timestamp) endTime = e.timestamp;
          // Extract channel from first enqueue operation
          if (!channelName && e.type === 'queue-operation') {
            const qe = e as RawEntry & { operation?: string; content?: string };
            if (qe.operation === 'enqueue' && qe.content) {
              const m = qe.content.match(/from="([^"]+)"/);
              if (m) {
                channelName = m[1];
                channelType = inferChannelType(channelName);
              }
            }
          }
          if (e.type === 'assistant') {
            turnCount++;
            const u = e.message?.usage;
            if (u) {
              inputTokens += u.input_tokens ?? 0;
              outputTokens += u.output_tokens ?? 0;
              cacheReadTokens += u.cache_read_input_tokens ?? 0;
              cacheCreationTokens += u.cache_creation_input_tokens ?? 0;
            }
          }
        }

        if (turnCount === 0) continue;

        let subagentCount = 0;
        const subDir = join(projectsDir, sessionId, 'subagents');
        if (existsSync(subDir)) {
          try { subagentCount = readdirSync(subDir).filter((f) => f.endsWith('.jsonl')).length; } catch { /* ok */ }
        }

        summaries.push({ agentGroupId, sessionId, startTime, endTime, turnCount, inputTokens, outputTokens, cacheReadTokens, cacheCreationTokens, subagentCount, channelName, channelType });
      } catch { /* skip unreadable */ }
    }
  }

  summaries.sort((a, b) => (a.endTime > b.endTime ? -1 : 1));
  return summaries;
}

function parseEntriesFile(filePath: string, agentGroupId: string, sessionId: string): ParsedSession {
  const entries = parseLines(filePath);

  // Index all entries by uuid for parent lookups
  const byUuid = new Map<string, RawEntry>();
  for (const e of entries) {
    if (e.uuid) byUuid.set(e.uuid, e);
  }

  // Group user entries by parentUuid (tool results land here)
  const usersByParent = new Map<string, RawEntry[]>();
  for (const e of entries) {
    if (e.type === 'user' && e.parentUuid) {
      const arr = usersByParent.get(e.parentUuid) ?? [];
      arr.push(e);
      usersByParent.set(e.parentUuid, arr);
    }
  }

  const assistants = entries
    .filter((e) => e.type === 'assistant' && e.uuid && e.timestamp)
    .sort((a, b) => (a.timestamp! < b.timestamp! ? -1 : 1));

  const turns: TraceTurn[] = [];
  let prevTimestamp: string | null = null;

  for (const a of assistants) {
    const content = Array.isArray(a.message?.content) ? (a.message!.content as RawContent[]) : [];
    const usage = a.message?.usage ?? {};

    const toolUseBlocks = content.filter((c): c is Extract<RawContent, { type: 'tool_use' }> => c.type === 'tool_use');

    // Build tool_use_id → { output, timestamp } from child user entries
    const resultMap = new Map<string, { output: string; timestamp: string }>();
    for (const u of usersByParent.get(a.uuid!) ?? []) {
      const uContent = Array.isArray(u.message?.content) ? (u.message!.content as RawContent[]) : [];
      for (const c of uContent) {
        if (c.type === 'tool_result') {
          const tr = c as Extract<RawContent, { type: 'tool_result' }>;
          const raw = (u as RawEntry).toolUseResult;
          resultMap.set(tr.tool_use_id, {
            output: safeStr(raw !== undefined ? raw : tr.content),
            timestamp: u.timestamp ?? a.timestamp!,
          });
        }
      }
    }

    const toolCalls: TraceToolCall[] = toolUseBlocks.map((tc) => {
      const result = resultMap.get(tc.id);
      const durationMs =
        result?.timestamp && a.timestamp
          ? new Date(result.timestamp).getTime() - new Date(a.timestamp).getTime()
          : null;
      return {
        id: tc.id,
        name: tc.name,
        input: safeStr(tc.input),
        output: result?.output ?? '',
        durationMs,
      };
    });

    const outputText =
      content
        .filter((c): c is Extract<RawContent, { type: 'text' }> => c.type === 'text')
        .map((c) => c.text)
        .join('\n') || null;

    const thinking =
      content
        .filter((c): c is Extract<RawContent, { type: 'thinking' }> => c.type === 'thinking')
        .map((c) => c.thinking)
        .join('\n') || null;

    const durationMs =
      prevTimestamp && a.timestamp
        ? new Date(a.timestamp).getTime() - new Date(prevTimestamp).getTime()
        : null;

    // Resolve the parent user entry to find what triggered this API call.
    // If the parent's content is a plain string → it's a user/system message.
    // If it's an array of tool_result blocks → this turn was triggered by tool
    // results (already visible as the previous turn's tool call outputs).
    let triggerText: string | null = null;
    if (a.parentUuid) {
      const parentUser = byUuid.get(a.parentUuid);
      if (parentUser?.message) {
        const pc = parentUser.message.content;
        if (typeof pc === 'string' && pc.trim()) {
          triggerText = pc;
        } else if (Array.isArray(pc)) {
          const isToolResults = pc.every((c) => (c as RawContent).type === 'tool_result');
          if (!isToolResults) {
            // Mixed or non-tool content — stringify it
            triggerText = safeStr(pc);
          }
          // Pure tool_results: don't duplicate — already shown in prev turn outputs
        }
      }
    }

    turns.push({
      uuid: a.uuid!,
      requestId: a.requestId ?? null,
      timestamp: a.timestamp!,
      durationMs,
      model: a.message?.model ?? 'unknown',
      stopReason: a.message?.stop_reason ?? null,
      usage: {
        inputTokens: usage.input_tokens ?? 0,
        outputTokens: usage.output_tokens ?? 0,
        cacheReadTokens: usage.cache_read_input_tokens ?? 0,
        cacheCreationTokens: usage.cache_creation_input_tokens ?? 0,
      },
      toolCalls,
      outputText,
      thinking,
      triggerText,
    });

    prevTimestamp = a.timestamp!;
  }

  turns.reverse();
  return { agentGroupId, sessionId, turns };
}

export function parseSession(dataDir: string, agentGroupId: string, sessionId: string): ParsedSession | null {
  const filePath = sessionFilePath(dataDir, agentGroupId, sessionId);
  if (!existsSync(filePath)) return null;
  return parseEntriesFile(filePath, agentGroupId, sessionId);
}

export function listSubagents(dataDir: string, agentGroupId: string, sessionId: string): SubagentSummary[] {
  const subDir = join(
    dataDir, 'v2-sessions', agentGroupId, '.claude-shared', 'projects', '-workspace-agent', sessionId, 'subagents',
  );
  if (!existsSync(subDir)) return [];

  let files: string[];
  try { files = readdirSync(subDir); } catch { return []; }

  const summaries: SubagentSummary[] = [];

  for (const fname of files) {
    if (!fname.endsWith('.jsonl')) continue;
    const subagentId = fname.slice(0, -6);
    const filePath = join(subDir, fname);

    let description: string | null = null;
    let agentType: string | null = null;
    const metaPath = join(subDir, `${subagentId}.meta.json`);
    if (existsSync(metaPath)) {
      try {
        const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as { description?: string; agentType?: string };
        description = meta.description ?? null;
        agentType = meta.agentType ?? null;
      } catch { /* skip */ }
    }

    try {
      const text = readFileSync(filePath, 'utf8');
      let startTime = '', endTime = '';
      let turnCount = 0, inputTokens = 0, outputTokens = 0, cacheReadTokens = 0, cacheCreationTokens = 0;
      for (const line of text.split('\n')) {
        if (!line.trim()) continue;
        let e: RawEntry;
        try { e = JSON.parse(line); } catch { continue; }
        if (!startTime && e.timestamp) startTime = e.timestamp;
        if (e.timestamp) endTime = e.timestamp;
        if (e.type === 'assistant') {
          turnCount++;
          const u = e.message?.usage;
          if (u) {
            inputTokens += u.input_tokens ?? 0;
            outputTokens += u.output_tokens ?? 0;
            cacheReadTokens += u.cache_read_input_tokens ?? 0;
            cacheCreationTokens += u.cache_creation_input_tokens ?? 0;
          }
        }
      }
      if (turnCount === 0) continue;
      summaries.push({ subagentId, description, agentType, startTime, endTime, turnCount, inputTokens, outputTokens, cacheReadTokens, cacheCreationTokens });
    } catch { /* skip unreadable */ }
  }

  summaries.sort((a, b) => (a.startTime > b.startTime ? -1 : 1));
  return summaries;
}

export function parseSubagent(dataDir: string, agentGroupId: string, sessionId: string, subagentId: string): ParsedSession | null {
  const filePath = join(
    dataDir, 'v2-sessions', agentGroupId, '.claude-shared', 'projects', '-workspace-agent', sessionId, 'subagents', `${subagentId}.jsonl`,
  );
  if (!existsSync(filePath)) return null;
  return parseEntriesFile(filePath, agentGroupId, sessionId);
}
