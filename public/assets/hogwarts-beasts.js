/** The two largest things on the grounds with a temper: the Hungarian Horntail and the Whomping Willow. */
import * as THREE from 'three';
import { Batch, seeded } from './hogwarts-kit.js';

const UP = new THREE.Vector3(0, 1, 0);
const between = (a, b) => a + Math.random() * (b - a);
/** 0, then 1 from `from` until `to`, with `ease` seconds to get there and back. */
const during = (t, from, to, ease = 1) => THREE.MathUtils.smoothstep(t, from, from + ease) - THREE.MathUtils.smoothstep(t, to, to + ease);

/** A tapering stick between two points. */
function stick(b, p, q, r, r2, color, sides = 7) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  return b.add(new THREE.CylinderGeometry(r2, r, Math.hypot(...d), sides), color, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, { dir: d });
}

/** Skin stretched from its first point to all the others: x forward, z out. */
function skin(points) {
  const position = [], normal = [];
  for (let i = 1; i < points.length - 1; i++) for (const [x, z] of [points[0], points[i], points[i + 1]]) {
    position.push(x, 0, z);
    normal.push(0, 1, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  return g;
}

// ---- The Hungarian Horntail ----

const SCALES = '#4b4658', DARK = '#322e3e', BELLY = '#8a7460', BRONZE = '#d08a3c', HIDE = '#7a3f45', HIDE_DARK = '#5c2f3a';
const NECK = 6;
const TAIL = 9;

const spot = new THREE.Vector3();
const way = new THREE.Vector3();
const over = new THREE.Vector3();
const right = new THREE.Vector3();
const basis = new THREE.Matrix4();

/**
 * Asleep on her eggs, until a job takes far longer than it should. Then she
 * flies to the Astronomy Tower and breathes fire until it is done.
 * Forward is +x, her back is +y.
 */
export class Horntail {
  /** `nest` and `perch` are places; at the perch she clings to the wall with her back to the viewer. */
  constructor({ nest, perch, glows, sparks }) {
    Object.assign(this, { nest, perch, sparks });
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.root = new THREE.Group();
    this.root.scale.setScalar(0.92);
    const mesh = (batch, parent) => { parent.add(new THREE.Mesh(batch.geometry(), this.material)); return parent; };
    const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

    const body = new Batch();
    body.ball(0.95, SCALES, 0.55, 0, 0, { sx: 1.3, sides: 16, rings: 12 }).ball(0.78, SCALES, -0.75, -0.04, 0, { sx: 1.45, sides: 16, rings: 12 }).ball(0.8, BELLY, 0.4, -0.22, 0, { sx: 1.7, sy: 0.95, sides: 14, rings: 10 });
    for (let i = 0; i < 7; i++) body.cone(0.15, 0.62 - Math.abs(i - 2) * 0.05, BRONZE, 1.25 - i * 0.46, 0.92 - Math.max(0, i - 2) * 0.05, 0, { dir: [-0.45, 1, 0], sides: 6 });
    const rnd = seeded(77);
    for (let i = 0; i < 60; i++) { const a = rnd() * 2.4 - 1.2, x = 1.3 - rnd() * 2.9; const r = (x > 0 ? 0.93 : 0.8) * (1 - Math.max(0, Math.abs(x + 0.1) - 0.9) * 0.35); body.ball(0.13, i % 3 ? SCALES : DARK, x, Math.cos(a) * r, Math.sin(a) * r, { sx: 1.3, sy: 0.5, rx: a, sides: 6, rings: 5 }); }
    mesh(body, this.root);

    // Neck and tail are chains: every link turns a little further than the one before.
    this.neck = [];
    let parent = joint(this.root, 1.35, 0.3, 0);
    for (let i = 0; i < NECK; i++) {
      const r = 0.52 - i * 0.045;
      mesh(new Batch().ball(r, i % 2 ? SCALES : DARK, 0.22, 0, 0, { sx: 1.15, sides: 12, rings: 9 }).ball(r * 0.82, BELLY, 0.22, -r * 0.3, 0, { sx: 1.15, sides: 10, rings: 8 }).cone(0.1, 0.42, BRONZE, 0.18, r + 0.1, 0, { dir: [-0.5, 1, 0], sides: 6 }), parent);
      this.neck.push(parent);
      parent = joint(parent, 0.47, 0, 0);
    }
    this.head = parent;
    const head = new Batch().ball(0.38, SCALES, 0.1, 0.05, 0, { sx: 1.25, sides: 14, rings: 10 }).cone(0.3, 0.95, SCALES, 0.68, 0.06, 0, { dir: [1, -0.08, 0], sides: 10, sz: 1 }).ball(0.17, DARK, 1.02, 0.06, 0, { sx: 1.2, sy: 0.7 });
    for (const s of [-1, 1]) {
      head.ball(0.075, '#ffd53a', 0.4, 0.2, s * 0.24).ball(0.035, '#120f0c', 0.45, 0.21, s * 0.29, { sy: 1.9, sides: 6, rings: 5 }).box(0.3, 0.07, 0.09, DARK, 0.4, 0.25, s * 0.24, { rz: -0.25 });
      stick(head, [-0.1, 0.28, s * 0.2], [-0.75, 0.62, s * 0.42], 0.11, 0.07, BRONZE);
      stick(head, [-0.75, 0.62, s * 0.42], [-1.05, 1.02, s * 0.46], 0.07, 0.01, BRONZE);
      for (const [x, y, z, l] of [[-0.15, 0.05, 0.36, 0.42], [-0.1, -0.14, 0.32, 0.34], [0.05, 0.3, 0.12, 0.3]]) head.cone(0.06, l, BRONZE, x - 0.12, y, s * z, { dir: [-1, 0.15, s * 0.7], sides: 6 });
      head.cone(0.03, 0.14, '#f3ead2', 0.95, -0.08, s * 0.12, { dir: [0, -1, 0], sides: 5 }).cone(0.03, 0.12, '#f3ead2', 0.75, -0.08, s * 0.17, { dir: [0, -1, 0], sides: 5 }).ball(0.035, '#120f0c', 1.14, 0.12, s * 0.07, { sides: 6, rings: 5 });
    }
    mesh(head, this.head);
    this.jaw = joint(this.head, 0.2, -0.12, 0);
    mesh(new Batch().cone(0.23, 0.85, DARK, 0.42, -0.06, 0, { dir: [1, 0, 0], sides: 9, sy: 1 }).cone(0.03, 0.13, '#f3ead2', 0.7, 0.05, 0.09, { sides: 5 }).cone(0.03, 0.13, '#f3ead2', 0.7, 0.05, -0.09, { sides: 5 }).cone(0.05, 0.3, BRONZE, 0.2, -0.25, 0, { dir: [-0.4, -1, 0], sides: 6 }), this.jaw);
    this.head.add(glows.cloud([-1, 1].map((s) => ({ x: 0.46, y: 0.21, z: s * 0.3, c: new THREE.Color('#ffc02e'), size: 0.7, flicker: 0.1, drift: 0, phase: 1 }))));

    this.tail = [];
    parent = joint(this.root, -1.65, 0.02, 0);
    for (let i = 0; i < TAIL; i++) {
      const r = 0.52 * (1 - i / (TAIL + 1.5));
      const link = new Batch().ball(r, i % 2 ? SCALES : DARK, -0.25, 0, 0, { sx: 1.3 + i * 0.1, sides: 10, rings: 8 });
      // What she is named for
      if (i < TAIL - 1) link.cone(0.09, 0.36 + (i > 4 ? 0.12 : 0), BRONZE, -0.25, r + 0.1, 0, { dir: [-0.6, 1, 0], sides: 6 });
      if (i > 4) for (const s of [-1, 1]) link.cone(0.07, 0.46, BRONZE, -0.25, 0, s * (r + 0.13), { dir: [-0.6, 0, s], sides: 6 });
      if (i === TAIL - 1) for (const [y, z] of [[0, 0], [0.5, 0.2], [-0.5, 0.2], [0.2, 0.6], [0.2, -0.6]]) link.cone(0.09, 0.7, BRONZE, -0.62, y * 0.24, z * 0.24, { dir: [-1, y, z], sides: 6 });
      mesh(link, parent);
      this.tail.push(parent);
      parent = joint(parent, -0.52, 0, 0);
    }

    this.legs = [-1, 1].map((s) => {
      const hip = joint(this.root, -0.7, -0.25, s * 0.62);
      const leg = new Batch().ball(0.42, SCALES, 0.02, -0.16, 0, { sy: 1.35, sides: 10, rings: 8 });
      stick(leg, [0.1, -0.5, 0], [-0.3, -0.98, s * 0.06], 0.22, 0.13, SCALES);
      stick(leg, [-0.3, -0.98, s * 0.06], [0.05, -1.3, s * 0.08], 0.13, 0.12, DARK);
      for (const d of [-0.22, 0, 0.22]) { stick(leg, [0.02, -1.3, s * 0.08], [0.38, -1.36, s * 0.08 + d], 0.09, 0.07, DARK); leg.cone(0.055, 0.24, '#e9dcc0', 0.48, -1.38, s * 0.08 + d * 1.2, { dir: [1, -0.3, 0], sides: 5 }); }
      return mesh(leg, hip);
    });

    this.wings = [-1, 1].map((s) => {
      const out = (points) => points.map(([x, z]) => [x, z * s]);
      const shoulder = joint(this.root, 0.95, 0.55, s * 0.55);
      const inner = new Batch();
      stick(inner, [0, 0, 0], [0.5, 0.04, s * 2.2], 0.19, 0.12, SCALES);
      inner.add(skin(out([[0, 0], [0.5, 2.2], [-1.9, 2.5], [-1.5, 1.7], [-2.1, 0.95], [-1.6, 0.1]])), HIDE);
      stick(inner, [0.5, 0.03, s * 2.2], [-1.9, 0.03, s * 2.5], 0.06, 0.03, DARK, 5);
      stick(inner, [0.1, 0.03, s * 0.4], [-2.1, 0.03, s * 0.95], 0.06, 0.03, DARK, 5);
      mesh(inner, shoulder);
      const wrist = joint(shoulder, 0.5, 0.04, s * 2.2);
      const outer = new Batch().cone(0.08, 0.4, BRONZE, 0.2, 0.05, 0, { dir: [1, 0.2, 0], sides: 6 });
      const tips = [[0.15, 3.5], [-1.35, 3.1], [-2.15, 1.9], [-2.4, 0.3]];
      outer.add(skin(out([[0, 0], tips[0], [-0.45, 2.9], tips[1], [-1.45, 2.2], tips[2], [-1.95, 1.05], tips[3]])), HIDE_DARK);
      tips.forEach(([x, z], i) => stick(outer, [0, 0.03, 0], [x, 0.03, s * z], i ? 0.055 : 0.1, 0.02, DARK, 5));
      mesh(outer, wrist);
      return { s, shoulder, wrist };
    });

    this.clock = 0;
    this.state = 'nest';
    this.since = 0;
    this.breath = 0;
    // Pose: how far each thing is on, all easing towards the state's own values
    this.now = { ...POSTURE.nest };
    this.place(nest);
    this.pose(0);
  }

  get awake() { return this.state !== 'nest'; }

  place({ at, forward, up }) {
    this.root.position.set(...at);
    this.turn(new THREE.Vector3(...forward), new THREE.Vector3(...up), 1);
  }

  /** Eases round until +x points along `forward` and +y as near `up` as it can. */
  turn(forward, up, k) {
    forward.normalize();
    right.crossVectors(forward, up).normalize();
    over.crossVectors(right, forward);
    basis.makeBasis(forward, over, right);
    this.goal ??= new THREE.Quaternion();
    this.root.quaternion.slerp(this.goal.setFromRotationMatrix(basis), k);
  }

  /** Off to the tower; `seconds` is how long to stay, or for as long as `wanted`. */
  fly(seconds) {
    this.stay = Math.max(this.stay ?? 0, seconds);
    if (this.state === 'nest') this.launch('out');
  }

  /** Where she is, without moving: for people who prefer less motion. */
  rest(wanted) {
    const state = wanted ? 'perch' : 'nest';
    if (state === this.state) return;
    this.state = state;
    this.now = { ...POSTURE[state] };
    this.place(this[state]);
    this.pose(0);
  }

  launch(state) {
    const [n, p] = [this.nest.at, this.perch.at];
    const points = state === 'out'
      ? [n, [n[0] + 1, n[1] + 6, n[2] + 5], [n[0] - 6, 24, 9], [6, 29, 13], [-16, 25, 14], [-24, 27, 8], [p[0] - 6, p[1] + 0.5, 6], p]
      : [p, [p[0] + 4, p[1] + 2, 8], [6, 29, 14], [24, 23, 12], [n[0] + 6, 17, 2], [n[0] + 1.5, n[1] + 5, n[2] + 3], n];
    this.path = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)), false, 'centripetal');
    this.seconds = this.path.getLength() / 11;
    this.state = state;
    this.since = 0;
  }

  /** `wanted` for as long as a job is running far too long. */
  update(dt, wanted) {
    this.clock += dt;
    this.since += dt;
    this.stay = Math.max(0, (this.stay ?? 0) - (this.state === 'perch' ? dt : 0));
    if (this.state === 'nest' && wanted) this.launch('out');
    if (this.state === 'perch' && !wanted && !this.stay && this.since > 6) this.launch('home');

    if (this.path) {
      const t = Math.min(1, this.since / this.seconds);
      // Picks up speed, cruises, and slows down again
      const u = Math.min(1, (t < 0.12 ? (t * t) / 0.24 : t > 0.88 ? 0.88 - ((1 - t) ** 2) / 0.24 : t - 0.06) / 0.88);
      this.path.getPointAt(u, spot);
      this.path.getTangentAt(Math.min(0.999, u + 0.01), way);
      this.root.position.copy(spot);
      const landing = t > 0.82;
      const target = this.state === 'out' ? this.perch : this.nest;
      if (landing) this.turn(way.set(...target.forward), right.set(...target.up).clone(), Math.min(1, dt * 3.5));
      else this.turn(way.clone(), new THREE.Vector3(0, 1, 0.25), Math.min(1, dt * 4));
      if (t === 1) {
        const landed = this.state === 'out' ? 'perch' : 'nest';
        this.path = null;
        this.place(target);
        this.state = landed;
        this.since = 0;
      }
    }
    const goal = POSTURE[this.path ? 'fly' : this.state];
    for (const key of Object.keys(goal)) this.now[key] += (goal[key] - this.now[key]) * Math.min(1, dt * 2.6);
    this.pose(dt);
  }

  pose(dt) {
    const t = this.clock;
    const n = this.now;
    const flap = Math.sin(t * 5.2);
    const calm = Math.sin(t * 1.1);
    for (const { s, shoulder, wrist } of this.wings) {
      shoulder.rotation.set(-s * (n.up + flap * n.flap * 0.62 + calm * 0.03), -s * n.sweep, 0, 'YXZ');
      wrist.rotation.set(-s * (Math.sin(t * 5.2 - 0.9) * n.flap * 0.45 + n.droop), -s * (n.fold + calm * 0.04), 0, 'YXZ');
    }
    // Every so often, fire: at the perch often, on the nest once in a while as a yawn
    const beat = this.state === 'perch' ? 7.5 : this.path ? 9 : 26;
    const breath = during(t % beat, beat - 3.4, beat - 1.4, 0.4);
    const look = this.state === 'perch' ? Math.sin(t * 0.42) : Math.sin(t * 0.3) * 0.5;
    this.neck.forEach((g, i) => {
      const f = i / (NECK - 1);
      g.rotation.z = n.rear * (f < 0.55 ? 1 : -n.nod) + Math.sin(t * 1.1 + i * 0.7) * 0.03 + breath * (f < 0.5 ? 0.1 : -0.12);
      g.rotation.y = n.curl + look * n.look + Math.sin(t * 0.8 + i) * 0.03;
    });
    this.head.rotation.z = -n.rear * n.level - breath * 0.1;
    this.jaw.rotation.z = -0.08 - breath * 0.62;
    this.tail.forEach((g, i) => {
      g.rotation.y = n.coil + Math.sin(t * (1 + n.flap) - i * 0.55) * n.lash;
      g.rotation.z = n.tailLift * (i < 3 ? 1 : 0.35) + Math.sin(t * 1.4 - i * 0.6) * n.lash * 0.35;
    });
    for (const g of this.legs) g.rotation.z = n.tuck;
    this.root.scale.y = 0.92 * (1 + calm * 0.012);

    if (breath > 0.5 && dt) {
      this.root.updateMatrixWorld(true);
      this.head.localToWorld(spot.set(1.25, -0.05, 0));
      this.head.localToWorld(way.set(2.25, -0.18, 0)).sub(spot).normalize();
      this.sparks.points.parent.worldToLocal(spot);
      const strong = this.state === 'nest' ? 0.45 : 1;
      this.owed = (this.owed ?? 0) + dt * 150 * strong;
      for (; this.owed > 1; this.owed--) {
        const v = between(6, 10) * (0.45 + strong * 0.55);
        const j = 1.5;
        this.sparks.emit(spot.x, spot.y, spot.z, way.x * v + between(-j, j), way.y * v + between(-j, j), way.z * v + between(-j, j), ['#d9a04a', '#c8641c', '#b8420f', '#8f2408'][Math.floor(Math.random() * 4)], { life: between(0.4, 0.95), size: between(0.55, 1.05), grow: 2.6, drag: 1.3, fall: -1.2, flicker: 0.4 });
      }
    }
  }
}

