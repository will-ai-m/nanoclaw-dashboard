/**
 * Hogwarts, live: every agent is played by a character, drawn at random each
 * time the page opens, and the room it is in says what it is doing. Working
 * agents move between the rooms as their steps change; whoever is
 * waiting for your answer hangs about the castle with a hand up. Everybody has
 * a bed, however long they sleep. Dobby, Filch and a few others only live here.
 * Magic means something too: sparks are a step, a Patronus is a finished job,
 * and the Horntail comes out for a job that takes far longer than it should.
 */
const $ = (id) => document.getElementById(id);
const notice = $('hw-notice');

let THREE, OrbitControls, Figure, Creature, Elf, HOUSES, DOZING, CAST_FLICK, Castle, ROOMS, LANDMARKS, FIGURE_SCALE, HANGOUTS, LOCALS, ALWAYS_LIT, spotsIn, Patronus, castSparks, STEP_COLORS, RED, anyColor;
try {
  THREE = await import('three');
  ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
  ({ Patronus, castSparks, STEP_COLORS, RED, anyColor } = await import('./hogwarts-magic.js'));
  ({ Figure, Creature, Elf, HOUSES, DOZING, CAST_FLICK } = await import('./hogwarts-figures.js'));
  ({ Castle, ROOMS, LANDMARKS, FIGURE_SCALE, HANGOUTS, LOCALS, ALWAYS_LIT, spotsIn } = await import('./hogwarts-castle.js'));
} catch (err) {
  notice.innerHTML = 'Couldn’t load the 3D library. Check your internet connection and reload, or use&nbsp;<a href="/dashboard/mission">Mission Control</a>.';
  throw err;
}

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
/**
 * Frozen, the castle is a photograph: nothing moves by itself, and a frame is
 * drawn only when an agent has news or you move the camera. Saves most of the energy.
 */
const FROZEN = 'hw-frozen';
let frozen = localStorage.getItem(FROZEN) ? localStorage.getItem(FROZEN) === 'yes' : REDUCED_MOTION;
let framesLeft = 0;
let ready = false; // everything is built and may be drawn
let request = 0; // the next frame, if one is coming
/** Something changed: draw it. The labels need a second and third frame to settle around each other. */
function wake() {
  framesLeft = 3;
  if (!ready || request) return;
  last = performance.now() / 1000;
  request = requestAnimationFrame(draw);
}
AgentUI.recast();
/** Steps can last a second; stay in a room at least this long before following the next one. */
const SETTLE_SECONDS = 9;

const ROOM_FOR_STEP = {
  read: 'library', search: 'library', command: 'potions', write: 'transfiguration', web: 'astronomy',
  message: 'owlery', helper: 'requirement', skill: 'charms', tool: 'charms', question: 'headmaster', note: 'divination',
};

/** How long a finished job is celebrated, and how early the next one is prepared. */
const JUST_FINISHED_MS = 15 * 60000;
const UP_NEXT_MS = 60 * 60000;

/** The room that says what the agent is doing, or null when anywhere will do: it has only left you a question, or its jobs are paused. */
function roomOf(agent) {
  const reasons = AgentUI.attentionOf(agent).map((a) => a.type);
  if (reasons.includes('stuck')) return 'hospital';
  if (agent.status === 'working') {
    if (agent.current.stumbled) return 'dada';
    if (!agent.current.latestKind) return 'entrance';
    return ROOM_FOR_STEP[agent.current.latestKind] ?? 'divination';
  }
  if (reasons.includes('question')) return 'headmaster';
  if (reasons.includes('asked')) return null;
  if (reasons.length) return 'hospital';
  if (agent.last?.outcome === 'done' && Date.now() - parseTime(agent.last.endedAt) < JUST_FINISHED_MS) return 'trophies';
  if (agent.status !== 'asleep') return 'greathall';
  if (agent.paused) return null;
  if (agent.nextRun && parseTime(agent.nextRun) - Date.now() < UP_NEXT_MS) return 'greenhouses';
  return AgentUI.wizardOf(agent).house;
}

const WORK_ROOMS = new Set(['entrance', 'library', 'potions', 'transfiguration', 'astronomy', 'owlery', 'requirement', 'charms', 'divination', 'dada']);

/** A random one of the rooms with the fewest agents in them; `napping` ones stay out of the bath. */
function pickHangout(napping) {
  const open = HANGOUTS.filter((id) => !napping || id !== 'bathroom');
  const crowd = (id) => [...residents.values()].filter((r) => r.room === id).length;
  const fewest = Math.min(...open.map(crowd));
  const quiet = open.filter((id) => crowd(id) === fewest);
  return quiet[Math.floor(Math.random() * quiet.length)];
}

// ---- Renderer, camera, light ----

