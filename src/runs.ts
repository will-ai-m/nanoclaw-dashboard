/**
 * Run tracker — turns a transcript's entries into runs: what woke the agent,
 * the steps it took in plain words, and how it ended.
 *
 * A run is everything from one outside trigger (a chat message or a scheduled
 * task) until the agent goes quiet. Entries that only continue the same work,
 * such as a helper reporting back, do not start a new one.
 */

export type StepKind =
  | 'read'
  | 'write'
  | 'command'
  | 'search'
  | 'web'
  | 'message'
  | 'helper'
  | 'skill'
  | 'question'
  | 'tool'
  | 'note';

export interface Step {
  /** Tool call id; null for notes. */
  id: string | null;
  kind: StepKind;
  title: string;
  startedAt: string;
  /** null while the tool call is running. */
  endedAt: string | null;
  failed: boolean;
}

export interface Ask {
  /** `helper` is a subagent's prompt, written by its parent agent. */
  kind: 'message' | 'task' | 'helper';
  sender: string | null;
  text: string;
}

/**
 * `open` is as far as the transcript goes; whether the agent is still behind
 * it depends on its container.
 */
export type RunOutcome = 'open' | 'done' | 'interrupted' | 'error';

export interface Run {
  startedAt: string;
  endedAt: string | null;
  lastEventAt: string;
  outcome: RunOutcome;
  asks: Ask[];
  steps: Step[];
  sent: { to: string; text: string }[];
  /** Paths written or edited. */
  files: string[];
  /** Closing words, or the error that ended the run. */
  result: string | null;
}

export interface TranscriptEntry {
  type?: string;
  timestamp?: string;
  isMeta?: boolean;
  isCompactSummary?: boolean;
  isApiErrorMessage?: boolean;
  attachment?: { type?: string; prompt?: unknown };
  message?: {
    model?: string;
    stop_reason?: string | null;
    content?: string | ContentBlock[];
  };
}

interface ContentBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  is_error?: boolean;
}

const MAX_TITLE = 160;
const MAX_ASK = 2000;
const MAX_RESULT = 4000;

const FINAL_STOPS = new Set(['end_turn', 'stop_sequence', 'max_tokens', 'refusal']);

function clip(text: string, max: number): string {
  return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
}

function oneLine(text: string, max = MAX_TITLE): string {
  return clip(text.replace(/\s+/g, ' ').trim(), max);
}

export function unescapeXml(s: string): string {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

function str(input: Record<string, unknown>, key: string): string {
  const v = input[key];
  return typeof v === 'string' ? v : '';
}

function baseName(path: string): string {
  return path.split('/').filter(Boolean).pop() ?? path;
}

function hostName(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

/** `mcp__google_drive__search_files` → `google drive: search files` */
function toolLabel(name: string): string {
  const mcp = /^mcp__(.+?)__(.+)$/.exec(name);
  return mcp ? `${mcp[1].replace(/_/g, ' ')}: ${mcp[2].replace(/_/g, ' ')}` : name;
}

/** What a tool call does, in words. Agents describe their own commands and helpers. */
export function describeTool(name: string, input: Record<string, unknown>): { kind: StepKind; title: string } {
  const file = baseName(str(input, 'file_path') || str(input, 'notebook_path') || str(input, 'path'));
  const short = name.replace(/^mcp__nanoclaw__/, '');
  switch (short) {
    case 'Read':
      return { kind: 'read', title: `Reading ${file}` };
    case 'Write':
      return { kind: 'write', title: `Writing ${file}` };
    case 'Edit':
    case 'NotebookEdit':
      return { kind: 'write', title: `Editing ${file}` };
    case 'Bash':
      return { kind: 'command', title: oneLine(str(input, 'description') || `Running ${str(input, 'command')}`) };
    case 'Grep':
    case 'Glob':
      return { kind: 'search', title: `Searching files for "${oneLine(str(input, 'pattern'), 60)}"` };
    case 'WebSearch':
      return { kind: 'web', title: oneLine(`Searching the web for "${str(input, 'query')}"`) };
    case 'WebFetch':
      return { kind: 'web', title: oneLine(`Reading ${hostName(str(input, 'url'))}`) };
    case 'Agent':
    case 'Task':
      return { kind: 'helper', title: oneLine(str(input, 'description') || 'Helper') };
    case 'Skill':
      return { kind: 'skill', title: oneLine(`Using the ${str(input, 'skill')} skill`) };
    case 'send_message':
      return { kind: 'message', title: oneLine(`Sending a message to ${str(input, 'to') || 'the chat'}`) };
    case 'send_file':
      return { kind: 'message', title: oneLine(`Sending ${file || 'a file'} to ${str(input, 'to') || 'the chat'}`) };
    case 'send_card':
      return { kind: 'message', title: 'Sending a card' };
    case 'ask_user_question':
      return { kind: 'question', title: oneLine(str(input, 'question') || str(input, 'title') || 'Asking you a question') };
    default:
      return { kind: 'tool', title: oneLine(toolLabel(name)) };
  }
}

/** The messages and tasks in a prompt built by NanoClaw's formatter. */
export function parseAsks(prompt: string): Ask[] {
  const found: { at: number; ask: Ask }[] = [];
  for (const m of prompt.matchAll(/<message\b([^>]*)>([\s\S]*?)<\/message>/g)) {
    // Runner notices quote `<message to="name">` as an example; real ones name a sender.
    const sender = /\ssender="([^"]*)"/.exec(m[1])?.[1];
    if (!sender) continue;
    found.push({
      at: m.index,
      ask: { kind: 'message', sender: unescapeXml(sender), text: clip(unescapeXml(m[2]).trim(), MAX_ASK) },
    });
  }
  for (const m of prompt.matchAll(/<task\b[^>]*>([\s\S]*?)<\/task>/g)) {
    const text = m[1].replace(/^[\s\S]*?Instructions:\n/, '');
    found.push({ at: m.index, ask: { kind: 'task', sender: null, text: clip(unescapeXml(text).trim(), MAX_ASK) } });
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.ask);
}