/** `up` lifts the wings, `sweep` and `fold` draw them in; `rear` raises the neck, `nod` brings the head level again. */
const POSTURE = {
  nest: { up: 0.62, sweep: 0.75, fold: 2.25, droop: 0.3, flap: 0, rear: 0.24, nod: 0.55, level: 0.2, curl: -0.16, look: 0.12, coil: 0.3, lash: 0.05, tailLift: -0.03, tuck: 0.7 },
  fly: { up: 0.12, sweep: 0.02, fold: 0.1, droop: 0, flap: 1, rear: 0.02, nod: 0.8, level: 0, curl: 0, look: 0.02, coil: 0, lash: 0.13, tailLift: 0, tuck: -1.15 },
  perch: { up: 0.24, sweep: 0.05, fold: 0.62, droop: 0.12, flap: 0.05, rear: 0.17, nod: 0.1, level: 0.4, curl: 0, look: 0.24, coil: 0.16, lash: 0.12, tailLift: -0.05, tuck: 0.25 },
};

// ---- The Whomping Willow ----

const CROWN = 3.5;

/** Guards the passage to the Shrieking Shack, and does not care for cars. */
export class Willow {
  constructor({ glows, sparks, winter }) {
    this.sparks = sparks;
    this.winter = winter;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.root = new THREE.Group();
    const BARK = '#6d5647', DARK_BARK = '#4f3d36', KNOT = '#836a57';
    const rnd = seeded(12);
    const mesh = (batch, parent) => parent.add(new THREE.Mesh(batch.geometry(), this.material));

    const trunk = new Batch();
    trunk.add(new THREE.LatheGeometry([[1.5, -0.3], [1.12, 0.35], [0.92, 1.1], [0.88, 1.9], [0.98, 2.7], [1.1, 3.3], [0.8, 3.9]].map(([r, y]) => new THREE.Vector2(r, y)), 14), DARK_BARK);
    // Thick cords of bark, winding from the roots up to the crown
    for (let i = 0; i < 13; i++) {
      const a = i * 0.483, twist = 0.9 + rnd() * 0.5, foot = 1.9 + rnd() * 0.8;
      let from = [Math.sin(a) * foot, -0.3, Math.cos(a) * foot];
      for (let k = 1; k <= 7; k++) {
        const u = k / 7, b = a + u * twist, r = [1.25, 1, 0.94, 0.92, 0.98, 1.06, 0.85][k - 1];
        const to = [Math.sin(b) * r, u * 3.75, Math.cos(b) * r];
        stick(trunk, from, to, 0.3 - u * 0.08 + (k === 1 ? 0.05 : 0), 0.29 - u * 0.08, i % 3 ? BARK : KNOT, 7);
        trunk.ball(0.27 - u * 0.07, i % 3 ? BARK : KNOT, ...to, { sides: 7, rings: 5 });
        from = to;
      }
    }
    trunk.ball(1.12, BARK, 0, CROWN - 0.1, 0, { sy: 0.7, sides: 12, rings: 9 });
    // The way in, between the roots
    trunk.ball(0.46, '#120d10', 0.3, 0.3, 1.32, { sy: 1.05, sz: 0.4 });
    if (winter) trunk.ball(0.95, '#f6f8ff', 0, CROWN + 0.22, 0, { sy: 0.42, sides: 12, rings: 8 });
    mesh(trunk, this.root);

    // Every branch is a stout arm with a fist, and the fist is full of whips.
    this.branches = [];
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + 0.5, rise = 0.35 + (i % 4) * 0.33;
      const hold = new THREE.Group();
      hold.position.set(Math.sin(a) * 0.7, CROWN + 0.05 + (i % 3) * 0.12, Math.cos(a) * 0.6);
      hold.quaternion.setFromUnitVectors(UP, over.set(Math.sin(a), rise + 0.25, Math.cos(a) * 0.8).normalize());
      const swing = new THREE.Group();
      const upper = new Batch();
      const l = 1.5 + rnd() * 0.7;
      stick(upper, [0, -0.2, 0], [0.1, l * 0.55, 0.05], 0.34, 0.25, i % 2 ? BARK : DARK_BARK);
      stick(upper, [0.1, l * 0.55, 0.05], [0, l, 0], 0.25, 0.2, BARK);
      upper.ball(0.27, KNOT, 0, l, 0, { sides: 8, rings: 6 });
      mesh(upper, swing);
      const elbow = new THREE.Group();
      elbow.position.y = l;
      const lower = new Batch();
      const m = 1 + rnd() * 0.45;
      stick(lower, [0, 0, 0], [0, m, 0], 0.2, 0.15, BARK);
      lower.ball(0.32, KNOT, 0, m + 0.12, 0, { sy: 0.9, sides: 9, rings: 7 });
      for (let k = 0; k < 7; k++) {
        // Up out of the fist, over, and hanging down
        const b = k * 2.4, out = 0.3 + rnd() * 0.35, len = 1.2 + rnd() * 0.8;
        const at = (r, up) => [Math.sin(b) * out * r, m + 0.1 + len * up, Math.cos(b) * out * r];
        const whip = [at(0.2, 0), at(0.9, 0.42), at(2, 0.72), at(3.3, 0.7), at(4.3, 0.42)];
        for (let q = 0; q < 4; q++) stick(lower, whip[q], whip[q + 1], 0.06 - q * 0.013, 0.047 - q * 0.013, q < 2 ? DARK_BARK : winter ? '#8f8690' : '#5d7a3e', 5);
        const [mid, end] = [whip[2], whip[4]];
        if (winter) for (const q of [2, 3]) stick(lower, [whip[q][0], whip[q][1] + 0.035, whip[q][2]], [(whip[q][0] + whip[q - 1][0]) / 2, (whip[q][1] + whip[q - 1][1]) / 2 + 0.05, (whip[q][2] + whip[q - 1][2]) / 2], 0.045, 0.03, '#eef3ff', 5);
        else for (let q = 0; q < 4; q++) lower.ball(0.1, q % 2 ? '#7fa64a' : '#5f8a3c', mid[0] + (end[0] - mid[0]) * (q / 3), mid[1] + (end[1] - mid[1]) * (q / 3) - 0.05, mid[2] + (end[2] - mid[2]) * (q / 3), { sy: 1.7, sides: 5, rings: 4 });
      }
      mesh(lower, elbow);
      swing.add(elbow);
      hold.add(swing);
      this.root.add(hold);
      this.branches.push({ swing, elbow, bend: 0.35 + rnd() * 0.5, phase: rnd() * 6.28 });
    }