const canvas = $('hw-canvas');
const stage = $('hw-stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (err) {
  notice.innerHTML = 'This browser can’t draw 3D (WebGL is off). Use&nbsp;<a href="/dashboard/mission">Mission Control</a>.';
  throw err;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b1030');
scene.add(new THREE.HemisphereLight('#f0ecff', '#7a6470', 2.3));
const key = new THREE.DirectionalLight('#ffe4bd', 2);
key.position.set(-4, 7, 12);
scene.add(key);

const camera = new THREE.PerspectiveCamera(28, 1, 1, 400);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, minPolarAngle: 0.95, maxPolarAngle: 1.66, minAzimuthAngle: -0.55, maxAzimuthAngle: 0.55, minDistance: 7, maxDistance: 170 });

/** Camera position that shows `w` by `h` units around a point, from slightly above and `side` units along. */
function viewOf(x, y, z, w, h, side = 0) {
  const half = Math.tan((camera.fov * Math.PI) / 360);
  const distance = Math.max(h / 2 / half, w / 2 / half / camera.aspect);
  return { target: new THREE.Vector3(x, y, z), position: new THREE.Vector3(x + side, y + distance * 0.13, z + distance) };
}

let trip = null; // a camera move in progress
let moved = false; // once the user has moved the camera, a resize leaves it alone
let visiting = null;

/** Everything from the Quidditch pitch to Hagrid's hut; narrow windows start at the Owlery instead, so rooms stay readable. */
function home() { return camera.aspect > 1.4 ? viewOf(-0.9, 12.4, -2, 81, 46.4) : viewOf(4.9, 12.4, -2, 69.5, 46.4); }

function moveCamera(view, instantly) {
  wake();
  if (instantly || REDUCED_MOTION) {
    trip = null;
    controls.target.copy(view.target);
    camera.position.copy(view.position);
    controls.update();
    return;
  }
  trip = { t: 0, from: { target: controls.target.clone(), position: camera.position.clone() }, to: view };
}

function resetView(instantly) {
  moved = false;
  visiting = null;
  moveCamera(home(), instantly === true);
}

function visit(roomId) {
  if (visiting === roomId) return resetView();
  visiting = roomId;
  moved = true;
  if (roomId === 'horntail' && castle.horntail.awake) return moveCamera(viewOf(-8.45, 27.5, 0, 30, 17));
  if (LANDMARKS[roomId]) return moveCamera(viewOf(...LANDMARKS[roomId].view));
  const r = ROOMS[roomId];
  if (r.view) return moveCamera(viewOf(...r.view));
  moveCamera(viewOf(r.cx, r.y + r.h * 0.47, -1.5, (r.x1 - r.x0) * 1.12, r.h * 1.3));
}

function resize() {
  const { clientWidth: w, clientHeight: h } = stage;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  castle.glows.material.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
}

const castle = new Castle();
scene.add(castle.group);
resize();
resetView(true);
controls.addEventListener('start', () => { moved = true; trip = null; });
new ResizeObserver(() => {
  resize();
  if (!moved) resetView(true);
  wake();
}).observe(stage);
$('hw-reset').addEventListener('click', resetView);

// ---- Labels ----

const labels = $('hw-labels');
function label(tag, cls) {
  const el = document.createElement(tag);
  el.className = cls;
  labels.append(el);
  return el;
}

function sign(id, cls, html, title, [x, y, z]) {
  const el = label('button', 'hw-sign' + cls);
  el.innerHTML = html;
  el.title = title;
  el.addEventListener('click', () => visit(id));
  return { id, el, x, y, z };
}
const signs = [
  ...Object.entries(ROOMS).map(([id, r]) => sign(id, HOUSES[id] ? ' ' + id : '', '<b>' + esc(r.name) + '</b><span>' + esc(r.meaning) + '</span>',
    r.name + ' (' + r.floor[0].toLowerCase() + r.floor.slice(1) + '). Click to look closer.',
    [r.cx, r.y + (id === 'stairs' ? 3.1 : r.h - 0.42), r.r ? r.cz + r.r * 0.6 : 0.2])),
  ...Object.entries(LANDMARKS).map(([id, l]) => sign(id, ' far-off', '<b>' + esc(l.name) + '</b>', 'Click to look closer.', l.at)),
];

/** Bubbles are small: of a long message, show the sentence that asks. */
function bubbleText(attention) {
  if (attention.type !== 'asked') return attention.text;
  const sentence = attention.text.slice(0, attention.text.lastIndexOf('?') + 1).split(/[.!?:]\s+/).pop();
  return sentence.length > 8 ? sentence : attention.text;
}

// ---- Residents ----

const residents = new Map();
const hitBox = new THREE.BoxGeometry(1.15, 1, 0.9).translate(0, 0.5, 0);
const hitMaterial = new THREE.MeshBasicMaterial();

