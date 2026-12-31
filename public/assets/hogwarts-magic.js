/**
 * Wand sparks, Patronuses and fireworks. Every spark on the page comes out of one
 * pool of points, so a duel costs no more to draw than a single candle.
 */
import * as THREE from 'three';
import { Batch } from './hogwarts-kit.js';

const TAU = Math.PI * 2;
const between = (a, b) => a + Math.random() * (b - a);

// ---- Sparks ----

/** `glows` is the castle's set of lights, whose material the sparks share. */
export class Sparks {
  constructor(glows, count = 1600) {
    const nothing = new THREE.Color('#000');
    this.points = glows.cloud(Array.from({ length: count }, (_, i) => ({ x: 0, y: -60, z: 0, c: nothing, size: 0, flicker: 0, drift: 0, phase: i })));
    this.free = Array.from({ length: count }, (_, i) => i);
    this.live = [];
    this.color = new THREE.Color();
  }

  /** `fall` pulls down (or up, when negative), `drag` slows it, `grow` is its size at the end compared to the start. */
  emit(x, y, z, vx, vy, vz, color, { life = 1, size = 0.5, fall = 0, drag = 0, grow = 0.3, flicker = 0.3, delay = 0 } = {}) {
    const i = this.free.pop();
    if (i === undefined) return;
    const { tint, info } = this.points.geometry.attributes;
    this.color.set(color);
    tint.setXYZ(i, this.color.r, this.color.g, this.color.b);
    info.setZ(i, flicker);
    tint.needsUpdate = true;
    this.live.push({ i, x, y, z, vx, vy, vz, life, size, fall, drag, grow, age: -delay });
  }

  /** All out at once. */
  clear() {
    for (const p of this.live) p.age = p.life;
    this.update(0);
  }

  update(dt) {
    if (!this.live.length) return;
    const { position, info, level } = this.points.geometry.attributes;
    this.live = this.live.filter((p) => {
      p.age += dt;
      if (p.age < 0) return true;
      const t = p.age / p.life;
      if (t >= 1) {
        info.setX(p.i, 0);
        level.setX(p.i, 0);
        this.free.push(p.i);
        return false;
      }
      const keep = Math.exp(-p.drag * dt);
      p.vx *= keep; p.vz *= keep;
      p.vy = p.vy * keep - p.fall * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      position.setXYZ(p.i, p.x, p.y, p.z);
      info.setX(p.i, p.size * (1 + (p.grow - 1) * t));
      level.setX(p.i, Math.min(1, (1 - t) * 1.8));
      return true;
    });
    position.needsUpdate = info.needsUpdate = level.needsUpdate = true;
  }

  /** Sparks flying off in all directions. */
  burst(x, y, z, colors, { count = 26, speed = 3, ...o } = {}) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * TAU, up = Math.random() * 2 - 1, r = Math.sqrt(1 - up * up), v = speed * between(0.55, 1);
      this.emit(x, y, z, Math.sin(a) * r * v, up * v, Math.cos(a) * r * v, colors[k % colors.length], { life: between(0.5, 1), size: 0.55, drag: 1.6, fall: 1.4, ...o });
    }
  }

  /** One of Weasleys' Wizard Wheezes, seen from the lawn. */
  firework(x, y, z, colors) {
    for (let k = 0; k < 20; k++) this.emit(x + Math.sin(k) * 0.1, y - 13 + k * 0.65, z, 0, 0.6, 0, '#ffd9a0', { life: 0.55, size: 0.8, delay: k * 0.035 });
    const shape = Math.floor(Math.random() * 3);
    const spin = Math.random() * TAU;
    const n = 84;
    for (let k = 0; k < n; k++) {
      let a = (k / n) * TAU, v = 7, up = 0;
      if (shape === 0) { up = Math.random() * 2 - 1; a = Math.random() * TAU; } // a ball
      else if (shape === 1) v = k % 2 ? 7.5 : 4; // two rings
      else v = 4 + 4 * Math.abs(Math.cos(a * 2.5)); // a flower
      const flat = Math.sqrt(1 - up * up);
      const [vx, vy, vz] = shape === 0 ? [Math.sin(a) * flat * v, up * v, Math.cos(a) * flat * v] : [Math.cos(a + spin) * v, Math.sin(a + spin) * v, 0];
      this.emit(x, y, z, vx, vy, vz, colors[k % colors.length], { life: between(1.5, 2.3), size: 1.35, grow: 0.35, drag: 1.25, fall: 0.9, flicker: 0.55, delay: 0.72 });
    }
    this.emit(x, y, z, 0, 0, 0, colors[0], { life: 0.7, size: 12, grow: 0.5, flicker: 0, delay: 0.72 });
  }
}