/** Splits final text into delivered `<message to>` blocks and what is left. */
function parseFinalText(text: string): { sent: { to: string; text: string }[]; rest: string } {
  const sent: { to: string; text: string }[] = [];
  const rest = text
    .replace(/<internal>[\s\S]*?<\/internal>/g, '')
    .replace(/<message\s+to="([^"]*)"[^>]*>([\s\S]*?)<\/message>/g, (_, to: string, body: string) => {
      sent.push({ to: unescapeXml(to), text: clip(body.trim(), MAX_RESULT) });
      return '';
    })
    .trim();
  return { sent, rest };
}

function promptOf(e: TranscriptEntry): string | null {
  const content = e.message?.content;
  if (typeof content === 'string') return content;
  const text = (content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('\n');
  return text.trim() ? text : null;
}

/** Adds one transcript entry to `runs`. Entries must arrive in file order. */
export function trackEntry(runs: Run[], e: TranscriptEntry, isSubagent: boolean): void {
  const at = e.timestamp;
  if (!at) return;
  const last = runs[runs.length - 1] as Run | undefined;

  if (e.type === 'attachment') {
    // A message that arrived mid-run is handed to the agent as an attachment.
    if (last?.outcome === 'open' && typeof e.attachment?.prompt === 'string') last.asks.push(...parseAsks(e.attachment.prompt));
    return;
  }

  if (e.type === 'user') {
    const blocks = Array.isArray(e.message?.content) ? e.message.content : [];
    for (const b of blocks) {
      if (b.type !== 'tool_result' || !last) continue;
      const step = last.steps.find((s) => s.id === b.tool_use_id);
      if (step) {
        step.endedAt = at;
        step.failed = b.is_error === true;
      }
      last.lastEventAt = at;
    }

    const prompt = promptOf(e);
    if (prompt === null || e.isMeta) return;

    if (e.isCompactSummary) {
      if (last?.outcome === 'open') {
        last.steps.push({ id: null, kind: 'note', title: 'Ran low on memory and summarized the conversation so far', startedAt: at, endedAt: at, failed: false });
        last.lastEventAt = at;
      }
      return;
    }
    if (prompt.startsWith('[Request interrupted')) {
      if (last) close(last, 'interrupted', at);
      return;
    }

    const asks = isSubagent && !last ? [{ kind: 'helper' as const, sender: null, text: clip(prompt.trim(), MAX_ASK) }] : parseAsks(prompt);
    if (asks.length === 0 && last) {
      // A helper's report or a runner notice: the same work goes on.
      reopen(last, at);
      return;
    }
    if (last?.outcome === 'open') close(last, 'interrupted', last.lastEventAt);
    runs.push({ startedAt: at, endedAt: null, lastEventAt: at, outcome: 'open', asks, steps: [], sent: [], files: [], result: null });
    return;
  }

  if (e.type !== 'assistant' || !last) return;

  const text = promptOf(e);
  if (e.message?.model === '<synthetic>') {
    // Local notices, not replies. Only API errors end a run.
    if (e.isApiErrorMessage) {
      close(last, 'error', at);
      last.result = clip(text ?? 'API error', MAX_RESULT);
    }
    return;
  }

  reopen(last, at);
  const final = FINAL_STOPS.has(e.message?.stop_reason ?? '');

  for (const b of Array.isArray(e.message?.content) ? e.message.content : []) {
    if (b.type === 'text' && b.text?.trim()) {
      const { sent, rest } = parseFinalText(b.text);
      if (sent.length > 0) last.sent.push(...sent);
      if (final) last.result = clip(rest || sent.map((s) => s.text).join('\n\n'), MAX_RESULT) || null;
      else if (rest) last.steps.push({ id: null, kind: 'note', title: oneLine(rest, 280), startedAt: at, endedAt: at, failed: false });
    }
    if (b.type === 'tool_use' && b.id && b.name && !last.steps.some((s) => s.id === b.id)) {
      const input = b.input ?? {};
      const { kind, title } = describeTool(b.name, input);
      last.steps.push({ id: b.id, kind, title, startedAt: at, endedAt: null, failed: false });
      if (kind === 'write') {
        const path = str(input, 'file_path') || str(input, 'notebook_path');
        if (path && !last.files.includes(path)) last.files.push(path);
      }
      if (b.name === 'mcp__nanoclaw__send_message') {
        last.sent.push({ to: str(input, 'to'), text: clip(str(input, 'text'), MAX_RESULT) });
      }
    }
  }

  if (final) close(last, 'done', at);
}

function reopen(run: Run, at: string): void {
  run.outcome = 'open';
  run.endedAt = null;
  run.lastEventAt = at;
}

function close(run: Run, outcome: RunOutcome, at: string): void {
  run.outcome = outcome;
  run.endedAt = at;
  run.lastEventAt = at;
}