class Resident {
  constructor(agent) {
    this.id = agent.id;
    const { id, short, house } = AgentUI.wizardOf(agent);
    Object.assign(this, { wizard: id, name: short, house });
    const bunks = new Set([...residents.values()].filter((r) => r.house === house).map((r) => r.bunk));
    this.bunk = 0;
    while (bunks.has(this.bunk)) this.bunk++;

    this.figure = new Figure(this.wizard);
    this.figure.root.scale.setScalar(FIGURE_SCALE);
    scene.add(this.figure.root);
    this.hit = new THREE.Mesh(hitBox, hitMaterial);
    this.hit.visible = false; // still found by the raycaster
    this.hit.scale.set(this.figure.size, this.figure.height, 1);
    this.hit.userData.agentId = agent.id;
    this.figure.root.add(this.hit);

    this.elves = new Map();
    this.tag = label('button', 'hw-tag ' + house);
    this.bubble = label('button', 'hw-bubble');
    this.zzz = label('span', 'hw-zzz');
    this.zzz.textContent = 'z Z z';
    for (const el of [this.tag, this.bubble]) el.addEventListener('click', () => AgentUI.open(this.id));
    this.lift = 0;
    this.untilSpell = 3 + Math.random() * 14;
  }

  get position() { return this.figure.root.position; }

  update(agent) {
    this.agent = agent;
    const needs = agent.status === 'working' ? AgentUI.attentionOf(agent).find((a) => a.type === 'stuck') : AgentUI.attentionOf(agent)[0];
    // The character's name shows when you come closer.
    if (AgentUI.setHtml(this.tag, '<i>' + esc(this.name) + '</i> ' + esc(agent.label))) this.tagWidth = 0;
    this.tag.title = agent.label + ' is played by ' + AgentUI.characterOf(agent) + '. ' + AgentUI.statusOf(agent).text + '.';

    this.needs = needs;
    this.text = needs ? bubbleText(needs) : agent.current ? agent.current.latest : '';

    // One house-elf for each helper at work
    const busy = new Set((agent.current?.helpers || []).filter((h) => h.working).slice(0, 5).map((h) => h.id));
    for (const [id, elf] of this.elves) if (!busy.has(id)) { elf.dispose(); this.elves.delete(id); }
    for (const id of busy) {
      if (this.elves.has(id)) continue;
      const slot = [0, 1, 2, 3, 4].find((i) => ![...this.elves.values()].some((e) => e.slot === i));
      const elf = new Elf(0.62);
      elf.slot = slot;
      elf.root.position.set([-1, 1, -0.5, 0.55, -1.5][slot], 0, [0.35, 0.4, 0.85, 0.9, 0.8][slot]);
      this.figure.root.add(elf.root);
      this.elves.set(id, elf);
    }

    // Each reply sent leaves by owl.
    const sent = agent.current ? agent.current.sent.reduce((n, s) => n + s.count, 0) : 0;
    if (agent.current && agent.current.id === this.runId && sent > this.sent && !frozen) castle.sendOwl();
    this.runId = agent.current?.id;
    this.sent = sent;

    // A new step, new sparks
    const step = agent.current ? agent.current.id + agent.current.latest : '';
    if (step !== this.lastStep) this.untilSpell = Math.min(this.untilSpell, 0.6);
    this.lastStep = step;

    // Waiting agents stay where they are until you have answered.
    const known = roomOf(agent);
    this.hangout = known ? null : this.hangout ?? pickHangout(!needs);
    const room = known ?? this.hangout;
    const mood = known ? (agent.status === 'asleep' ? 'asleep' : 'up') : needs ? 'waiting' : 'resting';
    const stone = needs?.type === 'stuck';
    if (room === this.room && mood === this.mood && stone === this.stone) return;
    this.stone = stone;
    if (room === this.room && spotsIn(room, this.house, mood === 'waiting') === this.spots) {
      this.mood = mood;
      if (!this.flight) this.land();
      return;
    }
    const settling = WORK_ROOMS.has(room) && WORK_ROOMS.has(this.room) && (this.flight || performance.now() / 1000 - this.arrivedAt < SETTLE_SECONDS);
    if (!settling) this.goTo(room, mood);
  }

  /** `others` in the room have the same to say, so one bubble speaks for all. */
  speak(others) {
    const { needs, text, agent } = this;
    this.bubble.hidden = !text;
    this.bubble.className = 'hw-bubble' + (this.apart ? ' apart' : '') + (needs ? ' needs' : '') + (needs && !['asked', 'question'].includes(needs.type) ? ' brief' : '');
    const when = needs ? AgentUI.ago(needs.since) : agent.current ? AgentUI.elapsed(agent.current.startedAt) : '';
    if (AgentUI.setHtml(this.bubble, '<span class="t">' + esc(text) + '</span><span class="d">' + (others ? '<b>' + (others + 1) + ' agents</b> · ' : '<b class="who">' + esc(agent.label) + ' · </b>') + when + '</span>')) {
      this.size = { w: this.bubble.offsetWidth, h: this.bubble.offsetHeight };
    }
  }

