/**
 * Mission control — what every agent is doing, who needs the user, what got
 * done and what comes next. One entry per live session, built from the
 * snapshot plus the transcripts on disk, so it is current between snapshots.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import type { DashboardSnapshot } from './types.js';
import type { Ask, Run, Step, StepKind } from './runs.js';
import { loadTranscripts, transcriptsDir, type Transcript } from './transcripts.js';
import { getMessages, parseTime, plainText, transcriptOwner, viewContext, viewSessions, type SessionView } from './view.js';

export type AgentStatus = 'working' | 'waiting' | 'idle' | 'asleep';

/** Why an agent needs the user, most urgent first. */
export type AttentionType = 'question' | 'stuck' | 'failed' | 'cut_off' | 'overdue' | 'paused' | 'asked';

export interface Attention {
  /** Stable while the reason stands, so a dismissal sticks to this one occurrence. */
  key: string;
  type: AttentionType;
  text: string;
  since: string;
}

export interface HelperView {
  id: string;
  title: string;
  working: boolean;
  startedAt: string;
  endedAt: string | null;
  stepCount: number;
  /** What it is doing now, or its closing words. */
  now: string | null;
}

export interface RunView {
  id: string;
  agentId: string;
  /** Transcript the run is in, for the link to Traces. */
  transcriptId: string;
  startedAt: string;
  endedAt: string | null;
  outcome: 'working' | 'done' | 'failed' | 'stopped';
  ask: string;
  result: string | null;
  stepCount: number;
  helperCount: number;
  fileCount: number;
  sent: { to: string; count: number }[];
}

export interface AgentView {
  id: string;
  agentGroupId: string;
  agent: string;
  label: string;
  kind: string;
  pokemon: { id: number; name: string };
  status: AgentStatus;
  lastActive: string | null;
  current: (RunView & {
    /** For the headline: the step in progress, "Thinking" or "Waiting for 2 helpers". */
    activity: string;
    activitySince: string;
    /** For one-liners: the step in progress or, between steps, the last one. */
    latest: string;
    /** What sort of step `latest` is; null before the first one. */
    latestKind: StepKind | null;
    /** The last step failed and nothing has followed it yet. */
    stumbled: boolean;
    /** Latest finished steps, newest first. Helpers are listed separately. */
    trail: Step[];
    helpers: HelperView[];
  }) | null;
  last: RunView | null;
  attention: Attention[];
  nextRun: string | null;
  paused: boolean;
  context: { tokens: number; max: number; percent: number } | null;
  /** Where to answer it, when the channel has a web address. */
  replyUrl: string | null;
}

export interface MissionView {
  now: string;
  snapshotAt: string;
  since: string;
  agents: AgentView[];
  /** Runs in the window, newest first. */
  runs: RunView[];
  /** Scheduled wake-ups in the window that never reached the agent. */
  checks: { agentId: string; at: string; failed: boolean }[];
}

export interface RunDetail extends RunView {
  asks: Ask[];
  steps: Step[];
  messages: { to: string; text: string }[];
  files: string[];
  fullResult: string | null;
  helpers: (HelperView & { steps: Step[] })[];
}

const STUCK_MS = 10 * 60_000;
const OVERDUE_MS = 5 * 60_000;
/** Older loose ends are history, not something to act on. */
const ATTENTION_MS = 7 * 86_400_000;
const TRAIL_STEPS = 3;
const DETAIL_RUNS = 25;

// ---- Identity ----

