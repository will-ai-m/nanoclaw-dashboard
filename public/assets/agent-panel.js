/**
 * Shared by Mission Control, the 3D office and Hogwarts: who plays each agent,
 * status and time helpers, and the side panel that shows one agent's runs step by step.
 * Uses api(), esc() and friends from the page layout.
 */
const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
const HELPER_POKEMON = 132; // Ditto: a helper is a copy of the agent
const DORMANT_MS = 7 * 86400000;

const AgentUI = (() => {
  // ---- Cast ----

  const CASTS = { pokemon: 'Pokémon', hogwarts: 'Hogwarts' };
  // A page set in one world names it; elsewhere it is the viewer's choice.
  let cast = document.querySelector('[data-cast]')?.dataset.cast ?? localStorage.getItem('mc-cast');
  setCast(cast);

  /** Pages redraw themselves after this. */
  function setCast(next) {
    cast = next === 'hogwarts' ? next : 'pokemon';
    document.documentElement.dataset.theme = cast;
  }

  // Everyone who can play an agent at Hogwarts: name, house, and what they go by
  // if it isn't their first name. Dumbledore keeps to his office.
  const WIZARDS = {
    harry: ['Harry Potter', 'gryffindor'], hermione: ['Hermione Granger', 'gryffindor'], ron: ['Ron Weasley', 'gryffindor'],
    ginny: ['Ginny Weasley', 'gryffindor'], fred: ['Fred Weasley', 'gryffindor'], george: ['George Weasley', 'gryffindor'],
    neville: ['Neville Longbottom', 'gryffindor'], sirius: ['Sirius Black', 'gryffindor'], lupin: ['Remus Lupin', 'gryffindor', 'Lupin'],
    mcgonagall: ['Minerva McGonagall', 'gryffindor', 'McGonagall'], molly: ['Molly Weasley', 'gryffindor'], arthur: ['Arthur Weasley', 'gryffindor'],
    snape: ['Severus Snape', 'slytherin', 'Snape'], draco: ['Draco Malfoy', 'slytherin'],
    luna: ['Luna Lovegood', 'ravenclaw'], cho: ['Cho Chang', 'ravenclaw'], flitwick: ['Filius Flitwick', 'ravenclaw', 'Flitwick'],
    kingsley: ['Kingsley Shacklebolt', 'ravenclaw'],
    tonks: ['Nymphadora Tonks', 'hufflepuff', 'Tonks'],
  };

  // Who plays whom is drawn at random each time the castle page opens. The
  // draw is remembered, so Mission Control shows the same faces as the castle.
  let draws = JSON.parse(localStorage.getItem('hw-cast') || '{}');
  function recast() { draws = {}; }

  /** The agent's character; one nobody else has, as long as there are any left. */
  function wizardOf(agent) {
    let id = draws[agent.id];
    if (!WIZARDS[id]) {
      const uses = Object.fromEntries(Object.keys(WIZARDS).map((w) => [w, 0]));
      for (const w of Object.values(draws)) if (w in uses) uses[w]++; // an older draw may hold somebody who no longer plays
      const fewest = Math.min(...Object.values(uses));
      const free = Object.keys(WIZARDS).filter((w) => uses[w] === fewest);
      id = draws[agent.id] = free[Math.floor(Math.random() * free.length)];
      localStorage.setItem('hw-cast', JSON.stringify(draws));
    }
    return { id, ...character(id) };
  }

  function character(id) {
    const [name, house, short = name.split(' ')[0]] = WIZARDS[id];
    return { name, house, short };
  }

  function avatar(agent, size, state) {
    if (cast === 'hogwarts') {
      const { id, name, house } = wizardOf(agent);
      return portrait(id, name, size, state, house);
    }
    return sprite(agent.pokemon.id, agent.pokemon.name, size, state);
  }

  function helperAvatar(size, state) {
    return cast === 'hogwarts' ? portrait('elf', 'Helper', size, state, '') : sprite(HELPER_POKEMON, 'Helper', size, state);
  }

  /** "Pikachu" or "Harry Potter, Gryffindor" */
  function characterOf(agent) {
    if (cast !== 'hogwarts') return agent.pokemon.name;
    const { name, house } = wizardOf(agent);
    return name + ', ' + house[0].toUpperCase() + house.slice(1);
  }

  // Portraits are drawn on this computer the first time one is needed.
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  const portraits = new Map();
  let studio = null;

  function portrait(id, name, size, state, house) {
    if (!portraits.has(id)) {
      portraits.set(id, BLANK);
      studio ??= import('/assets/hogwarts-portraits.js');
      studio.then((m) => {
        portraits.set(id, m.portraitUrl(id));
        for (const img of document.querySelectorAll('img[data-wizard="' + id + '"]')) img.src = portraits.get(id);
      }).catch(() => { /* without the 3D library a colored disc remains */ });
    }
    return '<img class="pk wz ' + house + ' ' + state + '" data-wizard="' + id + '" src="' + portraits.get(id) + '" width="' + size +
      '" height="' + size + '" alt="' + esc(name) + '" title="' + esc(name) + '">';
  }

  function spriteUrl(id, animated) {
    return SPRITES + (animated ? 'versions/generation-v/black-white/animated/' + id + '.gif' : id + '.png');
  }

  /** Only agents at work are animated, so movement always means activity. */
  function sprite(id, name, size, state) {
    const moving = state === 'working';
    return '<img class="pk' + (state === 'asleep' ? ' asleep' : '') + '" src="' + spriteUrl(id, moving) + '" width="' + size +
      '" height="' + size + '" alt="' + esc(name) + '" title="' + esc(name) + '"' +
      (moving ? ' onerror="this.onerror=null;this.src=\'' + spriteUrl(id, false) + '\'"' : '') + '>';
  }

  // ---- Time ----

  function duration(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return s + 's';
    if (s < 3600) return Math.floor(s / 60) + 'm ' + (s % 60) + 's';
    return Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm';
  }

  /** Empty when it took no noticeable time. */
  function between(start, end) {
    const ms = Date.parse(end) - Date.parse(start);
    return ms < 500 ? '' : duration(ms);
  }

  function clock(ts) { return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }

  /** "10:00 PM", "Tomorrow 3:05 AM", "Tue, Jan 5" */
  function dayTime(ts) {
    const d = new Date(ts);
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const days = Math.floor((d - midnight) / 86400000);
    if (days === 0) return clock(ts);
    if (days === 1) return 'Tomorrow ' + clock(ts);
    if (days === -1) return 'Yesterday ' + clock(ts);
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  }

  // Ticking times are filled in here, so a refresh that changes nothing else
  // produces the same HTML and leaves the page (and its animations) alone.
  function elapsed(ts) { return '<span data-elapsed="' + esc(ts) + '">' + duration(Date.now() - Date.parse(ts)) + '</span>'; }
  function ago(ts) { return '<span data-ago="' + esc(ts) + '">' + timeAgo(ts) + '</span>'; }

  setInterval(() => {
    for (const el of document.querySelectorAll('[data-elapsed]')) el.textContent = duration(Date.now() - Date.parse(el.dataset.elapsed));
    for (const el of document.querySelectorAll('[data-ago]')) el.textContent = timeAgo(el.dataset.ago);
  }, 1000);

  const lastHtml = new WeakMap();
  /** Replaces an element's content only when it changed; ticking times and arriving portraits do not count. */
  function setHtml(el, html) {
    const key = html.replace(/(<span data-(?:elapsed|ago)="[^"]*">)[^<]*/g, '$1').replace(/(data-wizard="\w+") src="[^"]*"/g, '$1');
    if (lastHtml.get(el) === key) return false;
    lastHtml.set(el, key);
    el.innerHTML = html;
    return true;
  }

  // ---- Status ----

  const REASONS = {
    question: 'is waiting for your answer',
    stuck: 'may be stuck',
    failed: 'failed',
    cut_off: 'was cut off',
    overdue: 'is overdue',
    paused: 'was paused',
    asked: 'asked you something',
  };

  const dismissed = new Set(JSON.parse(localStorage.getItem('mc-dismissed') || '[]'));

  function dismiss(key) {
    dismissed.add(key);
    localStorage.setItem('mc-dismissed', JSON.stringify([...dismissed].slice(-200)));
  }

  function attentionOf(agent) { return agent.attention.filter((a) => !dismissed.has(a.key)); }

  /** Asleep for over a week with nothing scheduled: kept out of the way. */
  function isDormant(agent) {
    return agent.status === 'asleep' && !attentionOf(agent).length && !agent.nextRun && Date.now() - parseTime(agent.lastActive || 0) > DORMANT_MS;
  }

  /** One word for the agent's state, plus the class that colors it. */
  function statusOf(agent) {
    const needs = attentionOf(agent)[0];
    if (needs && agent.status !== 'working') return { cls: 'needs', text: needs.type === 'asked' ? 'Asked you' : REASONS[needs.type].replace(/^(is|was) /, '').replace(/^./, (c) => c.toUpperCase()) };
    if (agent.status === 'working') return { cls: 'working', text: 'Working' };
    if (agent.status === 'idle') return { cls: 'idle', text: 'Awake' };
    return { cls: 'asleep', text: agent.paused ? 'Asleep, tasks paused' : 'Asleep' };
  }

  function hp(context) {
    if (!context) return '';
    const left = Math.max(0, 100 - context.percent);
    return '<span class="hp" title="Memory left before the conversation gets summarized: ' + formatNum(context.tokens) + ' of ' +
      formatNum(context.max) + ' tokens used">HP<i><b class="' + (left < 15 ? 'low' : left < 40 ? 'mid' : '') + '" style="width:' + left + '%"></b></i>' + left + '%</span>';
  }

  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /** "7 messages · 2 files · 14 helpers" */
  function deliverables(run) {
    const messages = run.sent.reduce((n, s) => n + s.count, 0);
    return [
      messages && plural(messages, 'message'),
      run.fileCount && plural(run.fileCount, 'file'),
      run.helperCount && plural(run.helperCount, 'helper'),
    ].filter(Boolean).join(' · ');
  }

  // ---- Panel ----

  const GROUPS = {
    read: (n) => 'Read ' + plural(n, 'file'),
    write: (n) => 'Made ' + plural(n, 'file change'),
    command: (n) => 'Ran ' + plural(n, 'command'),
    search: (n) => 'Did ' + plural(n, 'file search').replace('searchs', 'searches'),
    web: (n) => 'Looked at ' + plural(n, 'web page'),
    message: (n) => 'Sent ' + plural(n, 'message'),
  };

  let dialog = null;
  let openId = null;
  let focusRun = null;
  let expanded = new Set();
  let timer = null;

  function stepLine(step, live) {
    const running = live && !step.endedAt;
    const cls = step.id === null ? 'note' : running ? 'live' : step.failed ? 'bad' : '';
    const time = step.id === null ? '' : running ? elapsed(step.startedAt) : step.endedAt ? between(step.startedAt, step.endedAt) : '';
    return '<li class="' + cls + '"><span class="t">' + esc(step.title) + '</span><span class="d">' + time + '</span></li>';
  }

  function toggle(id, summary, body, cls) {
    return '<details class="' + cls + '" data-id="' + esc(id) + '"' + (expanded.has(id) ? ' open' : '') + '><summary>' + summary + '</summary>' + body + '</details>';
  }

  /** Three or more of the same kind in a row fold into one line. */
  function stepList(steps, live, key) {
    let html = '';
    for (let i = 0; i < steps.length; ) {
      const step = steps[i];
      let end = i + 1;
      while (end < steps.length && steps[end].kind === step.kind) end++;
      const same = steps.slice(i, end);
      const finished = same.every((s) => s.endedAt);
      if (same.length >= 3 && GROUPS[step.kind] && finished) {
        const failed = same.filter((s) => s.failed).length;
        const title = GROUPS[step.kind](same.length) + (failed ? ', ' + failed + ' failed' : '');
        html += '<li>' + toggle(key + ':' + i, '<span class="t">' + title + '</span><span class="d">' + between(step.startedAt, same[same.length - 1].endedAt) + '</span>',
          '<ul class="steps">' + same.map((s) => stepLine(s, live)).join('') + '</ul>', '') + '</li>';
      } else {
        html += same.map((s) => stepLine(s, live)).join('');
      }
      i = end;
    }
    return '<ul class="steps">' + html + '</ul>';
  }

  function helperItem(h, run) {
    return '<li>' + toggle(run.id + ':' + h.id,
      helperAvatar(20, h.working ? 'working' : 'done') +
      '<span class="t">' + esc(h.title) + '</span><span class="d">' + (h.working ? elapsed(h.startedAt) : between(h.startedAt, h.endedAt)) + '</span>',
      '<div class="steps">' + stepList(h.steps, h.working, run.id + ':' + h.id) + (h.now && !h.working ? '<div class="said">' + esc(h.now) + '</div>' : '') + '</div>', '') + '</li>';
  }

  function runItem(run, agent) {
    const live = run.outcome === 'working';
    const time = live ? elapsed(run.startedAt) : [dayTime(run.startedAt), between(run.startedAt, run.endedAt)].filter(Boolean).join(' · ');
    const messageSteps = run.steps.filter((s) => s.kind !== 'helper');
    const section = (title, body) => (body ? '<h4>' + title + '</h4>' + body : '');
    const sent = run.messages.map((m, i) => '<li>' + toggle(run.id + ':sent:' + i,
      '<span class="t one"><b>' + esc(m.to) + '</b> ' + esc(m.text.split('\n')[0].replace(/[*_`#]/g, '')) + '</span>', '<div class="said">' + esc(m.text) + '</div>', '') + '</li>').join('');
    const said = run.fullResult && !run.messages.some((m) => m.text === run.fullResult) ? '<div class="said">' + esc(run.fullResult) + '</div>' : '';
    const trace = '/dashboard/traces?agentGroupId=' + encodeURIComponent(agent.agentGroupId) + '&sessionId=' + encodeURIComponent(run.transcriptId);
    return toggle(run.id,
      '<span class="dot ' + run.outcome + '" title="' + run.outcome + '"></span><span class="t">' + esc(run.ask) + '</span><span class="d">' + time + '</span>',
      '<div class="run-body">' +
        section(run.asks[0]?.kind === 'task' ? 'Instructions' : 'Asked', run.asks.map((a) => '<div class="said">' + (a.sender ? '<b>' + esc(a.sender) + '</b> ' : '') + esc(a.text) + '</div>').join('')) +
        section('Steps', messageSteps.length ? stepList(messageSteps, live, run.id) : '') +
        section('Helpers', run.helpers.length ? '<ul class="steps">' + run.helpers.map((h) => helperItem(h, run)).join('') + '</ul>' : '') +
        section('Sent', sent && '<ul class="steps">' + sent + '</ul>') +
        section('Files changed', run.files.length ? '<div class="said">' + run.files.map(esc).join('\n') + '</div>' : '') +
        section(run.outcome === 'failed' ? 'Error' : 'Closing words', said) +
        '<h4><a href="' + esc(trace) + '">See every API call in Traces</a></h4>' +
      '</div>', 'run');
  }

  function needBox(agent) {
    return attentionOf(agent).map((a) =>
      '<div class="need"><div><div class="who">' + esc(agent.label) + ' ' + REASONS[a.type] + ' · ' + ago(a.since) + '</div><div class="what">' + esc(a.text) + '</div></div>' +
      '<div class="acts">' + (agent.replyUrl ? '<a class="btn primary" target="_blank" rel="noopener" href="' + esc(agent.replyUrl) + '">Reply in Discord</a>' : '') + '</div></div>').join('');
  }

  async function refreshPanel() {
    const id = openId;
    let data;
    try {
      data = await api('/api/mission/' + encodeURIComponent(id));
    } catch {
      if (openId === id) setHtml(dialog.firstElementChild, '<p class="mc-empty">Could not load this agent. It may have been removed.</p><button class="btn" data-close>Close</button>');
      return;
    }
    if (openId !== id) return;
    const { agent, runs } = data;
    if (focusRun !== null) {
      const target = focusRun || runs[0]?.id;
      if (target) expanded.add(target);
    }
    const st = statusOf(agent);
    setHtml(dialog.firstElementChild,
      '<div class="ap-top">' + avatar(agent, 80, agent.status) +
        '<div class="id"><h2>' + esc(agent.label) + '</h2><div class="meta"><span class="st ' + st.cls + '">' + st.text + '</span>' + hp(agent.context) +
        '<span>' + esc(characterOf(agent)) + ' · ' + esc(agent.agent) + '</span>' + (agent.nextRun ? '<span>Next run ' + dayTime(agent.nextRun) + '</span>' : '') + '</div></div>' +
        '<button class="btn quiet" data-close aria-label="Close">Close</button></div>' +
      needBox(agent) +
      '<h3>' + (runs.length ? 'What it has been doing' : 'No recorded runs') + '</h3>' +
      (runs.length ? runs.map((r) => runItem(r, agent)).join('') : '<p class="mc-empty">Its transcripts are gone or it has not woken up yet.</p>'));
    if (focusRun) [...dialog.querySelectorAll('details.run')].find((d) => d.dataset.id === focusRun)?.scrollIntoView({ block: 'start' });
    focusRun = null;
  }

  /** Opens the panel on an agent, at one run or at its latest. */
  function open(agentId, runId) {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'ap';
      dialog.setAttribute('aria-label', 'Agent details');
      dialog.innerHTML = '<div class="ap-body"></div>';
      document.body.append(dialog);
      dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
      dialog.addEventListener('close', () => { openId = null; clearInterval(timer); });
      // `toggle` does not bubble
      dialog.addEventListener('toggle', (e) => {
        const id = e.target.dataset?.id;
        if (id) e.target.open ? expanded.add(id) : expanded.delete(id);
      }, true);
    }
    openId = agentId;
    focusRun = runId || '';
    expanded = new Set();
    setHtml(dialog.firstElementChild, '<p class="mc-empty">Loading…</p>');
    if (!dialog.open) dialog.showModal();
    clearInterval(timer);
    timer = setInterval(refreshPanel, 3000);
    refreshPanel();
  }

  return { CASTS, setCast, currentCast: () => cast, WIZARDS, character, recast, wizardOf, characterOf, avatar, helperAvatar, sprite, spriteUrl, duration, between, clock, dayTime, elapsed, ago, setHtml, REASONS, dismiss, attentionOf, isDormant, statusOf, hp, plural, deliverables, open };
})();