  goTo(room, mood) {
    const spots = spotsIn(room, this.house, mood === 'waiting');
    const taken = new Set([...residents.values()].filter((r) => r !== this && r.spots === spots).map((r) => r.spotIndex));
    // Beds are personal as far as they go; elsewhere take the first free spot.
    let index = room === this.house && spots[this.bunk]?.reclined ? this.bunk : 0;
    while (taken.has(index)) index++;
    const spot = spots[index % spots.length];
    const extra = Math.floor(index / spots.length);
    Object.assign(this, { room, mood, spots, spot, spotIndex: index });
    const to = new THREE.Vector3(ROOMS[room].cx + spot.x + extra * 0.55, ROOMS[room].y + spot.y, spot.z + extra * 0.7);

    if (this.arrivedAt === undefined || frozen) {
      this.position.copy(to);
      this.land();
      return;
    }
    // Out of the open front, past the castle by broom, and in again
    const from = this.position.clone();
    const span = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
    const out = Math.min(6, 2.4 + span * 0.14);
    const points = [from];
    if (from.z < 1) points.push(new THREE.Vector3(from.x + Math.sign(to.x - from.x) * 0.5, from.y + 1, 1.4));
    points.push(new THREE.Vector3((from.x + to.x) / 2, (from.y + to.y) / 2 + 1 + span * 0.05, out), new THREE.Vector3(to.x, to.y + 1.2, 1.4), to);
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    this.flight = { curve, t: 0, seconds: Math.min(4.2, Math.max(1.5, curve.getLength() / 11)) };
    this.figure.setPose('fly');
  }

  land() {
    this.flight = null;
    this.arrivedAt = performance.now() / 1000;
    this.figure.heading = 0;
    // Stuck looks like a visit from the basilisk: stiff as a board, in a hospital bed.
    // Paused agents nap wherever they are, at the table or on their feet.
    const nap = this.spot.pose === 'sit' ? 'slump' : 'doze';
    const pose = this.stone ? 'frozen' : this.mood === 'waiting' ? 'call' : this.mood === 'resting' ? nap : this.spot.pose;
    this.figure.setPose(pose, { reclined: this.spot.reclined || 0, stone: this.stone });
  }

  step(dt) {
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.seconds);
      const eased = f.t * f.t * (3 - 2 * f.t);
      f.curve.getPointAt(eased, this.position);
      const way = f.curve.getTangentAt(eased);
      if (Math.abs(way.x) > 0.08) this.figure.heading = Math.atan2(way.x, Math.max(0.35, way.z));
      if (f.t === 1) this.land();
    }
    const asleep = DOZING.has(this.figure.pose) && !this.flight;
    if (!frozen) this.practise(dt);
    this.figure.animate(frozen ? 0 : dt, frozen);
    for (const elf of this.elves.values()) {
      elf.root.visible = !this.flight;
      if (!frozen) elf.animate(dt);
    }
    this.zzz.hidden = !asleep;
  }

  /** The color of the next sparks: the step it is on, red for trouble, or anything when it is just for fun. */
  nextColor() {
    const { current, status } = this.agent;
    if (status === 'working') return current?.stumbled || current?.latestKind === 'question' ? RED : STEP_COLORS[current?.latestKind];
    return this.needs ? RED : anyColor();
  }

  practise(dt) {
    const able = !this.flight && !this.stone && !this.spot.reclined && !DOZING.has(this.figure.pose);
    if (this.casting) {
      this.casting.t += dt;
      if (this.casting.t < CAST_FLICK) return;
      const { color, release } = this.casting;
      this.casting = null;
      if (this.flight) return;
      const tip = this.figure.wandTip(new THREE.Vector3());
      if (release) release(tip);
      else castSparks(castle.sparks, tip, tip.x < this.position.x ? -1 : 1, color);
      return;
    }
    this.untilSpell -= dt;
    if (this.untilSpell > 0 || !able) return;
    this.untilSpell = this.agent.status === 'working' ? 7 + Math.random() * 6 : 14 + Math.random() * 18;
    const color = this.nextColor();
    if (color) this.cast(color);
  }

  /** `release` gets the end of the wand, for something bigger than sparks. */
  cast(color, release) {
    this.figure.cast();
    this.casting = { color, release, t: 0 };
  }

  /** No stopping halfway: whoever was on the way arrives, and wands go down. */
  freeze() {
    this.casting = null;
    this.figure.casting = 0;
    if (!this.flight) return;
    this.flight.curve.getPointAt(1, this.position);
    this.land();
  }

  /** Where the labels go, in pixels. */
  project(project) {
    const { x, y, z } = this.position;
    const reclined = this.spot.reclined && !this.flight;
    const tall = this.figure.height * FIGURE_SCALE;
    this.feet = reclined ? project(x, y - 0.25, z + 1.1) : project(x, y, z + 0.3);
    this.head = reclined ? project(x, y + tall * 0.62, z - tall * 0.6) : project(x, y + tall, z);
    this.tag.style.visibility = this.flight ? 'hidden' : '';
    this.zzz.style.transform = `translate(${this.head.x + 12}px, ${this.head.y - 14}px)`;
  }

  remove() {
    for (const e of this.elves.values()) e.dispose();
    this.figure.dispose();
    for (const el of [this.tag, this.bubble, this.zzz]) el.remove();
  }
}

