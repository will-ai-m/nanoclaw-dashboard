/**
 * View layer — turns the raw snapshot (and, when `dataDir` is set, what is on
 * disk) into what the pages show: readable session names, real container
 * state, and per-session token and context figures.
 */
import { statSync } from 'fs';
import { join } from 'path';

import type { AgentGroupInfo, ContextWindowInfo, DashboardSnapshot, SessionInfo, TokenSummary, TokenTotals } from './types.js';
import { loadTranscripts, sessionsRoot, type Transcript } from './transcripts.js';

export interface SessionView extends SessionInfo {
  /** Channel name for a chat session, series name for a scheduled task. */
  label: string;
  /** Channel type, or `task` for a scheduled-task session. */
  kind: string;
  /** Agent name, with the folder added when several agents share the name. */
  agent_label: string;
}

/** Everything the transcript list needs to name a transcript. */
export interface TranscriptOwner {
  label: string | null;
  kind: string | null;
  /** NanoClaw session (`sess-…`), when exactly one matches. */
  sessionId: string | null;
}

interface MessageEntry {
  agentGroupId: string;
  sessionId: string;
  inbound?: Record<string, unknown>[];
  outbound?: Record<string, unknown>[];
}

// Scheduled tasks each run in their own channel-less session on this thread.
const TASK_THREAD = 'system:tasks';

// The runner touches `.heartbeat` on every SDK event. No event for this long
// means the container is up but not working on anything.
const WORKING_MS = 2 * 60_000;

// NanoClaw stops a container whose heartbeat is older than its ceiling
// (30 min by default). A "running" row well past that has no container behind
// it: the host was restarted or killed before it could write "stopped".
const CEILING_MS = Number(process.env.NANOCLAW_ABSOLUTE_CEILING_MS) || 30 * 60_000;
const GHOST_MS = 2 * CEILING_MS;

// NanoClaw compacts a session against this window (its agent-runner default),
// not against the model's full context.
const CONTEXT_WINDOW = Number(process.env.CLAUDE_CODE_AUTO_COMPACT_WINDOW) || 165_000;

/** Older NanoClaw rows hold `YYYY-MM-DD HH:MM:SS` in UTC; newer ones are ISO. */
export function parseTime(ts: string | null | undefined): number {
  if (!ts) return 0;
  const iso = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/.test(ts) ? ts.replace(' ', 'T') + 'Z' : ts;
  return Date.parse(iso) || 0;
}

export function getMessages(s: DashboardSnapshot): MessageEntry[] {
  return ((s as unknown as Record<string, unknown>).messages as MessageEntry[] | undefined) ?? [];
}

export function parseContent(row: Record<string, unknown>): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(String(row.content));
    if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
  } catch { /* plain text */ }
  return { text: String(row.content ?? '') };
}

/** Agent group id → display name, unique across groups. */
export function agentLabels(groups: AgentGroupInfo[]): Map<string, string> {
  const count = new Map<string, number>();
  for (const g of groups) count.set(g.name, (count.get(g.name) ?? 0) + 1);
  return new Map(groups.map((g) => [g.id, count.get(g.name)! > 1 ? `${g.name} (${g.folder})` : g.name]));
}

function isTask(session: SessionInfo): boolean {
  return !session.messaging_group_id && (session.thread_id === TASK_THREAD || !!session.thread_id?.startsWith(`${TASK_THREAD}:`));
}

/** `system:tasks:daily-report-1a2b` → `daily-report` */
function taskName(threadId: string): string {
  return threadId.slice(TASK_THREAD.length + 1).replace(/-[0-9a-f]{4}$/, '') || 'tasks';
}

function shortPlatformId(platformId: string): string {
  const tail = platformId.split(':').pop() || platformId;
  return tail.length > 20 ? tail.slice(0, 19) + '…' : tail;
}

function heartbeatMs(dataDir: string, session: SessionInfo): number {
  try {
    return statSync(join(sessionsRoot(dataDir), session.agent_group_id, session.id, '.heartbeat')).mtimeMs;
  } catch {
    return 0;
  }
}

