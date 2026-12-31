/**
 * Dashboard route dispatch.
 * All data comes from the in-memory store (populated via POST /api/ingest).
 */
import type http from 'http';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, resolve } from 'path';

import { getSnapshot, getLastUpdated, getLogBuffer } from './store.js';
import { viewAgentDetail, viewMission } from './mission.js';
import { listTraceSessions, parseSession, listSubagents, parseSubagent } from './traces.js';
import { agentLabels, getMessages, transcriptOwner, viewContext, viewOffice, viewSessions, viewTokens } from './view.js';
import { missionPage } from './ui/pages/mission.js';
import { office3dPage } from './ui/pages/office-3d.js';
import { hogwartsPage } from './ui/pages/hogwarts.js';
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

const MISSION_MAX_HOURS = 7 * 24;

const PUBLIC_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const SPRITES_DIR = join(PUBLIC_DIR, 'sprites');
const ASSETS_DIR = join(PUBLIC_DIR, 'assets');
const ASSET_TYPES: Record<string, string> = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };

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

  // --- Page scripts and styles ---
  const asset = method === 'GET' ? /^\/assets\/([\w-]+\.(js|css))$/.exec(path) : null;
  if (asset) {
    try {
      const buf = readFileSync(join(ASSETS_DIR, asset[1]));
      // Revalidate, so an updated dashboard never runs an old script against a new API.
      res.writeHead(200, { 'Content-Type': ASSET_TYPES[asset[2]], 'Cache-Control': 'no-cache' });
      res.end(buf);
    } catch {
      res.writeHead(404);
      res.end();
    }
    return;
  }

  // --- API routes ---
  if (method === 'GET' && path === '/api/status') {
    return json(res, { ok: true, hasData: !!s, lastUpdated: getLastUpdated() });
  }

  if (method === 'GET' && path === '/api/overview') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    const sessions = viewSessions(s, dataDirPath);
    return json(res, {
      // `assistant_name` is an install-wide default that NanoClaw has deprecated; agents have their own names.
      assistantName: [...new Set(s.agent_groups.map((g) => g.name))].join(', ') || s.assistant_name,
      uptime: s.uptime,
      agentGroups: {
        total: s.agent_groups.length,
        list: s.agent_groups.map((g) => ({ id: g.id, name: g.name, folder: g.folder })),
      },
      sessions: {
        active: sessions.filter((x) => x.status === 'active').length,
        tasks: sessions.filter((x) => x.status === 'active' && x.kind === 'task').length,
        running: sessions.filter((x) => x.container_status === 'running' || x.container_status === 'idle').length,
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
    const sessions = viewSessions(s, dataDirPath);
    return json(res, s.agent_groups.map((g) => ({
      ...g,
      runningSessions: sessions.filter(
        (x) => x.agent_group_id === g.id && (x.container_status === 'running' || x.container_status === 'idle'),
      ).length,
    })));
  }

  if (method === 'GET' && path.startsWith('/api/agent-groups/')) {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    const id = path.slice('/api/agent-groups/'.length);
    const group = s.agent_groups.find((g) => g.id === id);
    if (!group) return json(res, { error: 'Not found' }, 404);
    return json(res, {
      group,
      sessions: viewSessions(s, dataDirPath).filter((x) => x.agent_group_id === id),
      wirings: group.wirings,
      destinations: group.destinations,
      members: group.members,
      admins: group.admins,
    });
  }

  if (method === 'GET' && path === '/api/sessions') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, viewSessions(s, dataDirPath));
  }

  if (method === 'GET' && path === '/api/channels') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    const agents = agentLabels(s.agent_groups);
    return json(res, {
      channels: s.channels.map((c) => ({
        ...c,
        groups: c.groups.map((g) => ({
          ...g,
          agents: g.agents.map((a) => ({ ...a, agent_group_name: agents.get(a.agent_group_id) ?? a.agent_group_name })),
        })),
      })),
      liveAdapters: s.channels.filter((c) => c.isLive).map((c) => c.channelType),
      registeredChannels: s.channels.filter((c) => c.isRegistered).map((c) => c.channelType),
    });
  }

  if (method === 'GET' && path === '/api/messages') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    const agentGroupId = params.get('agentGroupId');
    const sessionId = params.get('sessionId');
    if (!agentGroupId || !sessionId) return json(res, { error: 'agentGroupId and sessionId required', inbound: [], outbound: [] });
    const match = getMessages(s).find((m) => m.agentGroupId === agentGroupId && m.sessionId === sessionId);
    return json(res, match || { inbound: [], outbound: [] });
  }

  if (method === 'GET' && path === '/api/users') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    const agents = agentLabels(s.agent_groups);
    return json(res, s.users.map((u) => ({
      ...u,
      memberships: u.memberships.map((m) => ({ ...m, agent_group_name: agents.get(m.agent_group_id) ?? m.agent_group_name })),
    })));
  }

  if (method === 'GET' && path === '/api/tokens/summary') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, viewTokens(s, dataDirPath));
  }

  if (method === 'GET' && path === '/api/context') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, { sessions: viewContext(s, dataDirPath) });
  }

  if (method === 'GET' && path === '/api/logs/recent') {
    const lines = getLogBuffer().slice(-20);
    return json(res, { lines });
  }

  if (method === 'GET' && path.startsWith('/api/traces')) {
    if (!dataDirPath) return json(res, { error: 'Traces not configured (dataDir not set)' }, 503);

    const rest = path.slice('/api/traces'.length);

    if (rest === '' || rest === '/') {
      const agents = agentLabels(s?.agent_groups ?? []);
      const sessions = s ? viewSessions(s, dataDirPath) : [];
      return json(res, listTraceSessions(dataDirPath).map(({ transcript, summary }) => {
        const owner = s ? transcriptOwner(transcript, s, sessions) : null;
        return {
          ...summary,
          agentGroupName: agents.get(summary.agentGroupId) ?? summary.agentGroupId,
          label: owner?.label ?? null,
          kind: owner?.kind ?? null,
        };
      }));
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

  if (method === 'GET' && (path === '/api/mission' || path.startsWith('/api/mission/'))) {
    if (!dataDirPath) return json(res, { error: 'Mission Control not configured (dataDir not set)' }, 503);
    if (!s) return json(res, { error: 'No data yet' }, 503);

    if (path === '/api/mission') {
      const hours = Number(params.get('hours') ?? 24);
      if (!(hours > 0 && hours <= MISSION_MAX_HOURS)) return json(res, { error: 'Invalid hours' }, 400);
      return json(res, viewMission(s, dataDirPath, hours));
    }

    const detail = viewAgentDetail(s, dataDirPath, path.slice('/api/mission/'.length));
    if (!detail) return json(res, { error: 'Not found' }, 404);
    return json(res, detail);
  }

  if (method === 'GET' && path === '/api/pokemon-office') {
    if (!s) return json(res, { error: 'No data yet' }, 503);
    return json(res, viewOffice(s, dataDirPath));
  }

  // --- HTML pages ---
  if (method === 'GET') {
    if (path === '/dashboard') return html(res, overviewPage());
    if (path === '/dashboard/mission') return html(res, missionPage());
    if (path === '/dashboard/office-3d') return html(res, office3dPage());
    if (path === '/dashboard/hogwarts') return html(res, hogwartsPage());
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