// ---- Spells ----

/** Every spell is the same spray of sparks; the color says what the step is. */
export const STEP_COLORS = {
  read: '#ffa800', search: '#12a8ff', command: '#ff5a08', write: '#22e044', web: '#4454ff', message: '#ff2fa4',
  helper: '#9a34ff', skill: '#0fe0c0', tool: '#b4f01a', note: '#e8ecff',
};
/** Kept for trouble: a step that went wrong, or somebody who needs you. */
export const RED = '#ff1408';
/** For the fun of it, in any color but red. */
export const anyColor = () => { const all = Object.values(STEP_COLORS); return all[Math.floor(Math.random() * all.length)]; };

/** `tip` is the end of the wand, `side` which way it points: 1 is right. */
export function castSparks(sparks, tip, side, color) {
  for (let k = 0; k < 46; k++) {
    // A fan from straight ahead to straight up; the further apart they fly, the truer the color
    const a = between(-0.1, 1.75), v = between(2.2, 5.6);
    sparks.emit(tip.x + side * 0.1, tip.y + 0.1, tip.z, side * Math.cos(a) * v, Math.sin(a) * v, between(0, 2.2), color,
      { life: between(0.8, 1.5), size: between(0.45, 0.85), fall: 3.4, drag: 1.1, grow: 0.5, flicker: 0.5, delay: (k % 3) * 0.12 });
  }
}

// ---- Patronuses ----