export function viewSessions(s: DashboardSnapshot, dataDir: string | null): SessionView[] {
  const agents = agentLabels(s.agent_groups);
  // A DM's platform id is its user's id, so an unnamed DM can use the person's name.
  const userNames = new Map(s.users.map((u) => [u.id, u.display_name]));
  const now = Date.now();
  const snapshotAt = parseTime(s.timestamp);

  return s.sessions.map((session) => {
    const task = isTask(session);
    const view: SessionView = {
      ...session,
      kind: task ? 'task' : session.channel_type || 'unknown',
      label: task
        ? taskName(session.thread_id!)
        : session.messaging_group_name ||
          (session.platform_id && (userNames.get(session.platform_id) || shortPlatformId(session.platform_id))) ||
          'no channel',
      agent_label: agents.get(session.agent_group_id) || session.agent_group_name || session.agent_group_id,
    };

    if (dataDir) {
      const heartbeat = heartbeatMs(dataDir, session);
      const lastActive = Math.max(heartbeat, parseTime(session.last_active));
      const age = now - lastActive;
      const up = session.container_status === 'running' || session.container_status === 'idle';
      // A heartbeat newer than the snapshot means the container started since.
      if (age < WORKING_MS && (up || heartbeat > snapshotAt)) view.container_status = 'running';
      else if (up) view.container_status = age > GHOST_MS ? 'stopped' : 'idle';
      if (lastActive) view.last_active = new Date(lastActive).toISOString();
    }
    return view;
  });
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Matches a transcript to its NanoClaw session. Transcripts carry no NanoClaw
 * id, but they do carry what woke the agent: a chat's destination name, or a
 * task's prompt.
 */
export function transcriptOwner(t: Transcript, s: DashboardSnapshot, sessions: SessionView[]): TranscriptOwner {
  const own = sessions.filter((x) => x.agent_group_id === t.agentGroupId);
  const destinations = s.agent_groups.find((g) => g.id === t.agentGroupId)?.destinations ?? [];
  const messages = getMessages(s);

  for (const trigger of t.triggers) {
    let matches: SessionView[];
    if (trigger.kind === 'message') {
      const target = destinations.find((d) => d.local_name === trigger.from)?.target_id;
      matches = target ? own.filter((x) => x.messaging_group_id === target) : [];
    } else {
      const prompt = normalize(trigger.prompt);
      matches = own.filter((x) => {
        if (x.kind !== 'task' || !prompt) return false;
        const inbound = messages.find((m) => m.sessionId === x.id && m.agentGroupId === x.agent_group_id)?.inbound ?? [];
        // `includes`: the runner strips a legacy preamble from older prompts.
        return inbound.some((row) => row.kind === 'task' && normalize(String(parseContent(row).prompt ?? '')).includes(prompt));
      });
    }
    if (matches.length > 0) {
      return { label: matches[0].label, kind: matches[0].kind, sessionId: matches.length === 1 ? matches[0].id : null };
    }
  }

  // Unmatched: a deleted task or channel. Name it as well as the transcript allows.
  const first = t.triggers[0];
  if (!first) return { label: null, kind: null, sessionId: null };
  return first.kind === 'task'
    ? { label: normalize(first.prompt).slice(0, 60), kind: 'task', sessionId: null }
    : { label: first.from, kind: null, sessionId: null };
}

function emptyTotals(): TokenTotals {
  return { requests: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheCreationTokens: 0 };
}

/** Token usage per API call. The pusher's own figures count every content block as a call. */
export function viewTokens(s: DashboardSnapshot, dataDir: string | null): TokenSummary {
  const agents = agentLabels(s.agent_groups);
  if (!dataDir) {
    const byGroup = Object.entries(s.tokens.byGroup).map(([id, g]) => [id, { ...g, name: agents.get(id) ?? g.name }]);
    return { ...s.tokens, byGroup: Object.fromEntries(byGroup) };
  }

  const summary: TokenSummary = { totals: emptyTotals(), byModel: {}, byGroup: {} };
  for (const t of loadTranscripts(dataDir)) {
    for (const { model, usage } of t.calls.values()) {
      const targets = [
        summary.totals,
        (summary.byModel[model] ??= emptyTotals()),
        (summary.byGroup[t.agentGroupId] ??= { ...emptyTotals(), name: agents.get(t.agentGroupId) ?? t.agentGroupId }),
      ];
      for (const target of targets) {
        target.requests++;
        target.inputTokens += usage.inputTokens;
        target.outputTokens += usage.outputTokens;
        target.cacheReadTokens += usage.cacheReadTokens;
        target.cacheCreationTokens += usage.cacheCreationTokens;
      }
    }
  }
  return summary;
}

/** Context use of each live session: its newest transcript's last API call. */
export function viewContext(s: DashboardSnapshot, dataDir: string | null): ContextWindowInfo[] {
  const agents = agentLabels(s.agent_groups);
  if (!dataDir) return s.context_windows.map((c) => ({ ...c, agentGroupName: agents.get(c.agentGroupId) ?? c.agentGroupName }));

  const sessions = viewSessions(s, dataDir);
  const active = new Set(sessions.filter((x) => x.status === 'active').map((x) => x.id));
  const newest = new Map<string, ContextWindowInfo>();

  for (const t of loadTranscripts(dataDir)) {
    const last = t.subagentId ? undefined : [...t.calls.values()].pop();
    if (!last) continue;
    const owner = transcriptOwner(t, s, sessions);
    if (!owner.sessionId || !active.has(owner.sessionId)) continue;
    const previous = newest.get(owner.sessionId);
    if (previous && previous.timestamp > last.timestamp) continue;

    const contextTokens = last.usage.inputTokens + last.usage.cacheReadTokens + last.usage.cacheCreationTokens;
    newest.set(owner.sessionId, {
      agentGroupId: t.agentGroupId,
      agentGroupName: agents.get(t.agentGroupId),
      nanoclawSessionId: owner.sessionId,
      label: owner.label ?? undefined,
      kind: owner.kind ?? undefined,
      sessionId: t.sessionId,
      model: last.model,
      contextTokens,
      outputTokens: last.usage.outputTokens,
      cacheReadTokens: last.usage.cacheReadTokens,
      cacheCreationTokens: last.usage.cacheCreationTokens,
      maxContext: CONTEXT_WINDOW,
      usagePercent: Math.round((contextTokens / CONTEXT_WINDOW) * 100),
      timestamp: last.timestamp,
    });
  }
  return [...newest.values()].sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

// ---- Pokemon office ----

/** One Pokemon per room on the office map. */
const OFFICE_ROOMS = 10;

const STATUS_ORDER: Record<string, number> = { running: 0, idle: 1 };

/** Markdown reads as noise in a two-line speech bubble. */
export function plainText(text: string): string {
  return text
    .replace(/```\w*/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^\s*(#{1,6}|[-*>])\s+/gm, '')
    .replace(/[*`]|__/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The last thing this session said. A task's closing summary is a `task_log` row. */
function lastMessage(session: SessionView, entry: MessageEntry | undefined): string | null {
  const kinds = session.kind === 'task' ? ['chat', 'task_log'] : ['chat'];
  for (const row of [...(entry?.outbound ?? [])].reverse()) {
    if (!kinds.includes(String(row.kind))) continue; // `system` rows are host commands
    const text = parseContent(row).text;
    if (typeof text === 'string' && plainText(text)) return plainText(text).slice(0, 160);
  }
  return null;
}

export function viewOffice(s: DashboardSnapshot, dataDir: string | null) {
  const messages = getMessages(s);
  const sessions = viewSessions(s, dataDir)
    .filter((x) => x.status === 'active')
    .sort(
      (a, b) =>
        (STATUS_ORDER[a.container_status] ?? 2) - (STATUS_ORDER[b.container_status] ?? 2) ||
        parseTime(b.last_active) - parseTime(a.last_active),
    );

  return {
    timestamp: s.timestamp,
    uptime: s.uptime,
    total: sessions.length,
    sessions: sessions.slice(0, OFFICE_ROOMS).map((x) => ({
      id: x.id,
      container_status: x.container_status,
      agent_label: x.agent_label,
      kind: x.kind,
      label: x.label,
      last_active: x.last_active,
      last_message: lastMessage(x, messages.find((m) => m.agentGroupId === x.agent_group_id && m.sessionId === x.id)),
    })),
  };
}