    // The flying Ford Anglia, where Ron parked it
    this.car = new THREE.Group();
    this.car.position.set(0.35, CROWN + 1.45, 1.15);
    mesh(anglia(winter), this.car);
    this.car.add(glows.cloud([-1, 1].map((s) => ({ x: 1.62, y: 0.5, z: s * 0.42, c: new THREE.Color('#ffe9ae'), size: 1.9, flicker: 0.35, drift: 0, phase: s }))));
    this.root.add(this.car);
    this.clock = 9;
    this.update(0);
  }

  update(dt) {
    this.clock += dt;
    const t = this.clock;
    const rage = during(t % 24, 13, 18.5, 0.7);
    for (const { swing, elbow, bend, phase } of this.branches) {
      swing.rotation.set(Math.sin(t * 0.8 + phase) * 0.05 + Math.sin(t * 5.1 + phase) * 0.5 * rage, 0, Math.sin(t * 0.63 + phase * 2) * 0.06 + Math.cos(t * 4.4 + phase * 3) * 0.42 * rage);
      elbow.rotation.set(bend + Math.sin(t * 0.9 + phase) * 0.07 + Math.sin(t * 6.3 + phase) * 0.6 * rage, 0, Math.sin(t * 5.7 + phase * 1.7) * 0.4 * rage);
    }
    this.car.rotation.set(0.16 + Math.sin(t * 9) * 0.1 * rage, -0.55 + Math.sin(t * 6.7) * 0.14 * rage, 0.27 + Math.sin(t * 11) * 0.12 * rage + Math.sin(t * 0.7) * 0.02);
    this.car.position.y = CROWN + 1.45 + Math.abs(Math.sin(t * 8)) * 0.18 * rage;
    if (!dt) return;
    this.owed = (this.owed ?? 0) + dt * (rage > 0.5 ? 26 : 2.2);
    for (; this.owed > 1; this.owed--) {
      const { x, y, z } = this.root.position;
      if (rage > 0.5) this.sparks.emit(x + between(-3, 3), y + between(3, 7), z + between(-1.5, 2.5), between(-2, 2), between(-0.5, 1.5), between(-0.5, 1.5), this.winter ? '#8fa0d0' : '#5f9a3c', { life: between(0.9, 1.7), size: 0.42, fall: 3, flicker: 0.1 });
      else this.sparks.emit(x + 1.6, y + CROWN + 1.9, z + 2, between(0, 0.3), 0.7, 0, '#2c3252', { life: 2, size: 0.8, grow: 2.6, flicker: 0 }); // the engine is still running, just
    }
  }
}