// ---- Magic ----

const patronuses = [];
const finished = []; // jobs still to be announced
let untilPatronus = 2.5;

/** The last job of each agent that has been celebrated already, and when you last looked. */
const announced = new Map();
const LAST_LOOK = 'hw-last-look';
const lastLook = Number(localStorage.getItem(LAST_LOOK)) || Date.now() - 86400000;

/** Jobs that finished since the last look: a Patronus each, the five latest when you have been away. */
function announce(agents) {
  const fresh = agents.filter(({ id, last }) => last?.outcome === 'done' && announced.get(id) !== last.id && (announced.has(id) || parseTime(last.endedAt) > lastLook));
  for (const { id, last } of agents) announced.set(id, last?.id);
  fresh.sort((a, b) => parseTime(a.last.endedAt) - parseTime(b.last.endedAt));
  finished.push(...fresh.map((a) => ({ id: a.id, endedAt: a.last.endedAt })));
  finished.splice(0, finished.length - 5);
  // In a frozen castle they wait until it moves again.
  if (!frozen) localStorage.setItem(LAST_LOOK, Date.now());
}

function release({ id, endedAt }) {
  const r = residents.get(id);
  if (!r) return;
  const go = (tip) => {
    const patronus = new Patronus(r.wizard, tip);
    scene.add(patronus.root);
    const el = label('span', 'hw-silver');
    const late = Date.now() - parseTime(endedAt) > 120000;
    el.innerHTML = esc(r.agent.label) + ' finished' + (late ? ' ' + AgentUI.ago(endedAt) : '');
    patronuses.push({ patronus, el });
  };
  if (r.spot.reclined || r.flight || DOZING.has(r.figure.pose)) {
    const from = r.position.clone().add(new THREE.Vector3(0, 1.6, 0.5));
    go(from);
  } else r.cast(null, go);
}

function stepMagic(dt, project) {
  untilPatronus -= dt;
  if (finished.length && untilPatronus < 0) {
    release(finished.shift());
    untilPatronus = 3.2;
  }
  for (let i = patronuses.length - 1; i >= 0; i--) {
    const { patronus, el } = patronuses[i];
    if (patronus.update(dt, castle.sparks)) {
      const { x, y, z } = patronus.root.position;
      const at = project(x, y - 0.4, z);
      el.style.transform = `translate(${at.x}px, ${at.y}px) translateX(-50%)`;
      el.style.opacity = Math.min(1, patronus.material.uniforms.strength.value);
      continue;
    }
    patronus.dispose();
    el.remove();
    patronuses.splice(i, 1);
  }
}

/** How long each agent's longest job of the week took; one that takes twice that brings out the dragon. */
let longest = new Map();
const LONG_AT_LEAST = 3 * 60000;
const LONG_IF_NEW = 8 * 60000;
const dragonSign = signs.find((s) => s.id === 'horntail');

function watchTheClock(agents) {
  const late = agents.filter((a) => a.status === 'working' && a.current && Date.now() - parseTime(a.current.startedAt) > (longest.has(a.id) ? Math.max(LONG_AT_LEAST, 2 * longest.get(a.id)) : LONG_IF_NEW))
    .sort((a, b) => parseTime(a.current.startedAt) - parseTime(b.current.startedAt))[0];
  castle.wantsDragon = Boolean(late);
  const html = '<b>Hungarian Horntail</b>' + (late ? '<span>' + esc(late.label) + ' has been at it for ' + AgentUI.elapsed(late.current.startedAt) + '</span>' : '');
  if (AgentUI.setHtml(dragonSign.el, html)) dragonSign.width = dragonSign.height = 0;
}

/** Halloween and Christmas are in the books; on Sundays the leading house gets its feast. */
const FEASTS = { '10-31': 'Halloween feast', '12-25': 'Christmas feast', '12-31': 'New Year’s Eve feast' };
function feastToday() {
  const now = new Date();
  return FEASTS[now.getMonth() + 1 + '-' + now.getDate()] ?? (now.getDay() ? null : 'House Cup feast');
}

function setTheTables(leader) {
  const feast = feastToday();
  castle.setFeast(feast && leader);
  const hall = signs.find((s) => s.id === 'greathall');
  const text = feast ? feast + ' · ' + HOUSES[leader].name + ' leads' : ROOMS.greathall.meaning;
  if (AgentUI.setHtml(hall.el, '<b>' + esc(ROOMS.greathall.name) + '</b><span>' + esc(text) + '</span>')) hall.width = hall.height = 0;
}

