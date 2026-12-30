# @qwibitai/nanoclaw-dashboard

Dashboard for [NanoClaw](https://github.com/qwibitai/nanoclaw) — receives JSON snapshots and serves a monitoring UI.

## Architecture

The dashboard is a standalone HTTP server with zero NanoClaw dependencies. It receives periodic JSON snapshots via `POST /api/ingest` and serves a dark-themed monitoring UI.

```
NanoClaw (pusher)              Dashboard (this package)
┌──────────┐    POST JSON      ┌──────────────┐
│ collects │ ────────────────→ │ /api/ingest  │
│ DB data  │   every 60s       │ in-memory    │
│          │                   │ data store   │
└──────────┘                   │ serves UI    │
                               └──────────────┘
```

## Install

```bash
npm install @qwibitai/nanoclaw-dashboard
```

## Usage

### As a CLI

```bash
DASHBOARD_SECRET=my-secret npx nanoclaw-dashboard
```

### As a library

```ts
import { startDashboard } from '@qwibitai/nanoclaw-dashboard';

startDashboard({ port: 3100, secret: 'my-secret', dataDir: '/path/to/nanoclaw/data' });
```

### Data directory

`dataDir` (CLI: `DASHBOARD_DATA_DIR`) points at NanoClaw's `data/` folder. It is optional; the dashboard only reads transcripts and heartbeat files there, never the databases. With it you also get:

- **Traces**, including subagents
- token usage counted once per API call, and context use per session
- live container state: a session counts as running only while its heartbeat is fresh, so rows left at `running` by a host restart show as stopped

Context use is measured against NanoClaw's compaction window (165K tokens, or `CLAUDE_CODE_AUTO_COMPACT_WINDOW` if set).

### With NanoClaw

Use the `/add-dashboard` skill in your NanoClaw installation:
- Installs this package
- Adds a pusher module that collects data and sends JSON snapshots
- Starts the dashboard as part of the NanoClaw process

## Pages

- **Overview** — agent groups, sessions, channels, token usage, context windows, activity chart
- **Agent Groups** — detail with sessions, wirings, destinations, members
- **Sessions** — chat and scheduled-task sessions: status, container state, context window usage
- **Channels** — live/offline status, messaging groups, sender policies
- **Messages** — per-session inbound/outbound message viewer
- **Users** — privilege hierarchy (owner → admin → member), group memberships
- **Logs** — real-time log viewer (requires log push or SSE source)
- **Pokemon Office** — the ten most recent sessions as Pokemon at work: walking while the agent works, asleep once its container stops
- **Traces** — every API call of a session, with its trigger, tool calls and subagents (requires `dataDir`)

## API

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/ingest` | POST | Receive JSON snapshot from NanoClaw |
| `/api/overview` | GET | Summary stats |
| `/api/agent-groups` | GET | All agent groups |
| `/api/sessions` | GET | All sessions |
| `/api/channels` | GET | Channel status |
| `/api/users` | GET | Users and roles |
| `/api/tokens/summary` | GET | Token usage |
| `/api/context` | GET | Context window usage |
| `/api/activity` | GET | Message activity (24h) |
| `/api/pokemon-office` | GET | Sessions shown in the Pokemon Office |
| `/api/traces` | GET | Transcripts, newest first |
| `/api/traces/:agentGroupId/:sessionId` | GET | API calls of one transcript (`/subagents` lists its subagents) |
| `/api/status` | GET | Health check |

## License

MIT