/** Forward is +x. Turquoise, with that back window leaning the wrong way. */
function anglia(winter) {
  const PAINT = '#5fc0c9', LIGHT = '#8bd8dc', CHROME = '#dfe6ee', GLASS = '#2d3a55';
  const b = new Batch();
  b.box(3.2, 0.46, 1.36, PAINT, 0, 0.18, 0).box(1.05, 0.14, 1.26, LIGHT, 1.02, 0.63, 0).box(0.72, 0.12, 1.24, LIGHT, -1.2, 0.63, 0);
  const side = new THREE.Shape([[0.55, 0], [0.12, 0.6], [-1, 0.62], [-0.78, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  b.add(new THREE.ExtrudeGeometry(side, { depth: 1.14, bevelEnabled: false }).translate(0, 0, -0.57), GLASS, 0, 0.62, 0);
  b.box(1.24, 0.08, 1.24, PAINT, -0.44, 1.22, 0);
  for (const s of [-1, 1]) {
    for (const [x, rz] of [[0.34, 0.62], [-0.32, 0], [-0.9, 0.36]]) b.box(0.07, 0.68, 0.05, PAINT, x, 0.6, s * 0.59, { rz });
    b.box(0.95, 0.16, 0.1, PAINT, -1.12, 0.66, s * 0.62, { rz: -0.1 }).cone(0.09, 0.2, '#ff4a3c', -1.62, 0.62, s * 0.6, { dir: [-1, 0, 0], glow: true, sides: 8 });
    b.box(2.9, 0.05, 0.03, CHROME, 0, 0.42, s * 0.695);
    for (const x of [1.02, -1.02]) b.cylinder(0.32, 0.2, '#1b1a20', x, 0.06, s * 0.6, { rx: Math.PI / 2, sides: 16 }).cylinder(0.17, 0.22, CHROME, x, 0.05, s * 0.6, { rx: Math.PI / 2, sides: 12 });
    b.ball(0.17, '#fff3cc', 1.6, 0.5, s * 0.46, { sx: 0.6 }).torus(0.17, 0.035, CHROME, 1.62, 0.5, s * 0.46, { ry: Math.PI / 2, sides: 14 });
  }
  b.box(0.06, 0.18, 0.6, CHROME, 1.61, 0.36, 0).box(0.12, 0.1, 1.44, CHROME, 1.66, 0.14, 0).box(0.12, 0.1, 1.44, CHROME, -1.66, 0.14, 0);
  if (winter) b.box(1.16, 0.09, 1.12, '#f6f8ff', -0.44, 1.29, 0).box(0.8, 0.06, 1.1, '#f6f8ff', 1, 0.77, 0);
  return b;
}