/** Somebody who lives in the castle and plays no agent: just a figure and a name. */
const locals = LOCALS.map(({ id, name, room, x, y, z, pose, beast, size = 1, heading = 0 }) => {
  const figure = beast ? new Creature(id) : new Figure(id);
  figure.root.scale.setScalar(FIGURE_SCALE * size);
  figure.root.position.set(ROOMS[room].cx + x, ROOMS[room].y + y, z);
  if (beast) figure.root.rotation.y = heading;
  else figure.setPose(pose);
  scene.add(figure.root);
  const tag = label('span', 'hw-tag local');
  tag.textContent = name;
  tag.title = name + ' lives here and plays no agent.';
  return { figure, tag, room };
});

/** Name tags under feet; neighbours in the next bed go one line lower. */
function placeTags() {
  const placed = [];
  for (const r of [...residents.values(), ...locals].sort((a, b) => a.feet.x - b.feet.x)) {
    if (r.flight) continue;
    const w = r.tagWidth ||= r.tag.offsetWidth;
    let y = r.feet.y + 2;
    for (const p of placed) if (Math.abs(p.x - r.feet.x) < (p.w + w) / 2 + 3 && Math.abs(p.y - y) < 18) y = p.y + 19;
    placed.push({ x: r.feet.x, y, w });
    r.tag.style.transform = `translate(${r.feet.x}px, ${y}px) translateX(-50%)`;
  }
  return placed;
}

/** Places speech bubbles over heads, stacking those that would cover each other. */
function placeBubbles(dt, width, height) {
  const placed = [];
  for (const r of residents.values()) {
    r.inView = (r.needs || labels.dataset.zoom !== 'tiny') && r.head.x > -20 && r.head.x < width + 20 && r.head.y > 10 && r.head.y < height;
    r.bubble.style.visibility = r.inView ? '' : 'hidden';
  }
  const talking = [...residents.values()].filter((r) => !r.bubble.hidden && r.inView).sort((a, b) => b.head.y - a.head.y || a.head.x - b.head.x);
  for (const r of talking) {
    const { w, h } = r.size ?? { w: 170, h: 60 };
    // Straight up, leaning to a side, or in a crowd right beside it: whichever ends up closest and on screen
    let best = null;
    for (const side of [0, -1, 1, -2, 2, -3, 3]) {
      const reach = [0, w / 2 - 14, w + 6, w * 1.6][Math.abs(side)] * Math.sign(side);
      const at = Math.min(width - w / 2 - 6, Math.max(w / 2 + 6, r.head.x + reach));
      let up = r.head.y - 12;
      for (let again = true, n = 0; again && n < 12; n++) {
        again = false;
        for (const p of placed) {
          if (Math.abs(p.x - at) < (p.w + w) / 2 + 4 && up > p.bottom - p.h - 6 && up - h < p.bottom + 6) { up = p.bottom - p.h - 8; again = true; }
        }
      }
      const cost = r.head.y - up + Math.abs(at - r.head.x) * 0.3 + (Math.abs(side) > 1 ? 90 : 0) + Math.max(0, h + 4 - up) * 50 - (r.side === side ? 25 : 0);
      if (!best || cost < best.cost) best = { side, x: at, bottom: Math.max(h + 4, up), cost };
    }
    const { x, bottom } = best;
    r.side = best.side;
    if (r.bubble.classList.toggle('apart', Math.abs(x - r.head.x) > w / 2 - 6) !== Boolean(r.apart)) {
      r.apart = !r.apart;
      r.size = { w: r.bubble.offsetWidth, h: r.bubble.offsetHeight };
    }
    const lift = r.head.y - 12 - bottom;
    r.lift += (lift - r.lift) * Math.min(1, dt * 10);
    r.bubble.style.transform = `translate(${x}px, ${r.head.y - 12 - r.lift}px) translate(-50%, -100%)`;
    r.bubble.style.setProperty('--stem', Math.max(0, r.lift) + 'px');
    r.bubble.style.setProperty('--lean', r.head.x - x + 'px');
    // Others keep clear of where it is going, not of where it is on the way there.
    placed.push({ x, bottom, w, h });
  }
  return placed;
}

/** Room names move a little to clear the tags of the floor above, and give way to whatever is being said in front of them. */
function placeSigns(project, tags, bubbles) {
  for (const s of signs) {
    const { x, y: top } = project(s.x, s.y, s.z);
    const w = s.width ||= s.el.offsetWidth;
    const half = (s.height ||= s.el.offsetHeight) / 2;
    let y = top;
    for (const t of tags) if (Math.abs(t.x - x) < (t.w + w) / 2 && t.y < y + half && t.y + 18 > y - half) y = t.y + 20 + half;
    const covered = bubbles.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 && y + half > b.bottom - b.h && y - half < b.bottom);
    const pushed = y - top > 30;
    s.el.style.transform = `translate(${x}px, ${pushed ? top : y}px) translate(-50%, -50%)`;
    s.el.classList.toggle('covered', covered || pushed);
  }
}

