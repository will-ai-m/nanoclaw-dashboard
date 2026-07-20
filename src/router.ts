/**
 * Dashboard route dispatch.
 * All data comes from the in-memory store (populated via POST /api/ingest).
 */
import type http from 'http';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, resolve } from 'path';

import { getSnapshot, getLastUpdated, getLogBuffer } from './store.js';
import { listTraceSessions, parseSession, listSubagents, parseSubagent } from './traces.js';
import { overviewPage } from './ui/pages/overview.js';
import { agentGroupsPage } from './ui/pages/agent-groups.js';
import { sessionsPage } from './ui/pages/sessions.js';
import { channelsPage } from './ui/pages/channels.js';
import { messagesPage } from './ui/pages/messages.js';
import { usersPage } from './ui/pages/users.js';
import { logsPage } from './ui/pages/logs.js';
import { pokemonOfficePage } from './ui/pages/pokemon-office.js';
import { tracesPage } from './ui/pages/traces.js';

let dataDirPath: string | null = null;

export function setDataDir(dir: string): void {
  dataDirPath = dir;
}

const SPRITES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sprites');

function json(res: http.ServerResponse, data: unknown, status = 200): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function html(res: http.ServerResponse, content: string): void {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(content);
}

export async function dispatch(
  method: string,
  path: string,
  params: URLSearchParams,
  res: http.ServerResponse,
): Promise<void> {
  const s = getSnapshot();

  // --- Static sprites ---
  if (method === 'GET' && path.startsWith('/sprites/')) {
    const file = path.slice('/sprites/'.length);
    if (/^[\w.-]+$/.test(file)) {
      try {
        const buf = readFileSync(join(SPRITES_DIR, file));
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
        res.end(buf);
        return;
      } catch {
        res.writeHead(404);
        res.end();
        return;
      }
    }
  }

  // --- API routes ---
  if (method === 'GET' && path === '/api/status') {
    return json(res, { ok: true, hasData: !!s, lastUpdated: getLastUpdated() });
  }

  if (method === 'GET' && path === '/api/overview') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, {
      assistantName: s.assistant_name,
      uptime: s.uptime,
      agentGroups: {
        total: s.agent_groups.length,
        list: s.agent_groups.map((g) => ({ id: g.id, name: g.name, folder: g.folder })),
      },
      sessions: {
        active: s.sessions.filter((x) => x.status === 'active').length,
        running: s.sessions.filter((x) => x.container_status === 'running' || x.container_status === 'idle').length,
      },
      channels: {
        registered: s.channels.filter((c) => c.isRegistered).map((c) => c.channelType),
        live: s.channels.filter((c) => c.isLive).map((c) => c.channelType),
        messagingGroups: s.channels.reduce((n, c) => n + c.groups.length, 0),
        byType: Object.fromEntries(s.channels.map((c) => [c.channelType, c.groups.length])),
      },
      users: {
        total: s.users.length,
        owners: s.users.filter((u) => u.privilege === 'owner').length,
        globalAdmins: s.users.filter((u) => u.privilege === 'global_admin').length,
      },
      lastUpdated: getLastUpdated(),
    });
  }

  if (method === 'GET' && path === '/api/activity') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, { buckets: s.activity });
  }

  if (method === 'GET' && path === '/api/agent-groups') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, s.agent_groups);
  }

  if (method === 'GET' && path.startsWith('/api/agent-groups/')) {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    const id = path.slice('/api/agent-groups/'.length);
    const group = s.agent_groups.find((g) => g.id === id);
    if (!group) return json(res, { error: 'Not found' }, 404);
    return json(res, {
      group,
      sessions: s.sessions.filter((x) => x.agent_group_id === id),
      wirings: group.wirings,
      destinations: group.destinations,
      members: group.members,
      admins: group.admins,
    });
  }

  if (method === 'GET' && path === '/api/sessions') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, s.sessions);
  }

  if (method === 'GET' && path === '/api/channels') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, {
      channels: s.channels,
      liveAdapters: s.channels.filter((c) => c.isLive).map((c) => c.channelType),
      registeredChannels: s.channels.filter((c) => c.isRegistered).map((c) => c.channelType),
    });
  }

  if (method === 'GET' && path === '/api/messages') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    const agentGroupId = params.get('agentGroupId');
    const sessionId = params.get('sessionId');
    if (!agentGroupId || !sessionId) return json(res, { error: 'agentGroupId and sessionId required', inbound: [], outbound: [] });
    const msgs = (s as unknown as Record<string, unknown>).messages as Array<{ agentGroupId: string; sessionId: string; inbound: unknown[]; outbound: unknown[] }> | undefined;
    const match = msgs?.find((m) => m.agentGroupId === agentGroupId && m.sessionId === sessionId);
    return json(res, match || { inbound: [], outbound: [] });
  }

  if (method === 'GET' && path === '/api/users') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, s.users);
  }

  if (method === 'GET' && path === '/api/tokens/summary') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, s.tokens);
  }

  if (method === 'GET' && path === '/api/context') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, { sessions: s.context_windows });
  }

  if (method === 'GET' && path === '/api/logs/recent') {
    const lines = getLogBuffer().slice(-20);
    return json(res, { lines });
  }

  if (method === 'GET' && path.startsWith('/api/traces')) {
    if (!dataDirPath) return json(res, { error: 'Traces not configured (dataDir not set)' }, 503);

    const rest = path.slice('/api/traces'.length);

    if (rest === '' || rest === '/') {
      const sessions = listTraceSessions(dataDirPath);
      const groupNames = new Map(s?.agent_groups.map((g) => [g.id, g.name]) ?? []);
      return json(res, sessions.map((sess) => ({ ...sess, agentGroupName: groupNames.get(sess.agentGroupId) ?? sess.agentGroupId })));
    }

    const parts = rest.replace(/^\//, '').split('/');
    if (parts.length === 2) {
      const [agentGroupId, sessionId] = parts;
      if (!/^[\w-]+$/.test(agentGroupId) || !/^[\w-]+$/.test(sessionId)) {
        return json(res, { error: 'Invalid id' }, 400);
      }
      const parsed = parseSession(dataDirPath, agentGroupId, sessionId);
      if (!parsed) return json(res, { error: 'Not found' }, 404);
      return json(res, parsed);
    }

    if (parts.length === 3 && parts[2] === 'subagents') {
      const [agentGroupId, sessionId] = parts;
      if (!/^[\w-]+$/.test(agentGroupId) || !/^[\w-]+$/.test(sessionId)) {
        return json(res, { error: 'Invalid id' }, 400);
      }
      return json(res, listSubagents(dataDirPath, agentGroupId, sessionId));
    }

    if (parts.length === 4 && parts[2] === 'subagents') {
      const [agentGroupId, sessionId, , subagentId] = parts;
      if (!/^[\w-]+$/.test(agentGroupId) || !/^[\w-]+$/.test(sessionId) || !/^agent-[a-f0-9]+$/.test(subagentId)) {
        return json(res, { error: 'Invalid id' }, 400);
      }
      const parsed = parseSubagent(dataDirPath, agentGroupId, sessionId, subagentId);
      if (!parsed) return json(res, { error: 'Not found' }, 404);
      return json(res, parsed);
    }

    return json(res, { error: 'Not found' }, 404);
  }

  if (method === 'GET' && path === '/api/pokemon-office') {
    if (!s) return json(res, { error: 'No data yet' }, 503);

    type MsgRow = Record<string, unknown>;
    type MsgEntry = { agentGroupId: string; sessionId: string; outbound: MsgRow[] };
    const msgs = (s as unknown as Record<string, unknown>).messages as MsgEntry[] | undefined;

    const active = s.sessions
      .filter((x) => x.container_status === 'running' || x.container_status === 'idle' || x.container_status === 'stopped')
      .sort((a, b) => {
        if (a.container_status !== b.container_status) return a.container_status === 'running' ? -1 : 1;
        return (b.last_active || '') > (a.last_active || '') ? 1 : -1;
      });

    return json(res, {
      timestamp: s.timestamp,
      uptime: s.uptime,
      sessions: active.slice(0, 6).map((session) => {
        const entry = msgs?.find((m) => m.agentGroupId === session.agent_group_id && m.sessionId === session.id);
        const lastOut = entry?.outbound?.slice(-1)[0];
        let lastMessage: string | null = null;
        if (lastOut?.content) {
          try {
            const parsed = JSON.parse(String(lastOut.content));
            lastMessage = typeof parsed.text === 'string' ? parsed.text : null;
          } catch {
            lastMessage = typeof lastOut.content === 'string' ? String(lastOut.content) : null;
          }
          if (lastMessage) lastMessage = lastMessage.replace(/\s+/g, ' ').trim().slice(0, 120);
        }
        return {
          id: session.id,
          container_status: session.container_status,
          agent_group_name: session.agent_group_name || 'Unknown',
          channel_type: session.channel_type || '',
          destination: session.messaging_group_name || session.platform_id || session.channel_type || 'Unknown',
          last_message: lastMessage,
        };
      }),
    });
  }

  // --- HTML pages ---
  if (method === 'GET') {
    if (path === '/dashboard') return html(res, overviewPage());
    if (path.startsWith('/dashboard/agent-groups')) return html(res, agentGroupsPage());
    if (path === '/dashboard/sessions') return html(res, sessionsPage());
    if (path === '/dashboard/channels') return html(res, channelsPage());
    if (path.startsWith('/dashboard/messages')) return html(res, messagesPage());
    if (path === '/dashboard/users') return html(res, usersPage());
    if (path === '/dashboard/logs') return html(res, logsPage());
    if (path === '/dashboard/pokemon') return html(res, pokemonOfficePage());
    if (path.startsWith('/dashboard/traces')) return html(res, tracesPage());
    if (path === '/') {
      res.writeHead(302, { Location: '/dashboard' });
      res.end();
      return;
    }
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
}
