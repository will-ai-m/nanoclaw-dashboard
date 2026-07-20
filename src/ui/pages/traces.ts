import { layout } from '../layout.js';

export function tracesPage(): string {
  const css = `
    .traces-layout { display: flex; gap: 16px; height: calc(100vh - 88px); overflow: hidden; }

    /* Left panel */
    .session-panel { width: 300px; flex-shrink: 0; display: flex; flex-direction: column; gap: 10px; }
    .session-panel select { width: 100%; }
    .session-list { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
    .session-card {
      background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 6px;
      padding: 10px 12px; cursor: pointer; transition: border-color 0.15s;
    }
    .session-card:hover { border-color: #4a4a4a; }
    .session-card.selected { border-color: #7eb8da; background: #111e28; }
    .session-card .sg { font-size: 12px; color: #aaa; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .session-card .sid { font-family: monospace; font-size: 11px; color: #666; }
    .session-card .smeta { display: flex; gap: 6px; align-items: center; margin-top: 5px; flex-wrap: wrap; }
    .session-card .stime { font-size: 11px; color: #555; margin-top: 3px; }

    /* Right panel */
    .turn-panel { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }

    /* Subagent list */
    .subagent-section { margin-bottom: 10px; }
    .subagent-toggle {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 12px; cursor: pointer; user-select: none;
      background: #111; border: 1px solid #222; border-radius: 6px;
      font-size: 13px; color: #aaa; transition: border-color 0.15s;
    }
    .subagent-toggle:hover { border-color: #3a3a3a; color: #ccc; }
    .subagent-toggle-arrow { font-size: 11px; color: #555; transition: transform 0.15s; }
    .subagent-toggle.open .subagent-toggle-arrow { transform: rotate(90deg); }
    .subagent-list { display: none; flex-direction: column; gap: 4px; margin-top: 4px; }
    .subagent-list.open { display: flex; }
    .subagent-row {
      background: #111; border: 1px solid #1e1e1e; border-radius: 5px;
      display: flex; align-items: center; gap: 8px;
      padding: 7px 12px; cursor: pointer; user-select: none;
      transition: border-color 0.15s, background 0.15s;
    }
    .subagent-row:hover { background: #161616; border-color: #2a2a2a; }
    .subagent-row.active { border-color: #7eb8da; background: #0d1e28; }
    .subagent-desc { font-size: 12px; color: #bbb; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .subagent-id { font-family: monospace; font-size: 10px; color: #555; }

    /* Back link */
    .back-link {
      display: inline-flex; align-items: center; gap: 5px;
      font-size: 12px; color: #7eb8da; cursor: pointer;
      padding: 4px 0; margin-bottom: 8px; background: none; border: none;
    }
    .back-link:hover { color: #a8d4ef; }

    /* Turn rows */
    .turn-row {
      background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 6px;
      display: flex; align-items: center; gap: 8px;
      padding: 9px 14px; cursor: pointer; user-select: none;
      transition: border-color 0.15s, background 0.15s;
    }
    .turn-row:hover { background: #1f1f1f; border-color: #3a3a3a; }
    .turn-index { color: #555; font-size: 12px; width: 26px; flex-shrink: 0; }
    .turn-model { font-size: 13px; color: #ccc; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .turn-badges { display: flex; gap: 5px; flex-shrink: 0; align-items: center; }
    .turn-time { font-size: 11px; color: #555; flex-shrink: 0; }
    .turn-open-hint { font-size: 11px; color: #444; flex-shrink: 0; }

    /* Modal */
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0,0,0,0.78);
      display: none; z-index: 1000; align-items: center; justify-content: center;
    }
    .modal-backdrop.open { display: flex; }
    .modal {
      width: 92vw; max-width: 1400px; height: 90vh;
      background: #141414; border: 1px solid #2a2a2a; border-radius: 10px;
      display: flex; flex-direction: column; overflow: hidden;
    }
    .modal-header {
      display: flex; align-items: center; gap: 12px;
      padding: 12px 18px; border-bottom: 1px solid #2a2a2a; flex-shrink: 0;
    }
    .modal-turn-label { font-size: 14px; color: #ccc; flex: 1; min-width: 0;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .modal-nav-btn {
      background: #1a1a1a; border: 1px solid #2a2a2a; color: #ccc;
      border-radius: 4px; padding: 5px 12px; cursor: pointer; font-size: 13px;
      transition: background 0.15s, border-color 0.15s;
    }
    .modal-nav-btn:hover:not(:disabled) { background: #252525; border-color: #3a3a3a; }
    .modal-nav-btn:disabled { color: #444; cursor: default; }
    .modal-close-btn {
      background: none; border: 1px solid #2a2a2a; color: #888;
      border-radius: 4px; padding: 5px 10px; cursor: pointer; font-size: 14px;
      transition: color 0.15s, border-color 0.15s;
    }
    .modal-close-btn:hover { color: #e0e0e0; border-color: #4a4a4a; }
    .modal-body { flex: 1; overflow-y: auto; padding: 20px 24px; }

    /* Turn detail (inside modal) */
    .turn-meta { font-size: 11px; color: #666; margin-bottom: 14px; line-height: 2; }
    .turn-meta span { margin-right: 18px; }

    /* Token grid */
    .token-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .token-cell { background: #111; border: 1px solid #222; border-radius: 5px; padding: 10px; text-align: center; }
    .token-cell .tv { font-size: 18px; font-weight: 700; color: #e0e0e0; }
    .token-cell .tl { font-size: 10px; color: #666; margin-top: 3px; text-transform: uppercase; letter-spacing: 0.4px; }
    .token-cell .tsub { font-size: 10px; color: #444; margin-top: 3px; }

    /* Tool calls */
    .tool-calls { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
    details.tool-item { background: #111; border: 1px solid #222; border-radius: 5px; }
    details.tool-item summary {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 12px; cursor: pointer; list-style: none; outline: none;
    }
    details.tool-item summary:hover { background: #161616; }
    details.tool-item summary::-webkit-details-marker { display: none; }
    .tool-name { font-size: 13px; color: #7eb8da; flex: 1; font-family: monospace; }
    .tool-dur { font-size: 11px; color: #555; }
    .tool-arrow { font-size: 10px; color: #555; }
    .tool-body { padding: 10px 12px; border-top: 1px solid #1e1e1e; }
    .tool-label { font-size: 10px; color: #666; text-transform: uppercase; letter-spacing: 0.4px; margin-bottom: 5px; margin-top: 10px; }
    .tool-label:first-child { margin-top: 0; }

    /* Code blocks */
    pre.code-block {
      background: #0a0a0a; border: 1px solid #1e1e1e; border-radius: 4px;
      padding: 12px; font-size: 12px; font-family: 'Cascadia Code', 'Fira Code', monospace;
      overflow-x: auto; white-space: pre-wrap; word-break: break-all;
      max-height: 600px; overflow-y: auto; color: #ccc; line-height: 1.5;
    }

    /* Thinking block */
    details.thinking-item { background: #1a1228; border: 1px solid #2d1f42; border-radius: 5px; margin-bottom: 12px; }
    details.thinking-item summary {
      padding: 8px 12px; cursor: pointer; list-style: none; font-size: 13px; color: #c084fc;
    }
    details.thinking-item summary::-webkit-details-marker { display: none; }
    .thinking-body { padding: 10px 12px; border-top: 1px solid #2d1f42; }

    /* Output text */
    .output-block {
      background: #0a0a0a; border: 1px solid #1e1e1e; border-radius: 5px;
      padding: 14px; font-size: 13px; color: #ddd; white-space: pre-wrap;
      word-break: break-word; line-height: 1.7;
    }

    /* Section title inside modal */
    .dtitle { font-size: 12px; font-weight: 600; color: #888; text-transform: uppercase;
               letter-spacing: 0.5px; margin: 16px 0 8px; }
    .dtitle:first-child { margin-top: 0; }
  `;

  const body = `
<div class="page-title">Traces</div>
<div class="traces-layout">
  <!-- Session list -->
  <div class="session-panel">
    <select id="group-filter" onchange="filterSessions()">
      <option value="">All agent groups</option>
    </select>
    <div class="session-list" id="session-list">
      <div class="loading">Loading sessions…</div>
    </div>
  </div>

  <!-- Turns panel -->
  <div class="turn-panel" id="turn-panel">
    <div class="loading" style="margin-top:40px; text-align:center; color:#555;">
      Select a session to view traces
    </div>
  </div>
</div>

<!-- Turn detail modal -->
<div id="turn-modal" class="modal-backdrop" onclick="handleModalBackdropClick(event)">
  <div class="modal">
    <div class="modal-header">
      <div class="modal-turn-label" id="modal-turn-label">—</div>
      <button class="modal-nav-btn" id="modal-prev" onclick="navTurn(-1)">&#8592; Prev</button>
      <button class="modal-nav-btn" id="modal-next" onclick="navTurn(1)">Next &#8594;</button>
      <button class="modal-close-btn" onclick="closeTurnModal()">&#10005;</button>
    </div>
    <div class="modal-body" id="modal-body"></div>
  </div>
</div>

<script>
  let allSessions = [];
  let selectedAgentGroupId = null;
  let selectedSessionId = null;
  let selectedSubagentId = null;
  let allSubagents = [];
  let subagentPanelOpen = false;
  let allTurns = [];
  let currentPage = 0;
  let currentTurnIndex = 0;
  const PAGE_SIZE = 20;

  // Set up keyboard nav once
  document.addEventListener('keydown', function(e) {
    const modal = document.getElementById('turn-modal');
    if (!modal.classList.contains('open')) return;
    if (e.key === 'Escape') { closeTurnModal(); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { navTurn(-1); e.preventDefault(); }
    if (e.key === 'ArrowRight') { navTurn(1); e.preventDefault(); }
  });

  function fmtDur(ms) {
    if (ms == null) return '';
    if (ms < 1000) return ms + 'ms';
    if (ms < 60000) return (ms / 1000).toFixed(1) + 's';
    return Math.floor(ms / 60000) + 'm ' + Math.floor((ms % 60000) / 1000) + 's';
  }

  function fmtDate(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  async function init() {
    try {
      allSessions = await api('/api/traces');
    } catch (e) {
      document.getElementById('session-list').innerHTML = '<div class="loading">Failed to load traces. Is dataDir configured?</div>';
      return;
    }

    // Populate group filter
    const groups = new Map();
    for (const s of allSessions) {
      if (!groups.has(s.agentGroupId)) groups.set(s.agentGroupId, s.agentGroupName || s.agentGroupId);
    }
    const sel = document.getElementById('group-filter');
    for (const [id, name] of groups) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = name;
      sel.appendChild(opt);
    }

    renderSessionList();

    // Auto-load from URL params
    const params = new URLSearchParams(window.location.search);
    const ag = params.get('agentGroupId');
    const sid = params.get('sessionId');
    const subId = params.get('subagentId');
    if (ag && sid) {
      await selectSession(ag, sid);
      if (subId) {
        subagentPanelOpen = true;
        await selectSubagent(subId);
      }
    }
  }

  function filterSessions() { renderSessionList(); }

  function renderSessionList() {
    const filter = document.getElementById('group-filter').value;
    const filtered = filter ? allSessions.filter((s) => s.agentGroupId === filter) : allSessions;
    const list = document.getElementById('session-list');

    if (!filtered.length) {
      list.innerHTML = '<div class="loading">No sessions found.</div>';
      return;
    }

    list.innerHTML = filtered.map((s) => {
      const isSelected = s.sessionId === selectedSessionId;
      const totalTok = s.inputTokens + s.outputTokens;
      const channelBadge = s.channelType ? badge(s.channelType, 'green') : '';
      const channelLabel = s.channelName ? \`<span style="font-size:12px;color:#aaa;"># \${esc(s.channelName)}</span>\` : '';
      return \`<div class="session-card\${isSelected ? ' selected' : ''}"
           onclick="selectSession('\${esc(s.agentGroupId)}', '\${esc(s.sessionId)}')">
        <div class="sg" style="display:flex;align-items:center;gap:6px;">\${channelBadge}\${channelLabel || esc(s.agentGroupName || s.agentGroupId)}</div>
        <div class="sid">\${esc(s.sessionId.slice(0, 8))}…</div>
        <div class="smeta">
          \${badge(s.turnCount + ' turns', 'blue')}
          \${badge(formatNum(totalTok) + ' tok', 'gray')}
          \${s.subagentCount > 0 ? badge(s.subagentCount + ' subagents', 'purple') : ''}
        </div>
        <div class="stime">\${timeAgo(s.endTime)}</div>
      </div>\`;
    }).join('');
  }

  async function selectSession(agentGroupId, sessionId) {
    selectedAgentGroupId = agentGroupId;
    selectedSessionId = sessionId;
    selectedSubagentId = null;
    allSubagents = [];
    subagentPanelOpen = false;

    // Update URL
    const url = new URL(window.location.href);
    url.searchParams.set('agentGroupId', agentGroupId);
    url.searchParams.set('sessionId', sessionId);
    url.searchParams.delete('subagentId');
    history.replaceState({}, '', url);

    renderSessionList();

    const panel = document.getElementById('turn-panel');
    panel.innerHTML = '<div class="loading">Loading…</div>';

    let session;
    try {
      session = await api('/api/traces/' + agentGroupId + '/' + sessionId);
    } catch (e) {
      panel.innerHTML = '<div class="loading">Failed to load session.</div>';
      return;
    }

    allTurns = session.turns;
    currentPage = 0;

    // Stash channel info for the panel header
    const sess = allSessions.find((s) => s.sessionId === selectedSessionId);
    window._selectedSessionMeta = sess || null;

    // Load subagents if any
    if (sess && sess.subagentCount > 0) {
      try {
        allSubagents = await api('/api/traces/' + agentGroupId + '/' + sessionId + '/subagents');
      } catch (e) {
        allSubagents = [];
      }
    }

    renderTurns();
  }

  async function selectSubagent(subagentId) {
    selectedSubagentId = subagentId;

    const url = new URL(window.location.href);
    url.searchParams.set('subagentId', subagentId);
    history.replaceState({}, '', url);

    const panel = document.getElementById('turn-panel');
    panel.innerHTML = '<div class="loading">Loading…</div>';

    let session;
    try {
      session = await api('/api/traces/' + selectedAgentGroupId + '/' + selectedSessionId + '/subagents/' + subagentId);
    } catch (e) {
      panel.innerHTML = '<div class="loading">Failed to load subagent.</div>';
      return;
    }

    allTurns = session.turns;
    currentPage = 0;
    renderTurns();
  }

  async function backToParentSession() {
    selectedSubagentId = null;
    const url = new URL(window.location.href);
    url.searchParams.delete('subagentId');
    history.replaceState({}, '', url);

    const panel = document.getElementById('turn-panel');
    panel.innerHTML = '<div class="loading">Loading…</div>';

    let session;
    try {
      session = await api('/api/traces/' + selectedAgentGroupId + '/' + selectedSessionId);
    } catch (e) {
      panel.innerHTML = '<div class="loading">Failed to load session.</div>';
      return;
    }

    allTurns = session.turns;
    currentPage = 0;
    renderTurns();
  }

  function toggleSubagentPanel() {
    subagentPanelOpen = !subagentPanelOpen;
    renderTurns();
  }

  function renderSubagentPanel() {
    if (!allSubagents.length) return '';
    const activeSubagent = selectedSubagentId ? allSubagents.find((s) => s.subagentId === selectedSubagentId) : null;
    const rows = allSubagents.map((s) => {
      const isActive = s.subagentId === selectedSubagentId;
      const totalTok = s.inputTokens + s.outputTokens;
      return \`<div class="subagent-row\${isActive ? ' active' : ''}" onclick="selectSubagent('\${esc(s.subagentId)}')">
        <span class="subagent-desc">\${esc(s.description || s.subagentId)}</span>
        \${badge(s.turnCount + ' turns', 'blue')}
        \${badge(formatNum(totalTok) + ' tok', 'gray')}
        <span class="subagent-id">\${esc(s.subagentId.slice(0, 18))}…</span>
        <span style="font-size:11px;color:#555;">\${timeAgo(s.endTime)}</span>
      </div>\`;
    }).join('');
    const label = activeSubagent
      ? \`Subagents (\${allSubagents.length}) · viewing: \${esc(activeSubagent.description || activeSubagent.subagentId)}\`
      : \`Subagents (\${allSubagents.length})\`;
    return \`<div class="subagent-section">
      <div class="subagent-toggle\${subagentPanelOpen ? ' open' : ''}" onclick="toggleSubagentPanel()">
        <span class="subagent-toggle-arrow">&#9654;</span>
        <span>\${label}</span>
      </div>
      <div class="subagent-list\${subagentPanelOpen ? ' open' : ''}">\${rows}</div>
    </div>\`;
  }

  function renderTurns() {
    const panel = document.getElementById('turn-panel');
    if (!allTurns || !allTurns.length) {
      panel.innerHTML = (allSubagents.length ? renderSubagentPanel() : '') + '<div class="loading">No turns in this session.</div>';
      return;
    }

    const totalPages = Math.ceil(allTurns.length / PAGE_SIZE);
    const start = currentPage * PAGE_SIZE;
    const end = Math.min(start + PAGE_SIZE, allTurns.length);
    const pageTurns = allTurns.slice(start, end);

    const sess = window._selectedSessionMeta;

    let header = '';
    if (selectedSubagentId) {
      const sub = allSubagents.find((s) => s.subagentId === selectedSubagentId);
      header = \`<div style="margin-bottom:10px;">
        <button class="back-link" onclick="backToParentSession()">&#8592; Parent session</button>
        <div style="display:flex;align-items:center;gap:8px;">
          \${badge('subagent', 'purple')}
          <span style="font-size:14px;color:#ccc;">\${esc(sub ? (sub.description || sub.subagentId) : selectedSubagentId)}</span>
          <span style="font-size:13px;color:#555;">\${allTurns.length} API calls</span>
        </div>
      </div>\`;
    } else if (sess) {
      header = \`<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
        \${sess.channelType ? badge(sess.channelType, 'green') : ''}
        \${sess.channelName ? '<span style="font-size:14px;color:#ccc;"># ' + esc(sess.channelName) + '</span>' : ''}
        <span style="font-size:13px;color:#555;">\${allTurns.length} API calls · \${esc(sess.agentGroupName || sess.agentGroupId)}</span>
      </div>\`;
    }

    panel.innerHTML =
      header +
      renderSubagentPanel() +
      renderPagination(start, end, allTurns.length, totalPages) +
      pageTurns.map((t, i) => renderTurnRow(t, start + i)).join('') +
      (totalPages > 1 ? renderPagination(start, end, allTurns.length, totalPages) : '');
  }

  function renderPagination(start, end, total, totalPages) {
    const hasPrev = currentPage > 0;
    const hasNext = currentPage < totalPages - 1;
    return \`<div style="display:flex;align-items:center;gap:10px;padding:8px 0;margin-bottom:4px;">
      <button onclick="goPage(\${currentPage - 1})" \${hasPrev ? '' : 'disabled'}
        style="background:#1a1a1a;border:1px solid #2a2a2a;color:\${hasPrev ? '#ccc' : '#444'};border-radius:4px;padding:4px 10px;cursor:\${hasPrev ? 'pointer' : 'default'};font-size:13px;">&#8592;</button>
      <span style="font-size:13px;color:#888;">turns \${start + 1}–\${end} of \${total}</span>
      <button onclick="goPage(\${currentPage + 1})" \${hasNext ? '' : 'disabled'}
        style="background:#1a1a1a;border:1px solid #2a2a2a;color:\${hasNext ? '#ccc' : '#444'};border-radius:4px;padding:4px 10px;cursor:\${hasNext ? 'pointer' : 'default'};font-size:13px;">&#8594;</button>
      <span style="font-size:12px;color:#555;">page \${currentPage + 1} / \${totalPages}</span>
    </div>\`;
  }

  function goPage(page) {
    currentPage = page;
    renderTurns();
    document.getElementById('turn-panel').scrollTop = 0;
  }

  function renderTurnRow(turn, index) {
    const totalTok = turn.usage.inputTokens + turn.usage.outputTokens;
    const hasTools = turn.toolCalls && turn.toolCalls.length > 0;

    return \`<div class="turn-row" onclick="openTurnModal(\${index})">
      <span class="turn-index">#\${allTurns.length - index}</span>
      <span class="turn-model">\${esc(turn.model)}</span>
      <span class="turn-badges">
        \${hasTools ? badge(turn.toolCalls.length + ' tool' + (turn.toolCalls.length !== 1 ? 's' : ''), 'blue') : ''}
        \${turn.thinking ? badge('thinking', 'purple') : ''}
        \${badge(formatNum(totalTok) + ' tok', 'gray')}
        \${turn.durationMs != null ? '<span style="font-size:11px;color:#555;">' + fmtDur(turn.durationMs) + '</span>' : ''}
      </span>
      <span class="turn-time">\${timeAgo(turn.timestamp)}</span>
      <span class="turn-open-hint">&#8599;</span>
    </div>\`;
  }

  function openTurnModal(index) {
    currentTurnIndex = index;
    renderModalContent();
    document.getElementById('turn-modal').classList.add('open');
    document.getElementById('modal-body').scrollTop = 0;
  }

  function closeTurnModal() {
    document.getElementById('turn-modal').classList.remove('open');
  }

  function navTurn(delta) {
    const next = currentTurnIndex + delta;
    if (next < 0 || next >= allTurns.length) return;
    currentTurnIndex = next;
    renderModalContent();
    document.getElementById('modal-body').scrollTop = 0;
  }

  function handleModalBackdropClick(e) {
    if (e.target === document.getElementById('turn-modal')) closeTurnModal();
  }

  function renderModalContent() {
    const turn = allTurns[currentTurnIndex];
    const total = allTurns.length;
    const label = '#' + (total - currentTurnIndex) + ' of ' + total + ' · ' + esc(turn.model) +
      (turn.stopReason ? ' · stop: ' + esc(turn.stopReason) : '') +
      (turn.timestamp ? ' · ' + fmtDate(turn.timestamp) : '');
    document.getElementById('modal-turn-label').innerHTML = label;
    document.getElementById('modal-prev').disabled = currentTurnIndex === 0;
    document.getElementById('modal-next').disabled = currentTurnIndex === total - 1;
    document.getElementById('modal-body').innerHTML = renderTurnDetail(turn);
  }

  function renderTurnDetail(turn) {
    let html = '';

    // Meta row
    html += \`<div class="turn-meta">
      \${turn.requestId ? '<span>req: <code>' + esc(turn.requestId) + '</code></span>' : ''}
      \${turn.durationMs != null ? '<span>' + fmtDur(turn.durationMs) + ' since prev</span>' : ''}
    </div>\`;

    // Token grid — with plain-English labels
    html += \`<div class="token-grid">
      <div class="token-cell">
        <div class="tv">\${formatNum(turn.usage.inputTokens)}</div>
        <div class="tl">Fresh input</div>
        <div class="tsub">new text sent to model</div>
      </div>
      <div class="token-cell">
        <div class="tv">\${formatNum(turn.usage.outputTokens)}</div>
        <div class="tl">Output</div>
        <div class="tsub">tokens generated</div>
      </div>
      <div class="token-cell">
        <div class="tv">\${formatNum(turn.usage.cacheReadTokens)}</div>
        <div class="tl">Cache hit</div>
        <div class="tsub">context reused from cache</div>
      </div>
      <div class="token-cell">
        <div class="tv">\${formatNum(turn.usage.cacheCreationTokens)}</div>
        <div class="tl">Cache write</div>
        <div class="tsub">context written to cache</div>
      </div>
    </div>\`;

    // Triggering input — what the user/system actually said to kick off this call
    if (turn.triggerText) {
      html += '<div class="dtitle">&#8627; Input (what triggered this call)</div>';
      html += \`<pre class="code-block">\${esc(turn.triggerText)}</pre>\`;
    } else if (!turn.toolCalls || turn.toolCalls.length === 0) {
      html += \`<div style="font-size:12px;color:#555;margin-bottom:10px;">&#8627; Triggered by tool results from previous turn</div>\`;
    }

    // Thinking
    if (turn.thinking) {
      html += \`<details class="thinking-item">
        <summary>&#128161; Thinking</summary>
        <div class="thinking-body"><pre class="code-block">\${esc(turn.thinking)}</pre></div>
      </details>\`;
    }

    // Tool calls — each one is input → output
    if (turn.toolCalls && turn.toolCalls.length > 0) {
      html += \`<div class="dtitle">&#9654; Tool Calls (\${turn.toolCalls.length})</div><div class="tool-calls">\`;
      for (const tc of turn.toolCalls) {
        html += \`<details class="tool-item">
          <summary>
            <span class="tool-arrow">&#9654;</span>
            <span class="tool-name">\${esc(tc.name)}</span>
            \${tc.durationMs != null ? '<span class="tool-dur">' + fmtDur(tc.durationMs) + '</span>' : ''}
          </summary>
          <div class="tool-body">
            <div class="tool-label">Input</div>
            <pre class="code-block">\${esc(tc.input)}</pre>
            <div class="tool-label">Output</div>
            <pre class="code-block">\${esc(tc.output || '(empty)')}</pre>
          </div>
        </details>\`;
      }
      html += '</div>';
    }

    // Final response text
    if (turn.outputText) {
      html += '<div class="dtitle">&#9632; Response</div>';
      html += \`<div class="output-block">\${esc(turn.outputText)}</div>\`;
    }

    if (!turn.triggerText && !turn.thinking && (!turn.toolCalls || !turn.toolCalls.length) && !turn.outputText) {
      html += '<div style="color:#555;font-size:13px;">(no content captured for this turn)</div>';
    }

    return html;
  }

  // Expose functions globally for onclick handlers
  window.selectSession = selectSession;
  window.selectSubagent = selectSubagent;
  window.backToParentSession = backToParentSession;
  window.toggleSubagentPanel = toggleSubagentPanel;
  window.filterSessions = filterSessions;
  window.goPage = goPage;
  window.openTurnModal = openTurnModal;
  window.closeTurnModal = closeTurnModal;
  window.navTurn = navTurn;
  window.handleModalBackdropClick = handleModalBackdropClick;
  window.fmtDur = fmtDur;
  window.fmtDate = fmtDate;

  init();
</script>
`;

  return layout('Traces', '/dashboard/traces', `<style>${css}</style>${body}`);
}