/** Forward is +x. Legs swing from the hip in the order of a gallop. */
function beast({ long = 1, girth = 0.3, legs = 0.9, thick = 0.07, neck = 0.5, reach = 0.35, head = 0.17, snout = 0.24, ears = 'point', tail = 'short', antlers, mane, bushy }) {
  const body = new Batch();
  const c = '#ffffff';
  body.ball(girth * 1.08, c, long * 0.34, legs + girth * 0.55, 0, { sx: 1.25, sy: 1.12, sides: 14, rings: 10 });
  body.ball(girth, c, 0, legs + girth * 0.5, 0, { sx: (long * 0.62) / girth, sides: 14, rings: 10 });
  body.ball(girth * 1.02, c, -long * 0.38, legs + girth * 0.56, 0, { sx: 1.2, sides: 14, rings: 10 });
  const [nx, ny] = [long * 0.52, legs + girth * 0.85];
  const [hx, hy] = [nx + reach, ny + neck];
  for (let i = 0; i <= 5; i++) body.ball(girth * (0.72 - i * 0.075), c, nx + (reach * i) / 5, ny + (neck * i) / 5, 0, { sy: 1.15, sides: 10, rings: 8 });
  body.ball(head, c, hx + head * 0.4, hy + head * 0.4, 0, { sx: 1.25, sides: 12, rings: 9 });
  const nose = [hx + head * 0.9 + snout, hy + head * 0.12 - snout * 0.2, 0];
  limb(body, [hx + head * 0.7, hy + head * 0.32, 0], nose, head * 0.74, head * 0.46);
  body.ball(head * 0.48, c, ...nose, { sides: 9, rings: 7 });
  for (const s of [-1, 1]) {
    if (ears === 'long') body.ball(head * 0.34, c, hx - head * 0.25, hy + head * 2.1, s * head * 0.42, { sy: 3.6, sz: 0.6, rz: 0.35, sides: 8, rings: 8 });
    else if (ears === 'round') body.ball(head * 0.34, c, hx, hy + head * 1.15, s * head * 0.72, { sx: 0.6, sides: 8, rings: 6 });
    else body.cone(head * 0.34, head * (ears === 'tuft' ? 1.7 : 1.15), c, hx - head * 0.1, hy + head * 1.5, s * head * 0.58, { dir: [-0.25, 1, s * 0.4], sides: 6 });
    if (antlers) {
      let [x, y, z] = [hx, hy + head * 1.2, s * head * 0.5];
      for (let k = 0; k < 4; k++) {
        const to = [x - 0.13 + k * 0.06, y + 0.27, z + s * (0.19 - k * 0.05)];
        limb(body, [x, y, z], to, 0.036 - k * 0.005);
        limb(body, to, [to[0] + 0.2, to[1] + 0.17, to[2] + s * 0.03], 0.02);
        [x, y, z] = to;
      }
    }
  }
  if (mane) for (let i = 0; i < 8; i++) body.ball(girth * 0.4, c, nx - 0.1 + (reach * i) / 8, ny + 0.12 + (neck * i) / 7, 0, { sy: 1.5, sz: 0.45, rz: 0.5, sides: 7, rings: 6 });
  if (bushy) for (let i = 0; i < 9; i++) body.ball(girth * 0.42, c, nx - 0.08, ny + 0.1 + Math.sin(i) * girth * 0.5, Math.cos(i * 1.9) * girth * 0.5, { sides: 7, rings: 6 });
  const back = -long * 0.56, high = legs + girth * 0.75;
  if (tail === 'short') body.cone(0.08, 0.26, c, back - 0.05, high + 0.08, 0, { dir: [-0.8, 0.7, 0], sides: 7 });
  if (tail === 'puff') body.ball(0.14, c, back, high, 0);
  if (tail === 'long') for (let i = 0; i < 8; i++) body.ball(0.075 - i * 0.004, c, back - i * 0.1, high + Math.sin(i * 0.55) * 0.14, 0, { sides: 7, rings: 6 });
  if (tail === 'flow') for (let i = 0; i < 8; i++) body.ball(0.12 - i * 0.008, c, back - i * 0.1, high + 0.05 - i * i * 0.012, 0, { sides: 8, rings: 6 });
  if (tail === 'thick') for (let i = 0; i < 7; i++) body.ball(girth * (0.62 - i * 0.07), c, back - i * 0.13, high - 0.04 - i * 0.02, 0, { sides: 8, rings: 6 });

  const parts = [];
  for (const [x, phase] of [[long * 0.36, 0], [-long * 0.42, 2.5]]) for (const s of [-1, 1]) {
    const leg = new Batch();
    const bend = x < 0 ? 0.13 : 0.05;
    limb(leg, [0, 0, 0], [-bend, -legs * 0.52, 0], thick * 1.5, thick);
    limb(leg, [-bend, -legs * 0.52, 0], [0, -legs, 0], thick, thick * 0.7);
    leg.ball(thick, c, 0.03, -legs, 0, { sx: 1.4, sy: 0.7, sides: 7, rings: 5 });
    parts.push({ batch: leg, at: [x, legs + 0.05, s * girth * 0.55], move: (g, t) => { g.rotation.z = Math.sin(t * 9 + phase + s * 0.35) * 0.85; } });
  }
  return { body, parts, hop: (t) => ({ y: Math.max(0, Math.sin(t * 9 + 1)) * 0.22, pitch: Math.sin(t * 9 - 0.6) * 0.14 }) };
}

function limb(b, p, q, r, r2 = r * 0.7) {
  const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
  b.add(new THREE.CylinderGeometry(r2, r, Math.hypot(dx, dy, dz), 7), '#ffffff', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, { dir: [dx, dy, dz] });
}

function bird({ neck = 0.2, span = 1.2, tail = 0.35, size = 0.3 }) {
  const c = '#ffffff';
  const body = new Batch().ball(size, c, 0, 0.9, 0, { sx: 1.75, sides: 14, rings: 10 });
  const n = Math.round(3 + neck * 6);
  for (let i = 0; i <= n; i++) body.ball(size * (0.6 - (i / n) * 0.28), c, size * 1.3 + (neck * i) / n + 0.05, 0.95 + Math.sin((i / n) * 1.4) * neck * 0.55, 0, { sides: 9, rings: 7 });
  const [hx, hy] = [size * 1.3 + neck + 0.14, 0.95 + neck * 0.55];
  body.ball(size * 0.44, c, hx, hy, 0, { sx: 1.2, sides: 10, rings: 8 }).cone(size * 0.17, size * 0.8, c, hx + size * 0.75, hy - 0.03, 0, { dir: [1, -0.15, 0], sides: 7 });
  for (const s of [-1, 0, 1]) body.ball(0.1, c, -size * 1.6 - tail * 0.5, 0.92, s * 0.1, { sx: 2 + tail * 5, sy: 0.25, ry: s * 0.25, sides: 8, rings: 6 });
  const wing = (s) => {
    const w = new Batch();
    for (let i = 0; i < 7; i++) w.ball(0.12, c, 0.1 - i * 0.075, 0, s * span * (0.32 + i * 0.028), { sx: 1.7, sy: 0.22, sz: span * (4.4 - i * 0.36), ry: s * -i * 0.1, sides: 8, rings: 8 });
    return w;
  };
  return {
    body,
    parts: [-1, 1].map((s) => ({ batch: wing(s), at: [0.05, 1.02, s * size * 0.5], move: (g, t) => { g.rotation.x = -s * (0.2 + Math.sin(t * 7) * 0.7); } })),
    hop: (t) => ({ y: 0.2 - Math.sin(t * 7) * 0.12, pitch: 0.04 }),
  };
}