let painted = '';
function applyAgents(agents) {
  const ids = new Set(agents.map((a) => a.id));
  for (const [id, r] of residents) if (!ids.has(id)) { r.remove(); residents.delete(id); }
  // By label, so nobody's bed depends on who arrived first
  for (const agent of agents.slice().sort((a, b) => a.label.localeCompare(b.label))) {
    if (!residents.has(agent.id)) residents.set(agent.id, new Resident(agent));
    residents.get(agent.id).update(agent);
  }

  announce(agents);
  watchTheClock(agents);

  const all = [...residents.values()];
  const same = new Map();
  for (const r of all) {
    const key = r.needs ? r.room + r.text : r.id;
    same.set(key, [...(same.get(key) ?? []), r]);
  }
  for (const [first, ...others] of same.values()) {
    first.speak(others.length);
    for (const r of others) r.bubble.hidden = true;
  }
  castle.setOccupied(new Set(all.map((r) => r.room)));
  for (const s of signs) s.el.classList.toggle('busy', all.some((r) => r.room === s.id));

  // Everybody counts once: those who need you, or else what they are up to.
  const counts = { working: 0, needs: 0, idle: 0, asleep: 0 };
  for (const { agent, needs } of all) counts[needs ? 'needs' : agent.status in counts ? agent.status : 'idle']++;
  AgentUI.setHtml($('hw-counts'),
    '<span class="st working">' + counts.working + ' working</span><span class="st needs">' + counts.needs + ' need you</span>' +
    '<span class="st idle">' + counts.idle + ' awake</span><span class="st asleep">' + counts.asleep + ' asleep</span>');

  // Whoever plays nobody today hangs on the staircase wall.
  const here = new Set(all.map((r) => r.wizard));
  const absent = Object.keys(AgentUI.WIZARDS).filter((id) => !here.has(id));
  if (absent.join() !== painted) {
    painted = absent.join();
    hang(absent);
  }
}

async function hang(ids) {
  const { pictures } = await import('./hogwarts-portraits.js');
  // Between frames, a few at a time, so opening the page never stalls.
  for (const id of ids) {
    pictures(id);
    await new Promise((r) => setTimeout(r));
  }
  if (painted === ids.join()) castle.gallery.show(ids.map((id) => ({ id, name: AgentUI.character(id).short, looks: pictures(id) })));
  wake();
}

// ---- Data ----

async function refresh() {
  try {
    const data = await api('/api/mission?hours=1');
    applyAgents(data.agents);
    wake();
    notice.hidden = residents.size > 0;
    if (!residents.size) notice.textContent = 'The castle is empty. Nobody has arrived yet.';
  } catch (err) {
    if (residents.size) return; // keep the last picture; Mission Control reports the outage
    notice.hidden = false;
    notice.textContent = 'Waiting for NanoClaw…';
  }
}

/** House points for the last 7 days: 10 for a finished run, 5 off for a failed one. */
async function refreshCup() {
  let data;
  try { data = await api('/api/mission?hours=168'); } catch { return; }
  const house = new Map(data.agents.map((a) => [a.id, AgentUI.wizardOf(a).house]));
  const points = Object.fromEntries(Object.keys(HOUSES).map((h) => [h, 0]));
  const award = (agentId, n) => { const h = house.get(agentId); if (h) points[h] += n; };
  for (const r of data.runs) if (r.outcome !== 'working') award(r.agentId, r.outcome === 'done' ? 10 : -5);
  for (const c of data.checks) if (c.failed) award(c.agentId, -5);
  castle.setPoints(points);
  setTheTables(Object.keys(points).sort((a, b) => points[b] - points[a])[0]);
  wake();
  longest = new Map();
  for (const r of data.runs) if (r.outcome === 'done') longest.set(r.agentId, Math.max(longest.get(r.agentId) ?? 0, parseTime(r.endedAt) - parseTime(r.startedAt)));
  AgentUI.setHtml($('hw-cup'), Object.entries(HOUSES).sort((a, b) => points[b[0]] - points[a[0]]).map(([id, h]) =>
    '<span class="' + id + '" title="' + h.name + ': ' + points[id] + ' points in the last 7 days. 10 for every finished run, 5 off for every failed one.">' + h.emblem + ' ' + points[id] + '</span>').join(''));
}

let time = 0;
await refresh();
refreshCup();
setInterval(() => { if (!document.hidden) refresh(); }, 3000);
setInterval(() => { if (!document.hidden) refreshCup(); }, 60000);

// ---- Picking ----

const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pressed = null;

