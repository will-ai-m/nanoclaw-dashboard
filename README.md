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

- **Mission Control**, the **3D Office** and **Hogwarts**, which follow agents live from their transcripts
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
- **Mission Control** — what every agent is doing right now in plain words, who needs you, a timeline per agent, and what got done; click an agent for its runs step by step. Agents can appear as Pokemon or as Hogwarts characters (requires `dataDir`)
- **Agent Groups** — detail with sessions, wirings, destinations, members
- **Sessions** — chat and scheduled-task sessions: status, container state, context window usage
- **Channels** — live/offline status, messaging groups, sender policies
- **Messages** — per-session inbound/outbound message viewer
- **Users** — privilege hierarchy (owner → admin → member), group memberships
- **Logs** — real-time log viewer (requires log push or SSE source)
- **Pokemon Office** — the ten most recent sessions as Pokemon at work: walking while the agent works, asleep once its container stops
- **3D Office** — the same agents as Mission Control in a 3D Pokemon Center: at a desk while working, at the front counter when they need you, in the lounge when awake, in the nap room when asleep. Freeze stops all movement to save energy (requires `dataDir`)
- **Hogwarts** — the same agents in a castle cut open like a doll's house, each played by a character drawn at random when the page opens. Hedwig, Dobby, Hagrid, Buckbeak, Madam Pomfrey, Professor Sprout, Filch, Mrs Norris, Nearly Headless Nick and Moaning Myrtle only live there and play no agent. Portraits on the Grand Staircase show the characters nobody is playing. The room says what an agent is doing: Library for reading, Potions for commands, Transfiguration for file changes, Owlery for messages, the Headmaster's Office when it stopped mid-job to ask you something, the Trophy Room after a finished job, the Greenhouses when the next one is due within the hour, its own bed when asleep; agents whose jobs are paused doze anywhere in the castle. Every step sends sparks from the wand, in a color for each kind of step and red for trouble, a finished job sends out a Patronus, and the Hungarian Horntail flies to the Astronomy Tower when a job takes far longer than that agent's usual. The leading house gets its feast in the Great Hall on Sundays and holidays. Freeze stops all movement to save energy; agents still turn up in the right room. House points count finished and failed runs of the last 7 days (requires `dataDir`)
- **Traces** — every API call of a session, with its trigger, tool calls and subagents (requires `dataDir`)

Pokemon sprites load from PokeAPI's GitHub repository and the 3D Office and Hogwarts load three.js from jsDelivr, so the viewer's browser needs internet access for those.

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
| `/api/mission?hours=24` | GET | Every agent's current state, plus its runs over the last 1–168 hours |
| `/api/mission/:sessionId` | GET | One agent's runs, step by step |
| `/api/traces` | GET | Transcripts, newest first |
| `/api/traces/:agentGroupId/:sessionId` | GET | API calls of one transcript (`/subagents` lists its subagents) |
| `/api/status` | GET | Health check |

## License

MIT
