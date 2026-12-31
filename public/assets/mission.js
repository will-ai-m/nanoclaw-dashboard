/** Mission Control page. Polls /api/mission and redraws only what changed. */
(() => {
  const $ = (id) => document.getElementById(id);
  const RANGES = { 1: '1h', 6: '6h', 24: '24h', 168: '7d' };
  const STALE_MS = 3 * 60000;
  /** Share of the timeline kept for what comes next. */
  const FUTURE = 0.12;
  const FEED_ROWS = 40;

  let hours = Number(localStorage.getItem('mc-hours')) || 24;
  if (!RANGES[hours]) hours = 24;
  let showDormant = false;
  let data = null;
  let failing = false;

  // "Since you last looked" is fixed when the page opens and moves on when you leave.
  const lastSeen = localStorage.getItem('mc-seen');
  const markSeen = () => localStorage.setItem('mc-seen', new Date().toISOString());
  addEventListener('pagehide', markSeen);

  // ---- Header ----

  function drawHeader(working, waiting) {
    AgentUI.setHtml($('mc-summary'),
      (working ? '<b>' + working + ' working</b>' : 'Nobody is working') + ', ' +
      (waiting ? '<b>' + waiting + (waiting === 1 ? ' needs' : ' need') + ' you</b>' : 'nobody needs you'));
    document.title = (waiting ? '(' + waiting + ') ' : '') + 'Mission Control — NanoClaw Dashboard';
  }

  function drawFreshness() {
    const age = data ? Date.now() - Date.parse(data.snapshotAt) : 0;
    const warning = failing
      ? 'Can’t reach the dashboard server. Showing the last update.'
      : age > STALE_MS
        ? 'NanoClaw has not reported in for ' + AgentUI.duration(age) + '. Sleep and schedule information may be out of date.'
        : '';
    $('mc-stale').hidden = !warning;
    $('mc-stale').textContent = warning;
    $('mc-live').textContent = failing ? 'Offline' : 'Live';
  }

  // ---- Needs you ----

  function drawNeeds(agents) {
    const items = agents.flatMap((agent) => AgentUI.attentionOf(agent).map((a) => ({ agent, a })));
    const urgency = Object.keys(AgentUI.REASONS);
    items.sort((x, y) => urgency.indexOf(x.a.type) - urgency.indexOf(y.a.type) || y.a.since.localeCompare(x.a.since));
    $('mc-needs').hidden = items.length === 0;
    AgentUI.setHtml($('mc-needs-list'), items.map(({ agent, a }) =>
      '<div class="need">' + AgentUI.avatar(agent, 56, 'idle') +
        '<div><div class="who"><b>' + esc(agent.label) + '</b>' + AgentUI.REASONS[a.type] + ' · ' + AgentUI.ago(a.since) + '</div>' +
        '<div class="what">' + esc(a.text) + '</div></div>' +
        '<div class="acts">' +
          (agent.replyUrl ? '<a class="btn primary" target="_blank" rel="noopener" href="' + esc(agent.replyUrl) + '">Reply in Discord</a>' : '') +
          '<button class="btn" data-open="' + esc(agent.id) + '">Details</button>' +
          '<button class="btn quiet" data-dismiss="' + esc(a.key) + '">Dismiss</button>' +
        '</div></div>').join(''));
    return new Set(items.map((i) => i.agent.id)).size;
  }

  // ---- Working now ----

  function workingCard(agent, solo) {
    const run = agent.current;
    const who = run.ask === 'Scheduled run' ? '' : '<b>Asked:</b> ';
    return '<article class="now' + (solo ? ' solo' : '') + '">' +
      '<div class="now-top">' + AgentUI.avatar(agent, 72, 'working') +
        '<div class="id"><button class="name" data-open="' + esc(agent.id) + '" data-run="' + esc(run.id) + '">' + esc(agent.label) + '</button>' +
        '<div class="meta"><span class="st working">Working for ' + AgentUI.elapsed(run.startedAt) + '</span>' + AgentUI.hp(agent.context) + '</div></div></div>' +
      '<p class="now-ask">' + who + esc(run.ask) + '</p>' +
      '<div class="textbox"><span class="t">' + esc(run.activity) + '</span><span class="d">' + AgentUI.elapsed(run.activitySince) + '</span></div>' +
      (run.trail.length ? '<ul class="trail">' + run.trail.map((s) =>
        '<li><span class="t">' + esc(s.title) + '</span><span class="d">' + (s.id ? AgentUI.between(s.startedAt, s.endedAt) : '') + '</span></li>').join('') + '</ul>' : '') +
      helpersBlock(run.helpers) +
    '</article>';
  }

  function helpersBlock(helpers) {
    if (!helpers.length) return '';
    const busy = helpers.filter((h) => h.working);
    const done = helpers.length - busy.length;
    return '<div class="helpers">' + busy.map((h) =>
      '<div class="helper">' + AgentUI.helperAvatar(24, 'working') + '<span class="t"><b>' + esc(h.title) + '</b> ' + esc(h.now || '') + '</span>' +
      '<span class="d">' + AgentUI.elapsed(h.startedAt) + '</span></div>').join('') +
      (done ? '<div class="helper"><span class="t">' + AgentUI.plural(done, 'helper') + ' finished</span></div>' : '') + '</div>';
  }

  function drawWorking(agents) {
    const working = agents.filter((a) => a.current);
    let html;
    if (working.length) {
      html = '<div class="now-grid">' + working.map((a) => workingCard(a, working.length === 1)).join('') + '</div>';
    } else {
      const next = agents.filter((a) => a.nextRun).sort((a, b) => a.nextRun.localeCompare(b.nextRun))[0];
      html = '<p class="mc-empty">Everyone is resting.' + (next ? ' Next up: <b>' + esc(next.label) + '</b>, ' + AgentUI.dayTime(next.nextRun) + '.' : '') + '</p>';
    }
    AgentUI.setHtml($('mc-now'), html);
    return working.length;
  }

  // ---- Everyone ----

  function ticks(start, now, end) {
    const steps = { 1: 10, 6: 60, 24: 180, 168: 1440 };
    const step = steps[hours];
    const out = [];
    const t = new Date(start);
    if (step === 1440) t.setHours(24, 0, 0, 0);
    else {
      t.setSeconds(0, 0);
      const minutes = t.getHours() * 60 + t.getMinutes();
      t.setHours(0, Math.floor(minutes / step) * step + step);
    }
    while (t.getTime() < end) {
      out.push({
        at: t.getTime(),
        text: step === 1440 ? t.toLocaleDateString([], { weekday: 'short', day: 'numeric' }) : t.toLocaleTimeString([], step >= 60 ? { hour: 'numeric' } : { hour: 'numeric', minute: '2-digit' }),
      });
      t.setMinutes(t.getMinutes() + step);
    }
    return out.filter((x) => Math.abs(x.at - now) > (end - start) * 0.06);
  }

  // Marks are described here and read back by the tooltip.
  let marks = [];

  function lane(agent, scale) {
    const st = AgentUI.statusOf(agent);
    const runs = data.runs.filter((r) => r.agentId === agent.id);
    const mark = (cls, from, to, info) => {
      const left = scale.x(from);
      const width = Math.max(0, scale.x(to) - left);
      marks.push(info);
      const attrs = info.run ? ' data-open="' + esc(agent.id) + '" data-run="' + esc(info.run.id) + '"' : '';
      return '<button class="mark ' + cls + '"' + attrs + ' data-mark="' + (marks.length - 1) + '" aria-label="' + esc(info.title + '. ' + info.lines.join('. ')) +
        '" style="left:' + left.toFixed(2) + '%;width:' + width.toFixed(2) + '%"></button>';
    };

    const checks = data.checks.filter((c) => c.agentId === agent.id).map((c) => {
      const at = Date.parse(c.at);
      return mark(c.failed ? 'failed' : 'check', at, at, {
        title: c.failed ? 'Scheduled run failed' : 'Checked, nothing to do',
        lines: [AgentUI.dayTime(c.at)],
      });
    });
    const bars = runs.slice().reverse().map((run) => {
      const from = Math.max(Date.parse(run.startedAt), scale.start);
      const to = run.endedAt ? Date.parse(run.endedAt) : scale.now;
      return mark(run.outcome, from, to, {
        run,
        title: run.ask === 'Scheduled run' ? agent.label : run.ask,
        lines: [
          AgentUI.dayTime(run.startedAt) + (run.endedAt ? ', took ' + (AgentUI.between(run.startedAt, run.endedAt) || 'under a second') : ', still working'),
          run.outcome === 'failed' || run.outcome === 'stopped' ? 'Did not finish' : '',
          AgentUI.deliverables(run),
          run.result || '',
        ].filter(Boolean),
      });
    });
    const upcoming = agent.nextRun && Date.parse(agent.nextRun) < scale.end
      ? mark('next', Date.parse(agent.nextRun), Date.parse(agent.nextRun), { title: 'Next run', lines: [AgentUI.dayTime(agent.nextRun)] })
      : '';

    const state = agent.current ? esc(agent.current.latest) : st.text;
    return '<div class="lane ' + agent.status + '">' +
      '<button class="who" data-open="' + esc(agent.id) + '">' + AgentUI.avatar(agent, 40, agent.status) +
        '<span><span class="n">' + esc(agent.label) + '</span><span class="st ' + st.cls + '">' + state +
        (agent.current || !agent.lastActive ? '' : ' · ' + AgentUI.ago(agent.lastActive)) + '</span></span></button>' +
      '<div class="track">' + scale.grid + checks.join('') + bars.join('') + upcoming + '</div>' +
      '<div>' + AgentUI.hp(agent.context) + '</div>' +
      '<div class="next">' + (agent.nextRun ? AgentUI.dayTime(agent.nextRun) : '') + '</div></div>';
  }

  function drawParty(agents) {
    // Moves in 15 s steps, so the timeline is not rebuilt on every refresh.
    const now = Math.ceil(Date.now() / 15000) * 15000;
    const start = now - hours * 3600000;
    const end = now + ((now - start) * FUTURE) / (1 - FUTURE);
    const x = (t) => ((t - start) / (end - start)) * 100;
    const axis = ticks(start, now, end);
    const scale = {
      start, now, end, x,
      grid: axis.map((t) => '<i class="grid" style="left:' + x(t.at).toFixed(2) + '%"></i>').join('') + '<i class="nowline" style="left:' + x(now).toFixed(2) + '%"></i>',
    };

    const dormant = agents.filter(AgentUI.isDormant);
    const shown = showDormant ? agents : agents.filter((a) => !AgentUI.isDormant(a));
    const rank = (a) => (a.kind === 'task' ? 1 : 0);
    const sorted = shown.slice().sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));

    marks = [];
    hideTip();
    AgentUI.setHtml($('mc-party'),
      '<div class="lane axis"><span></span><div class="track">' +
        axis.map((t) => '<span class="tick" style="left:' + x(t.at).toFixed(2) + '%">' + t.text + '</span>').join('') +
        '<span class="tick is-now" style="left:' + x(now).toFixed(2) + '%">Now</span></div><span title="Memory left before the conversation gets summarized">Memory left</span><span>Next run</span></div>' +
      sorted.map((a) => lane(a, scale)).join('') +
      '<div class="legend"><span>Finished</span><span class="l-working">Working</span><span class="l-failed">Failed</span><span class="l-check">Checked, nothing to do</span><span class="l-next">Next run</span></div>');
    $('mc-dormant').hidden = dormant.length === 0;
    $('mc-dormant').textContent = showDormant ? 'Hide agents quiet for over a week' : 'Show ' + AgentUI.plural(dormant.length, 'agent') + ' quiet for over a week';
  }

  // ---- Finished ----

  /** Back-to-back scheduled wake-ups that ended the same way become one row. */
  function groupChecks(checks) {
    const byAgent = new Map();
    for (const c of checks) byAgent.set(c.agentId, [...(byAgent.get(c.agentId) || []), c]);
    const out = [];
    for (const [agentId, list] of byAgent) {
      list.sort((a, b) => a.at.localeCompare(b.at));
      let group = null;
      for (const c of list) {
        if (!group || group.failed !== c.failed) out.push((group = { agentId, failed: c.failed, first: c.at, at: c.at, count: 0 }));
        group.at = c.at;
        group.count++;
      }
    }
    return out;
  }

  function drawFeed(agents) {
    const byId = new Map(agents.map((a) => [a.id, a]));
    const rows = [
      ...data.runs.filter((r) => r.endedAt).map((run) => ({ at: run.endedAt, run, agentId: run.agentId })),
      ...groupChecks(data.checks),
    ].sort((a, b) => b.at.localeCompare(a.at));

    let divided = !lastSeen;
    let html = '';
    rows.slice(0, FEED_ROWS).forEach((row, i) => {
      if (!divided && row.at < lastSeen) {
        divided = true;
        if (i > 0) html += '<li class="seen">New since you last looked, ' + AgentUI.ago(lastSeen) + '</li>';
      }
      const agent = byId.get(row.agentId);
      const run = row.run;
      const span = row.count > 1 ? AgentUI.clock(row.first) + ' to ' + AgentUI.clock(row.at) : '';
      const text = run
        ? (run.outcome === 'done' ? '' : '<span class="bad">' + (run.outcome === 'failed' ? 'Failed' : 'Did not finish') + '</span> ') + esc(run.result || run.ask)
        : row.failed
          ? '<span class="bad">' + (row.count > 1 ? row.count + ' scheduled runs in a row failed' : 'A scheduled run failed') + '</span> ' + span
          : (row.count > 1 ? 'Checked ' + row.count + ' times' : 'Checked') + ', nothing to do' + (span && ', ' + span);
      const meta = run ? [AgentUI.deliverables(run), AgentUI.between(run.startedAt, run.endedAt)].filter(Boolean).join(' · ') : '';
      html += '<li class="row' + (!run && !row.failed ? ' muted' : '') + '"><span class="when">' + AgentUI.dayTime(row.at).replace('Yesterday', 'Yest.') + '</span>' +
        AgentUI.avatar(agent, 36, 'idle') +
        '<button class="open" data-open="' + esc(agent.id) + '"' + (run ? ' data-run="' + esc(run.id) + '"' : '') + '><span class="n">' + esc(agent.label) + '</span><span class="r">' + text + '</span></button>' +
        '<span class="m">' + meta + '</span></li>';
    });
    if (rows.length > FEED_ROWS) html += '<li class="mc-empty" style="padding:10px 0">' + (rows.length - FEED_ROWS) + ' older items. Open an agent to see its full history.</li>';
    AgentUI.setHtml($('mc-feed'), html || '<li class="mc-empty">Nothing finished in the last ' + RANGES[hours] + '.</li>');
  }

  // ---- Tooltip ----

  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  document.body.append(tip);

  function hideTip() { tip.hidden = true; }

  function showTip(el) {
    const info = marks[Number(el.dataset.mark)];
    if (!info) return;
    const title = document.createElement('b');
    title.textContent = info.title;
    tip.replaceChildren(title, ...info.lines.map((l) => Object.assign(document.createElement('div'), { textContent: l })));
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left)) + 'px';
    tip.style.top = (r.top > tip.offsetHeight + 12 ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + 'px';
  }

  for (const type of ['mouseover', 'focusin']) {
    document.addEventListener(type, (e) => {
      const el = e.target.closest?.('[data-mark]');
      if (el) showTip(el); else hideTip();
    });
  }

  // ---- Refresh ----

  function draw() {
    if (!data) return;
    const waiting = drawNeeds(data.agents);
    const working = drawWorking(data.agents);
    drawParty(data.agents);
    drawFeed(data.agents);
    drawHeader(working, waiting);
    drawFreshness();
  }

  async function refresh() {
    try {
      const next = await api('/api/mission?hours=' + hours);
      data = next;
      failing = false;
    } catch (err) {
      failing = true;
      if (!data) {
        AgentUI.setHtml($('mc-now'), '<p class="mc-empty">' + (String(err.message).includes('503')
          ? 'Waiting for NanoClaw’s first report. This page also needs the dashboard to be started with a data directory.'
          : 'Can’t reach the dashboard server. Retrying.') + '</p>');
      }
    }
    draw();
    drawFreshness();
  }

  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) return AgentUI.open(open.dataset.open, open.dataset.run);
    const dismiss = e.target.closest('[data-dismiss]');
    if (dismiss) {
      AgentUI.dismiss(dismiss.dataset.dismiss);
      return draw();
    }
    const cast = e.target.closest('[data-cast-choice]');
    if (cast) {
      localStorage.setItem('mc-cast', cast.dataset.castChoice);
      AgentUI.setCast(cast.dataset.castChoice);
      drawCast();
      return draw();
    }
    const range = e.target.closest('[data-hours]');
    if (range) {
      hours = Number(range.dataset.hours);
      localStorage.setItem('mc-hours', String(hours));
      drawRange();
      refresh();
    }
  });
  $('mc-dormant').addEventListener('click', () => { showDormant = !showDormant; draw(); });

  function drawRange() {
    AgentUI.setHtml($('mc-range'), Object.entries(RANGES).map(([h, text]) =>
      '<button data-hours="' + h + '" aria-pressed="' + (Number(h) === hours) + '">' + text + '</button>').join(''));
  }

  function drawCast() {
    if (!$('mc-cast')) return;
    AgentUI.setHtml($('mc-cast'), Object.entries(AgentUI.CASTS).map(([id, name]) =>
      '<button data-cast-choice="' + id + '" aria-pressed="' + (id === AgentUI.currentCast()) + '">' + name + '</button>').join(''));
  }

  drawCast();
  drawRange();
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 3000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