function agentAt(e) {
  const r = canvas.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  ray.setFromCamera(pointer, camera);
  return ray.intersectObjects([...residents.values()].map((x) => x.hit), false)[0]?.object.userData.agentId;
}

/** Never tickle a sleeping dragon. */
const dragonHit = new THREE.Mesh(new THREE.BoxGeometry(6, 3.4, 4), hitMaterial);
dragonHit.visible = false;
castle.horntail.root.add(dragonHit);
function dragonAt(e) {
  agentAt(e); // points the ray
  return !frozen && ray.intersectObject(dragonHit, false).length > 0;
}

canvas.addEventListener('pointerdown', (e) => { pressed = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => { if (!e.buttons) canvas.classList.toggle('hit', Boolean(agentAt(e)) || dragonAt(e)); });
canvas.addEventListener('click', (e) => {
  // A drag to turn the camera also ends in a click.
  if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 5) return;
  const id = agentAt(e);
  if (id) AgentUI.open(id);
  else if (dragonAt(e)) castle.horntail.fly(16);
});

// ---- Loop ----

const point = new THREE.Vector3();
let last = 0;

function draw(ms) {
  const now = ms / 1000;
  const passed = now - last;
  const dt = Math.min(0.2, passed);
  last = now;
  time += dt;

  if (trip) {
    trip.t = Math.min(1, trip.t + Math.min(0.4, passed) / 0.9);
    const k = trip.t * trip.t * (3 - 2 * trip.t);
    controls.target.lerpVectors(trip.from.target, trip.to.target, k);
    camera.position.lerpVectors(trip.from.position, trip.to.position, k);
    if (trip.t === 1) trip = null;
  }
  controls.update();
  camera.updateMatrixWorld();
  castle.update(frozen ? 1 : dt, time, !frozen);

  const { clientWidth: w, clientHeight: h } = stage;
  const project = (x, y, z) => {
    point.set(x, y, z).project(camera);
    return { x: ((point.x + 1) / 2) * w, y: ((1 - point.y) / 2) * h };
  };
  for (const r of residents.values()) {
    r.step(dt);
    r.project(project);
  }
  for (const l of locals) {
    l.figure.animate(frozen ? 0 : dt, frozen);
    // In half-light with the room, except a ghost
    if (!ALWAYS_LIT.has(l.room) && !l.figure.material.transparent) l.figure.material.color.setScalar(0.25 + castle.spaces[l.room].level * 0.75);
    const { x, y, z } = l.figure.root.position;
    l.feet = project(x, y, z + 0.3);
  }
  if (!frozen) stepMagic(dt, project);
  const { x: dx, y: dy, z: dz } = castle.horntail.root.position;
  // Beside her head while she clings to the tower, above her otherwise
  Object.assign(dragonSign, castle.horntail.state === 'perch' ? { x: dx - 5, y: dy + 4.6, z: dz } : { x: dx, y: dy + 3.6, z: dz });
  const tags = placeTags();
  const bubbles = placeBubbles(frozen ? 1 : dt, w, h);
  const unit = project(1, 5, 0).x - project(0, 5, 0).x; // pixels per unit
  const zoom = unit < 9 ? 'tiny' : unit < 18.5 ? 'far' : unit > 40 ? 'near' : '';
  if (labels.dataset.zoom !== zoom) {
    labels.dataset.zoom = zoom;
    // Labels change size with the zoom, so measure them again.
    for (const s of signs) s.width = s.height = 0;
    for (const l of locals) l.tagWidth = 0;
    for (const r of residents.values()) {
      r.tagWidth = 0;
      r.size = { w: r.bubble.offsetWidth, h: r.bubble.offsetHeight };
    }
  }
  placeSigns(project, tags, bubbles);
  renderer.render(scene, camera);
  request = frozen && --framesLeft <= 0 ? 0 : requestAnimationFrame(draw);
}

// ---- Freezing ----

const freezeButton = document.createElement('button');
freezeButton.className = 'btn quiet';
$('hw-reset').before(freezeButton);

function setFrozen(on) {
  frozen = on;
  stage.parentElement.classList.toggle('frozen', on);
  freezeButton.textContent = on ? 'Unfreeze' : 'Freeze';
  freezeButton.title = on ? 'Bring the castle back to life.' : 'Stop all movement to save energy. Agents still turn up in the right room.';
  if (on) {
    for (const r of residents.values()) r.freeze();
    for (const { patronus, el } of patronuses.splice(0)) { patronus.dispose(); el.remove(); }
    castle.sparks.clear();
  }
  wake();
}
freezeButton.addEventListener('click', () => {
  setFrozen(!frozen);
  localStorage.setItem(FROZEN, frozen ? 'yes' : 'no');
});
ready = true;
setFrozen(frozen);

controls.addEventListener('change', wake);
canvas.addEventListener('webglcontextrestored', wake);
document.addEventListener('visibilitychange', wake);