function toad() {
  const c = '#ffffff';
  const body = new Batch().ball(0.42, c, 0, 0.42, 0, { sx: 1.25, sy: 0.8, sides: 16, rings: 10 }).ball(0.3, c, 0.36, 0.56, 0, { sx: 1.1, sy: 0.75, sides: 14, rings: 10 });
  for (const s of [-1, 1]) body.ball(0.11, c, 0.42, 0.8, s * 0.17).ball(0.2, c, -0.32, 0.26, s * 0.4, { sx: 1.7, sy: 0.8 }).ball(0.09, c, 0.3, 0.12, s * 0.36, { sx: 1.6, sy: 0.6 });
  for (let i = 0; i < 9; i++) body.ball(0.05, c, -0.4 + i * 0.09, 0.76 + Math.sin(i * 0.4) * 0.03, Math.sin(i * 2.4) * 0.22, { sides: 6, rings: 5 });
  return { body, parts: [], hop: (t) => ({ y: Math.abs(Math.sin(t * 4)) * 1.1, pitch: Math.cos(t * 4) * Math.sign(Math.sin(t * 4)) * 0.4 }) };
}

const FORMS = {
  stag: () => beast({ long: 1.25, legs: 1.05, neck: 0.62, antlers: true }),
  doe: () => beast({ long: 1.15, girth: 0.26, legs: 1, neck: 0.6, ears: 'point' }),
  horse: () => beast({ long: 1.4, girth: 0.36, legs: 1.05, thick: 0.085, neck: 0.65, reach: 0.45, head: 0.19, snout: 0.34, tail: 'flow', mane: true }),
  wolf: () => beast({ long: 1.2, girth: 0.3, legs: 0.72, neck: 0.22, reach: 0.4, head: 0.21, snout: 0.27, tail: 'flow', bushy: true }),
  dog: () => beast({ long: 1.3, girth: 0.34, legs: 0.8, neck: 0.3, reach: 0.4, head: 0.23, snout: 0.27, tail: 'flow', bushy: true }),
  terrier: () => beast({ long: 0.8, girth: 0.23, legs: 0.46, thick: 0.06, neck: 0.24, reach: 0.22, head: 0.18, snout: 0.18, tail: 'short' }),
  cat: () => beast({ long: 0.85, girth: 0.19, legs: 0.45, thick: 0.05, neck: 0.18, reach: 0.22, head: 0.17, snout: 0.08, tail: 'long' }),
  lynx: () => beast({ long: 1.15, girth: 0.28, legs: 0.68, neck: 0.24, reach: 0.28, head: 0.22, snout: 0.11, ears: 'tuft', tail: 'short', bushy: true }),
  otter: () => beast({ long: 1.2, girth: 0.21, legs: 0.24, thick: 0.065, neck: 0.12, reach: 0.26, head: 0.17, snout: 0.1, ears: 'round', tail: 'thick' }),
  weasel: () => beast({ long: 1.05, girth: 0.14, legs: 0.24, thick: 0.045, neck: 0.2, reach: 0.24, head: 0.12, snout: 0.1, ears: 'round', tail: 'long' }),
  hare: () => beast({ long: 0.75, girth: 0.24, legs: 0.42, neck: 0.16, reach: 0.18, head: 0.17, snout: 0.09, ears: 'long', tail: 'puff' }),
  swan: () => bird({ neck: 0.75, span: 1.5, size: 0.34 }),
  magpie: () => bird({ neck: 0.12, span: 1, tail: 0.8, size: 0.24 }),
  eagle: () => bird({ neck: 0.2, span: 1.7, tail: 0.45, size: 0.3 }),
  toad,
};