/** Animated sprites exist for all of these. Ditto is reserved for helpers. */
const POKEMON: [number, string][] = [
  [25, 'Pikachu'], [4, 'Charmander'], [7, 'Squirtle'], [1, 'Bulbasaur'], [94, 'Gengar'], [143, 'Snorlax'],
  [133, 'Eevee'], [39, 'Jigglypuff'], [54, 'Psyduck'], [151, 'Mew'], [65, 'Alakazam'], [68, 'Machamp'],
  [149, 'Dragonite'], [113, 'Chansey'], [52, 'Meowth'], [104, 'Cubone'], [58, 'Growlithe'], [37, 'Vulpix'],
  [79, 'Slowpoke'], [63, 'Abra'], [6, 'Charizard'], [9, 'Blastoise'], [3, 'Venusaur'], [62, 'Poliwrath'],
  [131, 'Lapras'], [81, 'Magnemite'], [111, 'Rhyhorn'], [35, 'Clefairy'],
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * One Pokemon per session, the same one on every page and after every restart.
 * Sessions choose in order of creation, so a new one never takes another's.
 */
function assignPokemon(s: DashboardSnapshot): Map<string, { id: number; name: string }> {
  const taken = new Set<number>();
  const out = new Map<string, { id: number; name: string }>();
  for (const session of [...s.sessions].sort((a, b) => parseTime(a.created_at) - parseTime(b.created_at))) {
    let i = hash(session.id) % POKEMON.length;
    if (taken.size < POKEMON.length) while (taken.has(i)) i = (i + 1) % POKEMON.length;
    taken.add(i);
    out.set(session.id, { id: POKEMON[i][0], name: POKEMON[i][1] });
  }
  return out;
}

// ---- Helpers (subagents) ----

const helperMeta = new Map<string, { description?: string; toolUseId?: string }>();

function metaOf(dataDir: string, t: Transcript): { description?: string; toolUseId?: string } {
  const file = join(transcriptsDir(dataDir, t.agentGroupId), t.sessionId, 'subagents', `${t.subagentId}.meta.json`);
  let meta = helperMeta.get(file);
  if (!meta) {
    try { meta = JSON.parse(readFileSync(file, 'utf8')) as { description?: string; toolUseId?: string }; } catch { return {}; }
    helperMeta.set(file, meta);
  }
  return meta;
}

/** The step it is on. Between steps the model is thinking, and `latest` says what about. */
function activityOf(run: Run): { text: string; since: string; latest: string; kind: StepKind | null; stumbled: boolean } {
  const open = run.steps.findLast((s) => s.endedAt === null);
  if (open) return { text: open.title, since: open.startedAt, latest: open.title, kind: open.kind, stumbled: false };
  const last = run.steps[run.steps.length - 1] as Step | undefined;
  return {
    text: 'Thinking',
    since: run.lastEventAt,
    latest: last?.title ?? 'Getting started',
    kind: last?.kind ?? null,
    stumbled: last?.failed ?? false,
  };
}

// ---- One session's runs ----

interface OwnRun {
  run: Run;
  transcript: Transcript;
  helpers: { transcript: Transcript; run: Run; title: string }[];
}

interface SessionRuns {
  session: SessionView;
  up: boolean;
  /** Oldest first. */
  runs: OwnRun[];
}

function collectRuns(s: DashboardSnapshot, dataDir: string, sessions: SessionView[]): SessionRuns[] {
  const transcripts = loadTranscripts(dataDir);
  const subagents = new Map<string, Transcript[]>();
  const mains = new Map<string, Transcript[]>();

  for (const t of transcripts) {
    if (t.subagentId) {
      const list = subagents.get(t.sessionId);
      if (list) list.push(t);
      else subagents.set(t.sessionId, [t]);
      continue;
    }
    const owner = t.runs.length > 0 ? transcriptOwner(t, s, sessions).sessionId : null;
    if (!owner) continue;
    const list = mains.get(owner);
    if (list) list.push(t);
    else mains.set(owner, [t]);
  }

  return sessions.map((session) => ({
    session,
    up: session.container_status === 'running' || session.container_status === 'idle',
    runs: (mains.get(session.id) ?? [])
      .flatMap((transcript) => {
        const own: OwnRun[] = transcript.runs.map((run) => ({ run, transcript, helpers: [] }));
        for (const sub of subagents.get(transcript.sessionId) ?? []) {
          const run = sub.runs[0];
          const parent = run && own.findLast((o) => o.run.startedAt <= run.startedAt);
          if (parent) parent.helpers.push({ transcript: sub, run, title: metaOf(dataDir, sub).description ?? 'Helper' });
        }
        for (const o of own) o.helpers.sort((a, b) => a.run.startedAt.localeCompare(b.run.startedAt));
        return own;
      })
      .sort((a, b) => a.run.startedAt.localeCompare(b.run.startedAt)),
  }));
}

/** Still in progress: the agent has not finished, or its helpers have not. */
function isLive(own: OwnRun, isLatest: boolean, up: boolean): boolean {
  return isLatest && up && (own.run.outcome === 'open' || own.helpers.some((h) => h.run.outcome === 'open'));
}

function lastEventAt(own: OwnRun): string {
  return own.helpers.reduce((at, h) => (h.run.lastEventAt > at ? h.run.lastEventAt : at), own.run.lastEventAt);
}

function plain(text: string, max: number): string {
  const flat = plainText(text.replace(/<@[!&]?\d+>/g, ''));
  return flat.length > max ? flat.slice(0, max - 1).trimEnd() + '…' : flat;
}

function askSummary(run: Run): string {
  const messages = run.asks.filter((a) => a.kind === 'message' && a.text);
  if (messages.length === 0) return 'Scheduled run';
  const last = messages[messages.length - 1];
  return plain(last.text, 200) || 'Sent a link or attachment';
}

function viewRun(own: OwnRun, agentId: string, live: boolean): RunView {
  const { run } = own;
  const sent = new Map<string, number>();
  for (const m of run.sent) sent.set(m.to, (sent.get(m.to) ?? 0) + 1);
  return {
    id: `${own.transcript.sessionId}:${run.startedAt}`,
    agentId,
    transcriptId: own.transcript.sessionId,
    startedAt: run.startedAt,
    endedAt: live ? null : (run.endedAt ?? run.lastEventAt),
    outcome: live ? 'working' : run.outcome === 'done' ? 'done' : run.outcome === 'error' ? 'failed' : 'stopped',
    ask: askSummary(run),
    result: run.result ? plain(run.result, 260) : null,
    stepCount: run.steps.filter((s) => s.id !== null).length,
    helperCount: own.helpers.length,
    fileCount: run.files.length,
    sent: [...sent].map(([to, count]) => ({ to, count })),
  };
}

function viewHelper(h: OwnRun['helpers'][number], live: boolean): HelperView {
  const working = live && h.run.outcome === 'open';
  return {
    id: h.transcript.subagentId!,
    title: h.title,
    working,
    startedAt: h.run.startedAt,
    endedAt: working ? null : (h.run.endedAt ?? h.run.lastEventAt),
    stepCount: h.run.steps.filter((s) => s.id !== null).length,
    now: working ? activityOf(h.run).latest : h.run.result ? plain(h.run.result, 160) : null,
  };
}

// ---- Attention ----

/** The question a message ends on, or null when it does not end on one. */
export function closingQuestion(text: string): string | null {
  const paragraphs = text.trim().split(/\n\s*\n/).map((p) => plainText(p)).filter(Boolean);
  const last = paragraphs[paragraphs.length - 1];
  if (!last) return null;
  const at = last.lastIndexOf('?');
  // Allow a short sign-off after the question.
  if (at === -1 || last.length - at > 80) return null;
  return last.length > 300 ? '…' + last.slice(-299) : last;
}

interface TaskRow {
  id: string;
  status: string;
  dueAt: number;
}

function inboundRows(s: DashboardSnapshot, session: SessionView): Record<string, unknown>[] {
  return getMessages(s).find((m) => m.sessionId === session.id && m.agentGroupId === session.agent_group_id)?.inbound ?? [];
}

function taskRows(rows: Record<string, unknown>[]): TaskRow[] {
  return rows
    .filter((r) => r.kind === 'task')
    .map((r) => ({
      id: String(r.id),
      status: String(r.status),
      dueAt: parseTime(String(r.process_after ?? r.timestamp)),
    }))
    .sort((a, b) => a.dueAt - b.dueAt);
}

function findAttention({ session, up, runs }: SessionRuns, rows: Record<string, unknown>[], snapshotAt: number, now: number): Attention[] {
  const out: Attention[] = [];
  const add = (type: AttentionType, id: string, text: string, sinceMs: number): void => {
    if (now - sinceMs < ATTENTION_MS) out.push({ key: `${session.id}:${type}:${id}`, type, text, since: new Date(sinceMs).toISOString() });
  };

  const latest = runs[runs.length - 1] as OwnRun | undefined;
  if (latest) {
    const { run } = latest;
    const live = isLive(latest, true, up);
    const question = live ? run.steps.find((x) => x.kind === 'question' && x.endedAt === null) : undefined;
    const quietSince = Math.max(Date.parse(lastEventAt(latest)), parseTime(session.last_active));

    if (question) {
      add('question', question.id ?? question.startedAt, question.title, Date.parse(question.startedAt));
    } else if (live && now - quietSince > STUCK_MS) {
      add('stuck', run.startedAt, `No sign of life while: ${activityOf(run).text}`, quietSince);
    } else if (!live && run.outcome === 'error') {
      add('failed', run.startedAt, plain(run.result ?? 'The run ended with an error', 240), Date.parse(run.endedAt!));
    } else if (!live && run.outcome === 'open') {
      add('cut_off', run.startedAt, `Its container stopped before it finished: ${askSummary(run)}`, Date.parse(run.lastEventAt));
    } else if (!live && session.kind !== 'task') {
      const said = run.sent.length > 0 ? run.sent[run.sent.length - 1].text : run.result;
      const asked = said ? closingQuestion(said) : null;
      const answered = rows.some((r) => r.trigger === 1 && parseTime(String(r.timestamp)) > Date.parse(run.endedAt!));
      if (asked && !answered) add('asked', run.startedAt, asked, Date.parse(run.endedAt!));
    }
  }

  const tasks = taskRows(rows);
  const finished = tasks.filter((r) => r.status === 'completed' || r.status === 'failed');
  let failures = 0;
  while (failures < finished.length && finished[finished.length - 1 - failures].status === 'failed') failures++;
  const paused = tasks.find((r) => r.status === 'paused');
  if (failures > 0) {
    const row = finished[finished.length - 1];
    const text = failures === 1 ? 'Its last scheduled run failed' : `Its last ${failures} scheduled runs failed`;
    add(paused ? 'paused' : 'failed', row.id, paused ? `${text}, so NanoClaw paused it` : text, row.dueAt);
  }

  // Only the host can pick these up, so a backlog means it is down or stuck.
  // Judged at snapshot time: the rows are no newer than that.
  if (!up) {
    const due = rows
      .filter((r) => r.status === 'pending' && r.trigger === 1)
      .map((r) => ({ id: String(r.id), at: parseTime(String(r.process_after ?? r.timestamp)) }))
      .filter((r) => r.at && snapshotAt - r.at > OVERDUE_MS)
      .sort((a, b) => a.at - b.at)[0];
    if (due) add('overdue', due.id, session.kind === 'task' ? 'Its scheduled run has not started' : 'A message is waiting and it has not woken up', due.at);
  }
  return out;
}

// ---- Views ----

function replyUrl(session: SessionView): string | null {
  if (session.channel_type !== 'discord') return null;
  // discord:<guild>:<channel>[:<thread>]
  const [, guild, channel, thread] = (session.thread_id || session.platform_id || '').split(':');
  if (!/^\d+$/.test(guild ?? '') || !/^\d+$/.test(channel ?? '')) return null;
  return `https://discord.com/channels/${guild}/${/^\d+$/.test(thread ?? '') ? thread : channel}`;
}

function viewAgents(s: DashboardSnapshot, dataDir: string, all: SessionRuns[]): AgentView[] {
  const now = Date.now();
  const pokemon = assignPokemon(s);
  const contexts = new Map(viewContext(s, dataDir).map((c) => [c.nanoclawSessionId, c]));

  return all.map((entry) => {
    const { session, up, runs } = entry;
    const rows = inboundRows(s, session);
    const tasks = taskRows(rows);
    const latest = runs[runs.length - 1] as OwnRun | undefined;
    const live = latest !== undefined && isLive(latest, true, up);
    const previous = live ? runs[runs.length - 2] : latest;
    const attention = findAttention(entry, rows, parseTime(s.timestamp), now);
    const context = contexts.get(session.id);
    const next = tasks.find((r) => r.status === 'pending' && r.dueAt > now);

    let current: AgentView['current'] = null;
    if (live) {
      const helpers = latest.helpers.map((h) => viewHelper(h, true));
      const busy = helpers.filter((h) => h.working).length;
      const resting = latest.run.outcome !== 'open' || latest.run.steps.every((x) => x.endedAt !== null);
      const activity = activityOf(latest.run);
      const waiting = resting && busy > 0 ? `Waiting for ${busy} ${busy === 1 ? 'helper' : 'helpers'}` : null;
      current = {
        ...viewRun(latest, session.id, true),
        activity: waiting ?? activity.text,
        activitySince: activity.since,
        latest: waiting ?? activity.latest,
        latestKind: waiting ? 'helper' : activity.kind,
        stumbled: !waiting && activity.stumbled,
        trail: latest.run.steps.filter((x) => x.endedAt !== null && x.kind !== 'helper').slice(-TRAIL_STEPS).reverse(),
        helpers,
      };
    }

    return {
      id: session.id,
      agentGroupId: session.agent_group_id,
      agent: session.agent_label,
      label: session.label,
      kind: session.kind,
      pokemon: pokemon.get(session.id)!,
      status: attention.some((a) => a.type === 'question') ? 'waiting' : live ? 'working' : up ? 'idle' : 'asleep',
      lastActive: session.last_active ?? null,
      current,
      last: previous ? viewRun(previous, session.id, false) : null,
      attention,
      nextRun: next ? new Date(next.dueAt).toISOString() : null,
      paused: !next && tasks.some((r) => r.status === 'paused'),
      context: context ? { tokens: context.contextTokens, max: context.maxContext, percent: context.usagePercent } : null,
      replyUrl: session.kind === 'task' ? null : replyUrl(session),
    };
  });
}

function activeSessions(s: DashboardSnapshot, dataDir: string): SessionView[] {
  return viewSessions(s, dataDir).filter((x) => x.status === 'active');
}

export function viewMission(s: DashboardSnapshot, dataDir: string, hours: number): MissionView {
  const now = Date.now();
  const since = now - hours * 3_600_000;
  const all = collectRuns(s, dataDir, activeSessions(s, dataDir));
  const agents = viewAgents(s, dataDir, all);

  const runs: RunView[] = [];
  const checks: MissionView['checks'] = [];
  for (const { session, up, runs: own } of all) {
    own.forEach((o, i) => {
      const view = viewRun(o, session.id, isLive(o, i === own.length - 1, up));
      if (view.endedAt === null || Date.parse(view.endedAt) >= since) runs.push(view);
    });

    // A scheduled run whose script found nothing to do leaves no transcript.
    const rows = taskRows(inboundRows(s, session)).filter((r) => r.dueAt <= now && (r.status === 'completed' || r.status === 'failed'));
    const woke = new Set(own.map((o) => rows.findLast((r) => r.dueAt <= Date.parse(o.run.startedAt))?.id));
    for (const r of rows) {
      const failed = r.status === 'failed';
      if (r.dueAt >= since && (failed || !woke.has(r.id))) checks.push({ agentId: session.id, at: new Date(r.dueAt).toISOString(), failed });
    }
  }

  return {
    now: new Date(now).toISOString(),
    snapshotAt: s.timestamp,
    since: new Date(since).toISOString(),
    agents,
    runs: runs.sort((a, b) => (b.endedAt ?? '9').localeCompare(a.endedAt ?? '9')),
    checks,
  };
}

/** One agent with its latest runs in full, newest first. */
export function viewAgentDetail(s: DashboardSnapshot, dataDir: string, sessionId: string): { agent: AgentView; runs: RunDetail[] } | null {
  const all = collectRuns(s, dataDir, activeSessions(s, dataDir)).filter((x) => x.session.id === sessionId);
  if (all.length === 0) return null;
  const { up, runs } = all[0];

  return {
    agent: viewAgents(s, dataDir, all)[0],
    runs: runs
      .map((o, i): RunDetail => {
        const live = isLive(o, i === runs.length - 1, up);
        return {
          ...viewRun(o, sessionId, live),
          asks: o.run.asks,
          steps: o.run.steps,
          messages: o.run.sent,
          files: o.run.files,
          fullResult: o.run.result,
          helpers: o.helpers.map((h) => ({ ...viewHelper(h, live), steps: h.run.steps })),
        };
      })
      .slice(-DETAIL_RUNS)
      .reverse(),
  };
}