/**
 * As in the books or as J.K. Rowling told readers, except the last five: she
 * never gave Sirius, Molly, Neville, Flitwick and Draco one, so these are guesses.
 */
export const PATRONUS_OF = {
  harry: 'stag', hermione: 'otter', ron: 'terrier', ginny: 'horse', luna: 'hare', cho: 'swan', snape: 'doe', mcgonagall: 'cat',
  kingsley: 'lynx', arthur: 'weasel', tonks: 'wolf', lupin: 'wolf', fred: 'magpie', george: 'magpie',
  sirius: 'dog', molly: 'weasel', neville: 'toad', flitwick: 'eagle', draco: 'weasel',
};

/** Silver at the edges and hollow in the middle. */
const SILVER = () => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { strength: { value: 0 } },
  vertexShader: `
    varying vec3 vN; varying vec3 vV;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal);
      vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform float strength; varying vec3 vN; varying vec3 vV;
    void main() {
      float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.7);
      gl_FragColor = vec4(mix(vec3(0.3, 0.5, 0.82), vec3(1.0), rim) * (0.38 + rim * 1.15) * strength, 1.0);
      #include <colorspace_fragment>
    }`,
});

const spot = new THREE.Vector3();
const way = new THREE.Vector3();

/** Bursts from the wand, gallops across the front of the castle and is gone. */
export class Patronus {
  constructor(who, from) {
    this.form = PATRONUS_OF[who] ?? 'stag';
    const { body, parts, hop } = FORMS[this.form]();
    this.hop = hop;
    this.material = SILVER();
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.root.scale.setScalar(['cat', 'terrier', 'weasel', 'hare', 'otter', 'magpie', 'toad'].includes(this.form) ? 3.1 : 2.4);
    // First only its depth, so that no limb shines through another
    this.veil = SILVER();
    Object.assign(this.veil, { colorWrite: false, depthWrite: true });
    const layers = (batch) => {
      const geometry = batch.geometry();
      return [this.veil, this.material].map((material, i) => Object.assign(new THREE.Mesh(geometry, material), { renderOrder: 10 + i }));
    };
    this.root.add(...layers(body));
    this.parts = parts.map(({ batch, at, move }) => {
      const pivot = new THREE.Group();
      pivot.position.set(...at);
      pivot.add(...layers(batch));
      this.root.add(pivot);
      return { pivot, move };
    });
    // Towards the side with more castle to cross, and always within view
    const s = from.x < 0 ? 1 : -1;
    const y = Math.min(27, Math.max(-3, from.y));
    this.path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(from.x + s * 3.5, from.y + 0.6, 4.5), new THREE.Vector3(from.x + s * 13, y + 2.5, 8.5),
      new THREE.Vector3(from.x + s * 25, y + (y < 14 ? 7 : 0), 7), new THREE.Vector3(from.x + s * 36, y + (y < 14 ? 14 : 3), 0),
    ], false, 'centripetal');
    this.seconds = this.path.getLength() / 6;
    this.t = 0;
    this.clock = 0;
  }

  /** False once it has faded away. */
  update(dt, sparks) {
    this.t += dt / this.seconds;
    this.clock += dt;
    if (this.t >= 1) return false;
    const { y, pitch } = this.hop(this.clock);
    this.path.getPointAt(this.t, spot);
    this.path.getTangentAt(this.t, way);
    this.root.position.copy(spot);
    this.root.position.y += y - 1;
    this.root.rotation.set(0, Math.atan2(-way.z, way.x), Math.atan2(way.y, Math.hypot(way.x, way.z)) * 0.7 + pitch);
    this.material.uniforms.strength.value = Math.min(1, this.clock * 2) * Math.min(1, (1 - this.t) * 5);
    for (const { pivot, move } of this.parts) move(pivot, this.clock);
    this.owed = (this.owed ?? 0) + dt * 55;
    for (; this.owed > 1; this.owed--) sparks.emit(spot.x - way.x * between(0, 2.6), spot.y + between(-0.9, 1.4), spot.z + between(-0.6, 0.6), -way.x * 0.5, between(-0.3, 0.4), 0, Math.random() < 0.6 ? '#9fc8ff' : '#e6f2ff', { life: between(0.9, 2), size: between(0.35, 0.9), flicker: 0.6 });
    return true;
  }

  dispose() {
    this.root.traverse((o) => o.geometry?.dispose());
    this.root.removeFromParent();
    this.material.dispose();
    this.veil.dispose();
  }
}
