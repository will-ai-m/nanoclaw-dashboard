/**
 * Hogwarts, cut open like a doll's house: dungeons below ground, the great
 * halls in the middle, towers on top, and the grounds around it. +z is towards
 * the viewer, who looks into every room at once. Light is worked out once per
 * corner and stored in the shapes, so any number of candles costs nothing
 * while the page runs.
 */
import * as THREE from 'three';
import { Batch, canvasTexture, seeded, spotTexture } from './hogwarts-kit.js';
import { Figure, HOUSES } from './hogwarts-figures.js';
import { Horntail, Willow } from './hogwarts-beasts.js';
import { Gallery } from './hogwarts-gallery.js';
import { Sparks } from './hogwarts-magic.js';

export const FIGURE_SCALE = 1.18;
const DEPTH = 6;
const WINTER = [11, 0, 1].includes(new Date().getMonth());

/**
 * Every room, the floor it is on and what being in it means. Box rooms span
 * x0..x1; round ones have a centre and a radius. `y` is the floor.
 *
 * Floors follow the books, as mapped by the Harry Potter Lexicon: kitchens
 * right under the Great Hall, dungeons below them, the Hospital Wing on the
 * first floor, Charms and trophies on the third, the Library on the fourth.
 * Nothing here is on the second or sixth, so those are only a band of wall.
 * One exception: the Prefects' Bathroom belongs on the fifth floor, but the gap was here.
 * West is on the left: that is the side of Ravenclaw's tower and the Owlery.
 */
export const ROOMS = {
  kitchens: { name: 'Kitchens', floor: 'Basement', meaning: 'Dobby lives here', x0: -23, x1: -11.5, y: -4.8, h: 4.8 },
  hufflepuff: { name: 'Hufflepuff Basement', floor: 'Basement', meaning: 'asleep', x0: -11.5, x1: -0.5, y: -4.8, h: 4.8 },
  potions: { name: 'Potions', floor: 'Dungeons', meaning: 'running commands', x0: -0.5, x1: 9.5, y: -7, h: 4.8 },
  slytherin: { name: 'Slytherin Dungeon', floor: 'Dungeons', meaning: 'asleep', x0: 9.5, x1: 20.5, y: -7, h: 4.8 },
  greathall: { name: 'Great Hall', floor: 'Ground floor', meaning: 'awake, nothing to do', x0: -23, x1: -3, y: 0, h: 7 },
  entrance: { name: 'Entrance Hall', floor: 'Ground floor', meaning: 'starting a job · house points', x0: -3, x1: 20.5, y: 0, h: 7 },
  hospital: { name: 'Hospital Wing', floor: 'First floor', meaning: 'failed, cut off or stuck', x0: -15, x1: -4.5, y: 7, h: 4.8 },
  bathroom: { name: 'Prefects’ Bathroom', floor: 'Fifth floor in the books', meaning: 'Myrtle lives here', x0: -23, x1: -15, y: 7, h: 6 },
  transfiguration: { name: 'Transfiguration', floor: 'First floor', meaning: 'changing files', x0: 4.5, x1: 12.5, y: 7, h: 4.6 },
  dada: { name: 'Defence Against the Dark Arts', floor: 'First floor', meaning: 'a step just failed', x0: 12.5, x1: 20.5, y: 7, h: 4.6 },
  stairs: { name: 'Grand Staircase', floor: 'All floors', meaning: 'portraits: nobody’s agent today', x0: -4.5, x1: 4.5, y: 7, h: 12.8 },
  charms: { name: 'Charms', floor: 'Third floor', meaning: 'using skills and tools', x0: 4.5, x1: 12.5, y: 11.6, h: 4.6 },
  trophies: { name: 'Trophy Room', floor: 'Third floor', meaning: 'just finished a job', x0: 12.5, x1: 20.5, y: 11.6, h: 4.6 },
  library: { name: 'Library', floor: 'Fourth floor', meaning: 'reading and searching', x0: -23, x1: -4.5, y: 13, h: 4.9 },
  requirement: { name: 'Room of Requirement', floor: 'Seventh floor', meaning: 'waiting for helpers', x0: -12.4, x1: -4.5, y: 19.4, h: 4.6 },
  divination: { name: 'Divination', floor: 'North Tower', meaning: 'thinking it over', cx: 7.65, r: 3.15, y: 19.6, h: 4.5, roof: 4.6 },
  gryffindor: { name: 'Gryffindor Tower', floor: 'Seventh floor and up', meaning: 'asleep', cx: 16, r: 5.2, y: 19.2, h: 9.6, roof: 4.6 },
  ravenclaw: { name: 'Ravenclaw Tower', floor: 'Fifth floor and up', meaning: 'asleep', cx: -17.9, r: 4.7, y: 19, h: 4.7, roof: 5.4 },
  headmaster: { name: 'Headmaster’s Office', floor: 'Seventh floor and up', meaning: 'stopped mid-job to ask you', cx: 0, r: 4.3, y: 21, h: 5.2, roof: 5.6 },
  owlery: { name: 'Owlery', floor: 'West Tower', meaning: 'sending messages', cx: -26.3, r: 2.95, y: 16.5, h: 4, roof: 4.4 },
  astronomy: { name: 'Astronomy Tower', floor: 'Highest tower', meaning: 'looking at the web', cx: -8.45, r: 2.95, y: 30.8, h: 3.4 },
  greenhouses: { name: 'Greenhouses', floor: 'Grounds', meaning: 'next job within the hour', x0: 23.6, x1: 32.2, y: 0, h: 4.7 },
  hut: { name: 'Hagrid’s Hut', floor: 'Edge of the forest', meaning: 'Hagrid lives here', cx: 36, r: 2.9, y: -2.6, h: 3.9, view: [34.2, -1.1, -1.5, 13.5, 8] },
};
for (const r of Object.values(ROOMS)) {
  if (r.r) Object.assign(r, { x0: r.cx - r.r, x1: r.cx + r.r, cz: 0.6 - r.r });
  else r.cx = (r.x0 + r.x1) / 2;
}

/** Places on the grounds: where the name goes, and what to look at when it is clicked: x, y, z, width, height, and how far to stand to the side. */
export const LANDMARKS = {
  quidditch: { name: 'Quidditch Pitch', at: [-42.6, 10.4, -30], view: [-42.6, 3.2, -22, 25, 15] },
  hogsmeade: { name: 'Hogsmeade', at: [-57, 13.4, -62], view: [-57.8, 4.3, -58, 37, 22, -8] },
  forest: { name: 'Forbidden Forest', at: [55, 14.5, -26], view: [57, 4.5, -18, 48, 22] },
  willow: { name: 'Whomping Willow', at: [-33, -7.3, 2.5], view: [-33, -2.4, -1.5, 22, 12.5] },
  horntail: { name: 'Hungarian Horntail', at: [34.5, 11, -15], view: [34.5, 8, -15, 20, 11.5] },
};

/** A hill from its middle outwards: how far out, and how far down. */
const SLOPE = [[0.001, 0], [0.4, -0.01], [0.68, -0.03], [0.82, -0.12], [0.93, -0.38], [1.06, -1]];
function slopeAt(r) {
  const i = SLOPE.findIndex(([out]) => out >= r);
  if (i < 1) return i ? -1 : 0;
  const [[r0, d0], [r1, d1]] = [SLOPE[i - 1], SLOPE[i]];
  return d0 + ((d1 - d0) * (r - r0)) / (r1 - r0);
}

/** Where the Horntail sits on her eggs, and where she clings to the Astronomy Tower. */
const CRAG = { x: 34.5, z: -15, top: 6.2 };
const NEST = { at: [CRAG.x, CRAG.top + 1.05, CRAG.z], forward: [-0.86, 0, 0.5], up: [0, 1, 0] };
const PERCH = { at: [-8.45, 26.4, 1.75], forward: [0.12, 1, 0], up: [0, 0, 1] };

/** Where the Whomping Willow stands. */
const WILLOW = [-33, -6.55, -1.5];

/** Level of the lake. */
const LAKE = -8.6;

/** The railway, in the order the train runs: Hogsmeade, down past the Quidditch pitch, over the lake in front of the castle, and back through the forest. */
const LINE_AT_STATION = -1.5;
const LINE = [
  [-40, LINE_AT_STATION, -43.6], [-57, LINE_AT_STATION, -43.6], [-73, -1.7, -42.6], [-84, -2.6, -34], [-88, -4, -20], [-81, -5.6, -5], [-64, -7.1, 4], [-44, -7.9, 6],
  [-20, -7.95, 4.8], [0, -7.95, 4.8], [18, -7.8, 5.4], [34, -6.5, 7.6], [48, -4.5, 6.4], [59, -2.5, -2], [64.5, -1.5, -14], [63, -1.5, -28], [54, -1.5, -39], [40, -1.5, -43.4], [20, -1.5, -43.8], [-10, -1.5, -43.8],
];
/** Units per second: about three quarters of a minute for a lap. */
const TRAIN_SPEED = 8;

/** House colors that shine. */
const JEWEL = { gryffindor: '#ff4d55', hufflepuff: '#ffc93c', ravenclaw: '#4f8dff', slytherin: '#3fe08a' };
const GOLD = '#d9a93f';
const WOOD = '#7a4f2e';
const DARK_WOOD = '#54341f';
const SLATE_ROOF = '#3f5078';

// ---- Textures: pale, so the color of the shape tints them ----

const TEXTURES = {
  stone: [3, () => canvasTexture(256, 256, (g) => {
    const rnd = seeded(11);
    g.fillStyle = '#a7a3a0';
    g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      for (let x = row % 2 ? -26 : 0; x < 256; x += 52) {
        const v = 214 + rnd() * 41;
        g.fillStyle = `rgb(${v},${v - 3},${v - 6})`;
        g.fillRect(x + 1.5, row * 32 + 1.5, 49, 29);
      }
    }
  })],
  planks: [2.4, () => canvasTexture(256, 256, (g) => {
    const rnd = seeded(4);
    for (let row = 0; row < 6; row++) {
      const v = 205 + rnd() * 50;
      g.fillStyle = `rgb(${v},${v - 5},${v - 10})`;
      g.fillRect(0, row * 42.7, 256, 42.7);
      g.fillStyle = 'rgba(70,45,30,0.5)';
      g.fillRect(0, row * 42.7, 256, 2.5);
      g.fillRect(rnd() * 250, row * 42.7, 2.5, 42.7);
    }
  })],
  slate: [1.7, () => canvasTexture(128, 128, (g) => {
    const rnd = seeded(8);
    for (let row = 0; row < 4; row++) for (let i = -1; i < 4; i++) {
      const v = 185 + rnd() * 70;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(i * 32 + (row % 2) * 16, row * 32, 32, 32);
      g.fillStyle = 'rgba(10,12,30,0.45)';
      g.fillRect(i * 32 + (row % 2) * 16, row * 32, 2, 32);
      g.fillRect(i * 32 + (row % 2) * 16, row * 32 + 29, 32, 3);
    }
  })],
  thatch: [2, () => canvasTexture(128, 128, (g) => {
    const rnd = seeded(21);
    g.fillStyle = '#d8d2c4';
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 420; i++) {
      const v = 150 + rnd() * 105;
      g.fillStyle = `rgb(${v},${v - 6},${v - 18})`;
      g.fillRect(rnd() * 128, rnd() * 128 - 10, 1.6, 14 + rnd() * 18);
    }
  })],
  turf: [5, () => canvasTexture(64, 128, (g) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#cfd8c8'; g.fillRect(0, 64, 64, 64);
  })],
};
const textures = {};
function textureFor(key) {
  if (!textures[key]) {
    const [, make] = TEXTURES[key];
    textures[key] = make();
    textures[key].wrapS = textures[key].wrapT = THREE.RepeatWrapping;
  }
  return textures[key];
}

// ---- Light ----

/** Colors every corner by the lamps around it. `sun` is a direction with a color, for the outside. */
function bake(batch, key, { ambient, lamps = [], sun }) {
  const layer = batch.layers.get(key);
  const { position, normal, color, glow } = layer;
  const amb = new THREE.Color(ambient[0]);
  const ground = new THREE.Color(ambient[1]);
  const lights = lamps.map((l) => ({ ...l, c: new THREE.Color(l.color) }));
  const sunColor = sun && new THREE.Color(sun.color);
  for (let i = 0; i < position.length; i += 3) {
    if (glow[i / 3]) continue;
    const up = normal[i + 1] * 0.5 + 0.5;
    let r = ground.r + (amb.r - ground.r) * up;
    let g = ground.g + (amb.g - ground.g) * up;
    let b = ground.b + (amb.b - ground.b) * up;
    for (const l of lights) {
      const dx = l.x - position[i], dy = l.y - position[i + 1], dz = l.z - position[i + 2];
      const d = Math.hypot(dx, dy, dz) || 0.01;
      const facing = Math.max(0, ((normal[i] * dx + normal[i + 1] * dy + normal[i + 2] * dz) / d) * 0.75 + 0.25);
      const k = (l.power * facing) / (1 + (d / l.r) ** 2);
      r += l.c.r * k; g += l.c.g * k; b += l.c.b * k;
    }
    if (sun) {
      const k = Math.max(0, normal[i] * sun.x + normal[i + 1] * sun.y + normal[i + 2] * sun.z) * sun.power;
      r += sunColor.r * k; g += sunColor.g * k; b += sunColor.b * k;
    }
    color[i] *= r; color[i + 1] *= g; color[i + 2] *= b;
  }
  const geometry = batch.geometry(key);
  if (key) {
    // Lay the texture flat on whichever way a face points.
    const [tile] = TEXTURES[key];
    const uv = new Float32Array((position.length / 3) * 2);
    for (let i = 0, j = 0; i < position.length; i += 3) {
      const ax = Math.abs(normal[i]), ay = Math.abs(normal[i + 1]), az = Math.abs(normal[i + 2]);
      const side = ax > az && ax > ay;
      const flat = ay > ax && ay > az;
      uv[j++] = (side ? position[i + 2] : position[i]) / tile;
      uv[j++] = (flat ? position[i + 2] : position[i + 1]) / tile;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, map: key ? textureFor(key) : null }));
}

const GLOW_MATERIAL = () => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: { time: { value: 0 }, scale: { value: 1000 } },
  vertexShader: `
    uniform float time, scale;
    attribute vec3 tint; attribute vec4 info; attribute float level;
    varying vec3 vTint;
    void main() {
      vec3 p = position;
      p.y += sin(time * 0.9 + info.y) * info.w;
      float f = 1.0 - info.z * (0.5 + 0.5 * sin(time * 9.0 + position.x * 7.0) * sin(time * 5.3 + position.y * 5.0 + info.y));
      vTint = tint * level * f;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = info.x * scale / -mv.z;
    }`,
  fragmentShader: `
    varying vec3 vTint;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      float a = pow(max(0.0, 1.0 - d), 2.2);
      gl_FragColor = vec4(vTint + vec3(0.6) * pow(max(0.0, 1.0 - d * 2.6), 2.0) * vTint, a);
      #include <colorspace_fragment>
    }`,
});

/** All flames, jewels and stars: one set of points with a flicker. */
class Glows {
  constructor() {
    this.items = [];
    this.material = GLOW_MATERIAL();
  }

  add(room, x, y, z, color, size, { flicker = 0.25, drift = 0, phase = this.items.length * 1.7 } = {}) {
    this.items.push({ room, x, y, z, c: new THREE.Color(color), size, flicker, drift, phase });
  }

  build() { return (this.points = this.cloud(this.items)); }

  /** Lights for something that moves: add the result to it. */
  cloud(items) {
    const g = new THREE.BufferGeometry();
    const set = (name, n, pick) => g.setAttribute(name, new THREE.Float32BufferAttribute(items.flatMap(pick), n));
    set('position', 3, (p) => [p.x, p.y, p.z]);
    set('tint', 3, (p) => [p.c.r, p.c.g, p.c.b]);
    set('info', 4, (p) => [p.size, p.phase, p.flicker, p.drift]);
    set('level', 1, () => [1]);
    const points = new THREE.Points(g, this.material);
    points.frustumCulled = false;
    return points;
  }

  setLevel(room, level) {
    const attr = this.points.geometry.attributes.level;
    this.items.forEach((p, i) => { if (p.room === room) attr.array[i] = level; });
    attr.needsUpdate = true;
  }
}

// ---- Rooms ----

/** One room under construction; coordinates start at the middle of its front edge, on the floor. */
class Space {
  constructor(castle, id) {
    this.castle = castle;
    this.id = id;
    this.room = ROOMS[id];
    this.batch = new Batch();
    this.lamps = [];
    this.materials = [];
    this.group = new THREE.Group();
    this.w = this.room.x1 - this.room.x0;
    this.h = this.room.h;
  }

  box(w, h, d, color, x, y, z, o) { this.batch.box(w, h, d, color, this.room.cx + x, this.room.y + y, z, o); return this; }
  cylinder(r, h, color, x, y, z, o) { this.batch.cylinder(r, h, color, this.room.cx + x, this.room.y + y, z, o); return this; }
  ball(r, color, x, y, z, o) { this.batch.ball(r, color, this.room.cx + x, this.room.y + y, z, o); return this; }
  cone(r, h, color, x, y, z, o) { this.batch.cone(r, h, color, this.room.cx + x, this.room.y + y, z, o); return this; }
  torus(r, t, color, x, y, z, o) { this.batch.torus(r, t, color, this.room.cx + x, this.room.y + y, z, o); return this; }
  add(geometry, color, x, y, z, o) { this.batch.add(geometry, color, this.room.cx + x, this.room.y + y, z, o); return this; }

  lamp(x, y, z, color, power, r) { this.lamps.push({ x: this.room.cx + x, y: this.room.y + y, z, color, power, r }); return this; }
  glow(x, y, z, color, size, o) { this.castle.glows.add(this.id, this.room.cx + x, this.room.y + y, z, color, size, o); return this; }

  /** A flat picture: a banner, a blackboard, a painting. */
  picture(texture, w, h, x, y, z, { ry = 0, transparent = false } = {}) {
    const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, transparent });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(this.room.cx + x, this.room.y + y, z);
    mesh.rotation.y = ry;
    this.group.add(mesh);
    this.materials.push(material);
    return mesh;
  }

  shell({ wall, floor, floorTex = 'planks', ceiling = DARK_WOOD, beams = true }) {
    const { w, h, room } = this;
    if (room.r) {
      const { r, cz } = room;
      this.cylinder(r, 0.3, floor, 0, -0.3, cz, { sides: 40, tex: floorTex });
      this.add(new THREE.CylinderGeometry(r - 0.1, r - 0.1, h, 32, 5, true, Math.PI * 0.47, Math.PI * 1.06), wall, 0, h / 2, cz, { tex: 'stone', flip: true });
      return this;
    }
    this.box(w, 0.3, DEPTH, floor, 0, -0.3, -DEPTH / 2, { tex: floorTex });
    // Up to the floor above, which is 0.3 thick
    this.box(w, h - 0.32, 0.2, wall, 0, 0, -DEPTH - 0.1, { tex: 'stone' });
    for (const s of [-1, 1]) this.box(0.18, h - 0.32, DEPTH, wall, s * (w / 2 - 0.09), 0, -DEPTH / 2, { tex: 'stone' });
    this.box(w, 0.06, DEPTH, ceiling, 0, h - 0.36, -DEPTH / 2, { tex: 'planks' });
    if (beams) for (let x = -w / 2 + 1.3; x < w / 2 - 0.4; x += 2.2) this.box(0.24, 0.26, DEPTH, DARK_WOOD, x, h - 0.6, -DEPTH / 2);
    return this;
  }

  /** An arched window; light comes from the glass itself. */
  window(x, y, w, h, glass, z = -DEPTH + 0.03, frame = '#8f8574') {
    this.box(w + 0.3, h + 0.15, 0.1, frame, x, y - 0.15, z);
    this.add(new THREE.CircleGeometry(w / 2 + 0.15, 20, 0, Math.PI), frame, x, y + h, z + 0.05);
    this.box(w, h, 0.05, glass, x, y, z + 0.06, { glow: true });
    this.add(new THREE.CircleGeometry(w / 2, 20, 0, Math.PI), glass, x, y + h, z + 0.09, { glow: true });
    this.box(0.06, h + w / 2, 0.05, frame, x, y, z + 0.1);
    for (let i = 1; i < h / 0.8; i++) this.box(w, 0.05, 0.05, frame, x, y + i * 0.8, z + 0.1);
    return this;
  }

  torch(x, y, z = -DEPTH + 0.25, color = '#ffb35c', size = 1.5) {
    this.cylinder(0.05, 0.4, '#3b2c22', x, y - 0.4, z, { r2: 0.09, sides: 8 });
    this.cone(0.09, 0.3, '#ffe6a8', x, y + 0.12, z, { glow: true });
    this.lamp(x, y + 0.2, z + 0.5, color, 0.55, 2.2);
    return this.glow(x, y + 0.14, z + 0.1, color, size);
  }

  fireplace(x, z = -DEPTH + 0.5, color = '#ff8a3c', stone = '#a89a88') {
    this.box(2.2, 2, 0.8, stone, x, 0, z - 0.1, { tex: 'stone' });
    this.box(1.3, 1.25, 0.1, '#1a0f0c', x, 0, z + 0.32, { glow: true });
    this.box(2.5, 0.2, 1, DARK_WOOD, x, 2, z);
    for (const [dx, s] of [[-0.25, 0.7], [0.05, 1], [0.3, 0.65]]) this.cone(0.2 * s, 0.85 * s, '#ffd27a', x + dx, 0.42 * s, z + 0.42, { glow: true });
    this.lamp(x, 0.9, z + 1.5, color, 1.1, 2.6);
    return this.glow(x, 0.55, z + 0.6, color, 3.4, { flicker: 0.4 });
  }

  bookcase(x, w, h, z = -DEPTH + 0.4, seed = 1) {
    const rnd = seeded(seed * 97);
    this.box(w, h, 0.5, DARK_WOOD, x, 0, z);
    for (let y = 0.15; y < h - 0.5; y += 0.72) {
      this.box(w - 0.16, 0.06, 0.12, WOOD, x, y - 0.06, z + 0.28);
      for (let bx = -w / 2 + 0.16; bx < w / 2 - 0.2;) {
        const bw = 0.1 + rnd() * 0.1;
        if (rnd() > 0.08) this.box(bw - 0.015, 0.4 + rnd() * 0.18, 0.14, ['#8e2f2a', '#2f5d8a', '#2f7a52', '#c29a3c', '#6a3f7a', '#b5653a', '#d8cba8', '#3a3f5c'][Math.floor(rnd() * 8)], x + bx + bw / 2, y, z + 0.27);
        bx += bw;
      }
    }
    return this;
  }

  /** Beds face the viewer and nothing covers the sleeper, so they can be recognized. */
  bed(x, sheet, z = -2.3, frame = WOOD) {
    this.box(1.34, 0.42, 2.5, frame, x, 0, z);
    this.box(1.26, 0.18, 2.4, sheet, x, 0.42, z);
    this.box(1.42, 1.5, 0.14, frame, x, 0, z - 1.3);
    this.add(new THREE.CircleGeometry(0.71, 18, 0, Math.PI), frame, x, 1.5, z - 1.24);
    this.box(1.0, 0.24, 0.6, '#ffffff', x, 0.58, z - 0.85, { rx: -0.45 });
    return this;
  }

  /** A pane of glass. */
  glass(geometry, x, y, z, { color = '#c9f0e2', opacity = 0.16, rx = 0 } = {}) {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(this.room.cx + x, this.room.y + y, z);
    mesh.rotation.x = rx;
    this.group.add(mesh);
    return this;
  }

  /** An empty suit of armour. Some of them hum. */
  armour(x, z, plume = '#a3232b') {
    const steel = '#b4becb';
    const dark = '#808a9a';
    this.box(0.95, 0.16, 0.7, DARK_WOOD, x, 0, z);
    for (const s of [-1, 1]) {
      this.cylinder(0.12, 0.85, steel, x + s * 0.17, 0.16, z, { r2: 0.15, sides: 8 }).ball(0.13, dark, x + s * 0.17, 0.62, z + 0.05).ball(0.15, dark, x + s * 0.17, 0.22, z + 0.1, { sz: 1.4, sy: 0.6 });
      this.ball(0.19, dark, x + s * 0.44, 1.78, z).cylinder(0.1, 0.72, steel, x + s * 0.5, 1.04, z + 0.06, { r2: 0.11, sides: 8, rz: s * 0.12 });
    }
    this.cylinder(0.26, 0.9, steel, x, 0.96, z, { r2: 0.39, sides: 14 }).torus(0.28, 0.045, GOLD, x, 1.02, z, { rx: Math.PI / 2 });
    this.ball(0.24, steel, x, 2.14, z, { sy: 1.2 }).box(0.3, 0.05, 0.1, '#15171e', x, 2.14, z + 0.2).cone(0.09, 0.5, plume, x, 2.6, z - 0.05, { dir: [0, 1, -0.5] });
    this.cylinder(0.03, 2.9, DARK_WOOD, x + 0.66, 0.1, z + 0.14, { sides: 6 }).cone(0.1, 0.45, steel, x + 0.66, 3.2, z + 0.14).box(0.3, 0.3, 0.03, steel, x + 0.78, 2.62, z + 0.14);
    return this;
  }

  /** Hangs a banner that sways a little lower than its pole. */
  banner(house, x, y, z, w = 1, h = 2) {
    this.box(w + 0.2, 0.06, 0.06, GOLD, x, y + h / 2, z);
    return this.picture(bannerTexture(house), w, h, x, y, z + 0.03, { transparent: true });
  }

  finish(light) {
    for (const key of this.batch.layers.keys()) {
      const mesh = bake(this.batch, key, { ...light, lamps: this.lamps });
      this.materials.push(mesh.material);
      this.group.add(mesh);
    }
    this.batch = null;
    this.castle.group.add(this.group);
    return this;
  }
}

const bannerCache = new Map();
function bannerTexture(id) {
  if (!bannerCache.has(id)) {
    const { main, second, emblem } = HOUSES[id];
    bannerCache.set(id, canvasTexture(128, 256, (g) => {
      const shape = (inset) => {
        g.beginPath();
        g.moveTo(inset, 0); g.lineTo(128 - inset, 0); g.lineTo(128 - inset, 216 - inset); g.lineTo(64, 254 - inset * 1.6); g.lineTo(inset, 216 - inset);
        g.closePath();
        g.fill();
      };
      g.fillStyle = second; shape(0);
      g.fillStyle = main; shape(9);
      g.font = '74px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(emblem, 64, 112);
    }));
  }
  return bannerCache.get(id);
}

/** The four houses on one shield. */
const crestTexture = () => canvasTexture(256, 304, (g) => {
  const shield = (inset) => {
    g.beginPath();
    g.moveTo(inset, inset); g.lineTo(256 - inset, inset); g.lineTo(256 - inset, 160);
    g.quadraticCurveTo(248 - inset, 250, 128, 300 - inset); g.quadraticCurveTo(8 + inset, 250, inset, 160);
    g.closePath();
  };
  g.fillStyle = GOLD; shield(2); g.fill();
  g.save(); shield(13); g.clip();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '64px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ['gryffindor', 'slytherin', 'hufflepuff', 'ravenclaw'].forEach((id, i) => {
    g.fillStyle = HOUSES[id].main;
    g.fillRect(i % 2 ? 128 : 0, i < 2 ? 0 : 142, 128, 170);
    g.fillText(HOUSES[id].emblem, i % 2 ? 186 : 70, i < 2 ? 76 : 198);
  });
  g.fillStyle = GOLD; g.fillRect(124, 0, 8, 304); g.fillRect(0, 138, 256, 8);
  g.restore();
  g.beginPath(); g.arc(128, 142, 30, 0, Math.PI * 2); g.fillStyle = GOLD; g.fill();
  g.fillStyle = '#4a2b16'; g.font = 'bold 42px Georgia, serif'; g.fillText('H', 128, 145);
});

/** The prefects' mermaid, in stained glass, asleep on a rock. */
const mermaidTexture = () => canvasTexture(320, 420, (g) => {
  const arch = (inset) => { g.beginPath(); g.moveTo(inset, 420 - inset); g.lineTo(inset, 160); g.arc(160, 160, 160 - inset, Math.PI, 0); g.lineTo(320 - inset, 420 - inset); g.closePath(); };
  g.fillStyle = GOLD; arch(0); g.fill();
  g.save(); arch(12); g.clip();
  const rnd = seeded(61);
  for (let y = 0; y < 420; y += 42) for (let x = 0; x < 320; x += 40) {
    g.fillStyle = y < 250 ? ['#5f8fe0', '#79a8ee', '#4f7bd0', '#93bff5'][Math.floor(rnd() * 4)] : ['#2f9fae', '#3fb7bd', '#278a9c', '#5accc9'][Math.floor(rnd() * 4)];
    g.fillRect(x, y, 40, 42);
  }
  g.lineWidth = 3; g.strokeStyle = '#26324f';
  const pane = (color, draw) => { g.beginPath(); draw(); g.closePath(); g.fillStyle = color; g.fill(); g.stroke(); };
  pane('#fff2b8', () => g.arc(232, 92, 34, 0, 7));
  pane('#7d7f99', () => { g.moveTo(26, 372); g.quadraticCurveTo(60, 262, 160, 268); g.quadraticCurveTo(264, 272, 300, 372); });
  pane('#2fae7c', () => { g.moveTo(150, 222); g.quadraticCurveTo(236, 214, 252, 292); g.quadraticCurveTo(262, 334, 300, 330); g.quadraticCurveTo(286, 356, 252, 346); g.quadraticCurveTo(250, 372, 226, 374); g.quadraticCurveTo(238, 344, 220, 304); g.quadraticCurveTo(200, 268, 140, 268); });
  pane('#f6cfae', () => { g.moveTo(152, 222); g.quadraticCurveTo(116, 196, 106, 214); g.quadraticCurveTo(98, 256, 142, 268); });
  pane('#f3c14a', () => { g.moveTo(118, 150); g.quadraticCurveTo(50, 146, 52, 232); g.quadraticCurveTo(46, 302, 66, 344); g.quadraticCurveTo(100, 300, 96, 240); g.quadraticCurveTo(150, 214, 118, 150); });
  pane('#f6cfae', () => g.arc(112, 190, 25, 0, 7));
  g.lineWidth = 2.5; g.beginPath(); g.arc(106, 190, 5, 0.2, 2.9); g.moveTo(128, 190); g.arc(123, 190, 5, 0.2, 2.9); g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(38,50,79,0.75)';
  for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(i * 40, 0); g.lineTo(i * 40, 130 + (i % 3) * 14); g.moveTo(i * 40, 376); g.lineTo(i * 40, 420); g.stroke(); }
  g.restore();
});

const blackboard = (draw) => canvasTexture(256, 128, (g) => {
  g.fillStyle = '#1f3a33'; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = g.fillStyle = 'rgba(240,245,235,0.85)';
  g.lineWidth = 2.5;
  g.font = 'italic 19px Georgia, serif';
  draw(g);
});

const CANDLE = { ambient: ['#6b5f63', '#4a3f48'] };

// ---- The feast ----

/** Each dish is about 0.7 wide and stands on y. */
const LOW = { sides: 9, rings: 6 };
const heap = (s, x, y, z, colors, r, n, k = 2.4) => {
  for (let i = 0; i < n; i++) { const t = i / n; s.ball(r, colors[i % colors.length], x + Math.sin(i * k) * (1 - t) * 0.2, y + 0.08 + t * 0.24, z + Math.cos(i * k) * (1 - t) * 0.15, { sides: 7, rings: 5 }); }
};
const platter = (s, x, y, z, r = 0.34, color = GOLD) => s.cylinder(r * 0.8, 0.035, color, x, y, z, { r2: r, sides: 14 });
const DISHES = [
  function turkey(s, x, y, z) {
    platter(s, x, y, z, 0.42).ball(0.25, '#b5672b', x, y + 0.24, z, { sx: 1.35, ...LOW }).ball(0.17, '#c67a37', x + 0.05, y + 0.36, z + 0.02, { sx: 1.3, ...LOW });
    for (const d of [-1, 1]) s.ball(0.12, '#a85a24', x - 0.22, y + 0.2, z + d * 0.17, { sx: 1.5, rz: -0.4, ...LOW }).cylinder(0.025, 0.17, '#f4e6c8', x - 0.42, y + 0.25, z + d * 0.17, { rz: 1, sides: 5 }).ball(0.045, '#fdf6e4', x - 0.47, y + 0.36, z + d * 0.17, { sides: 6, rings: 4 });
    for (let i = 0; i < 7; i++) s.ball(0.055, i % 2 ? '#5f9a3c' : '#d8412f', x + Math.sin(i) * 0.36, y + 0.07, z + Math.cos(i) * 0.3, { sides: 6, rings: 4 });
  },
  function cake(s, x, y, z) {
    platter(s, x, y, z, 0.36, '#e8e2d4');
    [[0.29, '#f7d3dc'], [0.21, '#fdf4e3'], [0.13, '#f7d3dc']].forEach(([r, c], i) => {
      s.cylinder(r, 0.2, c, x, y + 0.03 + i * 0.2, z, { sides: 14 }).torus(r, 0.032, '#ffffff', x, y + 0.23 + i * 0.2, z, { rx: Math.PI / 2, sides: 14, rings: 5 });
      for (let k = 0; k < 6; k++) s.ball(0.035, '#d8283c', x + Math.sin(k * 1.05) * r * 0.86, y + 0.27 + i * 0.2, z + Math.cos(k * 1.05) * r * 0.86, { sides: 6, rings: 4 });
    });
    s.ball(0.065, '#d8283c', x, y + 0.7, z, LOW);
  },
  function pie(s, x, y, z) {
    s.cylinder(0.27, 0.14, '#b9834a', x, y, z, { r2: 0.34, sides: 16 }).ball(0.33, '#e0a457', x, y + 0.14, z, { sy: 0.36, sides: 14, rings: 6 }).torus(0.32, 0.045, '#c98a42', x, y + 0.15, z, { rx: Math.PI / 2, sides: 16, rings: 5 });
    for (const ry of [0, 1.05, 2.1]) s.box(0.3, 0.02, 0.045, '#9c5f2a', x, y + 0.25, z, { ry });
  },
  function jelly(s, x, y, z) {
    platter(s, x, y, z, 0.32, '#e8e2d4').cylinder(0.26, 0.3, '#ff5a7a', x, y + 0.03, z, { r2: 0.17, sides: 9 }).ball(0.17, '#ff7f98', x, y + 0.34, z, { sy: 0.7, sides: 9, rings: 6 }).ball(0.08, '#ffffff', x, y + 0.48, z, LOW);
  },
  function sausages(s, x, y, z) {
    platter(s, x, y, z, 0.38);
    for (let i = 0; i < 9; i++) s.ball(0.065, i % 2 ? '#8f4a26' : '#a85a30', x + ((i % 3) - 1) * 0.17, y + 0.08 + Math.floor(i / 3) * 0.09, z + (Math.floor(i / 3) - 1) * 0.05, { sz: 3.2, ry: 0.25 * ((i % 2) - 0.5), sides: 7, rings: 6 });
  },
  function fruit(s, x, y, z) {
    s.cylinder(0.1, 0.16, GOLD, x, y, z, { r2: 0.05, sides: 8 }).cylinder(0.12, 0.12, GOLD, x, y + 0.15, z, { r2: 0.32, sides: 14 });
    heap(s, x, y + 0.24, z, ['#d8342f', '#8fc23c', '#f2a02c', '#7a2f7a', '#f2d23c'], 0.1, 13);
  },
  function pumpkin(s, x, y, z) {
    for (let i = 0; i < 7; i++) { const a = i * 0.9; s.ball(0.18, i % 2 ? '#f08a28' : '#e0761c', x + Math.sin(a) * 0.12, y + 0.2, z + Math.cos(a) * 0.12, { sy: 1.15, ...LOW }); }
    s.cylinder(0.035, 0.14, '#5c7a34', x, y + 0.38, z, { sides: 6, rz: 0.2 });
  },
  function potatoes(s, x, y, z) {
    s.cylinder(0.2, 0.17, '#8c97a6', x, y, z, { r2: 0.34, sides: 14 });
    heap(s, x, y + 0.13, z, ['#e6b85a', '#d9a445', '#f0c86e'], 0.095, 15);
  },
  function pudding(s, x, y, z) {
    platter(s, x, y, z, 0.32).ball(0.27, '#4f2a1c', x, y + 0.24, z, { sides: 13, rings: 9 }).ball(0.2, '#fdf8ea', x, y + 0.41, z, { sy: 0.55, sides: 11, rings: 6 }).ball(0.05, '#d8283c', x, y + 0.56, z, LOW);
    for (const d of [-1, 1]) s.ball(0.06, '#3f8a3c', x + d * 0.09, y + 0.54, z, { sx: 1.7, sy: 0.4, sides: 6, rings: 4 });
  },
  function bread(s, x, y, z) {
    s.box(0.72, 0.05, 0.38, '#9c6a3c', x, y, z);
    for (const [dx, dz, ry] of [[-0.14, -0.06, 0.2], [0.16, 0.03, -0.25], [0, -0.02, 0.05]]) s.ball(0.12, '#d79a4c', x + dx, y + (dx ? 0.15 : 0.32), z + dz, { sx: 1.9, sy: 0.85, ry, ...LOW });
  },
  function drumsticks(s, x, y, z) {
    platter(s, x, y, z, 0.37);
    for (let i = 0; i < 10; i++) { const a = i * 0.63, up = i % 2 ? 0.1 : 0.2; s.ball(0.095, i % 3 ? '#b8662a' : '#cc7c38', x + Math.sin(a) * 0.15, y + up, z + Math.cos(a) * 0.13, { sides: 7, rings: 5 }).cylinder(0.02, 0.16, '#f4e6c8', x + Math.sin(a) * 0.28, y + up - 0.03, z + Math.cos(a) * 0.23, { rz: -Math.sin(a), rx: Math.cos(a), sides: 5 }); }
  },
  function cheese(s, x, y, z) {
    s.add(new THREE.CylinderGeometry(0.28, 0.28, 0.24, 18, 1, false, 0.5, 5.3), '#f0c44c', x, y + 0.14, z).add(new THREE.CylinderGeometry(0.285, 0.285, 0.03, 18, 1, false, 0.5, 5.3), '#c8432f', x, y + 0.02, z);
    for (const [dx, dz] of [[-0.1, 0.1], [0.12, 0.02], [-0.02, -0.12]]) s.ball(0.035, '#c99a2c', x + dx, y + 0.26, z + dz, { sy: 0.4, sides: 6, rings: 4 });
  },
];
/** A jug of pumpkin juice, a goblet, a branch of candles: whatever fits between two dishes. */
const BETWEEN = [
  (s, x, y, z) => s.cylinder(0.1, 0.3, GOLD, x, y, z, { r2: 0.13, sides: 10 }).cylinder(0.12, 0.02, '#f08a28', x, y + 0.29, z, { sides: 10 }).torus(0.09, 0.02, GOLD, x + 0.15, y + 0.17, z, { sides: 10, rings: 5 }),
  (s, x, y, z) => {
    s.cylinder(0.12, 0.04, GOLD, x, y, z, { sides: 10 }).cylinder(0.025, 0.5, GOLD, x, y, z, { sides: 6 }).box(0.36, 0.03, 0.03, GOLD, x, y + 0.4, z);
    for (const d of [-0.17, 0, 0.17]) s.cylinder(0.025, 0.18, '#f8f0dc', x + d, y + (d ? 0.42 : 0.5), z, { sides: 6 }).glow(x + d, y + (d ? 0.66 : 0.74), z, '#ffc465', 0.5);
  },
  (s, x, y, z) => s.cylinder(0.07, 0.03, '#c8ccd8', x, y, z, { sides: 9 }).cylinder(0.02, 0.14, '#c8ccd8', x, y, z, { sides: 6 }).cylinder(0.05, 0.14, '#c8ccd8', x, y + 0.13, z, { r2: 0.09, sides: 10 }),
];
/** Everything a table can carry. */
function layTable(s, x, y, z, length, first) {
  const n = Math.round(length / 0.98);
  for (let i = 0; i < n; i++) {
    const dx = x - length / 2 + ((i + 0.5) * length) / n;
    DISHES[(first + i * 5) % DISHES.length](s, dx, y, z + (i % 2 ? 0.05 : -0.05));
    if (i < n - 1) BETWEEN[(first + i) % 3](s, dx + length / n / 2, y, z + (i % 2 ? -0.13 : 0.1));
  }
}

const HALL_ORDER = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'];

const BUILD = {
  greathall(s) {
    s.shell({ wall: '#d8b47c', floor: '#c7a676', floorTex: 'stone', ceiling: '#101643', beams: false });
    // The ceiling is bewitched to look like the sky outside.
    s.box(s.w - 0.4, 0.04, DEPTH, '#121a4e', 0, s.h - 0.42, -DEPTH / 2, { glow: true });
    s.box(s.w - 0.4, 0.9, 0.04, '#1a2560', 0, s.h - 1.3, -DEPTH + 0.03, { glow: true });
    s.box(s.w - 0.4, 0.3, 0.04, '#33366f', 0, s.h - 1.6, -DEPTH + 0.03, { glow: true });
    const rnd = seeded(21);
    for (let i = 0; i < 60; i++) s.glow((rnd() - 0.5) * (s.w - 1), s.h - 0.5 - rnd() * 0.9, -DEPTH + 0.1 + rnd() * 3, '#dfe6ff', 0.16 + rnd() * 0.14, { flicker: 0.7 });
    for (const x of [-8.4, -4.2, 0, 4.2, 8.4]) s.window(x, 1.6, 1.25, 2.5, '#4a68b8');
    s.castle.hallBanners = HALL_ORDER.map((house, i) => s.banner(house, -6.3 + i * 4.2, 3.4, -DEPTH + 0.35, 1.25, 2.5));
    // High table on its dais
    s.box(9, 0.3, 1.5, '#a98757', 0, 0, -5.2, { tex: 'stone' });
    s.box(7.2, 0.75, 0.6, WOOD, 0, 0.3, -5).box(7.4, 0.08, 0.75, GOLD, 0, 1.05, -5);
    s.box(1, 2, 0.2, GOLD, 0, 0.3, -5.7).cone(0.5, 0.6, GOLD, 0, 2.6, -5.7, { sides: 4 });
    layTable(s, 0, 1.13, -5, 6.6, 3);
    s.castle.addCup(s, 0, 1.13, -4.62);
    TABLES.forEach(({ house, x, z }, t) => {
      const { main, second } = HOUSES[house];
      s.box(TABLE, 0.1, 0.85, '#8a5a34', x, 0.82, z);
      for (const dx of [-3.8, 0, 3.8]) s.box(0.16, 0.82, 0.6, DARK_WOOD, x + dx, 0, z);
      s.box(TABLE + 0.02, 0.03, 0.34, main, x, 0.92, z).box(TABLE + 0.02, 0.26, 0.03, main, x, 0.66, z + 0.44).box(TABLE + 0.02, 0.05, 0.035, second, x, 0.64, z + 0.445);
      for (const dz of [-0.8, 0.75]) s.box(TABLE - 0.2, 0.09, 0.32, WOOD, x, 0.4, z + dz);
      for (let i = 0; i < 12; i++) {
        s.cylinder(0.12, 0.025, GOLD, x - 3.85 + i * 0.7, 0.95, z + 0.31, { sides: 12 });
        s.ball(0.05, ['#c7793c', '#5f9a3c', '#d6b45a', '#a8323a'][i % 4], x - 3.85 + i * 0.7, 0.99, z + 0.31, { sx: 1.5, sides: 6, rings: 4 });
      }
      layTable(s, x, 0.95, z - 0.02, TABLE - 0.1, t * 3 + 1);
    });
    for (let i = 0; i < 60; i++) s.castle.candle(s, (rnd() - 0.5) * 18.5, 3.2 + rnd() * 2.2, -5 + rnd() * 4, i % 4);
    if (WINTER) for (const [x, z] of [[-9.1, -5], [9.1, -5]]) s.castle.fir(s, x, 0, z, 1.25);
    for (const x of [-7, 0, 7]) s.lamp(x, 4.6, -2.4, '#ffc678', 0.9, 4.2);
    // From the front, so the food looks as good as it tastes
    for (const x of [-7.6, -4.6, -1.6, 1.6, 4.6, 7.6]) s.lamp(x, 2.3, 0.3, '#ffdcaa', 0.62, 2.1);
    s.finish(CANDLE);
  },

  /** Big enough to fit a whole house in, says the book. */
  entrance(s) {
    const MARBLE = '#f3efe8';
    s.shell({ wall: '#cdb393', floor: '#c2b49c', floorTex: 'stone', ceiling: '#6e5138' });
    // The marble staircase: one broad flight, then left and right along the wall
    const sx = -5;
    for (let i = 0; i < 10; i++) {
      const front = 1.9 + i * 0.32;
      s.box(5.6, 0.3, DEPTH - front, i % 2 ? MARBLE : '#e6e0d6', sx, i * 0.3, -(DEPTH + front) / 2);
      s.box(2.3, 0.02, 0.33, '#96303f', sx, i * 0.3 + 0.3, -front - 0.16).box(2.3, 0.28, 0.02, '#7a2230', sx, i * 0.3 + 0.01, -front + 0.01);
    }
    for (const side of [-1, 1]) {
      const x = sx + side * 2.75;
      s.box(0.13, 0.13, 4.45, GOLD, x, 2.22, -3.4, { rx: 0.753 });
      for (let i = 0; i < 10; i++) s.cylinder(0.05, 0.85, GOLD, x, i * 0.3 + 0.3, -2.05 - i * 0.32, { sides: 6 });
      s.box(0.42, 1.35, 0.42, MARBLE, x, 0, -1.75).ball(0.27, GOLD, x, 1.6, -1.75).glow(x, 1.62, -1.55, '#ffd88a', 1.3, { flicker: 0.1 });
      for (let k = 0; k < 9; k++) {
        const fx = sx + side * (2.98 + k * 0.45);
        s.box(0.47, 0.24, 1.05, k % 2 ? MARBLE : '#e6e0d6', fx, 2.9 + k * 0.41, -5.42);
        if (k % 2 === 0) s.cylinder(0.045, 0.8, GOLD, fx, 3.14 + k * 0.41, -4.95, { sides: 6 });
      }
      s.box(Math.hypot(4, 3.65), 0.11, 0.11, GOLD, sx + side * 4.8, 5.45, -4.95, { rz: side * 0.74 });
    }
    s.picture(crestTexture(), 1.75, 2.1, sx, 5.05, -DEPTH + 0.12, { transparent: true });
    // Four giant hourglasses count the house points in jewels.
    Object.keys(HOUSES).forEach((house, i) => {
      const x = 2.15 + i * 1.52;
      const z = -4.9;
      for (const y of [0, 3.35]) s.cylinder(0.62, 0.2, GOLD, x, y, z, { sides: 20 });
      for (const a of [0.8, 2.35, 3.9, 5.5]) s.cylinder(0.05, 3.2, GOLD, x + Math.sin(a) * 0.55, 0.2, z + Math.cos(a) * 0.5, { sides: 8 });
      s.picture(bannerTexture(house), 0.95, 1.9, x, 4.95, -DEPTH + 0.1, { transparent: true });
      s.castle.addHourglass(s, house, x, z);
    });
    // The oak front doors
    const dx = 9.65;
    s.box(4, 3.5, 0.3, '#a49078', dx, 0, -5.85, { tex: 'stone' }).add(new THREE.CircleGeometry(2, 28, 0, Math.PI), '#a49078', dx, 3.5, -5.69);
    s.box(3.3, 3.5, 0.1, '#6a4124', dx, 0, -5.66).add(new THREE.CircleGeometry(1.65, 28, 0, Math.PI), '#6a4124', dx, 3.5, -5.6);
    for (let i = 0; i < 8; i++) s.box(0.03, 3.5 + Math.sqrt(Math.max(0, 1.65 ** 2 - (i * 0.47 - 1.65) ** 2)), 0.02, '#4a2b16', dx - 1.65 + i * 0.47, 0, -5.58);
    s.box(0.06, 5.1, 0.04, '#ffd48a', dx, 0, -5.57, { glow: true });
    for (const side of [-1, 1]) {
      for (const y of [0.8, 2.1, 3.4]) s.box(1.35, 0.14, 0.05, '#2e2a2c', dx + side * 0.9, y, -5.55);
      s.torus(0.17, 0.035, GOLD, dx + side * 0.38, 1.75, -5.48);
      s.torch(dx + side * 2.35, 3.1, -DEPTH + 0.3, '#ffb866', 2);
    }
    // Filch's lantern
    s.glow(-8.5, 0.5, -1.05, '#ffb85c', 1.6).lamp(-8.4, 0.9, -0.7, '#ffc070', 0.45, 1.6);
    s.armour(1.1, -4.6, '#a3232b').armour(-10.6, -3.4, '#28509e').armour(11, -2.9, '#1f7a4a');
    // The way into the Great Hall
    s.box(0.12, 4.2, 2.8, '#ffdf9c', -11.68, 0, -2.4, { glow: true }).box(0.3, 0.3, 3.3, GOLD, -11.6, 4.2, -2.4);
    for (const z of [-3.95, -0.85]) s.box(0.32, 4.4, 0.3, '#a49078', -11.6, 0, z, { tex: 'stone' });
    s.lamp(-10.6, 2, -2, '#ffcf86', 0.8, 2.6);
    // A long carpet from the doors to the stairs
    s.box(17, 0.025, 1.7, '#7a2230', 1.1, 0.01, -0.95).box(16.8, 0.03, 1.35, '#a33a48', 1.1, 0.01, -0.95);
    for (const x of [-9.4, 0.2, 7.2]) {
      s.cylinder(0.025, 1.1, '#3b2c22', x, s.h - 1.5, -2.2, { sides: 6 }).torus(0.75, 0.05, '#4a3a2c', x, s.h - 1.5, -2.2, { rx: Math.PI / 2, sides: 26 });
      for (let i = 0; i < 8; i++) {
        const cx = x + Math.sin(i * 0.785) * 0.75, cz = -2.2 + Math.cos(i * 0.785) * 0.75;
        s.cylinder(0.05, 0.26, '#f5ead0', cx, s.h - 1.46, cz, { sides: 6 }).glow(cx, s.h - 1.1, cz, '#ffc465', 0.85);
      }
      s.lamp(x, s.h - 1.8, -2, '#ffcb84', 0.95, 4.2);
    }
    s.lamp(4.4, 2, -3, '#ffd9a0', 0.5, 3.2);
    s.finish(CANDLE);
  },

  stairs(s) {
    s.shell({ wall: '#b89a7c', floor: '#b5a58c', floorTex: 'stone', beams: false });
    s.box(6, 0.03, DEPTH - 0.8, '#7a2230', 0, 0.01, -DEPTH / 2).box(5.5, 0.035, DEPTH - 0.8, '#96303f', 0, 0.01, -DEPTH / 2);
    // Landings at the doors of each floor
    for (const [side, y] of [[1, 4.6], [-1, 6], [-1, 12.4]]) {
      s.box(1.3, 0.22, 2.6, '#a59177', side * 3.75, y - 0.22, -3.2, { tex: 'stone' });
      s.box(0.07, 0.6, 2.6, GOLD, side * 3.12, y, -3.2);
    }
    for (const y of [2.6, 7.4, 11]) for (const x of [-4.1, 4.1]) s.torch(x, y, -DEPTH + 0.3, '#ffb866', 1.6);
    s.lamp(0, 2.2, -2, '#ffc987', 0.9, 3.8).lamp(0, 6.6, -1.8, '#ffc987', 0.85, 4).lamp(0, 11, -1.8, '#ffc987', 0.85, 4);
    s.castle.addFlights(s);
    s.finish(CANDLE);
  },

  library(s) {
    s.shell({ wall: '#a08266', floor: '#a87a4e' });
    [-7.8, -5.2, -2.6, 0, 2.6, 5.2, 7.8].forEach((x, i) => s.bookcase(x, 2.45, i % 2 ? 3.75 : 4.05, -DEPTH + 0.4, i + 1));
    // The ladder
    for (const dx of [-0.24, 0.24]) s.box(0.07, 3.9, 0.07, '#a5713f', -3.9 + dx, 0, -4.85, { rx: -0.13 });
    for (let i = 0; i < 9; i++) s.box(0.5, 0.05, 0.06, '#a5713f', -3.9, 0.35 + i * 0.4, -4.65 - i * 0.052);
    for (const x of [-6.4, -0.4, 5.4]) {
      s.box(2.7, 0.1, 1, WOOD, x, 0.8, -3.35);
      for (const dx of [-1.2, 1.2]) s.box(0.12, 0.8, 0.8, DARK_WOOD, x + dx, 0, -3.35);
      s.cylinder(0.05, 0.4, GOLD, x + 0.9, 0.9, -3.3, { sides: 8 }).cylinder(0.24, 0.2, '#3f9a68', x + 0.9, 1.28, -3.3, { r2: 0.12, glow: true });
      s.lamp(x + 0.9, 1.6, -2.7, '#ffd08a', 0.75, 2.4).glow(x + 0.9, 1.3, -3.2, '#a8ffb8', 1.1, { flicker: 0.1 });
      for (let i = 0; i < 3; i++) s.box(0.42, 0.08, 0.3, ['#8e2f2a', '#2f5d8a', '#c29a3c'][i], x - 0.7 + i * 0.04, 0.9 + i * 0.08, -3.35, { ry: i * 0.3 });
    }
    // A globe, and the rope across the Restricted Section
    s.cylinder(0.25, 0.6, DARK_WOOD, 8.4, 0, -2.9, { r2: 0.1 }).ball(0.42, '#4f8fae', 8.4, 1.02, -2.9).torus(0.48, 0.03, GOLD, 8.4, 1.02, -2.9, { ry: 0.5 });
    for (let i = 0; i < 7; i++) s.ball(0.07, '#a3232b', 6.65 + i * 0.36, 1.35 - Math.sin((i / 6) * Math.PI) * 0.22, -5.1);
    s.lamp(-6.4, 3.6, -2, '#ffcf92', 0.7, 3.4).lamp(-0.4, 3.6, -2, '#ffcf92', 0.7, 3.4).lamp(5.6, 3.6, -2, '#ffcf92', 0.7, 3.4);
    s.finish(CANDLE);
  },

  potions(s) {
    s.shell({ wall: '#7d8a78', floor: '#74705f', floorTex: 'stone', ceiling: '#3c3a36', beams: false });
    for (const x of [-4.4, 0, 4.4]) s.cylinder(0.3, s.h - 0.4, '#6c7466', x, 0, -5.4, { tex: 'stone' });
    // Shelves of jars nobody asks about
    const rnd = seeded(31);
    for (const x of [-2.2, 2.2]) for (const y of [1.5, 2.4, 3.3]) {
      s.box(3.2, 0.09, 0.45, DARK_WOOD, x, y, -5.7);
      for (let i = 0; i < 8; i++) {
        const c = ['#58d68a', '#c45be0', '#f0a53c', '#4fb6e8', '#e2554f', '#cfe35a'][Math.floor(rnd() * 6)];
        const h = 0.26 + rnd() * 0.24;
        const jx = x - 1.4 + i * 0.4;
        s.cylinder(0.12, h, c, jx, y + 0.09, -5.62, { r2: 0.1, sides: 10 }).cylinder(0.06, 0.08, '#c9b48a', jx, y + 0.09 + h, -5.62, { sides: 8 });
        if (i % 3 === 0) s.glow(jx, y + 0.25, -5.4, c, 0.6, { flicker: 0.1 });
      }
    }
    [-3.4, -1.15, 1.15, 3.4].forEach((x, i) => {
      const brew = ['#6dff8e', '#b06dff', '#6dffc9', '#ffd36d'][i];
      const z = -1.6;
      for (let j = 0; j < 4; j++) s.cylinder(0.06, 0.55, DARK_WOOD, x + (j - 1.5) * 0.12, 0.05, z, { rz: (j - 1.5) * 0.8, sides: 6 });
      s.ball(0.5, '#2b2b33', x, 0.72, z, { sy: 0.82, sides: 18 }).torus(0.42, 0.06, '#3d3d47', x, 1.06, z, { rx: Math.PI / 2 });
      s.cylinder(0.4, 0.03, brew, x, 1.05, z, { glow: true, sides: 18 });
      s.glow(x, 1.2, z, brew, 1.9, { flicker: 0.35 }).glow(x + 0.1, 1.65, z, brew, 0.7, { flicker: 0.6, drift: 0.3 }).glow(x, 0.15, z + 0.3, '#ff8a3c', 1.2, { flicker: 0.5 });
      s.lamp(x, 1.7, z + 0.3, brew, 0.45, 1.7);
    });
    s.lamp(0, 3.7, -2, '#cfe0a8', 0.55, 4.2).lamp(-4, 3.2, -2, '#bcd6a0', 0.4, 3).lamp(4, 3.2, -2, '#bcd6a0', 0.4, 3);
    s.finish({ ambient: ['#4f5a56', '#343a3c'] });
  },

  transfiguration(s) {
    s.shell({ wall: '#b39c86', floor: '#a5794f' });
    s.window(-2.9, 1.4, 1, 1.8, '#5674bd').window(2.9, 1.4, 1, 1.8, '#5674bd');
    s.box(3.5, 1.85, 0.1, DARK_WOOD, 0, 1.55, -DEPTH + 0.1);
    s.picture(blackboard((g) => {
      // A goblet becoming a bird
      g.beginPath(); g.moveTo(30, 40); g.quadraticCurveTo(50, 85, 70, 40); g.closePath(); g.moveTo(50, 65); g.lineTo(50, 95); g.moveTo(32, 97); g.lineTo(68, 97); g.stroke();
      g.beginPath(); g.moveTo(92, 66); g.lineTo(140, 66); g.lineTo(130, 56); g.moveTo(140, 66); g.lineTo(130, 76); g.stroke();
      g.beginPath(); g.ellipse(196, 70, 27, 17, -0.2, 0, 7); g.moveTo(232, 48); g.arc(222, 48, 10, 0, 7); g.moveTo(232, 47); g.lineTo(244, 51); g.moveTo(170, 74); g.lineTo(152, 84); g.moveTo(192, 87); g.lineTo(190, 102); g.stroke();
      g.fillText('One, two, three…', 58, 121);
    }), 3.2, 1.6, 0, 2.48, -DEPTH + 0.18);
    // The teacher's desk, with a cat that is probably a cat
    s.box(2.6, 0.12, 0.9, WOOD, 0, 0.88, -4.7).box(2.4, 0.88, 0.7, DARK_WOOD, 0, 0, -4.7);
    s.ball(0.24, '#8f8577', 0.75, 1.2, -4.7, { sy: 1.05 }).ball(0.16, '#8f8577', 0.75, 1.52, -4.58).cone(0.06, 0.12, '#8f8577', 0.67, 1.69, -4.58).cone(0.06, 0.12, '#8f8577', 0.83, 1.69, -4.58);
    [-2.5, 0, 2.5].forEach((x, i) => {
      s.box(1.5, 0.09, 0.75, WOOD, x, 0.78, -1.15);
      for (const dx of [-0.65, 0.65]) s.box(0.1, 0.78, 0.6, DARK_WOOD, x + dx, 0, -1.15);
      if (i === 0) s.cylinder(0.05, 0.2, GOLD, x, 0.87, -1.1, { sides: 8 }).cylinder(0.08, 0.22, GOLD, x, 1.05, -1.1, { r2: 0.17, sides: 12 });
      if (i === 1) { s.ball(0.17, '#e6ded2', x, 1.02, -1.1, { sx: 1.35 }).cylinder(0.02, 0.3, '#e09aa0', x - 0.32, 0.98, -1.1, { rz: 1.2, sides: 6 }).ball(0.05, '#d98f95', x + 0.24, 1.03, -1.1); }
      if (i === 2) { s.ball(0.15, '#5aa7d6', x, 1.08, -1.1).ball(0.1, '#5aa7d6', x + 0.12, 1.24, -1.05).cone(0.035, 0.1, '#e7b43c', x + 0.24, 1.24, -1.05, { dir: [1, 0, 0] }); }
    });
    s.torch(-1.95, 2.5).torch(1.95, 2.5);
    s.lamp(-2, 3.8, -2, '#ffcf96', 0.8, 3.3).lamp(2, 3.8, -2, '#ffcf96', 0.8, 3.3);
    s.finish(CANDLE);
  },

  charms(s) {
    s.shell({ wall: '#a99bb0', floor: '#a87d55' });
    for (const x of [-2.6, 0, 2.6]) s.window(x, 1.6, 1.15, 1.9, '#6a86cf');
    // Tiered benches, and a pile of books for a short professor
    s.box(6.8, 0.45, 1.1, '#8a5e38', 0, 0, -5.2).box(6.8, 0.5, 0.12, WOOD, 0, 0.45, -4.75);
    for (let i = 0; i < 6; i++) s.box(0.75 - i * 0.05, 0.16, 0.55, ['#8e2f2a', '#2f5d8a', '#c29a3c', '#2f7a52', '#6a3f7a', '#b5653a'][i], -3.1, i * 0.16, -3.3, { ry: i * 0.35 });
    // Cushions for practising the banishing charm
    const rnd = seeded(14);
    for (let i = 0; i < 9; i++) s.ball(0.3, ['#c94f6a', '#5b7fd1', '#e0b04a', '#69a86f'][i % 4], 2.1 + rnd() * 1.4, 0.18 + Math.floor(i / 4) * 0.28, -3.8 + rnd() * 0.9, { sy: 0.55 });
    s.castle.addFeathers(s);
    s.lamp(-2.2, 3.8, -2, '#ffd3a0', 0.8, 3.3).lamp(2.2, 3.8, -2, '#ffd3a0', 0.8, 3.3).lamp(0, 2.4, -5, '#a9bcff', 0.4, 2.5);
    s.finish({ ambient: ['#6a6278', '#473f52'] });
  },

  dada(s) {
    s.shell({ wall: '#8f8794', floor: '#7f6248' });
    s.window(-2.8, 1.8, 0.9, 1.6, '#46588f').window(2.9, 1.8, 0.9, 1.6, '#46588f');
    // A dragon's skeleton hangs from the ceiling
    const bone = '#e4dcc6';
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const x = -2.6 + t * 4.4;
      const y = 3.75 + Math.sin(t * Math.PI * 1.6) * 0.3;
      s.ball(0.11 - t * 0.05 + 0.03, bone, x, y, -3.6, { sides: 8, rings: 6 });
      if (i > 2 && i < 10) s.torus(0.32 - Math.abs(i - 6) * 0.03, 0.028, bone, x, y - 0.27, -3.6, { ry: Math.PI / 2, arc: Math.PI * 1.5, rz: Math.PI * 0.75, rings: 5, sides: 12 });
    }
    s.ball(0.27, bone, 2.1, 3.62, -3.5, { sx: 1.5, sy: 0.75 }).cone(0.14, 0.5, bone, 2.6, 3.5, -3.5, { dir: [1, -0.2, 0] }).ball(0.06, '#2a2230', 2.2, 3.68, -3.28);
    for (const x of [-1.8, 1.4]) s.box(0.025, 0.8, 0.025, '#4a4650', x, 3.95, -3.6);
    // The wardrobe that must not be opened
    s.box(1.5, 2.6, 0.8, '#5b3a24', -0.1, 0, -5.4).box(0.04, 2.3, 0.05, '#2a1a10', -0.1, 0.15, -4.98);
    for (const dx of [-0.38, 0.38]) s.box(0.6, 2.2, 0.04, '#6d472c', -0.1 + dx, 0.2, -4.99);
    for (const dx of [-0.1, 0.1]) s.ball(0.05, GOLD, -0.1 + dx, 1.3, -4.94);
    s.glow(-0.1, 1.2, -4.8, '#8a6dff', 1.4, { flicker: 0.8 });
    // A cage of pixies
    s.box(1.2, 0.7, 0.8, DARK_WOOD, 2.6, 0, -4.4).box(1.05, 0.05, 0.75, '#8a8f9a', 2.6, 1.55, -4.4);
    for (let i = 0; i < 7; i++) for (const z of [-4.75, -4.05]) s.cylinder(0.018, 0.85, '#8a8f9a', 2.14 + i * 0.155, 0.7, z, { sides: 5 });
    for (let i = 0; i < 5; i++) { s.ball(0.075, '#3f7fe0', 2.25 + i * 0.18, 0.9 + (i % 3) * 0.2, -4.4); s.glow(2.25 + i * 0.18, 0.9 + (i % 3) * 0.2, -4.3, '#5fa4ff', 0.5, { flicker: 0.6, drift: 0.1 }); }
    s.torch(-1.6, 2.4).torch(1.5, 2.4);
    s.lamp(-2.2, 3.4, -1.8, '#ffc48c', 0.7, 3.1).lamp(2.2, 3.4, -1.8, '#ffc48c', 0.7, 3.1);
    s.finish({ ambient: ['#59526a', '#3b3548'] });
  },

  trophies(s) {
    s.shell({ wall: '#9a5f56', floor: '#7f5a3c' });
    const cup = (x, y, z, k, c) => s.cylinder(0.16 * k, 0.07 * k, DARK_WOOD, x, y, z).cylinder(0.035 * k, 0.24 * k, c, x, y + 0.06 * k, z, { sides: 8 }).cylinder(0.08 * k, 0.3 * k, c, x, y + 0.26 * k, z, { r2: 0.2 * k })
      .torus(0.1 * k, 0.022 * k, c, x - 0.19 * k, y + 0.42 * k, z, { rings: 5, sides: 12 }).torus(0.1 * k, 0.022 * k, c, x + 0.19 * k, y + 0.42 * k, z, { rings: 5, sides: 12 });
    // Glass cabinets full of cups, shields and medals
    for (const x of [-2.65, 2.65]) {
      s.box(2.3, 3.5, 0.6, DARK_WOOD, x, 0, -5.65).box(2.1, 2.9, 0.05, '#5a3420', x, 0.45, -5.33);
      for (const y of [0.5, 1.45, 2.4]) {
        s.box(2.1, 0.06, 0.4, WOOD, x, y - 0.06, -5.15);
        for (let i = 0; i < 4; i++) cup(x - 0.75 + i * 0.5, y, -5.12, 0.85 + ((i + y * 2) % 3) * 0.16, (i + Math.round(y)) % 3 ? GOLD : '#cfd6df');
        s.glow(x + 0.4, y + 0.5, -4.9, '#ffe2a0', 0.9, { flicker: 0.15 });
      }
      s.glass(new THREE.PlaneGeometry(2.1, 2.9), x, 1.9, -4.85, { color: '#dff0ff', opacity: 0.12 });
      s.box(2.4, 0.12, 0.9, GOLD, x, 3.4, -5.5);
    }
    // The Quidditch Cup on its stand
    s.cylinder(0.75, 0.9, '#6b3a2a', 0, 0, -4.7, { r2: 0.6, sides: 20 }).cylinder(0.68, 0.08, GOLD, 0, 0.9, -4.7, { sides: 20 });
    cup(0, 0.98, -4.7, 2.7, '#e4e9f0');
    s.glow(0, 2.1, -4.2, '#fff2c8', 1.7, { flicker: 0.12 }).lamp(0, 2.2, -3.6, '#ffeec0', 0.7, 2.4);
    Object.values(HOUSES).forEach((h, i) => {
      const x = -0.96 + i * 0.64;
      s.cylinder(0.27, 0.06, h.main, x, 3.35, -5.85, { rx: Math.PI / 2, sides: 20 }).torus(0.27, 0.035, h.second, x, 3.38, -5.8, { sides: 20 });
    });
    s.box(5.2, 0.03, 2.3, '#7a2230', 0, 0.01, -1.9).box(4.8, 0.035, 1.95, '#96303f', 0, 0.01, -1.9);
    s.armour(-3.35, -2.6).armour(3.1, -2.6, '#28509e');
    s.lamp(-2.2, 3.7, -2, '#ffd08a', 0.85, 3.2).lamp(2.2, 3.7, -2, '#ffd08a', 0.85, 3.2);
    s.finish(CANDLE);
  },

  hospital(s) {
    s.shell({ wall: '#d6d9d2', floor: '#c4bba6', floorTex: 'stone', ceiling: '#7d7a72' });
    for (const x of BUNKS.hospital) s.window(x, 2.35, 0.95, 1.2, '#7f9bd8');
    BUNKS.hospital.forEach((x) => s.bed(x, '#dfe6e8', -2.6, '#aab2b8'));
    // Screens and the potions trolley
    for (const x of [-3, -1, 1, 3]) s.box(0.05, 1.7, 1.7, '#e4ede9', x, 0.15, -3.5);
    s.box(0.9, 0.08, 0.5, '#aab2b8', 3, 1.0, -0.85).box(0.08, 1, 0.45, '#8f989f', 2.65, 0, -0.85).box(0.08, 1, 0.45, '#8f989f', 3.35, 0, -0.85);
    ['#e2554f', '#58d68a', '#4fb6e8'].forEach((c, i) => s.cylinder(0.08, 0.24, c, 2.73 + i * 0.26, 1.08, -0.85, { r2: 0.05, sides: 8 }));
    for (const x of [-3.4, 0, 3.4]) s.lamp(x, 3.9, -2, '#fff0d6', 0.8, 3.3);
    s.finish({ ambient: ['#75798a', '#555a6a'] });
  },

  /** A bath the size of a swimming pool, a hundred golden taps (nearly), and Myrtle, uninvited. */
  bathroom(s) {
    const MARBLE = '#f3f5f7';
    const VEIN = '#d6dfe6';
    s.shell({ wall: '#dbe6ea', floor: '#cfdade', floorTex: 'stone', ceiling: '#b9c6cc', beams: false });
    // The pool: marble rim with a gold line, turquoise water
    const [front, back, side, RIM] = [-1.62, -5.2, 3.25, 0.78];
    s.box(side * 2 + 0.36, RIM, 0.36, MARBLE, 0, 0, front).box(side * 2 + 0.36, RIM, 0.36, MARBLE, 0, 0, back);
    for (const d of [-1, 1]) s.box(0.36, RIM, front - back, MARBLE, d * side, 0, (front + back) / 2);
    s.box(side * 2 + 0.44, 0.07, 0.44, VEIN, 0, RIM, front).box(side * 2 + 0.4, 0.06, 0.03, GOLD, 0, 0.56, front + 0.19).box(side * 2 + 0.4, 0.05, 0.03, GOLD, 0, 0.1, front + 0.19);
    for (let i = 0; i < 9; i++) s.box(0.36, 0.3, 0.02, i % 2 ? '#7fc4cf' : '#4fa3bd', -3 + i * 0.75, 0.2, front + 0.185);
    s.box(side * 2 - 0.3, 0.04, front - back - 0.3, '#43c3cb', 0, 0.58, (front + back) / 2);
    for (const [x, z, r] of [[-1.5, -3.2, 0.5], [1.55, -3.1, 0.6], [0.1, -2.3, 0.4], [2.5, -4.2, 0.36], [-0.8, -4.4, 0.42]]) s.torus(r, 0.02, '#b8f3ee', x, 0.63, z, { rx: Math.PI / 2, sides: 26, rings: 4 });
    // Foam in every color the taps have
    const rnd = seeded(88);
    const FOAM = ['#ffffff', '#ffd9ec', '#d8ecff', '#fff6d2', '#dcffe9'];
    for (let i = 0; i < 120; i++) {
      const edge = rnd() < 0.6;
      const x = edge ? (rnd() < 0.5 ? -1 : 1) * (2 + rnd() * 0.95) : (rnd() - 0.5) * 5.4;
      s.ball(0.07 + rnd() * 0.13, FOAM[Math.floor(rnd() * 5)], x, 0.63 + rnd() * 0.1, back + 0.35 + rnd() * (front - back - 0.75), { sides: 8, rings: 6 });
    }
    // Golden taps, each with its own jewel and its own bubble bath
    const JEWELS = ['#ff5f8f', '#5fb8ff', '#ffd23c', '#7be08a', '#b98aff', '#ff9a4a', '#5fe0d8'];
    for (let i = 0; i < 7; i++) {
      const x = -2.7 + i * 0.9;
      s.cylinder(0.06, 0.62, GOLD, x, RIM, back, { sides: 9 }).torus(0.17, 0.05, GOLD, x, RIM + 0.6, back + 0.17, { ry: Math.PI / 2, arc: Math.PI, sides: 12 }).ball(0.09, JEWELS[i], x, RIM + 0.86, back, { glow: true });
      for (const d of [-1, 1]) s.box(0.2, 0.05, 0.05, GOLD, x + d * 0.12, RIM + 0.3, back + 0.03);
      if (i % 2 === 0) s.cylinder(0.045, 0.76, JEWELS[i], x, 0.62, back + 0.34, { sides: 7, glow: true }).glow(x, 0.75, back + 0.42, JEWELS[i], 0.9, { flicker: 0.5 });
    }
    s.picture(mermaidTexture(), 2.05, 2.7, 0, 3.5, -DEPTH + 0.1, { transparent: true });
    s.glow(0, 3.5, -DEPTH + 0.5, '#2f4f80', 4.6, { flicker: 0.05 }).lamp(0, 3.4, -4.2, '#a8d4ff', 0.5, 2.2);
    // Long linen curtains on a gold rail
    for (const d of [-1, 1]) {
      s.cylinder(0.035, 2.1, GOLD, d * 2.62, 5.02 - 1.05, -5.72, { rz: Math.PI / 2, sides: 6 });
      for (let i = 0; i < 8; i++) s.cylinder(0.14, 3.95, i % 2 ? '#fbfaf6' : '#e4e8ea', d * (1.72 + i * 0.25), 1.05, -5.72, { r2: 0.11, sides: 8 });
      s.torch(d * 1.35, 3.1, -DEPTH + 0.3, '#ffd9a0', 1.3);
      s.cylinder(0.24, 5.5, MARBLE, d * 3.62, 0, -0.75, { sides: 18 }).cylinder(0.34, 0.24, VEIN, d * 3.62, 0, -0.75, { sides: 18 }).torus(0.26, 0.05, GOLD, d * 3.62, 5.05, -0.75, { rx: Math.PI / 2, sides: 20 });
    }
    // Towels, a golden egg that sings under water, and a rubber duck, whatever its function
    for (const [i, c] of ['#f7b7cf', '#fdfcf8', '#9fd0ee', '#fdfcf8'].entries()) s.box(0.72 - i * 0.04, 0.13, 0.5, c, -2.75, i * 0.135, -0.72);
    s.ball(0.2, '#ffcf4a', 2.7, RIM + 0.32, front, { sy: 1.35, sides: 16, rings: 12 }).torus(0.19, 0.018, '#a8741f', 2.7, RIM + 0.32, front, { rx: Math.PI / 2 }).cylinder(0.11, 0.08, GOLD, 2.7, RIM + 0.05, front).glow(2.7, RIM + 0.36, front + 0.2, '#ffb52e', 1, { flicker: 0.3 });
    s.ball(0.19, '#ffd42e', 0.02, 0.74, -2.05, { sz: 1.2, sy: 0.8, sx: 1.25 }).ball(0.12, '#ffd42e', -0.13, 0.95, -2.02).cone(0.045, 0.11, '#ff8a2a', -0.27, 0.94, -1.98, { dir: [-1, 0, 0.2], sides: 7 }).ball(0.018, '#17130f', -0.19, 0.98, -1.92, { sides: 6, rings: 5 });
    for (let i = 0; i < 26; i++) s.glow((rnd() - 0.5) * 5.6, 0.9 + rnd() * 2.4, back + 0.5 + rnd() * 3, ['#ff9fd0', '#8fd0ff', '#fff0a8', '#a8ffd0'][i % 4], 0.3 + rnd() * 0.28, { flicker: 0.5, drift: 0.28 });
    s.lamp(-2, 4.2, -2, '#fff1dc', 0.75, 3.6).lamp(2, 4.2, -2, '#fff1dc', 0.75, 3.6);
    s.finish({ ambient: ['#6d8494', '#4b6472'] });
  },

  requirement(s) {
    s.shell({ wall: '#8c7a94', floor: '#94704c' });
    // Mountains of things people needed to hide
    const rnd = seeded(77);
    const junk = ['#8a5a34', '#6d4a7a', '#3f6f7a', '#a5713f', '#8e2f2a', '#c29a3c', '#4a5a8a', '#5a7a4a'];
    for (let i = 0; i < 90; i++) {
      const side = i % 2 ? 1 : -1;
      const reach = rnd();
      const x = side * (1.5 + reach * 2.05);
      const top = 0.4 + reach * 2.9;
      const y = rnd() * top;
      const c = junk[Math.floor(rnd() * junk.length)];
      const z = -5.4 + rnd() * 1.6;
      if (i % 5 === 0) s.cylinder(0.2 + rnd() * 0.15, 0.4 + rnd() * 0.3, c, x, y, z, { rz: rnd() - 0.5 });
      else if (i % 7 === 0) s.ball(0.2 + rnd() * 0.12, GOLD, x, y + 0.2, z);
      else s.box(0.4 + rnd() * 0.6, 0.25 + rnd() * 0.45, 0.4 + rnd() * 0.4, c, x, y, z, { ry: rnd() * 1.4, rz: (rnd() - 0.5) * 0.5 });
    }
    // The Mirror of Erised
    s.box(1.75, 3, 0.18, GOLD, 0, 0.2, -5.6).add(new THREE.CircleGeometry(0.87, 24, 0, Math.PI), GOLD, 0, 3.2, -5.5);
    s.box(1.35, 2.7, 0.05, '#8fb4dc', 0, 0.45, -5.48, { glow: true }).add(new THREE.CircleGeometry(0.675, 24, 0, Math.PI), '#a9cbea', 0, 3.15, -5.44, { glow: true });
    for (const dx of [-0.75, 0.75]) s.cone(0.16, 0.5, GOLD, dx, 3.5, -5.5).ball(0.2, GOLD, dx, 0.2, -5.4);
    s.glow(0, 2, -5.2, '#a9cbff', 3.2, { flicker: 0.15 });
    s.lamp(0, 2.2, -3.9, '#a9c4ff', 0.7, 2.4).lamp(-2.4, 3.5, -1.8, '#ffc08a', 0.75, 3).lamp(2.4, 3.5, -1.8, '#ffc08a', 0.75, 3);
    s.finish({ ambient: ['#5f5670', '#3f384c'] });
  },

  divination(s) {
    const { r, cz } = s.room;
    s.shell({ wall: '#a0646a', floor: '#8a4a45' });
    // Drapes, a hot fire and too much incense
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.56 + (i / 8) * Math.PI * 0.88;
      s.cylinder(0.42, 4.1, i % 2 ? '#9c2f52' : '#7f2347', Math.sin(a) * (r - 0.35), 0.1, cz + Math.cos(a) * (r - 0.35), { sides: 10 });
    }
    s.fireplace(0, -4.9, '#ff7a4a', '#8f6f68');
    for (let i = 0; i < 6; i++) s.cylinder(0.09, 0.11, ['#f2e4d0', '#e6b9c4'][i % 2], -0.9 + i * 0.36, 2.2, -4.8, { r2: 0.12, sides: 10 });
    [-1.95, 0, 1.95].forEach((x, i) => {
      const c = ['#c9a4ff', '#9fd4ff', '#ffb0dc'][i];
      const z = x ? -1.2 : -0.7;
      s.cylinder(0.6, 0.8, '#b5375f', x, 0, z, { r2: 0.52, sides: 20 }).cylinder(0.64, 0.06, '#d9789a', x, 0.8, z, { sides: 20 });
      s.cylinder(0.15, 0.1, GOLD, x, 0.86, z).ball(0.25, '#e9e2ff', x, 1.16, z, { glow: true, sides: 18, rings: 12 });
      s.glow(x, 1.16, z + 0.25, c, 2, { flicker: 0.35 }).lamp(x, 1.7, z + 0.25, c, 0.4, 1.6);
    });
    s.lamp(-1.6, 3.5, -2, '#ff9f7a', 0.75, 3).lamp(1.6, 3.5, -2, '#ff9f7a', 0.75, 3);
    s.finish({ ambient: ['#6a4654', '#46303c'] });
  },

  /** Right under the Great Hall, with the same four tables: what is put on them appears upstairs. */
  kitchens(s) {
    s.shell({ wall: '#cda27a', floor: '#b08a62', floorTex: 'stone', ceiling: '#6b4a30' });
    // The great brick hearth
    s.box(3.8, 3, 0.9, '#b25d42', -3.5, 0, -5.5, { tex: 'stone' }).box(2.6, 1.75, 0.1, '#1a0f0c', -3.5, 0, -5.02, { glow: true }).box(4.2, 0.24, 1.15, DARK_WOOD, -3.5, 3, -5.45);
    for (const [dx, k] of [[-0.6, 0.8], [-0.2, 1.15], [0.25, 0.95], [0.65, 0.7]]) s.cone(0.24 * k, 1 * k, '#ffd27a', -3.5 + dx, 0.5 * k, -4.9, { glow: true });
    s.lamp(-3.5, 1.1, -3.7, '#ff8a3c', 1.3, 3.2).glow(-3.5, 0.65, -4.7, '#ff8a3c', 4.2, { flicker: 0.4 });
    s.ball(0.42, '#2b2b33', -3.5, 1.35, -4.85, { sy: 0.8 }).cylinder(0.02, 0.8, '#2b2b33', -3.5, 1.7, -4.85, { sides: 5 });
    // Copper pans, shelves of golden plates
    for (let i = 0; i < 7; i++) {
      const r = 0.36 - i * 0.025;
      const y = 3.55 - (i % 2) * 0.12;
      s.cylinder(r, 0.1, '#d07a42', -0.6 + i * 0.92, y, -5.78, { rx: Math.PI / 2, sides: 18 }).box(0.07, 0.42, 0.05, '#8a4a28', -0.6 + i * 0.92, y - r - 0.36, -5.76);
    }
    for (const y of [1.1, 2]) {
      s.box(5.6, 0.09, 0.5, DARK_WOOD, 2.4, y, -5.65);
      for (let i = 0; i < 9; i++) {
        const x = -0.1 + i * 0.62;
        if ((i + y) % 3 < 1) s.cylinder(0.2, 0.3, '#e8dcc2', x, y + 0.09, -5.6, { r2: 0.16 }).ball(0.07, '#a5713f', x, y + 0.44, -5.6);
        else if (i % 3 === 1) for (let k = 0; k < 4; k++) s.cylinder(0.22, 0.03, GOLD, x, y + 0.09 + k * 0.05, -5.6);
        else s.ball(0.2, ['#c98a4a', '#e3c26a'][i % 2], x, y + 0.26, -5.6, { sy: 0.7 });
      }
    }
    for (const [z, seed] of [[-3.5, 3], [-1.35, 8]]) {
      const rnd = seeded(seed);
      s.box(7.2, 0.12, 0.95, '#a8794a', -1.7, 0.82, z);
      for (const dx of [-3.2, 0, 3.2]) s.box(0.18, 0.82, 0.7, DARK_WOOD, -1.7 + dx, 0, z);
      for (let i = 0; i < 10; i++) {
        const x = -4.95 + i * 0.72;
        const pick = Math.floor(rnd() * 5);
        if (pick === 0) s.cylinder(0.26, 0.14, '#d9a35a', x, 0.94, z, { r2: 0.3 }).ball(0.24, '#c07a36', x, 1.08, z, { sy: 0.4 });
        if (pick === 1) s.ball(0.24, '#d9772e', x, 1.12, z, { sy: 0.8 }).cylinder(0.03, 0.1, '#4f7a3a', x, 1.28, z, { sides: 5 });
        if (pick === 2) for (let k = 0; k < 3; k++) s.ball(0.12, '#e0b070', x - 0.14 + k * 0.14, 1.02 + (k === 1 ? 0.1 : 0), z, { sx: 1.3 });
        if (pick === 3) s.cylinder(0.2, 0.36, '#7f8a97', x, 0.94, z).torus(0.2, 0.025, '#5b6570', x, 1.3, z, { rx: Math.PI / 2 });
        if (pick === 4) s.cylinder(0.24, 0.05, GOLD, x, 0.94, z).ball(0.19, '#b5613a', x, 1.08, z, { sx: 1.3, sy: 0.75 });
      }
    }
    // The fruit bowl painting that hides the door. Tickle the pear.
    s.box(1.3, 1.05, 0.08, GOLD, 4.7, 2.95, -5.86).box(1.12, 0.87, 0.04, '#4a3a2f', 4.7, 3.04, -5.8).cylinder(0.3, 0.16, '#c9a24a', 4.7, 3.14, -5.7, { r2: 0.38 });
    s.ball(0.13, '#9fc04a', 4.7, 3.46, -5.68, { sy: 1.4 }).ball(0.12, '#c8352e', 4.45, 3.4, -5.68).ball(0.12, '#e08a2e', 4.95, 3.4, -5.68);
    // Dobby's bed, and his washing: no two alike
    s.bed(DOBBYS_BED, '#7a3f8a', -2.3, '#9a6532');
    s.cylinder(0.012, 2.3, '#e9e0c9', DOBBYS_BED, 1.55, -3.75, { rz: Math.PI / 2, sides: 4 });
    ['#c62f3b', '#2f7fc4', '#e7b43c', '#3f9a5a', '#d06aa0'].forEach((c, i) => s.box(0.16, 0.34, 0.05, c, DOBBYS_BED - 0.84 + i * 0.42, 2.34, -3.75).box(0.24, 0.13, 0.05, c, DOBBYS_BED - 0.8 + i * 0.42, 2.28, -3.75));
    s.lamp(-1.5, 3.6, -2, '#ffcf8a', 0.7, 3.2).lamp(3.4, 3.4, -2, '#ffcf8a', 0.85, 3.2);
    s.finish({ ambient: ['#75593f', '#4f3a2c'] });
  },

  slytherin(s) {
    s.shell({ wall: '#5f7a6c', floor: '#566159', floorTex: 'stone', ceiling: '#2c332f', beams: false });
    // Windows look out under the lake
    for (const x of [-4.2, -1.9]) s.window(x, 1.75, 1.45, 1.35, '#2f9a7c', undefined, '#4c5a52').glow(x, 2.6, -5.6, '#4fffc0', 2.4, { flicker: 0.2 });
    s.fireplace(3.9, -5.4, '#58ff9c', '#53635b');
    s.banner('slytherin', 1, 2.9, -5.85, 0.95, 1.9);
    BUNKS.slytherin.forEach((x) => s.bed(x, HOUSES.slytherin.main, -2.3, '#3c2b22'));
    for (const x of [-2.7, 2.7]) s.cylinder(0.02, 0.8, '#7d8a84', x, 4, -2.6, { sides: 5 }).ball(0.2, '#aaffcf', x, 3.85, -2.6, { glow: true }).glow(x, 3.85, -2.5, '#6dffb0', 1.7, { flicker: 0.1 }).lamp(x, 3.5, -2.3, '#a0ffcc', 0.75, 2.9);
    s.finish({ ambient: ['#465a52', '#2c3a37'] });
  },

  hufflepuff(s) {
    s.shell({ wall: '#d9ad62', floor: '#b07c42' });
    // Round windows level with the grass, and plants everywhere
    for (const x of [-4.1, -1.6]) s.cylinder(0.78, 0.12, '#8a5a30', x, 2.6, -5.85, { rx: Math.PI / 2, sides: 28 }).add(new THREE.CircleGeometry(0.62, 28), '#8fae6a', x, 2.6, -5.72, { glow: true }).box(1.2, 0.07, 0.05, '#8a5a30', x, 2.57, -5.7).box(0.07, 1.2, 0.05, '#8a5a30', x, 2, -5.7);
    s.fireplace(3.9, -5.4, '#ffa04a', '#c08a50');
    s.banner('hufflepuff', 1, 2.9, -5.85, 0.95, 1.9);
    for (const [x, c] of [[-5, '#5f9a4a'], [-0.2, '#74b356'], [5, '#5f9a4a']]) {
      s.cylinder(0.18, 0.22, '#b5653a', x, 3.75, -2.8, { r2: 0.26 });
      for (let i = 0; i < 7; i++) s.ball(0.16, c, x + Math.sin(i * 0.9) * 0.24, 3.98 - (i % 3) * 0.2, -2.8 + Math.cos(i * 0.9) * 0.24, { sides: 8, rings: 6 });
    }
    BUNKS.hufflepuff.forEach((x) => s.bed(x, HOUSES.hufflepuff.main, -2.3, '#9a6532'));
    s.lamp(-2.7, 3.6, -2, '#ffce7a', 0.85, 3.2).lamp(2.7, 3.6, -2, '#ffce7a', 0.85, 3.2);
    s.finish({ ambient: ['#75603f', '#503f2c'] });
  },

  /** Two round dormitories, one above the other: this house has the most members. */
  gryffindor(s) {
    const { r, cz } = s.room;
    const FLOOR = s.h / 2;
    s.shell({ wall: '#b0584a', floor: '#8a4632' });
    s.cylinder(r, 0.3, '#8a4632', 0, FLOOR - 0.3, cz, { sides: 40, tex: 'planks' }).torus(r + 0.02, 0.09, GOLD, 0, FLOOR - 0.15, cz, { rx: Math.PI / 2, sides: 40 });
    s.fireplace(0, -8.1, '#ff8f3c', '#a07a62');
    for (const x of [-2.2, 2.2]) s.window(x, FLOOR + 1.9, 0.9, 1.3, '#4a5aa8', -7.95, '#a07a62');
    for (const x of [-2.4, 2.4]) s.banner('gryffindor', x, 3, -7.6, 1.05, 2.1);
    s.banner('gryffindor', 0, FLOOR + 3, -8.6, 1.05, 2.1);
    for (const y of [0, FLOOR]) {
      for (const x of [-4.1, 4.1]) s.torch(x, y + 2.7, -5.2);
      for (const x of BUNKS.gryffindor) {
        // A bed per sleeper, on both floors
        s.room.y += y;
        s.bed(x, HOUSES.gryffindor.main, -2.9, '#6b3a22');
        s.room.y -= y;
      }
      s.lamp(-1.8, y + 3.6, -2, '#ffb870', 0.85, 3.4).lamp(1.8, y + 3.6, -2, '#ffb870', 0.85, 3.4);
    }
    s.finish({ ambient: ['#6e4a48', '#4b3236'] });
  },

  ravenclaw(s) {
    s.shell({ wall: '#5f7cb5', floor: '#46568a' });
    for (const x of [-1.6, 1.6]) s.window(x, 1.9, 1.05, 1.7, '#8fb0f0', -7.7, '#b98a54');
    s.banner('ravenclaw', 0, 3.1, -8.2, 0.95, 1.9);
    // The founder in white marble
    s.cylinder(0.3, 0.5, '#d9dde6', 0, 0, -7.2).cone(0.3, 1.3, '#eef1f6', 0, 1.1, -7.2, { sides: 12 }).ball(0.18, '#eef1f6', 0, 1.8, -7.2).torus(0.17, 0.03, GOLD, 0, 1.93, -7.2, { rx: Math.PI / 2 });
    s.bookcase(-3.5, 1.1, 2.6, -5.6, 41).bookcase(3.5, 1.1, 2.6, -5.6, 43);
    const rnd = seeded(9);
    for (let i = 0; i < 22; i++) s.glow((rnd() - 0.5) * 6, 3.7 + rnd() * 0.8, -6 + rnd() * 4, '#cfe0ff', 0.22 + rnd() * 0.15, { flicker: 0.7 });
    BUNKS.ravenclaw.forEach((x) => s.bed(x, HOUSES.ravenclaw.main, -2.9, '#5b4432'));
    s.lamp(-1.7, 3.6, -2, '#cfdcff', 0.9, 3.4).lamp(1.7, 3.6, -2, '#cfdcff', 0.9, 3.4);
    s.finish({ ambient: ['#4f5c80', '#363f5c'] });
  },

  owlery(s) {
    s.shell({ wall: '#a39684', floor: '#b59a5f', floorTex: 'stone' });
    // Openings to the sky, perches, straw
    for (const x of [-1.35, 0, 1.35]) s.window(x, 2, 0.75, 0.9, '#33427f', x ? -4.65 : -5.05);
    for (const [y, z, w] of [[1.55, -4.2, 4.2], [2.9, -3.9, 4.2]]) s.cylinder(0.05, w, DARK_WOOD, 0, y - w / 2, z, { rz: Math.PI / 2, sides: 6 });
    const rnd = seeded(12);
    for (let i = 0; i < 26; i++) s.box(0.5, 0.03, 0.04, '#d9b860', (rnd() - 0.5) * 4.4, 0.01, -4 + rnd() * 3.4, { ry: rnd() * 3 });
    [[-1.6, 1.6, -4.15], [-0.8, 1.6, -4.15], [0.7, 1.6, -4.15], [1.6, 1.6, -4.15], [-1.2, 2.95, -3.85], [0.1, 2.95, -3.85], [1.3, 2.95, -3.85]].forEach(([x, y, z], i) => owl(s, OWLS[i % OWLS.length], x, y, z));
    // Hedwig has a perch of her own.
    s.cylinder(0.3, 0.06, DARK_WOOD, HEDWIGS_PERCH, 0, -1.3).cylinder(0.045, PERCH_HEIGHT, GOLD, HEDWIGS_PERCH, 0, -1.3, { sides: 8 }).cylinder(0.05, 0.95, GOLD, HEDWIGS_PERCH, PERCH_HEIGHT - 0.5, -1.3, { rz: Math.PI / 2, sides: 8 });
    s.lamp(0, 3, -1.6, '#ffd6a0', 0.95, 3);
    s.finish(CANDLE);
  },

  headmaster(s) {
    s.shell({ wall: '#a8804f', floor: '#8a5232' });
    s.cylinder(2.5, 0.28, '#93603a', 0, 0, -5.4, { sides: 28, tex: 'planks' });
    // Desk and throne
    s.box(2.9, 0.12, 0.95, '#8a5230', 0, 1.16, -4.75).box(2.6, 0.9, 0.7, '#6b3d22', 0, 0.28, -4.75).box(2.62, 0.08, 0.72, GOLD, 0, 0.7, -4.74);
    s.box(1.5, 2.9, 0.16, '#5b2b4a', 0, 0.28, -6.75).add(new THREE.CircleGeometry(0.75, 18, 0, Math.PI), '#5b2b4a', 0, 3.18, -6.66).torus(0.76, 0.05, GOLD, 0, 3.18, -6.65, { arc: Math.PI });
    s.cylinder(0.02, 0.5, '#f4f0e2', 0.95, 1.28, -4.7, { rz: -0.3, sides: 5 }).box(0.6, 0.02, 0.4, '#efe3c0', -0.1, 1.28, -4.6).cylinder(0.08, 0.1, '#2a2230', 0.75, 1.28, -4.65);
    // Fawkes on his perch
    s.cylinder(0.05, 1.7, GOLD, 2.6, 0, -4.4, { sides: 8 }).cylinder(0.04, 0.8, GOLD, 2.2, 1.7, -4.4, { rz: -Math.PI / 2, sides: 8 });
    s.ball(0.22, '#d8402a', 2.6, 2, -4.4, { sy: 1.25 }).ball(0.14, '#e8622f', 2.6, 2.34, -4.32).cone(0.045, 0.14, '#e7b43c', 2.6, 2.32, -4.14, { dir: [0, -0.2, 1] });
    for (let i = 0; i < 4; i++) s.cone(0.07, 0.85, i % 2 ? '#f0a03c' : '#c92f24', 2.5 + i * 0.07, 1.5, -4.5, { rx: Math.PI, sides: 5 });
    s.cone(0.05, 0.22, '#f0a03c', 2.6, 2.52, -4.36).glow(2.6, 2.1, -4.2, '#ff8a4a', 1.5, { flicker: 0.3 });
    // The Sorting Hat, books and silver instruments that hum
    s.bookcase(-2.75, 1.3, 2.5, -4.9, 51);
    s.cylinder(0.42, 0.06, '#6b4a2a', -2.75, 2.5, -4.8, { sides: 16 }).cone(0.27, 0.55, '#6b4a2a', -2.75, 2.82, -4.8, { sides: 10 }).cone(0.12, 0.35, '#5c3f24', -2.62, 3.15, -4.78, { dir: [0.7, 1, 0] });
    for (const [x, y] of [[-1.55, 3.55], [1.55, 3.55], [2.5, 3.5], [-2.5, 3.75]]) s.box(0.62, 0.78, 0.06, GOLD, x, y, -6.6 + Math.abs(x) * 0.7).box(0.5, 0.66, 0.07, '#3a2a3f', x, y + 0.06, -6.58 + Math.abs(x) * 0.7);
    s.ball(0.11, '#d5dbe4', -0.95, 1.4, -4.7).torus(0.17, 0.02, '#d5dbe4', -0.95, 1.42, -4.7, { ry: 0.6 }).torus(0.17, 0.02, '#d5dbe4', -0.95, 1.42, -4.7, { rx: 1.2 }).glow(-0.95, 1.4, -4.5, '#cfe0ff', 0.6);
    s.lamp(0, 3.9, -2.2, '#ffd79a', 1.15, 3.8).lamp(0, 2.6, -4, '#ffcf8a', 0.5, 2.2);
    s.finish(CANDLE);
  },

  astronomy(s) {
    const { r, cz } = s.room;
    s.cylinder(r, 0.3, '#8f8c9a', 0, -0.3, cz, { sides: 40, tex: 'stone' });
    // Battlements around the back, open sky above
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * 0.5 + (i / 12) * Math.PI;
      s.box(0.62, i % 2 ? 0.95 : 1.45, 0.26, '#8a8798', Math.sin(a) * (r - 0.15), 0, cz + Math.cos(a) * (r - 0.15), { ry: a, tex: 'stone' });
    }
    // The great brass telescope
    for (const a of [0, 2.1, 4.2]) s.cylinder(0.05, 1.5, DARK_WOOD, 1.35 + Math.sin(a) * 0.32, 0, -3.4 + Math.cos(a) * 0.32, { rx: -Math.cos(a) * 0.2, rz: Math.sin(a) * 0.2, sides: 6 });
    s.add(new THREE.CylinderGeometry(0.24, 0.16, 1.9, 16), '#c8963a', 1.5, 1.95, -3.3, { dir: [0.55, 0.8, 0.12] }).add(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 16), GOLD, 2.02, 2.7, -3.19, { dir: [0.55, 0.8, 0.12] });
    s.torus(0.5, 0.035, GOLD, -1.5, 1.35, -3.6, { ry: 0.5 }).torus(0.5, 0.035, GOLD, -1.5, 1.35, -3.6, { rx: 1.3 }).torus(0.42, 0.03, GOLD, -1.5, 1.35, -3.6, { rx: 0.7, ry: 1 }).ball(0.13, '#ffe9a8', -1.5, 1.35, -3.6, { glow: true }).cylinder(0.2, 0.85, DARK_WOOD, -1.5, 0, -3.6, { r2: 0.07 });
    s.glow(-1.5, 1.35, -3.4, '#ffd98a', 1.3);
    s.lamp(0, 2.8, -1.4, '#c9d3ff', 0.7, 3.2).lamp(-1.5, 1.8, -2.8, '#ffd98a', 0.5, 1.8);
    s.finish({ ambient: ['#5a628c', '#3a3f5c'] });
  },

  greenhouses(s) {
    const FRAME = '#e3ece4';
    const LEAF = ['#4f9a4a', '#6fb356', '#3f8a55', '#8ac05e'];
    const rnd = seeded(66);
    s.box(s.w, 0.3, DEPTH, '#a5876a', 0, -0.3, -DEPTH / 2, { tex: 'stone' });
    // Brick to the knee, then iron and glass up to a ridge
    s.box(s.w, 0.75, 0.22, '#a8553c', 0, 0, -DEPTH + 0.1, { tex: 'stone' });
    for (const side of [-1, 1]) s.box(0.22, 0.75, DEPTH, '#a8553c', side * (s.w / 2 - 0.11), 0, -DEPTH / 2, { tex: 'stone' });
    const eaves = 3.05;
    const rise = 1.5;
    const slope = Math.atan2(rise, DEPTH / 2);
    const rafter = Math.hypot(rise, DEPTH / 2);
    for (let i = 0; i <= 4; i++) {
      const x = -s.w / 2 + 0.08 + (i * (s.w - 0.16)) / 4;
      s.box(0.11, eaves - 0.75, 0.11, FRAME, x, 0.75, -DEPTH + 0.1);
      if (i % 4 === 0) s.box(0.13, eaves, 0.13, FRAME, x, 0, -0.08).box(0.09, eaves - 0.75, 0.09, FRAME, x, 0.75, -DEPTH / 2);
      for (const d of [-1, 1]) s.box(0.1, 0.1, rafter, FRAME, x, eaves + rise / 2 - 0.05, -DEPTH / 2 + (d * DEPTH) / 4, { rx: d * slope });
    }
    for (const [y, z] of [[eaves, -0.08], [eaves, -DEPTH + 0.08], [eaves + rise, -DEPTH / 2]]) s.box(s.w, 0.13, 0.13, FRAME, 0, y - 0.06, z);
    s.box(s.w, 0.07, 0.07, FRAME, 0, 1.9, -DEPTH + 0.1);
    s.glass(new THREE.PlaneGeometry(s.w, eaves - 0.75), 0, (eaves + 0.75) / 2, -DEPTH + 0.05, { opacity: 0.13 });
    for (const d of [-1, 1]) s.glass(new THREE.PlaneGeometry(s.w, rafter), 0, eaves + rise / 2, -DEPTH / 2 + (d * DEPTH) / 4, { rx: d * slope - Math.PI / 2, opacity: 0.2 });
    if (WINTER) for (const d of [-1, 1]) s.box(s.w + 0.1, 0.07, rafter * 0.42, '#b9c5e8', 0, eaves + rise * 0.8, -DEPTH / 2 + d * DEPTH * 0.1, { rx: d * slope, glow: true });
    const pot = (x, y, z, k) => { s.cylinder(0.17 * k, 0.32 * k, '#b9653c', x, y, z, { r2: 0.24 * k, sides: 12 }).cylinder(0.26 * k, 0.07 * k, '#a5552f', x, y + 0.3 * k, z, { sides: 12 }); return y + 0.37 * k; };
    const bush = (x, y, z, k) => { for (let i = 0; i < 9; i++) s.ball(0.15 * k, LEAF[i % 4], x + Math.sin(i * 2.4) * 0.2 * k, y + 0.1 + (i % 4) * 0.13 * k, z + Math.cos(i * 2.4) * 0.2 * k, { sides: 8, rings: 6 }); };
    // Potting bench at the back: mandrakes, best left asleep
    s.box(7.9, 0.1, 0.95, WOOD, 0, 0.95, -5.1);
    for (const x of [-3.7, -1.2, 1.2, 3.7]) s.box(0.12, 0.95, 0.8, DARK_WOOD, x, 0, -5.1);
    for (let i = 0; i < 8; i++) {
      const x = -3.5 + i;
      const top = pot(x, 1.05, -5, 1);
      if (i % 2) { bush(x, top, -5, 0.95); continue; }
      s.ball(0.17, '#b58a5c', x, top + 0.08, -5, { sy: 1.1 });
      for (const d of [-1, 1]) s.ball(0.025, '#2a1c12', x + d * 0.06, top + 0.12, -4.84, { sides: 6, rings: 5 });
      for (let k = 0; k < 6; k++) s.cone(0.07, 0.55, LEAF[k % 4], x + Math.sin(k) * 0.12, top + 0.45, -5 + Math.cos(k) * 0.12, { dir: [Math.sin(k) * 0.6, 1, Math.cos(k) * 0.6], sides: 5 });
    }
    // Venomous Tentacula, climbing where it likes
    for (const [x, z, k] of [[-3.6, -2.4, 1], [3.6, -2.7, 1.15]]) {
      const top = pot(x, 0, z, 1.9);
      for (let v = 0; v < 6; v++) for (let i = 0; i < 9; i++) {
        const a = v * 1.05 + i * 0.22;
        const reach = 0.12 + i * 0.085;
        s.ball(0.1 - i * 0.006, i > 6 ? '#c43a5a' : v % 2 ? '#3f7a4a' : '#5a9350', x + Math.sin(a) * reach, top + Math.sin(i * 0.36) * 1.5 * k, z + Math.cos(a) * reach, { sides: 7, rings: 5 });
      }
    }
    for (const [x, z, k] of [[-1.5, -0.75, 1.3], [1.7, -0.7, 1.15]]) bush(x, pot(x, 0, z, k), z, k);
    for (let i = 0; i < 5; i++) {
      const x = -3.2 + i * 1.6;
      s.cylinder(0.015, 0.6, '#5b6a5e', x, 3.5, -DEPTH / 2, { sides: 4 }).ball(0.22, '#a5552f', x, 3.4, -DEPTH / 2, { sy: 0.6 });
      for (let k = 0; k < 7; k++) s.ball(0.11, LEAF[k % 4], x + Math.sin(k * 0.9) * 0.24, 3.4 - (k % 3) * 0.17, -DEPTH / 2 + Math.cos(k * 0.9) * 0.24, { sides: 7, rings: 5 });
      s.glow(x + 0.8, 3.1, -2.4 - rnd(), '#ffe08a', 1, { drift: 0.12 });
    }
    for (let i = 0; i < 12; i++) s.glow(-3.9 + rnd() * 7.8, 0.8 + rnd() * 2, -4 + rnd() * 3, '#b8ff9a', 0.45, { flicker: 0.7, drift: 0.25 });
    s.lamp(-2.2, 3, -2, '#ffe6a8', 0.95, 3.2).lamp(2.2, 3, -2, '#ffe6a8', 0.95, 3.2);
    s.finish({ ambient: ['#5d7a68', '#3a4a44'] });
  },

  /** One room, and everything in it is too big. */
  hut(s) {
    s.shell({ wall: '#a58c70', floor: '#7d5f42' });
    s.fireplace(-1.3, -4.1, '#ff8f3c', '#8d8078');
    // A dragon's egg is keeping warm under the kettle.
    s.ball(0.2, '#26242c', -1.3, 0.24, -3.5, { sy: 1.3 }).ball(0.22, '#3a3a44', -1.3, 1.02, -3.6, { sy: 0.8 }).cone(0.05, 0.22, '#3a3a44', -1.08, 1.08, -3.6, { dir: [1, 0.6, 0] });
    s.window(1.2, 1.9, 0.8, 0.7, '#5b78c4', -4.55, '#6b4a30');
    // The bed, with a patchwork sheet
    const [x, z] = HAGRIDS_BED;
    s.box(2.5, 0.4, 3.1, DARK_WOOD, x, 0, z).box(2.36, 0.2, 3, '#efe8da', x, 0.4, z).box(2.6, 1.9, 0.18, DARK_WOOD, x, 0, z - 1.6).box(1.9, 0.3, 0.75, '#ffffff', x, 0.62, z - 1.05, { rx: -0.45 });
    const patch = ['#a3432f', '#4f7a5a', '#c29a3c', '#4a5f8a', '#8a4a6a'];
    for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) s.box(0.47, 0.04, 0.44, patch[(i * 2 + k) % 5], x - 0.944 + i * 0.472, 0.6, z - 0.5 + k * 0.45);
    for (const [hx, c] of [[-2, '#a8583f'], [-0.6, '#8f4636'], [0.2, '#a8583f']]) s.cylinder(0.02, 0.5, '#4a3524', hx, 3, -2.4, { sides: 5 }).ball(0.24, c, hx, 2.8, -2.4, { sy: 1.5 });
    // Fang, asleep by the fire
    s.ball(0.42, '#4a4148', -1.75, 0.3, -1.6, { sx: 1.5, sy: 0.7 }).ball(0.27, '#544a52', -1.15, 0.36, -1.15).ball(0.15, '#6a5d63', -1.05, 0.28, -0.92, { sz: 1.3 }).ball(0.05, '#17130f', -1.03, 0.32, -0.74);
    for (const d of [-1, 1]) s.ball(0.11, '#38303a', -1.15 + d * 0.23, 0.38, -1.12, { sy: 1.6, sx: 0.5 });
    s.lamp(0, 2.9, -1.8, '#ffc27a', 1.05, 3).lamp(0.3, 2, 1.6, '#ffc27a', 0.7, 2.6);
    s.finish({ ambient: ['#6b5844', '#453a34'] });
  },
};

/** Four house tables in the Great Hall. */
const TABLE = 8.4;
const TABLES = [
  { house: 'gryffindor', x: -4.95, z: -3.55 }, { house: 'hufflepuff', x: 4.95, z: -3.55 },
  { house: 'slytherin', x: -4.95, z: -1.25 }, { house: 'ravenclaw', x: 4.95, z: -1.25 },
];
/** Beds, from left to right. Gryffindor has these on each of two floors. */
const BUNKS = {
  slytherin: [-4.2, -2.1, 0, 2.1, 4.2], hufflepuff: [-4.2, -2.1, 0, 2.1, 4.2],
  gryffindor: [-3.6, -2.16, -0.72, 0.72, 2.16, 3.6], ravenclaw: [-3.24, -1.62, 0, 1.62, 3.24],
  hospital: [-4, -2, 0, 2, 4],
};
const POMFREY = 1;
const DOBBYS_BED = 4.25;
const HEDWIGS_PERCH = 1.75;
const PERCH_HEIGHT = 1.15;
const HAGRIDS_BED = [1.05, -1.9];

const OWLS = [['#f4f1ea', '#d9d4c8'], ['#8a6a48', '#c9a87c'], ['#6b6470', '#a59eae'], ['#b98a54', '#ead3a8']];
function owl(s, [back, chest], x, y, z) {
  s.ball(0.2, back, x, y + 0.24, z, { sy: 1.3 }).ball(0.15, chest, x, y + 0.2, z + 0.08, { sy: 1.2 }).ball(0.17, back, x, y + 0.56, z + 0.02);
  for (const d of [-1, 1]) s.ball(0.055, '#f7d25a', x + d * 0.07, y + 0.58, z + 0.15, { sz: 0.5, sides: 8, rings: 6 }).ball(0.028, '#17130f', x + d * 0.07, y + 0.58, z + 0.178, { sides: 6, rings: 5 }).cone(0.045, 0.1, back, x + d * 0.1, y + 0.74, z, { sides: 5 });
  s.cone(0.03, 0.07, '#e0913c', x, y + 0.52, z + 0.2, { dir: [0, -0.6, 1], sides: 5 });
}

/** Where to be in each room: spots with a pose, in the order they fill up. */
const at = (pose, z, xs, o = {}) => xs.map((x) => ({ x, z, y: 0, pose, ...o }));
/** Every other bed first, so neighbours' names have room. When all are taken, on your feet in between. */
const beds = (pose, z, xs, y = 0) => [
  ...at(pose, z, [...xs.filter((_, i) => i % 2 === 0), ...xs.filter((_, i) => i % 2)], { y: y + 0.5, reclined: 1 }),
  ...at(pose, -0.42, xs.slice(1).map((x, i) => (x + xs[i]) / 2), { y }),
];
const SPOTS = {
  entrance: at('stand', -1.1, [5.2, 8.2, 2.2, 10.4, -0.6, 6.7, 3.7]),
  library: at('read', -1.5, [-3.4, 2.4, -7.6, 7, -0.6, 4.4, -5.6]),
  potions: at('stir', -2.55, [-1.15, 1.15, -3.4, 3.4]),
  transfiguration: at('cast', -2, [0, -2.5, 2.5]),
  charms: at('cast', -1.7, [-0.9, 0.95, -2.7, 2.8]),
  dada: at('cast', -1.6, [0.2, -2, 2.2]),
  astronomy: at('gaze', -1.6, [0.35, -1.35, 1.9]),
  owlery: at('send', -1.4, [-0.6, 0.6, -1.7]),
  requirement: at('cast', -2, [0.2, -2.3, 2.6]),
  divination: [...at('gaze', -1.75, [0]), ...at('gaze', -2.2, [-1.95, 1.95])],
  trophies: at('cheer', -1.8, [0, -1.7, 1.7, -0.85, 0.85]),
  headmaster: [...at('call', -1.5, [-1.9, 1.9]), ...at('call', -0.9, [0]), ...at('call', -3, [-3.1, 3.1])],
  hospital: beds('hurt', -1.95, BUNKS.hospital).filter((b) => b.reclined || b.x !== POMFREY),
  greenhouses: at('gaze', -1.9, [0.1, -2.4, 2.5, -1.15, 1.3]),
  slytherin: beds('sleep', -1.65, BUNKS.slytherin),
  hufflepuff: beds('sleep', -1.65, BUNKS.hufflepuff),
  ravenclaw: beds('sleep', -2.25, BUNKS.ravenclaw),
  gryffindor: [...beds('sleep', -2.25, BUNKS.gryffindor).slice(0, BUNKS.gryffindor.length), ...beds('sleep', -2.25, BUNKS.gryffindor, ROOMS.gryffindor.h / 2)],
  kitchens: at('stand', -0.5, [0.6, -1.3, -3.6]),
};
/** Where the staircase leaves room for a painting, best places first. */
const GALLERY = [[0, 5.3], [0, 7.2], [1.7, 5.1], [-1.7, 6.2], [3.3, 7], [-3.3, 8.4], [1.8, 8.7], [-1.8, 9.1], [3.3, 9], [-3.3, 10.4], [0, 11.5], [-3.3, 3.2], [3.3, 2.7], [-1.8, 3], [1.8, 2.8], [-1.65, 11.8], [1.65, 11.8], [3.3, 11], [0, 3]];
/** In the Great Hall everybody sits at their own house's table. */
const SEATS = Object.fromEntries(TABLES.map(({ house, x, z }, i) => [house, at('sit', z - 0.72, (i < 2 ? [-1.3, 1.3, -3.2, 3.2, 0] : [0, -2.2, 2.2, 3.6, -3.6]).map((dx) => x + dx), { y: 0.12 })]));

/** They live here and are always in, whatever the agents do. */
export const LOCALS = [
  { id: 'hedwig', name: 'Hedwig', room: 'owlery', x: HEDWIGS_PERCH, y: PERCH_HEIGHT - 0.02, z: -1.3, pose: 'stand' },
  { id: 'dobby', name: 'Dobby', room: 'kitchens', x: 2.75, y: 0, z: -0.9, pose: 'stand' },
  { id: 'hagrid', name: 'Hagrid', room: 'hut', x: HAGRIDS_BED[0], y: 0.2, z: HAGRIDS_BED[1] + 1.1, pose: 'sit' },
  { id: 'buckbeak', name: 'Buckbeak', room: 'hut', x: -4.6, y: -0.72, z: 1.7, beast: true, size: 0.86, heading: -0.95 },
  { id: 'pomfrey', name: 'Madam Pomfrey', room: 'hospital', x: POMFREY, y: 0, z: -0.55, pose: 'stand' },
  { id: 'sprout', name: 'Professor Sprout', room: 'greenhouses', x: -3.3, y: 0, z: -0.75, pose: 'stand' },
  { id: 'filch', name: 'Filch', room: 'entrance', x: -9, y: 0, z: -1.3, pose: 'stand' },
  { id: 'norris', name: 'Mrs Norris', room: 'entrance', x: -7.75, y: 0, z: -0.75, beast: true, heading: 0.3 },
  { id: 'myrtle', name: 'Moaning Myrtle', room: 'bathroom', x: -2.3, y: 2.15, z: -3.7, pose: 'hover' },
  { id: 'nick', name: 'Nearly Headless Nick', room: 'greathall', x: 0, y: 2.35, z: -4.1, pose: 'haunt' },
];

/** Where an agent may wait for your answer, or doze while its jobs are paused. Not the dormitories, and not the rooms that mean something went wrong. */
export const HANGOUTS = ['greathall', 'entrance', 'stairs', 'library', 'potions', 'transfiguration', 'charms', 'trophies', 'requirement', 'divination', 'astronomy', 'owlery', 'greenhouses', 'kitchens', 'bathroom'];
const VISITORS = {
  greathall: at('stand', -0.7, [0, 0.9, -0.9]),
  stairs: at('stand', -0.9, [-2.4, 2.4, 0]),
  bathroom: at('stand', -0.75, [-1.3, 1.3]),
};

export function spotsIn(roomId, house, waiting) {
  if (waiting && VISITORS[roomId]) return VISITORS[roomId];
  return roomId === 'greathall' ? SEATS[house] : SPOTS[roomId] ?? VISITORS[roomId];
}

/** Elsewhere the light says whether an agent is in, so residents there stand in the half-light too. */
export const ALWAYS_LIT = new Set(['stairs', 'entrance', 'owlery', 'kitchens', 'hut', 'bathroom']);

// ---- The whole castle ----

const ahead = new THREE.Vector3();
const behind = new THREE.Vector3();

export class Castle {
  constructor() {
    this.group = new THREE.Group();
    this.glows = new Glows();
    this.spaces = {};
    this.candles = [0, 1, 2, 3].map(() => new Batch());
    this.hourglasses = {};
    this.flights = [];
    this.feathers = [];
    this.owls = [];
    this.sparks = new Sparks(this.glows);
    this.group.add(this.sparks.points);
    this.gallery = new Gallery((texture, i) => {
      const s = this.spaces.stairs;
      const [x, y] = GALLERY[i % GALLERY.length];
      const mesh = s.picture(texture, 1.3, 1.79, x, y - 0.3, -DEPTH + 0.06);
      mesh.takeDown = () => { mesh.removeFromParent(); s.materials.splice(s.materials.indexOf(mesh.material), 1); texture.dispose(); mesh.material.dispose(); mesh.geometry.dispose(); };
      return mesh;
    });
    this.untilTurn = 5;
    this.untilRocket = 4;
    this.line = new THREE.CatmullRomCurve3(LINE.map((p) => new THREE.Vector3(...p)), true, 'centripetal');
    this.line.arcLengthDivisions = 1200;

    for (const [id, build] of Object.entries(BUILD)) {
      this.spaces[id] = new Space(this, id);
      this.spaces[id].level = this.spaces[id].goal = 1;
      build(this.spaces[id]);
    }
    this.buildOutside();
    this.candleGroups = this.candles.map((b) => {
      const mesh = new THREE.Mesh(b.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
      this.group.add(mesh);
      return mesh;
    });
    this.group.add(this.glows.build());

    this.headmaster = new Figure('dumbledore');
    this.headmaster.root.scale.setScalar(FIGURE_SCALE);
    this.headmaster.root.position.set(0, ROOMS.headmaster.y + 0.28, -5.75);
    this.group.add(this.headmaster.root);
  }

  candle(s, x, y, z, set) {
    this.candles[set].cylinder(0.045, 0.42, '#f5ead0', s.room.cx + x, s.room.y + y, z, { sides: 6 });
    s.glow(x, y + 0.5, z, '#ffc465', 0.75, { drift: 0.09, phase: set * 1.6 });
  }

  fir(s, x, y, z, k) {
    s.cylinder(0.14 * k, 0.4 * k, DARK_WOOD, x, y, z);
    for (let i = 0; i < 4; i++) s.cone((1.05 - i * 0.22) * k, 1.1 * k, i % 2 ? '#2f7348' : '#286540', x, y + (0.85 + i * 0.62) * k, z, { sides: 10 });
    for (let i = 0; i < 18; i++) {
      const t = i / 18;
      const a = i * 2.4;
      const r = (1 - t) * 0.92 * k;
      s.glow(x + Math.sin(a) * r, y + (0.6 + t * 2.4) * k, z + Math.cos(a) * r, ['#ffd36d', '#ff7a6d', '#8fd0ff'][i % 3], 0.4, { flicker: 0.6 });
    }
    s.glow(x, y + 3.35 * k, z, '#ffe9a0', 1);
  }

  addHourglass(s, house, x, z) {
    const profile = [[0.02, 0], [0.46, 0.05], [0.48, 0.5], [0.4, 1.1], [0.07, 1.55], [0.4, 2], [0.48, 2.6], [0.46, 3.1], [0.02, 3.15]].map(([r, y]) => new THREE.Vector2(r, y));
    const glass = new THREE.Mesh(new THREE.LatheGeometry(profile, 20), new THREE.MeshBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: 0.2, depthWrite: false }));
    glass.position.set(s.room.cx + x, s.room.y + 0.2, z);
    const gems = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 1, 18).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: JEWEL[house] }));
    gems.position.set(s.room.cx + x, s.room.y + 0.24, z);
    gems.scale.y = 0.02;
    s.group.add(gems, glass);
    this.hourglasses[house] = { gems, goal: 0.02 };
  }

  /** The staircases like to change: each can turn about its middle and lead somewhere else. `angle` 0 climbs to the right, -π to the left. */
  addFlights(s) {
    const climb = [[-1, 7.2, 11.6, -2.1], [1, 7.2, 13, -3.7], [1, 11.6, 19.3, -2.1], [-1, 13, 19.3, -3.7]];
    climb.forEach(([side, y0, y1, z]) => {
      const b = new Batch();
      const run = 7.2;
      const steps = 17;
      for (let k = 0; k < steps; k++) {
        const x = (k / (steps - 1) - 0.5) * run;
        const y = (k / (steps - 1)) * (y1 - y0);
        b.box(run / steps + 0.06, 0.16, 1.15, k % 2 ? '#b8a082' : '#a99174', x, y - 0.16, 0);
        if (k % 2 === 0) for (const dz of [-0.55, 0.55]) b.cylinder(0.035, 0.6, '#8a6a44', x, y, dz, { sides: 6 });
      }
      const slope = Math.atan2(y1 - y0, run);
      for (const dz of [-0.55, 0.55]) b.box(Math.hypot(run, y1 - y0), 0.09, 0.09, GOLD, 0, (y1 - y0) / 2 + 0.58, dz, { rz: slope });
      const mesh = bake(b, '', { ambient: ['#8a7768', '#4a3f48'], sun: { x: -0.3, y: 0.7, z: 0.65, color: '#ffd9a8', power: 0.55 } });
      const pivot = new THREE.Group();
      const angle = side > 0 ? -Math.PI : 0;
      pivot.position.set(s.room.cx, y0, z);
      pivot.rotation.y = angle;
      pivot.add(mesh);
      s.group.add(pivot);
      s.materials.push(mesh.material);
      this.flights.push({ pivot, z, from: angle, to: angle, t: 1 });
    });
  }

  addFeathers(s) {
    const shape = new THREE.Shape().moveTo(0, -0.3).quadraticCurveTo(0.12, 0, 0, 0.3).quadraticCurveTo(-0.12, 0, 0, -0.3);
    for (let i = 0; i < 5; i++) {
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
      mesh.position.set(s.room.cx - 2.4 + i * 1.2, s.room.y + 0.3, -3.4 + (i % 2) * 0.5);
      s.group.add(mesh);
      this.feathers.push({ mesh, base: s.room.y, i });
    }
  }

  buildOutside() {
    const b = new Batch();
    const STONE = '#8c8fa8';
    const FAR_STONE = '#6a6f92';
    const SNOW = '#f6f8ff';
    const GRASS = WINTER ? '#c9d3ea' : '#3f6a4a';
    const ROCK = '#4a4f6e';
    const rnd = seeded(5);

    // ---- Walls between and around the rooms ----
    const strip = (w, h, x, y) => b.box(w, h, 0.36, STONE, x, y, 0.02, { tex: 'stone' });
    for (const [id, r] of Object.entries(ROOMS)) {
      if (r.r || id === 'greenhouses') continue;
      strip(r.x1 - r.x0 + 0.36, 0.36, r.cx, r.y - 0.33);
      strip(r.x1 - r.x0 + 0.36, 0.36, r.cx, r.y + r.h - 0.33);
      for (const x of [r.x0, r.x1]) strip(0.36, r.h, x, r.y - 0.1);
    }
    // Floors with nothing on show: solid wall, with a few lit windows
    for (const [x0, x1, y0, y1] of [[-14.8, -4.5, 11.8, 13], [-12.4, -4.5, 17.9, 19.4], [-0.5, 20.5, -2.2, 0]]) {
      b.box(x1 - x0 + 0.36, y1 - y0, DEPTH, STONE, (x0 + x1) / 2, y0 - 0.1, -DEPTH / 2 + 0.16, { tex: 'stone' });
      const rows = Math.ceil((y1 - y0) / 2.5);
      for (let row = 0; row < rows; row++) for (let x = x0 + 1.3; x < x1 - 0.8; x += 2.1) if (rnd() < 0.7 && y0 > 0) {
        const y = y0 + ((row + 0.5) * (y1 - y0)) / rows;
        b.box(0.34, 0.5, 0.06, '#ffcf7d', x, y - 0.35, 0.18, { glow: true });
        this.glows.add('', x, y - 0.1, 0.3, '#ffb85c', 0.9, { flicker: 0.1 });
      }
    }

    const cone = (x, y, z, r, h) => {
      b.add(new THREE.ConeGeometry(r, h, 28, 6), SLATE_ROOF, x, y + h / 2, z, { tex: 'slate' });
      b.cylinder(0.05, 0.7, GOLD, x, y + h - 0.1, z, { sides: 6 }).ball(0.12, GOLD, x, y + h + 0.6, z);
      if (WINTER) b.add(new THREE.ConeGeometry(r * 0.62, h * 0.6, 28, 3), SNOW, x, y + h * 0.71, z);
    };
    const merlons = (x0, x1, y, z) => {
      for (let x = x0 + 0.4; x < x1 - 0.2; x += 0.95) {
        b.box(0.5, 0.55, 0.35, STONE, x, y, z, { tex: 'stone' });
        if (WINTER) b.box(0.54, 0.08, 0.4, SNOW, x, y + 0.55, z);
      }
    };
    const lights = (x, z, r, y0, y1, k) => {
      for (let y = y0; y < y1; y += 2.1) for (const a of [-0.55, 0.45]) {
        if (rnd() > k) continue;
        const wx = x + Math.sin(a) * r, wz = z + Math.cos(a) * r;
        b.box(0.28, 0.6, 0.06, '#ffcf7d', wx, y, wz, { ry: a, glow: true });
        this.glows.add('', wx, y + 0.3, wz + 0.15, '#ffb85c', 1.1, { flicker: 0.1 });
      }
    };

    // Round towers: a shaft up to the room, a rim and a roof over it
    const bases = { gryffindor: 15.9, divination: 15.9, headmaster: 19.5, ravenclaw: 17.6, astronomy: 23.7, owlery: LAKE - 0.4 };
    for (const [id, base] of Object.entries(bases)) {
      const { cx, cz, r, y, h, roof } = ROOMS[id];
      b.add(new THREE.CylinderGeometry(r + 0.12, r - 0.05, y - base, 36, Math.ceil((y - base) / 1.5), true), STONE, cx, (y + base) / 2 - 0.15, cz, { tex: 'stone' });
      b.torus(r + 0.06, 0.17, STONE, cx, y - 0.15, cz, { rx: Math.PI / 2, sides: 40 });
      if (id !== 'headmaster' && id !== 'ravenclaw') lights(cx, cz, r + 0.05, Math.max(-3, base + 0.8), y - 0.9, 0.95);
      if (!roof) continue;
      for (const s of [-1, 1]) b.box(0.32, h, 0.5, STONE, cx + s * (r - 0.02), y, cz + 0.15, { tex: 'stone' });
      b.cylinder(r + 0.18, 0.32, STONE, cx, y + h - 0.2, cz, { sides: 40, tex: 'stone' });
      cone(cx, y + h + 0.1, cz, r + 0.5, roof);
    }
    for (const y of [2, 9]) b.torus(3.08, 0.14, STONE, ROOMS.owlery.cx, y, ROOMS.owlery.cz, { rx: Math.PI / 2, sides: 36 });

    merlons(-23, -12.6, 17.95, -0.1);
    merlons(4.6, 20.6, 16.25, -0.1);
    merlons(-12.4, -4.5, 24.05, -0.1);
    // A corner turret, and more castle behind
    b.cylinder(1.15, 17.4, STONE, 21.8, LAKE, -1.2, { sides: 24, tex: 'stone' }).torus(1.2, 0.14, STONE, 21.8, 8.8, -1.2, { rx: Math.PI / 2, sides: 24 });
    cone(21.8, 8.8, -1.2, 1.5, 3.6);
    lights(21.8, -1.2, 1.15, 1, 7.8, 0.9);
    for (const [x, z, r, top, roof] of [[-12.9, -9.5, 1.5, 27, 4.4], [-4.6, -10, 1.2, 28.6, 4], [5, -10, 1.3, 28, 4.2], [11, -10.4, 1.2, 25.6, 4], [22.6, -9, 1.9, 15.5, 4.8], [-23.6, -9.5, 1.4, 20.5, 4.2]]) {
      b.cylinder(r, top + 9, FAR_STONE, x, -9, z, { sides: 24, tex: 'stone' }).cylinder(r + 0.15, 0.35, FAR_STONE, x, top, z, { sides: 24 });
      cone(x, top + 0.3, z, r + 0.4, roof);
      lights(x, z, r, Math.max(8, top - 9), top - 0.8, 0.75);
    }
    b.box(43.5, 17.5, 1.6, '#5b6085', -1.25, LAKE, -8, { tex: 'stone' });

    // ---- The rock it stands on ----
    const rock = (x, y, z, r, c = ROCK) => b.add(new THREE.DodecahedronGeometry(r, 0), c, x, y, z, { rx: rnd() * 3, ry: rnd() * 3, sy: 0.8 });
    const cave = [-17, -8];
    b.box(cave[0] + 23.4, 3.5, 6.4, ROCK, (cave[0] - 23.4) / 2, LAKE, -3.2).box(-0.4 - cave[1], 3.5, 6.4, ROCK, (cave[1] - 0.4) / 2, LAKE, -3.2);
    b.box(9.4, 0.7, 6.4, ROCK, -12.5, -5.8, -3.2).box(9.4, 3, 0.4, '#23273f', -12.5, LAKE, -5.8);
    b.box(21.3, 1.3, 6.6, ROCK, 10.1, LAKE, -3.2);
    for (let i = 0; i < 40; i++) {
      const x = -23.5 + i * 1.43;
      if (x < cave[0] - 0.4 || x > cave[1] + 0.4) rock(x, LAKE + 0.1 + rnd() * 0.4, 0.5 + rnd() * 0.8, 0.7 + rnd() * 0.5);
    }
    for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; rock(-12.5 - Math.cos(a) * 4.7, -8 + Math.sin(a) * 2.1, 0.1, 0.62, '#565b7c'); }
    for (let i = 0; i < 22; i++) { const a = rnd() * Math.PI * 2; rock(-26.4 + Math.sin(a) * 3.4, LAKE + rnd() * 1.6, -2.4 + Math.cos(a) * 3.2, 1 + rnd() * 0.8); }
    // The boats first-years arrive in, moored under the castle
    for (const [x, z] of [[-14.7, -2.2], [-10.3, -1.4], [-12.4, -3.6], [-3.6, 2.6], [5.5, 2.9]]) {
      b.add(new THREE.SphereGeometry(0.9, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#6b4528', x, LAKE + 0.4, z, { sx: 1.25, sy: 0.55, sz: 0.55 });
      b.cylinder(0.03, 0.9, DARK_WOOD, x + 0.7, LAKE + 0.35, z, { sides: 5 });
      this.glows.add('', x + 0.7, LAKE + 1.3, z, '#ffc465', 1.7);
      this.glows.add('', x + 0.7, LAKE - 0.4, z + 0.5, '#ff9f3c', 1.6, { flicker: 0.6 });
    }

    // ---- The grounds ----
    /** Flat on top, sloping down all around. */
    const mound = (x, y, z, rx, rz, h, c = GRASS, into = b) => into.add(new THREE.LatheGeometry(SLOPE.map(([r, v]) => new THREE.Vector2(r, v)).reverse(), 40), c, x, y, z, { sx: rx, sy: h, sz: rz });
    mound(26, -1.2, -21, 30, 13, 8);
    mound(66, -1.7, -28, 46, 28, 8, WINTER ? '#aab6d6' : '#2f5240');
    mound(38.5, -2.75, -5, 11, 9.5, 6.5);
    // The terrace the greenhouses stand on
    b.box(12.1, 8.2, 7.6, ROCK, 27.1, LAKE, -3.5, { tex: 'stone' }).box(12.3, 0.2, 7.9, GRASS, 27.1, -0.5, -3.5);
    for (let i = 0; i < 24; i++) rock(22.5 + rnd() * 21, LAKE + rnd() * 2.6, 0.9 + rnd() * 1.6, 1 + rnd() * 0.9);

    const light = { ambient: ['#7680b0', '#2f3458'], sun: { x: -0.5, y: 0.6, z: 0.62, color: '#d2d8ff', power: 0.95 } };
    this.buildHut(b, { SNOW, GRASS, mound });
    this.buildCrag(b, { SNOW });
    mound(...WILLOW, 6, 4.4, 2.9);
    this.willow = new Willow({ glows: this.glows, sparks: this.sparks, winter: WINTER });
    this.willow.root.position.set(...WILLOW);
    this.willow.root.scale.setScalar(1.08);
    this.horntail = new Horntail({ nest: NEST, perch: PERCH, glows: this.glows, sparks: this.sparks });
    this.group.add(this.willow.root, this.horntail.root);
    this.buildLine(b, { SNOW, STONE: FAR_STONE });
    this.buildTrain({ SNOW });
    this.buildPitch(b, { SNOW, GRASS, mound, rnd });
    this.buildVillage({ SNOW, GRASS, mound, light });
    this.buildForest(b, { SNOW, rnd });

    // Hills and mountains
    for (const [x, sx, sy, c] of [[-104, 40, 34, '#262c5a'], [-58, 46, 27, '#2b3263'], [-8, 52, 22, '#262c5a'], [50, 54, 23, '#2b3163'], [100, 46, 30, '#262c5a']]) {
      const z = x % 3 ? -82 : -86;
      b.add(new THREE.ConeGeometry(1, 2, 7, 4), c, x, -9 + sy / 2, z, { sx, sy: sy * 0.75, sz: 9, ry: (x % 7) * 0.05 });
      b.add(new THREE.ConeGeometry(1, 2, 7, 2), '#6c79b2', x, -9 + sy * 1.045, z, { sx: sx * 0.3, sy: sy * 0.23, sz: 2.9, ry: (x % 7) * 0.05 });
    }
    for (const key of b.layers.keys()) this.group.add(bake(b, key, light));

    const lake = new THREE.Mesh(new THREE.PlaneGeometry(420, 160).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: canvasTexture(256, 256, (g) => {
        g.fillStyle = '#131d49'; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(130,150,225,${0.05 + rnd() * 0.16})`; g.fillRect(rnd() * 256, rnd() * 256, 8 + rnd() * 34, 1.4); }
      }),
    }));
    lake.material.map.wrapS = lake.material.map.wrapT = THREE.RepeatWrapping;
    lake.material.map.repeat.set(26, 10);
    lake.position.set(0, LAKE, 0);
    this.lake = lake;
    this.group.add(lake);

    const sky = new THREE.Mesh(new THREE.PlaneGeometry(460, 211), new THREE.MeshBasicMaterial({
      map: canvasTexture(16, 512, (g, w, h) => {
        const grade = g.createLinearGradient(0, 0, 0, h);
        for (const [stop, c] of [[0, '#070a24'], [0.3, '#121a49'], [0.46, '#2d3274'], [0.56, '#6a5191'], [0.63, '#b97c94'], [0.66, '#131d49'], [1, '#0b1030']]) grade.addColorStop(stop, c);
        g.fillStyle = grade; g.fillRect(0, 0, w, h);
      }),
    }));
    sky.position.set(0, 24, -95);
    this.group.add(sky);
    for (let i = 0; i < 420; i++) this.glows.add('', (rnd() - 0.5) * 330, 14 + rnd() * 90, -93, i % 9 ? '#cdd6ff' : '#ffe2b8', 0.55 + rnd() ** 3 * 1.35, { flicker: 0.5 });
    const [mx, my] = [-58, 39];
    const moon = new Batch().add(new THREE.CircleGeometry(3.3, 40), '#fdf3d3', mx, my, -92);
    for (const [x, y, r] of [[-1.1, 0.9, 0.7], [1, -0.8, 0.57], [0.4, 1.6, 0.35], [-0.8, -1.4, 0.45], [1.8, 0.6, 0.28]]) moon.add(new THREE.CircleGeometry(r, 20), '#e6d6ad', mx + x, my + y, -91.9);
    this.group.add(new THREE.Mesh(moon.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })));
    this.glows.add('', mx, my, -92.5, '#4d4868', 22, { flicker: 0 });

    if (WINTER) {
      const n = 760;
      const flakes = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) flakes.set([(rnd() - 0.5) * 116, rnd() * 46 - 9, 1.5 + rnd() * 16], i * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(flakes, 3));
      this.snow = new THREE.Points(g, new THREE.PointsMaterial({ map: spotTexture('255,255,255', 1), size: 0.3, transparent: true, opacity: 0.8, depthWrite: false }));
      this.group.add(this.snow);
    }
  }

  /** The Horntail's rock, and the nest on it. One of the eggs is not hers. */
  buildCrag(b, { SNOW }) {
    const { x, z, top } = CRAG;
    const rnd = seeded(41);
    const ROCK = ['#565b7c', '#646a8c', '#4a4f6e'];
    b.cylinder(5.2, top + 2.4, ROCK[2], x, -2.6, z, { r2: 3.1, sides: 9 });
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2, up = rnd();
      const r = 5.1 - up * 2.1;
      b.add(new THREE.DodecahedronGeometry(0.8 + rnd() * 0.9, 0), ROCK[i % 3], x + Math.sin(a) * r, -2 + up * (top + 1.4), z + Math.cos(a) * r, { rx: rnd() * 3, ry: rnd() * 3, sy: 1.15 });
    }
    for (let i = 0; i < 9; i++) { const a = i * 0.7; b.add(new THREE.DodecahedronGeometry(0.75 + rnd() * 0.4, 0), WINTER ? SNOW : '#7a80a4', x + Math.sin(a) * 3.1, top - 0.35, z + Math.cos(a) * 3.1, { ry: rnd() * 3, sy: 0.55 }); }
    b.cylinder(3.3, 0.3, WINTER ? SNOW : '#5f6488', x, top - 0.28, z, { sides: 18 });
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, r = 2.45 + (rnd() - 0.5) * 0.8;
      b.box(1.5, 0.1, 0.1, ['#5c4636', '#7a5d44', '#473629'][i % 3], x + Math.sin(a) * r, top + rnd() * 0.5, z + Math.cos(a) * r, { ry: a + (rnd() - 0.5) * 0.9, rz: (rnd() - 0.5) * 0.5 });
    }
    for (const [dx, dz, c] of [[-1.7, 1.35, '#8b8f96'], [-1.1, 1.75, '#7d8188'], [-0.35, 1.9, GOLD], [0.45, 1.8, '#8b8f96']]) b.ball(0.34, c, x + dx, top + 0.38, z + dz, { sy: 1.3, sides: 14, rings: 10, glow: c === GOLD });
    this.glows.add('', x - 0.35, top + 0.5, z + 2.2, '#ffc24a', 1.5, { flicker: 0.3 });
  }

  /** The outside of Hagrid's hut: thatch, a crooked chimney, and the pumpkin patch. */
  buildHut(b, { SNOW, GRASS, mound }) {
    const { cx, cz, r, y, h } = ROOMS.hut;
    // Buckbeak's corner, below the greenhouses
    mound(31.4, -3.34, 1.7, 4.5, 3.05, 5.4, '#4a4f6e');
    b.add(new THREE.CylinderGeometry(1, 1.06, 0.16, 36), GRASS, 31.4, -3.4, 1.7, { sx: 3.75, sz: 2.5 });
    const crag = seeded(23);
    for (let i = 0; i < 15; i++) { const a = -1.7 + (i / 14) * 3.4; b.add(new THREE.DodecahedronGeometry(0.75 + crag() * 0.6, 0), '#4a4f6e', 31.4 + Math.sin(a) * 4.1, -5.1 - crag() * 2.4, 1.7 + Math.cos(a) * 2.9, { rx: crag() * 3, ry: crag() * 3, sy: 0.8 }); }
    for (let i = 0; i < 6; i++) b.box(0.15, 1.25, 0.15, '#6b4a30', 28.4 + i * 0.95, -3.4, 0.62, { rz: [0.05, -0.04, 0.02, 0.06, -0.05, 0.03][i] });
    for (const dy of [0.4, 0.85]) b.box(5, 0.12, 0.08, '#7d5a3a', 30.8, -3.4 + dy, 0.72, { rz: 0.012 });
    const hay = seeded(17);
    for (let i = 0; i < 34; i++) b.box(0.62, 0.04, 0.05, i % 2 ? '#d9b860' : '#c49f48', 33.2 + (hay() - 0.5) * 1.3, -3.34 + hay() * 0.3, 2.5 + (hay() - 0.5) * 0.9, { ry: hay() * 3, rz: (hay() - 0.5) * 0.5 });
    b.cylinder(r + 0.5, 0.3, '#7d7a86', cx, y - 0.32, cz, { sides: 30, tex: 'stone' });
    for (const s of [-1, 1]) b.box(0.34, h - 0.4, 0.5, '#8a7f78', cx + s * (r - 0.02), y, cz + 0.15, { tex: 'stone' }).cylinder(0.13, h - 0.5, DARK_WOOD, cx + s * 2.2, y, cz + 2.55, { sides: 8 });
    const top = y + h - 0.55;
    b.add(new THREE.ConeGeometry(r + 0.75, 3.4, 30, 8, true), '#a98a54', cx, top + 1.7, cz, { tex: 'thatch' });
    b.torus(r + 0.7, 0.13, '#8f7344', cx, top + 0.05, cz, { rx: Math.PI / 2, sides: 34 });
    if (WINTER) b.add(new THREE.ConeGeometry(r * 0.72, 2.05, 30, 4), SNOW, cx, top + 2.5, cz);
    b.box(0.7, 2.7, 0.7, '#7d7782', cx + 1.5, top + 0.7, cz - 0.9, { tex: 'stone', rz: -0.06 }).box(0.9, 0.18, 0.9, '#6b6570', cx + 1.58, top + 3.35, cz - 0.9);
    for (let i = 0; i < 6; i++) this.glows.add('', cx + 1.6 + i * 0.28, top + 4 + i * 0.75, cz - 0.9, '#3a4166', 1.6 + i * 0.55, { flicker: 0.15, drift: 0.2 });
    // Pumpkins as big as the first-years
    for (const [dx, dz, k] of [[6.1, 0.5, 0.52], [3.6, 2.2, 0.3], [3.5, 0.9, 0.62], [4.5, 0.2, 0.46], [2.6, 1.9, 0.4], [5.1, 1.3, 0.34]]) {
      const [x, z] = [cx + dx, cz + 2.6 + dz];
      for (let i = 0; i < 6; i++) b.ball(k * 0.62, i % 2 ? '#e07f2c' : '#cf6f24', x + Math.sin(i * 1.047) * k * 0.45, y - 0.2 + k * 0.62, z + Math.cos(i * 1.047) * k * 0.45, { sy: 1.1, sides: 9, rings: 7 });
      b.cylinder(k * 0.12, k * 0.45, '#5f7a3a', x, y - 0.2 + k * 1.2, z, { sides: 6, rz: 0.25 });
      if (WINTER) b.ball(k * 0.55, SNOW, x, y - 0.2 + k * 1.12, z, { sy: 0.3, sides: 10 });
    }
    b.cylinder(0.05, 1.7, DARK_WOOD, cx - 2.75, y, cz + 3.1, { sides: 6 }).box(0.3, 0.4, 0.3, '#ffcf7d', cx - 2.75, y + 1.7, cz + 3.1, { glow: true });
    this.glows.add('', cx - 2.75, y + 1.9, cz + 3.35, '#ffb85c', 2.6);
  }

  /** The Quidditch pitch slopes a little towards the viewer, so there is something to see. */
  buildPitch(b, { SNOW, GRASS, mound }) {
    const [px, py, pz] = [-42.6, -2.2, -23];
    const TILT = 0.15;
    const ground = (z) => py - (z - pz) * TILT;
    mound(px - 8, py - 1.6, pz - 1, 30, 21, 9);
    b.add(new THREE.LatheGeometry([[1.16, -0.35], [1.1, -0.02], [0.001, -0.02]].map(([r, y]) => new THREE.Vector2(r, y)), 44), GRASS, px, py, pz, { sx: 7.6, sy: 3, sz: 10.4, rx: TILT });
    b.add(new THREE.CylinderGeometry(1, 1, 0.12, 48, 1), WINTER ? '#7fae76' : '#58a054', px, py, pz, { sx: 7.6, sz: 10.4, rx: TILT, tex: 'turf' });
    const line = (r, sx, sz) => b.add(new THREE.TorusGeometry(r, 0.09 / Math.min(sx, sz), 4, 48).rotateX(Math.PI / 2), '#f4f7ff', px, py + 0.1, pz, { sx, sz, rx: TILT });
    line(0.94, 7.6, 10.4);
    line(0.16, 7.6, 7.6);
    // Three golden hoops at each end
    for (const z of [pz + 7.6, pz - 7.6]) for (const [dx, h] of [[-1.9, 4.6], [0, 6], [1.9, 4.6]]) {
      b.cylinder(0.11, h, GOLD, px + dx, ground(z), z, { sides: 8 }).torus(0.82, 0.12, '#ffd766', px + dx, ground(z) + h + 0.8, z, { sides: 26 });
    }
    // Towers in house colors around the back and sides, benches full of scarves in between
    const houses = Object.values(HOUSES);
    const towers = 9;
    for (let i = 0; i < towers; i++) {
      const a = Math.PI * (0.36 + (i / (towers - 1)) * 1.28);
      const x = px + Math.sin(a) * 9.6, z = pz + Math.cos(a) * 12.4;
      const y = ground(z) - 0.8;
      const h = 5.6 + (i % 2) * 1.5;
      const { main, second } = houses[i % 4];
      b.box(0.28, h, 0.28, DARK_WOOD, x - 0.9, y, z).box(0.28, h, 0.28, DARK_WOOD, x + 0.9, y, z);
      for (let k = 0; k < 5; k++) b.box(0.44, h - 1.2, 1.8, k % 2 ? second : main, x - 0.88 + k * 0.44, y + 1.2, z);
      b.box(2.6, 0.22, 2.2, '#8a5f3a', x, y + h, z).box(2.6, 0.5, 0.12, main, x, y + h + 0.2, z + 1.05);
      for (let k = 0; k < 4; k++) b.ball(0.2, ['#f0c9a4', '#c58f68', '#e8b48e', '#8a5a3c'][(i + k) % 4], x - 0.8 + k * 0.53, y + h + 0.85, z + 0.5, { sides: 8, rings: 6 }).ball(0.23, k % 2 ? second : main, x - 0.8 + k * 0.53, y + h + 0.5, z + 0.5, { sides: 8, rings: 6 });
      for (const s of [-1, 1]) b.cylinder(0.07, 1.5, DARK_WOOD, x + s * 1.15, y + h, z + 0.9, { sides: 6 }).cylinder(0.07, 1.5, DARK_WOOD, x + s * 1.15, y + h, z - 0.9, { sides: 6 });
      b.cone(1.95, 2, main, x, y + h + 2.5, z, { sides: 4, ry: Math.PI / 4 });
      if (WINTER) b.cone(1.15, 1.2, SNOW, x, y + h + 2.97, z, { sides: 4, ry: Math.PI / 4 });
      b.cylinder(0.04, 1.2, GOLD, x, y + h + 3.4, z, { sides: 5 }).box(0.85, 0.42, 0.04, second, x + 0.45, y + h + 4.1, z);
      this.glows.add('', x, y + h + 1.3, z + 1.3, '#ffb85c', 1.7);
      if (i === towers - 1) continue;
      const a2 = a + (Math.PI * 1.28) / (towers - 1) / 2;
      const bx = px + Math.sin(a2) * 9.4, bz = pz + Math.cos(a2) * 12;
      const turn = Math.atan2(px - bx, pz - bz);
      for (let row = 0; row < 3; row++) {
        const back = row * 0.75;
        const rx = bx - Math.sin(turn) * back, rz = bz - Math.cos(turn) * back;
        b.box(3.4, 0.9 + row * 0.75, 0.8, '#7a5636', rx, ground(bz) - 0.7, rz, { ry: turn });
        for (let k = 0; k < 6; k++) {
          const u = -1.4 + k * 0.56;
          b.ball(0.24, [houses[i % 4].main, houses[(i + 1) % 4].second][(k + row) % 2], rx + Math.cos(turn) * u, ground(bz) + 0.42 + row * 0.75, rz - Math.sin(turn) * u, { sides: 7, rings: 5 });
          b.ball(0.17, ['#f0c9a4', '#c58f68', '#8a5a3c'][(k + row + i) % 3], rx + Math.cos(turn) * u, ground(bz) + 0.75 + row * 0.75, rz - Math.sin(turn) * u, { sides: 7, rings: 5 });
        }
      }
    }
  }

  /** Track on a stone viaduct; where the ground is close, only the top of it shows. */
  buildLine(b, { SNOW, STONE }) {
    const length = this.line.getLength();
    const bays = Math.round(length / 4.4);
    const bottom = LAKE - 0.5;
    const points = this.line.getSpacedPoints(bays);
    for (let i = 0; i < bays; i++) {
      const [p, q] = [points[i], points[i + 1]];
      const l = Math.hypot(q.x - p.x, q.z - p.z);
      const [x, y, z] = [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2];
      const ry = Math.atan2(p.z - q.z, q.x - p.x);
      const rz = Math.atan2(q.y - p.y, l);
      const wall = new THREE.Shape([[-l / 2 - 0.06, bottom - y], [l / 2 + 0.06, bottom - y], [l / 2 + 0.06, q.y - y], [-l / 2 - 0.06, p.y - y]].map(([u, w]) => new THREE.Vector2(u, w)));
      const r = l / 2 - 0.62;
      const spring = Math.min(p.y, q.y) - y - 0.75 - r;
      if (spring > bottom - y + 0.5) wall.holes.push(new THREE.Path().moveTo(-r, bottom - y + 0.01).lineTo(-r, spring).absarc(0, spring, r, Math.PI, 0, true).lineTo(r, bottom - y + 0.01).closePath());
      b.add(new THREE.ExtrudeGeometry(wall, { depth: 2.2, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -1.1), STONE, x, y, z, { ry, tex: 'stone' });
      const flat = (h, d, color, up, out) => b.add(new THREE.BoxGeometry(l + 0.12, h, d).translate(0, up, out), color, x, y, z, { ry, rz });
      flat(0.05, 2.24, WINTER ? SNOW : '#7d766e', 0.02, 0);
      for (const s of [-1, 1]) { flat(0.09, 0.08, '#9aa0b5', 0.14, s * 0.55); flat(0.22, 0.16, STONE, 0.06, s * 1.12); }
      for (let k = 0; k < 5; k++) b.add(new THREE.BoxGeometry(0.26, 0.07, 1.7).translate(-l / 2 + ((k + 0.5) * l) / 5, 0.07, 0), DARK_WOOD, x, y, z, { ry, rz });
    }
  }

  /** The Hogwarts Express. Every carriage is built around its own middle, with x pointing forwards, and then follows the line. */
  buildTrain({ SNOW }) {
    const RED = '#a3202c', DARK_RED = '#7f1822', BLACK = '#1d1b26', WARM = '#ffd98a';
    const SIDES = [-1, 1];
    const light = { ambient: ['#7680b0', '#3a3e62'], lamps: SIDES.map((s) => ({ x: 0, y: 5, z: s * 7, color: '#d2d8ff', power: 1.05, r: 9 })) };
    const name = canvasTexture(640, 74, (g, w, h) => {
      g.fillStyle = DARK_RED; g.fillRect(0, 0, w, h);
      g.strokeStyle = g.fillStyle = '#f2c86a'; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12);
      g.font = 'bold 47px Palatino, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Hogwarts Express', w / 2, h * 0.54);
    });
    const plate = new THREE.MeshBasicMaterial({ map: name });

    const vehicle = (build, glows) => {
      const b = new Batch();
      build(b, (x, r) => {
        for (const s of SIDES) b.cylinder(r, 0.1, BLACK, x, 0.13 + r, s * 0.62, { rx: Math.PI / 2, sides: 18 }).torus(r * 0.86, 0.035, RED, x, 0.18 + r, s * 0.7, { sides: 18 }).ball(r * 0.22, GOLD, x, 0.18 + r, s * 0.7);
      });
      const group = new THREE.Group();
      group.rotation.order = 'YXZ';
      for (const key of b.layers.keys()) group.add(bake(b, key, light));
      if (glows) group.add(this.glows.cloud(glows.map(([x, y, z, c, size], i) => ({ x, y, z, c: new THREE.Color(c), size, flicker: 0.08, drift: 0, phase: i * 1.7 }))));
      return group;
    };

    const engine = vehicle((b, wheels) => {
      const rod = (r, l, c, x, y) => b.cylinder(r, l, c, x, y - l / 2, 0, { rz: Math.PI / 2, sides: 20 });
      rod(0.6, 3, RED, 0, 1.5); rod(0.63, 0.7, BLACK, 1.75, 1.5); rod(0.5, 0.05, '#34313f', 2.13, 1.5); rod(0.12, 0.1, GOLD, 2.16, 1.5);
      for (const x of [1.35, 0.4, -0.6, -1.4]) rod(0.62, 0.07, GOLD, x, 1.5);
      b.box(4.4, 0.24, 1.3, BLACK, 0.2, 0.7, 0).box(0.14, 0.44, 1.5, RED, 2.45, 0.6, 0);
      for (const s of SIDES) b.cylinder(0.14, 0.2, BLACK, 2.6, 0.72, s * 0.5, { rz: Math.PI / 2, sides: 10 }).box(1.4, 0.34, 0.08, RED, 0.2, 0.92, s * 0.66).box(1.42, 0.05, 0.1, GOLD, 0.2, 1.24, s * 0.66);
      b.cylinder(0.17, 0.62, BLACK, 1.7, 2.02, 0, { r2: 0.22 }).cylinder(0.27, 0.09, GOLD, 1.7, 2.62, 0).ball(0.26, GOLD, 0.1, 2.12, 0).cylinder(0.12, 0.26, GOLD, -0.8, 2.05, 0);
      b.box(1.5, 1.75, 1.4, RED, -2.1, 0.75, 0).box(1.8, 0.12, 1.6, WINTER ? SNOW : BLACK, -2.1, 2.5, 0);
      for (const s of SIDES) b.box(0.62, 0.62, 0.05, WARM, -2.1, 1.6, s * 0.7, { glow: true });
      for (const x of [1.8, 1.2]) wheels(x, 0.27);
      for (const x of [0.2, -0.9, -2]) wheels(x, 0.45);
      b.cylinder(0.13, 0.12, '#fff3c8', 2.3, 2.1, 0, { rz: Math.PI / 2, glow: true, sides: 12 });
    }, [[2.6, 2.1, 0, '#ffe2a0', 3.2], [-2.1, 1.9, 0.9, '#ff9f3f', 1.6], [-2.1, 1.9, -0.9, '#ff9f3f', 1.6]]);
    // The rods between the driving wheels go round with them.
    const rods = new Batch();
    for (const s of SIDES) rods.box(2.3, 0.09, 0.06, '#c9ccd8', -0.9, 0.58, s * 0.78);
    this.rods = bake(rods, '', light);
    engine.add(this.rods);

    const tender = vehicle((b, wheels) => {
      b.box(1.9, 1.15, 1.35, RED, 0, 0.6, 0).box(1.6, 0.25, 1.05, '#17151d', 0, 1.75, 0).box(1.9, 0.05, 1.37, GOLD, 0, 1.55, 0);
      for (const x of [-0.55, 0.55]) wheels(x, 0.27);
    });
    const coach = vehicle((b, wheels) => {
      b.box(5.7, 1.65, 1.4, RED, 0, 0.55, 0).box(5.72, 0.62, 1.42, DARK_RED, 0, 0.55, 0).box(5.74, 0.05, 1.44, GOLD, 0, 1.17, 0).box(5.74, 0.05, 1.44, GOLD, 0, 2.08, 0);
      b.box(5.9, 0.16, 1.6, WINTER ? SNOW : '#3a3444', 0, 2.2, 0).box(0.5, 0.2, 0.8, BLACK, 3.05, 0.6, 0);
      const faces = ['#f0c9a4', '#c58f68', '#e8b48e', '#8a5a3c'];
      for (const s of SIDES) {
        for (let i = 0; i < 7; i++) b.box(0.54, 0.6, 0.05, WARM, -2.34 + i * 0.78, 1.32, s * 0.7, { glow: true });
        for (const i of [1, 4, 5]) b.ball(0.15, faces[(i + s + 1) % 4], -2.34 + i * 0.78, 1.55, s * 0.72, { sz: 0.4, sides: 8 }).ball(0.16, ['#3a2a20', '#cf5a28', '#e2c98a'][i % 3], -2.34 + i * 0.78, 1.62, s * 0.7, { sz: 0.3, sides: 8 });
      }
      for (const x of [-2.2, -1.5, 1.5, 2.2]) wheels(x, 0.25);
    }, SIDES.flatMap((s) => [-1.4, 1.4].map((x) => [x, 1.6, s * 0.95, '#ff9f3f', 2.2])));
    for (const s of SIDES) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.3), plate);
      sign.position.set(0, 0.86, s * 0.74);
      sign.rotation.y = s > 0 ? 0 : Math.PI;
      coach.add(sign);
    }

    // How far each one's middle is behind the engine's, and how far apart its wheels are
    this.train = [[engine, 0, 1.6], [tender, 3.95, 0.55], ...[7.8, 13.9, 20, 26.1].map((back, i) => [i ? coach.clone() : coach, back, 1.9])].map(([group, back, reach]) => {
      this.group.add(group);
      return { group, back, reach };
    });
    this.puffs = Array.from({ length: 18 }, () => ({ x: 0, y: -50, z: 0, age: 1 }));
    this.steam = this.glows.cloud(this.puffs.map((p, i) => ({ ...p, c: new THREE.Color('#343b60'), size: 1, flicker: 0.05, drift: 0, phase: i })));
    this.group.add(this.steam);
    this.lap = this.line.getLength();
    this.travelled = 30; // at the station when the page opens
    this.steamClock = 0;
    this.runTrain(0);
  }

  runTrain(dt) {
    this.travelled = (this.travelled + dt * TRAIN_SPEED) % this.lap;
    const at = (d, to) => this.line.getPointAt((((this.travelled - d) / this.lap) % 1 + 1) % 1, to);
    for (const { group, back, reach } of this.train) {
      at(back - reach, ahead);
      at(back + reach, behind);
      group.position.addVectors(ahead, behind).multiplyScalar(0.5);
      group.rotation.y = Math.atan2(behind.z - ahead.z, ahead.x - behind.x);
      group.rotation.z = Math.atan2(ahead.y - behind.y, Math.hypot(ahead.x - behind.x, ahead.z - behind.z));
    }
    const turn = -this.travelled / 0.45;
    this.rods.position.set(Math.cos(turn) * 0.17, Math.sin(turn) * 0.17, 0);

    // Steam stays where it left the chimney, and rises.
    this.steamClock += dt / 2.6;
    const { position, info, level } = this.steam.geometry.attributes;
    this.puffs.forEach((p, i) => {
      const age = (this.steamClock + i / this.puffs.length) % 1;
      if (age < p.age && dt) {
        this.train[0].group.localToWorld(ahead.set(1.7, 2.75, 0));
        this.group.worldToLocal(ahead);
        Object.assign(p, { x: ahead.x, y: ahead.y, z: ahead.z });
      }
      p.age = age;
      position.setXYZ(i, p.x + Math.sin(i * 2.4) * age * 0.5, p.y + age * 2.6, p.z);
      info.setX(i, 0.8 + age * 2.2);
      level.setX(i, Math.min(1, age * 8) * (1 - age));
    });
    position.needsUpdate = info.needsUpdate = level.needsUpdate = true;
  }

  /** Hogsmeade in one piece: shops on the High Street, cottages behind, the station in front, and the Shrieking Shack by itself on the hill. */
  buildVillage({ SNOW, GRASS, mound, light }) {
    const [vx, vy, vz] = [-57, 0.6, -60];
    // Everything below is measured from the village square.
    const v = new Batch();
    const rnd = seeded(42);
    const lamps = [];
    const glow = (x, y, z, c, size, o) => this.glows.add('', vx + x, vy + y, vz + z, c, size, o);
    const ground = (x, z) => slopeAt(Math.hypot(x / 30, z / 18)) * 11;
    const TIMBER = '#4f3426';
    const WARM = '#ffd98a';
    const WALLS = ['#d8c2a0', '#c9ab86', '#e0cfb2', '#b9977a', '#cdb494'];
    mound(0, 0, 0, 30, 18, 11, GRASS, v);

    const prism = (points, depth) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    /** Two sloping sides that hang over the walls, with snow on top. */
    const roof = (x, y, z, w, h, depth, color) => {
      const a = w / 2 + 0.42;
      const top = h + 0.42 * (h / (w / 2));
      const eave = y - 0.42 * (h / (w / 2));
      v.add(prism([[-a, 0], [0, top], [a, 0], [a - 0.3, 0], [0, top - 0.32], [0.3 - a, 0]], depth), color, x, eave, z);
      if (!WINTER) return;
      const c = a - 0.24;
      const low = top * (1 - c / a);
      v.add(prism([[-c, low], [-c, low + 0.16], [0, top + 0.26], [c, low + 0.16], [c, low], [0, top]], depth - 0.14), SNOW, x, eave, z);
      for (let i = -5; i <= 5; i++) if (i) v.cone(0.035, 0.16 + ((i * i) % 4) * 0.07, '#dbe8ff', x + (i / 5.4) * a, eave + top * (1 - Math.abs(i / 5.4)) - 0.36, z + depth / 2 - 0.04, { dir: [0, -1, 0], sides: 5 });
    };
    const chimney = (x, y, z, smoke) => {
      v.box(0.46, 1.5, 0.46, '#7b6a70', x, y, z, { tex: 'stone' }).box(0.58, 0.12, 0.58, '#5f525a', x, y + 1.5, z);
      if (WINTER) v.box(0.5, 0.1, 0.5, SNOW, x, y + 1.62, z);
      if (smoke) for (let i = 0; i < 5; i++) glow(x + i * 0.24, y + 2.1 + i * 0.62, z, '#343a5e', 1.4 + i * 0.5, { flicker: 0.15, drift: 0.2 });
    };
    /** Panes behind bars, a sill, and snow on the sill. */
    const window = (x, y, z, w, h, color = WARM, halo = 1.9) => {
      v.box(w + 0.16, h + 0.16, 0.06, TIMBER, x, y - 0.08, z).box(w, h, 0.06, color, x, y, z + 0.03, { glow: true });
      v.box(0.045, h, 0.05, TIMBER, x, y, z + 0.06).box(w, 0.045, 0.05, TIMBER, x, y + h / 2, z + 0.06).box(w + 0.26, 0.07, 0.2, TIMBER, x, y - 0.14, z + 0.06);
      if (WINTER) v.box(w + 0.24, 0.07, 0.18, SNOW, x, y - 0.07, z + 0.08);
      if (halo) glow(x, y + h / 2, z + 0.3, '#ff9f3f', halo, { flicker: 0.12 });
    };
    /** Lettering on a painted board. */
    const board = (text, w, h, x, y, z, paint, ink) => {
      const texture = canvasTexture(640, Math.round((640 * h) / w), (g, cw, ch) => {
        g.fillStyle = paint; g.fillRect(0, 0, cw, ch);
        g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(8, 8, cw - 16, ch - 16);
        let size = ch * 0.66;
        const font = () => { g.font = `bold ${size}px Palatino, Georgia, serif`; };
        for (font(); g.measureText(text).width > cw * 0.88; font()) size -= 2;
        g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, cw / 2, ch * 0.54);
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
      mesh.position.set(vx + x, vy + y, vz + z);
      this.group.add(mesh);
      v.box(w + 0.08, h + 0.08, 0.05, TIMBER, x, y - h / 2 - 0.04, z - 0.035);
    };

    // ---- Cottages up the hill ----
    let k = 0;
    for (const [z, y, xs] of [[-6.4, 2.7, [-13, -8.6, -4.2, 4.6, 9.2, 13.4]], [0, 1.1, [-15, -10.7, -6.4, 6.8, 11.3, 15.4]]]) {
      mound(0, y, z - 1, 21 - y, 7, 4, GRASS, v);
      for (const x0 of xs) {
        const x = x0 + rnd() * 0.7;
        const w = 2.9 + rnd() * 0.8, h = 2.9 + rnd() * 1.1;
        const zz = z + rnd() * 1.1;
        const wall = WALLS[k % 5];
        v.box(w, h, 3, wall, x, y - 0.4, zz).add(prism([[-w / 2, 0], [0, w * 0.62], [w / 2, 0]], 3), wall, x, y - 0.4 + h, zz);
        const top = y - 0.4 + h;
        roof(x, top, zz, w, w * 0.62, 3.6, ['#6b4a3a', '#4c5578', '#7a4a3c'][k % 3]);
        for (const dx of [-w / 2 + 0.08, 0, w / 2 - 0.08]) v.box(0.13, h, 0.07, TIMBER, x + dx, y - 0.4, zz + 1.52);
        v.box(w, 0.13, 0.08, TIMBER, x, top - 0.1, zz + 1.52);
        for (const s of [-1, 1]) window(x + s * w * 0.25, top - 1.15, zz + 1.52, 0.56, 0.72, WARM, k % 2 ? 1.7 : 0);
        window(x, top + w * 0.14, zz + 1.52, 0.42, 0.5);
        chimney(x + w * 0.27, top + w * 0.16, zz - 0.7, k % 3 === 0);
        k++;
      }
    }

    // ---- The High Street ----
    for (let x = -16; x <= 16; x += 0.8) {
      const rz = Math.atan((ground(x + 0.4, 10) - ground(x - 0.4, 10)) / 0.8), rx = Math.atan((ground(x, 8.6) - ground(x, 11.6)) / 3);
      v.box(0.9, 0.5, 3.4, WINTER ? '#a9b3d3' : '#8f8674', x, ground(x, 10) - 0.46, 10.1, { rx, rz });
      for (let i = 0; i < 3; i++) v.ball(0.13 + rnd() * 0.1, WINTER ? '#8b95ba' : '#756c5c', x + rnd() * 0.8, ground(x, 10) + 0.03, 8.7 + rnd() * 2.8, { sy: 0.25, sides: 7, rings: 4 });
    }
    const barrel = (x, z) => {
      const y = ground(x, z);
      v.cylinder(0.3, 0.42, '#8a5a34', x, y, z, { r2: 0.36 }).cylinder(0.36, 0.42, '#8a5a34', x, y + 0.42, z, { r2: 0.3 });
      for (const dy of [0.12, 0.42, 0.7]) v.torus(dy === 0.42 ? 0.365 : 0.335, 0.025, '#3a3f55', x, y + dy, z, { rx: Math.PI / 2 });
    };
    const mug = (x, y, z) => v.cylinder(0.09, 0.2, '#e0a23a', x, y, z, { sides: 9 }).ball(0.105, '#fff6e0', x, y + 0.22, z, { sy: 0.6 }).torus(0.07, 0.02, '#e0a23a', x + 0.12, y + 0.1, z);
    const parcel = (x, y, z, s, c, ribbon) => v.box(s, s * 0.8, s, c, x, y, z).box(s * 0.16, s * 0.82, s * 1.03, ribbon, x, y, z).box(s * 1.03, s * 0.82, s * 0.16, ribbon, x, y, z).ball(s * 0.14, ribbon, x, y + s * 0.88, z);

    /** `goods` fills the display window: given its left edge, bottom, front and width. */
    const shop = ({ x, w, h = 4.5, name, paint, trim, wall, ink = '#f7e3a8', tiles = '#4c5578', awning, light: lit = WARM, goods, extra }) => {
      const y = Math.min(ground(x - w / 2, 8.3), ground(x + w / 2, 8.3)) - 0.02;
      const z = 6.7, front = 8.2;
      v.box(w, h, 3, wall, x, y, z).add(prism([[-w / 2, 0], [0, w * 0.58], [w / 2, 0]], 3), wall, x, y + h, z);
      roof(x, y + h, z, w, w * 0.58, 3.8, tiles);
      chimney(x - w * 0.3, y + h + w * 0.12, z - 0.8, true);
      // Shop front
      v.box(w + 0.04, 2.5, 0.12, paint, x, y, front + 0.04).box(w + 0.16, 0.16, 0.42, trim, x, y + 2.5, front + 0.16);
      if (WINTER) v.box(w + 0.14, 0.1, 0.38, SNOW, x, y + 2.66, front + 0.16);
      for (const s of [-1, 1]) v.box(0.14, 2.5, 0.18, trim, x + s * (w / 2 - 0.05), y, front + 0.08);
      board(name, w * 0.93, 0.5, x, y + 2.2, front + 0.2, paint, ink);
      const ww = w * 0.52, left = x - w * 0.42;
      v.box(ww + 0.16, 1.26, 0.06, trim, left + ww / 2, y + 0.54, front + 0.1).box(ww, 1.1, 0.06, lit, left + ww / 2, y + 0.62, front + 0.13, { glow: true });
      for (let i = 1; i < 4; i++) v.box(0.04, 1.1, 0.04, trim, left + (ww * i) / 4, y + 0.62, front + 0.3);
      v.box(ww + 0.3, 0.09, 0.34, trim, left + ww / 2, y + 0.5, front + 0.2);
      goods?.(left, y + 0.59, front + 0.22, ww);
      if (awning) for (let i = 0; i < 8; i++) v.box((ww + 0.24) / 8, 0.05, 0.72, awning[i % 2], left - 0.12 + ((ww + 0.24) / 8) * (i + 0.5), y + 1.72, front + 0.46, { rx: 0.5 });
      // Door, with a wreath
      const door = x + w * 0.31;
      v.box(0.86, 1.86, 0.06, trim, door, y, front + 0.1).box(0.7, 1.72, 0.06, TIMBER, door, y, front + 0.13).box(0.4, 0.42, 0.04, lit, door, y + 1.14, front + 0.16, { glow: true }).ball(0.045, GOLD, door + 0.25, y + 0.85, front + 0.2).box(1, 0.1, 0.5, '#8f93ad', door, y - 0.02, front + 0.3);
      if (WINTER) v.torus(0.17, 0.055, '#2f7348', door, y + 1.32, front + 0.22, { sides: 14 }).ball(0.06, '#c62f3b', door, y + 1.15, front + 0.27);
      // Upstairs
      for (const dx of [-w / 2 + 0.07, w / 2 - 0.07]) v.box(0.14, h - 2.6, 0.07, TIMBER, x + dx, y + 2.6, front + 0.02);
      v.box(w, 0.14, 0.08, TIMBER, x, y + h - 0.08, front + 0.02);
      for (const s of [-1, 1]) {
        window(x + s * w * 0.27, y + 3.12, front + 0.02, 0.62, 0.86, lit);
        v.box(0.1, w * 0.4, 0.06, TIMBER, x + s * w * 0.16, y + h + 0.02, front + 0.01, { rz: s * 0.62 });
      }
      v.cylinder(0.26, 0.08, TIMBER, x, y + h + w * 0.2 - 0.04, front + 0.02, { rx: Math.PI / 2 }).cylinder(0.2, 0.09, lit, x, y + h + w * 0.2 - 0.045, front + 0.04, { rx: Math.PI / 2, glow: true });
      glow(left + ww / 2, y + 1.15, front + 0.7, '#ff8f2f', 2.4, { flicker: 0.1 });
      lamps.push({ x: left + ww / 2, y: y + 1.2, z: front + 1.1, color: '#ffb35c', power: 0.75, r: 1.5 });
      extra?.(x, y, front, door);
    };
    const SWEETS = ['#e2554f', '#f2c230', '#58c47a', '#4fa6e8', '#d06ad0', '#ff9a4a'];
    const shops = [
      { x: -13.4, w: 3.5, h: 4.1, name: 'Hog’s Head', paint: '#3d342e', trim: '#2a221e', wall: '#8d7c6c', ink: '#cdb98e', tiles: '#4a3d3a', light: '#d9963c',
        goods: (x, y, z, w) => { for (let i = 0; i < 5; i++) v.cylinder(0.08, 0.3 + (i % 2) * 0.12, ['#4f6b45', '#6a4a2c', '#53617a'][i % 3], x + 0.2 + (i * (w - 0.4)) / 4, y, z, { r2: 0.05, sides: 8 }); },
        extra: (x, y, z) => {
          // The boar on the sign
          v.ball(0.34, '#6b4a3a', x, y + 3.42, z + 0.3, { sy: 1.1 }).cylinder(0.17, 0.3, '#8a6250', x, y + 3.2, z + 0.62, { rx: Math.PI / 2 });
          for (const s of [-1, 1]) v.cone(0.045, 0.26, '#f4ecd8', x + s * 0.17, y + 3.36, z + 0.68, { dir: [s * 0.4, 1, 0.2], sides: 6 }).cone(0.1, 0.24, '#5a3c2e', x + s * 0.25, y + 3.78, z + 0.28, { dir: [s * 0.6, 1, 0], sides: 6 }).ball(0.045, '#17130f', x + s * 0.13, y + 3.52, z + 0.6);
          barrel(x - 1.5, z + 0.75); barrel(x - 0.75, z + 0.9);
        } },
      { x: -9.15, w: 3.7, name: 'Zonko’s Joke Shop', paint: '#d8692a', trim: '#5d3a8c', wall: WALLS[2], tiles: '#5d3a8c', awning: ['#5d3a8c', '#f2c230'],
        goods: (x, y, z, w) => { for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) v.ball(0.13, SWEETS[(i * 2 + row) % 6], x + 0.25 + row * 0.13 + i * ((w - 0.5) / 5.4), y + 0.13 + row * 0.22, z, { sides: 9 }); },
        extra: (x, y, z) => {
          // A top hat with something in it
          v.cylinder(0.62, 0.07, '#2b2238', x, y + 2.76, z + 0.32, { sides: 20 }).cylinder(0.36, 0.62, '#2b2238', x, y + 2.8, z + 0.32, { r2: 0.42, sides: 20 }).cylinder(0.385, 0.14, '#e2554f', x, y + 2.88, z + 0.32, { sides: 20 });
          for (const s of [-1, 1]) v.ball(0.08, '#f6f2ee', x + s * 0.1, y + 3.72, z + 0.32, { sy: 2.6 });
          v.ball(0.2, '#f6f2ee', x, y + 3.45, z + 0.34).ball(0.03, '#17130f', x - 0.07, y + 3.5, z + 0.53).ball(0.03, '#17130f', x + 0.07, y + 3.5, z + 0.53);
        } },
      { x: -4.8, w: 3.9, name: 'Honeydukes', paint: '#1f7a6c', trim: '#f0a3bf', wall: WALLS[0], tiles: '#8a4a5c', awning: ['#f0a3bf', '#fff4ee'],
        goods: (x, y, z, w) => {
          v.box(w, 0.04, 0.1, '#f0a3bf', x + w / 2, y + 0.48, z);
          for (let i = 0; i < 7; i++) for (const up of [0, 0.52]) v.cylinder(0.1, 0.24, SWEETS[(i + (up ? 3 : 0)) % 6], x + 0.16 + (i * (w - 0.32)) / 6, y + up, z, { sides: 9 }).cylinder(0.11, 0.05, '#fff4ee', x + 0.16 + (i * (w - 0.32)) / 6, y + up + 0.24, z, { sides: 9 });
        },
        extra: (x, y, z) => {
          // Lollipops as tall as the door
          for (const [dx, c, d] of [[-2, '#e2554f', '#fff4ee'], [0.62, '#d06ad0', '#f2c230']]) {
            v.cylinder(0.045, 1.2, '#fff4ee', x + dx, y - 0.05, z + 0.62, { sides: 7 }).cylinder(0.33, 0.1, c, x + dx, y + 1.38, z + 0.62, { rx: Math.PI / 2, sides: 20 });
            for (const r of [0.1, 0.23]) v.torus(r, 0.035, d, x + dx, y + 1.43, z + 0.68, { sides: 18 });
          }
        } },
      { x: 4.95, w: 4.5, h: 4.9, name: 'The Three Broomsticks', paint: '#6e3f22', trim: '#3f2616', wall: WALLS[1], tiles: '#7a4a3c',
        goods: (x, y, z, w) => { for (let i = 0; i < 6; i++) mug(x + 0.22 + (i * (w - 0.5)) / 5, y, z); },
        extra: (x, y, z) => {
          for (const [i, a] of [-0.75, 0, 0.75].entries()) {
            const at = (d) => [x - Math.sin(a) * d, y + 3.62 + Math.cos(a) * d];
            const [sx, sy] = at(0.1), [bx, by] = at(-0.72);
            v.cylinder(0.04, 1.4, '#c08a4e', sx, sy - 0.7, z + 0.22 + i * 0.08, { rz: a, sides: 7 }).cone(0.18, 0.55, '#d9a95c', bx, by, z + 0.22 + i * 0.08, { rz: a, sides: 9 }).torus(0.09, 0.03, '#8e2f2a', ...at(-0.48), z + 0.22 + i * 0.08, { rx: Math.PI / 2, ry: 0 });
          }
          barrel(x + 0.35, z + 0.75); mug(x + 0.25, ground(x, z) + 0.84, z + 0.75); mug(x + 0.5, ground(x, z) + 0.84, z + 0.85);
        } },
      { x: 9.35, w: 3.6, name: 'Madam Puddifoot’s', paint: '#d97a9c', trim: '#fff0f3', wall: '#f0d3d8', ink: '#fff6f0', tiles: '#a65a74', awning: ['#fff0f3', '#d97a9c'],
        goods: (x, y, z, w) => {
          v.ball(0.2, '#fff6f0', x + w / 2, y + 0.2, z).cone(0.06, 0.26, '#fff6f0', x + w / 2 - 0.27, y + 0.26, z, { dir: [-1, 0.9, 0], sides: 7 }).torus(0.1, 0.03, '#fff6f0', x + w / 2 + 0.24, y + 0.2, z).ball(0.05, '#d97a9c', x + w / 2, y + 0.44, z);
          for (const s of [-0.62, 0.62]) v.cylinder(0.05, 0.13, '#fff6f0', x + w / 2 + s, y, z, { r2: 0.11, sides: 10 }).cylinder(0.16, 0.02, '#d97a9c', x + w / 2 + s, y, z, { sides: 12 });
        },
        extra: (x, y, z) => {
          for (const [dx, dy, s] of [[0, 3.35, 0.24], [-0.3, 3.95, 0.12], [0.32, 3.9, 0.14]]) for (const side of [-1, 1]) v.ball(s * 0.62, '#e2456b', x + dx + side * s * 0.48, y + dy + s * 0.35, z + 0.12, { sz: 0.6 }).ball(s * 0.62, '#e2456b', x + dx + side * s * 0.22, y + dy - s * 0.12, z + 0.12, { sz: 0.6, sy: 1.2, rz: -side * 0.7 });
        } },
      { x: 13.55, w: 3.6, h: 4.2, name: 'Owl Post Office', paint: '#2c5a86', trim: '#1d3d5e', wall: WALLS[4],
        goods: (x, y, z, w) => { for (let i = 0; i < 4; i++) parcel(x + 0.25 + (i * (w - 0.5)) / 3, y, z, 0.26 + (i % 2) * 0.1, ['#c9a26a', '#e6dcc4', '#b98a54', '#d8c39a'][i], ['#c62f3b', '#2f7a52', '#2f5d8a', '#c62f3b'][i]); },
        extra: (x, y, z) => {
          for (const [i, dx] of [-1.45, -0.62, 0.05, 0.75, 1.4].entries()) owl(v, OWLS[i % 4], x + dx, y + 2.72, z + 0.24);
          parcel(x - 0.95, ground(x - 1, z + 0.8), z + 0.85, 0.5, '#c9a26a', '#c62f3b'); parcel(x - 0.95, ground(x - 1, z + 0.8) + 0.42, z + 0.85, 0.36, '#e6dcc4', '#2f7a52');
        } },
    ];
    shops.forEach(shop);

    // Lamp posts, with colored lights strung between them
    const posts = [-15.6, -11.3, -7, -2.6, 2.4, 7.3, 11.5, 15.7];
    const LAMP_Z = 9.7;
    posts.forEach((x, i) => {
      const y = ground(x, LAMP_Z);
      v.cylinder(0.11, 0.3, '#23263c', x, y, LAMP_Z, { sides: 8 }).cylinder(0.05, 3.1, '#23263c', x, y, LAMP_Z, { sides: 7 }).box(0.3, 0.4, 0.3, '#ffe0a0', x, y + 3.1, LAMP_Z, { glow: true }).cone(0.27, 0.24, '#23263c', x, y + 3.62, LAMP_Z, { sides: 4, ry: Math.PI / 4 });
      if (WINTER) v.ball(0.18, SNOW, x, y + 3.68, LAMP_Z, { sy: 0.5 });
      glow(x, y + 3.3, LAMP_Z + 0.2, '#ff9f3f', 1.9, { flicker: 0.1 });
      lamps.push({ x, y: y + 2.3, z: LAMP_Z + 0.4, color: '#ffb35c', power: 0.8, r: 1.7 });
      const next = posts[i + 1];
      if (next === undefined || x === -2.6) return; // not across the square
      for (let n = 1; n < 9; n++) {
        const t = n / 9;
        const c = ['#ffc93c', '#ff5a4d', '#4fd66f', '#5fb0ff'][n % 4];
        const at = [x + (next - x) * t, y + (ground(next, LAMP_Z) - y) * t + 3.6 - Math.sin(t * Math.PI) * 0.45, LAMP_Z];
        v.ball(0.06, c, ...at, { glow: true, sides: 7, rings: 5 });
        glow(...at, c, 0.5, { flicker: 0.5 });
      }
    });

    // ---- The square: clock tower, tree, snowman ----
    v.box(2.2, 9.6, 2.2, '#a59ba6', 0, 0.4, -2.6, { tex: 'stone' }).box(2.6, 0.24, 2.6, '#7d7484', 0, 6.7, -2.6).box(2.6, 0.24, 2.6, '#7d7484', 0, 9.9, -2.6).cone(1.95, 3.6, WINTER ? SNOW : SLATE_ROOF, 0, 11.9, -2.6, { sides: 4, ry: Math.PI / 4 }).cylinder(0.04, 0.9, GOLD, 0, 13.6, -2.6, { sides: 6 }).ball(0.13, GOLD, 0, 14.5, -2.6);
    v.cylinder(0.88, 0.1, '#4a3a2f', 0, 8.35, -1.5, { rx: Math.PI / 2, sides: 28 }).cylinder(0.76, 0.12, '#ffefc4', 0, 8.35, -1.48, { rx: Math.PI / 2, sides: 28, glow: true });
    for (let i = 0; i < 12; i++) v.box(0.05, 0.13, 0.03, '#3a2c22', Math.sin((i * Math.PI) / 6) * 0.63, 8.4 + Math.cos((i * Math.PI) / 6) * 0.63 - 0.065, -1.4, { rz: (-i * Math.PI) / 6, glow: true });
    v.box(0.07, 0.42, 0.03, '#3a2c22', 0.16, 8.33, -1.38, { rz: -0.9, glow: true }).box(0.05, 0.6, 0.03, '#3a2c22', 0, 8.4, -1.37, { glow: true });
    glow(0, 8.4, -1.1, '#ffcf7a', 3, { flicker: 0.05 });
    if (WINTER) {
      const [x, z] = [0, 7.6];
      v.cylinder(0.24, 0.7, DARK_WOOD, x, 0, z);
      for (let i = 0; i < 5; i++) v.cone(1.75 - i * 0.32, 1.5, i % 2 ? '#2f7348' : '#286540', x, 1.25 + i * 0.86, z, { sides: 14 }).torus(1.62 - i * 0.32, 0.07, SNOW, x, 0.56 + i * 0.86, z, { rx: Math.PI / 2, sides: 22 });
      for (let i = 0; i < 26; i++) {
        const t = i / 26, a = i * 2.4, r = 1.62 * (1 - t) + 0.12;
        v.ball(0.09, ['#c62f3b', '#e2b93b', '#4f8dff'][i % 3], x + Math.sin(a) * r, 0.75 + t * 4.1, z + Math.abs(Math.cos(a)) * r, { sides: 7, rings: 5 });
        glow(x + Math.sin(a + 0.5) * r, 0.8 + t * 4.1, z + Math.abs(Math.cos(a + 0.5)) * r + 0.1, ['#ffd36d', '#ff7a6d', '#8fd0ff'][i % 3], 0.75, { flicker: 0.6 });
      }
      v.add(new THREE.OctahedronGeometry(0.3, 0), '#ffe9a0', x, 5.65, z, { glow: true });
      glow(x, 5.65, z + 0.2, '#ffe9a0', 2.6);
      parcel(-1.2, 0, 9, 0.5, '#c62f3b', '#f2e6c0'); parcel(-0.6, 0, 9.35, 0.36, '#2f5d8a', '#e2b93b'); parcel(1.15, 0, 9.1, 0.56, '#2f7a52', '#c62f3b');
      // A snowman in somebody's scarf
      const [sx, sz] = [-12.3, 10.6];
      const sy = ground(sx, sz);
      v.ball(0.46, SNOW, sx, sy + 0.38, sz).ball(0.33, SNOW, sx, sy + 0.98, sz).ball(0.23, SNOW, sx, sy + 1.44, sz).cone(0.05, 0.3, '#e8842c', sx, sy + 1.44, sz + 0.34, { dir: [0, -0.1, 1], sides: 6 });
      v.torus(0.23, 0.07, HOUSES.hufflepuff.main, sx, sy + 1.24, sz, { rx: Math.PI / 2 }).cylinder(0.3, 0.04, '#23263c', sx, sy + 1.62, sz).cylinder(0.19, 0.3, '#23263c', sx, sy + 1.64, sz);
      for (const s of [-1, 1]) v.ball(0.03, '#17130f', sx + s * 0.08, sy + 1.51, sz + 0.21).cylinder(0.025, 0.7, DARK_WOOD, sx + s * 0.55, sy + 0.8, sz, { rz: -s * 1.1, sides: 5 });
      for (const dy of [0.88, 1.06]) v.ball(0.035, '#17130f', sx, sy + dy, sz + 0.33);
    }

    // ---- Out for a walk ----
    const SKIN = ['#f0c9a4', '#c58f68', '#e8b48e', '#8a5a3c'];
    let nth = 0;
    const folk = (x, z, coat, scarf, { size = 1, witch = false, wave = 0, y = ground(x, z) } = {}) => {
      const s = size;
      const skin = SKIN[nth++ % 4];
      for (const d of [-1, 1]) v.ball(0.1 * s, '#1f1b26', x + d * 0.11 * s, y + 0.07 * s, z + 0.05 * s, { sz: 1.4, sides: 7, rings: 5 });
      v.cylinder(0.31 * s, 0.84 * s, coat, x, y + 0.1 * s, z, { r2: 0.15 * s, sides: 11 }).ball(0.21 * s, skin, x, y + 1.13 * s, z);
      v.torus(0.15 * s, 0.065 * s, scarf, x, y + 0.94 * s, z, { rx: Math.PI / 2, sides: 11 }).box(0.11 * s, 0.4 * s, 0.05 * s, scarf, x + 0.09 * s, y + 0.55 * s, z + 0.24 * s, { rx: -0.2 });
      for (const d of [-1, 1]) {
        v.ball(0.026 * s, '#17130f', x + d * 0.075 * s, y + 1.14 * s, z + 0.2 * s, { sides: 6, rings: 4 });
        const up = d === wave;
        v.cylinder(0.065 * s, 0.46 * s, coat, x + d * (up ? 0.3 : 0.25) * s, y + (up ? 0.84 : 0.4) * s, z + 0.04 * s, { rz: d * (up ? -0.5 : 0.35), sides: 7 }).ball(0.07 * s, skin, x + d * (up ? 0.42 : 0.34) * s, y + (up ? 1.3 : 0.4) * s, z + 0.04 * s, { sides: 7, rings: 5 });
      }
      if (witch) v.cylinder(0.36 * s, 0.035 * s, '#26213a', x, y + 1.24 * s, z).cone(0.2 * s, 0.56 * s, '#26213a', x, y + 1.52 * s, z, { sides: 10 }).cylinder(0.205 * s, 0.06 * s, scarf, x, y + 1.27 * s, z, { sides: 10 });
      else v.ball(0.225 * s, scarf, x, y + 1.21 * s, z - 0.03 * s, { sy: 0.72 }).ball(0.07 * s, '#fff6ea', x, y + 1.4 * s, z - 0.03 * s, { sides: 7, rings: 5 });
      return y;
    };
    const { gryffindor: G, ravenclaw: R, hufflepuff: H, slytherin: S } = HOUSES;
    // Noses against the sweet shop, a pair at the tea shop, butterbeer outdoors, and somebody expecting a letter
    folk(-6.2, 9.05, '#2b2740', G.main, { size: 0.82 }); folk(-5.5, 9.15, '#3a2b2b', R.main, { size: 0.78, wave: 1 }); folk(-3.5, 9.5, '#5a3a5c', H.main, { size: 0.95, witch: true });
    folk(-10, 9.2, '#2b2740', G.main, { size: 0.9 }); folk(-8.4, 9.35, '#2b2740', G.main, { size: 0.9, wave: 1 });
    mug(5.98, folk(5.75, 9.9, '#4a3524', G.main) + 0.32, 10.12); mug(6.95, folk(6.7, 9.75, '#33415c', H.main, { witch: true }) + 0.32, 9.97);
    folk(8.65, 9.8, '#7a4a5c', R.main, { witch: true }); folk(9.35, 9.8, '#2f3a34', S.main);
    owl(v, OWLS[0], 13.15, folk(12.7, 9.8, '#4a3a5c', R.main, { witch: true, wave: 1 }) + 1.32, 9.85);
    folk(-14.6, 10.3, '#2a2a2a', '#5a5148', { witch: true });
    // Carols by lantern light
    for (const [i, x] of [-1.35, -0.45, 0.45, 1.35].entries()) {
      const y = folk(x, 10.35 + (i % 2) * 0.2, ['#7a2230', '#1f5a46', '#33415c', '#7a2230'][i], [G, H, R, S][i].second, { witch: i % 2 === 1 });
      v.box(0.3, 0.2, 0.04, '#fff6e0', x, y + 0.66, 10.7 + (i % 2) * 0.2, { rx: -0.5 });
    }
    glow(0, 0.6, 11.2, '#ffb85c', 2.2, { flicker: 0.3 });
    lamps.push({ x: 0, y: 1.2, z: 11.2, color: '#ffb35c', power: 0.7, r: 1.5 });
    if (WINTER) {
      // A snowball fight, and a sledge full of shopping
      folk(-10.9, 10.6, '#2b2740', G.main, { size: 0.85, wave: 1 }); folk(-7, 10.6, '#2b2740', S.main, { size: 0.85, wave: -1 });
      for (const [dx, dy] of [[0.9, 1.6], [1.7, 1.95], [2.7, 1.75]]) v.ball(0.1, SNOW, -10.9 + dx, ground(-9, 10.6) + dy, 10.6, { sides: 8 });
      const y = folk(2.75, 11.5, '#8a3a2c', H.main, { size: 0.85 });
      for (const dz of [-0.2, 0.2]) v.box(1.3, 0.05, 0.05, '#8e2f2a', 4.35, y + 0.05, 11.5 + dz);
      v.box(1.15, 0.07, 0.55, '#a5713f', 4.35, y + 0.2, 11.5).cylinder(0.015, 0.95, '#e9e0c9', 3.4, y - 0.12, 11.5, { rz: 1.35, sides: 4 });
      parcel(4.05, y + 0.27, 11.5, 0.42, '#2f7a52', '#e2b93b'); parcel(4.6, y + 0.27, 11.5, 0.5, '#c62f3b', '#fff6e0'); parcel(4.35, y + 0.65, 11.5, 0.3, '#2f5d8a', '#fff6e0');
    }

    // ---- The station: the line itself runs around the whole map ----
    const stop = LINE_AT_STATION - vy;
    const PLATFORM = stop + 1;
    v.box(13, 2, 1.3, '#9a94a0', 0.5, PLATFORM - 2, 14.55, { tex: 'stone' }).box(13, 0.05, 1.3, WINTER ? SNOW : '#b3aca6', 0.5, PLATFORM, 14.55).box(13, 0.06, 0.12, '#f2e6c0', 0.5, PLATFORM, 15.14);
    for (const x of [-2.1, 2.1]) v.cylinder(0.05, 1.45, '#23263c', x, PLATFORM, 14.1, { sides: 7 });
    board('Hogsmeade', 4, 0.62, 0, PLATFORM + 1.2, 14.16, '#1f3f36', '#f7e3a8');
    for (const x of [-5.4, 6.4]) {
      v.cylinder(0.05, 2, '#23263c', x, PLATFORM, 14.3, { sides: 7 }).box(0.26, 0.34, 0.26, '#ffe0a0', x, PLATFORM + 2, 14.3, { glow: true }).cone(0.23, 0.2, '#23263c', x, PLATFORM + 2.44, 14.3, { sides: 4, ry: Math.PI / 4 });
      glow(x, PLATFORM + 2.2, 14.5, '#ff9f3f', 1.6, { flicker: 0.1 });
      lamps.push({ x, y: PLATFORM + 1.6, z: 14.7, color: '#ffb35c', power: 0.7, r: 1.5 });
    }
    v.box(1.7, 0.09, 0.42, '#7a4f2e', 4.3, PLATFORM + 0.42, 14.4).box(1.7, 0.4, 0.07, '#7a4f2e', 4.3, PLATFORM + 0.62, 14.2);
    for (const x of [3.6, 5]) v.box(0.08, 0.42, 0.4, '#23263c', x, PLATFORM, 14.4);
    // Waiting, with a trunk each and an owl between them
    folk(-3.7, 14.6, '#2b2740', H.main, { size: 0.9, y: PLATFORM }); folk(-2.9, 14.75, '#2b2740', R.main, { size: 0.86, y: PLATFORM, wave: 1 });
    v.box(0.75, 0.42, 0.45, '#7a4a2c', -4.6, PLATFORM + 0.03, 14.6).box(0.77, 0.06, 0.47, GOLD, -4.6, PLATFORM + 0.3, 14.6).box(0.6, 0.36, 0.42, '#4a5a7a', -4.55, PLATFORM + 0.45, 14.6);
    owl(v, OWLS[1], -4.55, PLATFORM + 0.8, 14.6);

    // ---- The Shrieking Shack leans every way at once ----
    const [sx, sy, sz] = [-18.4, 1.2, 3.4];
    mound(sx, sy, sz, 7.5, 6.5, 7, GRASS, v);
    const PLANK = '#6b6068';
    v.box(3, 4, 2.8, PLANK, sx, sy, sz, { rz: 0.09, tex: 'planks' }).box(1.7, 2.4, 2, '#5d535b', sx + 2, sy, sz + 0.2, { rz: -0.1, tex: 'planks' });
    v.add(prism([[-1.9, 0], [0, 2.3], [1.9, 0]], 3), WINTER ? '#dfe4f4' : '#4a4148', sx - 0.36, sy + 3.95, sz, { rz: -0.12 }).add(prism([[-1.1, 0], [0, 1], [1.1, 0]], 2.2), WINTER ? '#dfe4f4' : '#4a4148', sx + 2.15, sy + 2.35, sz + 0.2, { rz: 0.1 });
    v.box(0.5, 1.4, 0.5, '#4f464f', sx - 1.1, sy + 5, sz - 0.4, { rz: 0.22, tex: 'stone' });
    for (const [dx, dy] of [[-0.8, 2.4], [0.5, 2.5], [-0.3, 0.7]]) v.box(0.6, 0.8, 0.08, '#1d1a26', sx + dx - 0.1, sy + dy, sz + 1.46, { rz: 0.09 }).box(1, 0.13, 0.1, '#8d7f7a', sx + dx - 0.1, sy + dy + 0.35, sz + 1.5, { rz: 0.5 }).box(1, 0.13, 0.1, '#7d6f6a', sx + dx - 0.1, sy + dy + 0.3, sz + 1.53, { rz: -0.35 });
    // Nobody has gone near it for years: a broken fence and a dead tree
    for (let i = 0; i < 9; i++) if (i !== 5) v.box(0.12, 0.8 + (i % 3) * 0.12, 0.07, '#8d7f7a', sx - 2.4 + i * 0.72, sy - 0.15, sz + 3.1, { rz: [0.1, -0.16, 0.05, 0.3, -0.08][i % 5] });
    v.box(3, 0.08, 0.05, '#7d6f6a', sx - 1, sy + 0.25, sz + 3.15, { rz: 0.04 });

    for (const key of v.layers.keys()) {
      const mesh = bake(v, key, { ...light, lamps });
      mesh.position.set(vx, vy, vz);
      this.group.add(mesh);
    }
  }

  /** The Forbidden Forest: dark, deep, and looking back at you. */
  buildForest(b, { SNOW, rnd }) {
    const line = this.line.getSpacedPoints(180);
    const clear = (x, z) => (z > -9.5 && x < 44) || Math.hypot(x - CRAG.x, z - CRAG.z) < 7.6 || (z > CRAG.z && Math.abs(x - CRAG.x) < 7) || line.some((p) => Math.hypot(p.x - x, p.z - z) < 4.4);
    const trees = [];
    for (let i = 0; i < 420 && trees.length < 210; i++) {
      const x = 27 + rnd() * 74, z = -47 + rnd() * 45;
      if (clear(x, z) || (x < 34 && z > -13) || (x < 46 && z < -34) || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.9)) continue;
      trees.push({ x, z, k: 1.7 + rnd() * 1.5 + Math.max(0, -z - 20) * 0.02 });
    }
    trees.forEach(({ x, z, k }, i) => {
      const y = -1.9 - (z > -9.5 ? 1 : 0);
      const [low, high] = [['#142338', '#1a2f46'], ['#15282e', '#1c343d'], ['#1a2140', '#222c4e']][i % 3];
      if (i % 9 === 4) {
        // Bare and crooked
        b.cylinder(0.3 * k, 3.4 * k, '#2d2836', x, y, z, { r2: 0.07 * k, sides: 7, rz: (rnd() - 0.5) * 0.2 });
        for (let j = 0; j < 6; j++) { const a = j * 1.9; b.cone(0.09 * k, 1.5 * k, '#2d2836', x + Math.sin(a) * 0.55 * k, y + (1.5 + j * 0.33) * k, z + Math.cos(a) * 0.4 * k, { dir: [Math.sin(a), 0.75, Math.cos(a) * 0.7], sides: 5 }); }
        return;
      }
      b.cylinder(0.2 * k, 1.2 * k, '#2a2230', x, y, z, { sides: 6 });
      b.cone(1.15 * k, 2.4 * k, low, x, y + 1.9 * k, z, { sides: 8, ry: i }).cone(0.92 * k, 2.1 * k, high, x, y + 2.95 * k, z, { sides: 8, ry: i + 1 }).cone(0.62 * k, 1.8 * k, low, x, y + 3.95 * k, z, { sides: 8, ry: i });
      if (WINTER) b.cone(0.29 * k, 0.8 * k, '#8b99c4', x, y + 4.47 * k, z, { sides: 8, ry: i });
    });
    // Whatever lives in there comes in pairs of eyes.
    const front = trees.filter((t) => t.z > -17);
    for (let i = 0; i < 16; i++) {
      const { x, z, k } = front[Math.floor(rnd() * front.length)];
      const y = -0.6 + rnd() * 1.7;
      const c = i % 4 ? '#ffd84a' : '#ff6a4a';
      for (const s of [-1, 1]) this.glows.add('', x + k * 0.9 + s * 0.24, y, z + k * 1.2, c, 0.95, { flicker: 0.95, phase: i * 3.1 });
    }
    for (let i = 0; i < 16; i++) this.glows.add('', 33 + rnd() * 48, -0.8 + rnd() * 1.6, -9 - rnd() * 16, '#1c2647', 11 + rnd() * 6, { flicker: 0.1, drift: 0.5 });
    // A unicorn, if you are lucky enough to spot it
    const [ux, uy, uz] = [43.6, -1.9, -10.4];
    b.ball(0.5, '#eef2ff', ux, uy + 1.15, uz, { sx: 1.6 }).cylinder(0.2, 0.9, '#eef2ff', ux - 0.7, uy + 1.35, uz, { r2: 0.15, rz: 0.55 }).ball(0.24, '#ffffff', ux - 1.12, uy + 2.2, uz, { sx: 1.6 }).cone(0.05, 0.6, '#ffe9a8', ux - 1.35, uy + 2.65, uz, { dir: [-0.5, 1, 0], glow: true });
    for (const dx of [-0.5, -0.3, 0.35, 0.55]) b.cylinder(0.07, 1, '#dfe5fa', ux + dx, uy, uz, { sides: 6 });
    this.glows.add('', ux - 0.2, uy + 1.4, uz + 0.6, '#8fa8ff', 3, { flicker: 0.12 });
  }

  /** Rooms with somebody in them are bright, the others wait in half-light. */
  setOccupied(ids) {
    for (const [id, s] of Object.entries(this.spaces)) s.goal = ids.has(id) || ALWAYS_LIT.has(id) || (this.feast && id === 'greathall') ? 1 : 0.42;
  }

  /** The House Cup stands on the high table, but only for a feast. */
  addCup(s, x, y, z) {
    const b = new Batch();
    const SILVER = '#dfe6f2';
    b.cylinder(0.3, 0.1, DARK_WOOD, x, y, z, { sides: 16 }).cylinder(0.2, 0.08, SILVER, x, y + 0.1, z, { r2: 0.1, sides: 14 }).cylinder(0.05, 0.3, SILVER, x, y + 0.16, z, { sides: 8 }).ball(0.09, SILVER, x, y + 0.32, z);
    b.cylinder(0.1, 0.5, SILVER, x, y + 0.42, z, { r2: 0.33, sides: 18 }).torus(0.33, 0.035, '#ffffff', x, y + 0.92, z, { rx: Math.PI / 2, sides: 20 });
    for (const d of [-1, 1]) b.torus(0.2, 0.035, SILVER, x + d * 0.34, y + 0.68, z, { sides: 16, sy: 1.2 });
    this.cup = new THREE.Group();
    this.cup.add(bake(b, '', { ambient: ['#a8a2b0', '#6a6276'], lamps: [{ x: x - 1, y: y + 2, z: z + 2.5, color: '#fff0d8', power: 1, r: 3 }] }));
    this.cup.position.set(s.room.cx, s.room.y, 0);
    this.cup.visible = false;
    s.group.add(this.cup);
  }

  /** On the day of a feast the hall wears the colors of the leading house, and there are fireworks over the towers. */
  setFeast(house) {
    if (this.feast === house) return;
    this.feast = house;
    this.cup.visible = Boolean(house);
    this.hallBanners.forEach((banner, i) => { banner.material.map = bannerTexture(house ?? HALL_ORDER[i]); });
  }

  /** House points, as jewels in the hourglasses. */
  setPoints(points) {
    const most = Math.max(1, ...Object.values(points));
    for (const [house, glass] of Object.entries(this.hourglasses)) glass.goal = 0.05 + Math.max(0, points[house] / most) * 2.7;
  }

  /** An owl leaves with a letter. */
  sendOwl() {
    if (this.owls.length > 5) return;
    const [back, chest] = OWLS[Math.floor(Math.random() * OWLS.length)];
    const make = (b) => new THREE.Mesh(b.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const root = new THREE.Group();
    const body = make(new Batch().ball(0.24, back, 0, 0, 0, { sz: 1.5 }).ball(0.2, back, 0, 0.12, 0.36).ball(0.06, '#f7d25a', -0.08, 0.16, 0.52).ball(0.06, '#f7d25a', 0.08, 0.16, 0.52).box(0.34, 0.03, 0.24, '#f7efd8', 0, -0.34, 0.12).ball(0.04, '#b8242f', 0, -0.31, 0.2));
    const wings = [-1, 1].map((s) => {
      const wing = make(new Batch().ball(0.42, chest, s * 0.42, 0, -0.05, { sy: 0.12, sz: 0.55 }));
      root.add(wing);
      return wing;
    });
    root.add(body);
    root.scale.setScalar(2.2); // it has to be noticed
    const { cx, y } = ROOMS.owlery;
    // Over the castle, or down to Hogsmeade
    const [bend, end] = Math.random() < 0.7 ? [[cx + 22, y + 3, 11], [cx + 68, y + 16, -8]] : [[cx - 12, y + 4, 2], [-57, 9, -56]];
    const path = new THREE.CubicBezierCurve3(new THREE.Vector3(cx, y + 2, -2), new THREE.Vector3(cx + 1, y + 1.5, 6), new THREE.Vector3(...bend), new THREE.Vector3(...end));
    this.group.add(root);
    this.owls.push({ root, body, wings, path, t: 0 });
  }

  update(dt, time, moving) {
    for (const [id, s] of Object.entries(this.spaces)) {
      if (Math.abs(s.goal - s.level) < 0.004) continue;
      s.level += (s.goal - s.level) * Math.min(1, dt * 3);
      for (const m of s.materials) m.color.setScalar(s.level);
      this.glows.setLevel(id, 0.45 + s.level * 0.55);
    }
    for (const { gems, goal } of Object.values(this.hourglasses)) gems.scale.y += (goal - gems.scale.y) * Math.min(1, dt * 2);
    this.headmaster.animate(moving ? dt : 0);
    if (!moving) return this.horntail.rest(this.wantsDragon);

    this.glows.material.uniforms.time.value = time;
    this.candleGroups.forEach((g, i) => { g.position.y = Math.sin(time * 0.9 + i * 1.6) * 0.09; });
    this.untilTurn -= dt;
    if (this.untilTurn < 0) {
      const f = this.flights[Math.floor(Math.random() * this.flights.length)];
      Object.assign(f, { from: f.to, to: f.to ? 0 : -Math.PI, t: 0 });
      this.untilTurn = 8 + Math.random() * 6;
    }
    for (const f of this.flights) {
      if (f.t === 1) continue;
      f.t = Math.min(1, f.t + dt / 5);
      const angle = f.from + (f.to - f.from) * THREE.MathUtils.smootherstep(f.t, 0, 1);
      // The high end comes round at the front, over everybody's heads, and the whole flight steps forward to clear the wall.
      f.pivot.rotation.y = angle;
      f.pivot.position.z = f.z - Math.sin(angle) * 1.45;
    }
    this.gallery.update(dt);
    this.willow.update(dt);
    this.horntail.update(dt, this.wantsDragon);
    this.untilRocket -= dt;
    if (this.feast && this.untilRocket < 0) {
      this.untilRocket = 3 + Math.random() * 6;
      const own = [JEWEL[this.feast], '#fff0d0'];
      const [c1, c2] = Math.random() < 0.6 ? own : [['#ff7ad0', '#ffd36d'], ['#7ad0ff', '#ffffff'], ['#a8ff7a', '#ffe08a'], ['#ff9a3c', '#c86bff']][Math.floor(Math.random() * 4)];
      this.sparks.firework((Math.random() - 0.5) * 78, 25 + Math.random() * 6, -14, [c1, c1, c2]);
    }
    this.sparks.update(dt);
    const lift = this.spaces.charms.level > 0.8 ? 1 : 0;
    for (const f of this.feathers) {
      f.up = (f.up ?? 0) + (lift - (f.up ?? 0)) * Math.min(1, dt * 1.5);
      f.mesh.position.y = f.base + 0.12 + f.up * (2 + Math.sin(time * 1.3 + f.i) * 0.35);
      f.mesh.rotation.set(1.3 - f.up * 0.9, Math.sin(time * 0.7 + f.i) * f.up, 0.4 + Math.sin(time + f.i * 2) * 0.4 * f.up);
    }
    this.runTrain(dt);
    this.lake.material.map.offset.set(Math.sin(time * 0.05) * 0.2, time * 0.006);
    if (this.snow) {
      const p = this.snow.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) - dt * (0.7 + (i % 5) * 0.16);
        if (y < -9) y = 37;
        p.setXYZ(i, p.getX(i) + Math.sin(time * 0.6 + i) * dt * 0.3, y, p.getZ(i));
      }
      p.needsUpdate = true;
    }
    this.owls = this.owls.filter((o) => {
      o.t += dt / 5.5;
      if (o.t >= 1) {
        o.root.removeFromParent();
        for (const m of [o.body, ...o.wings]) { m.geometry.dispose(); m.material.dispose(); }
        return false;
      }
      o.root.position.copy(o.path.getPoint(o.t));
      o.root.lookAt(o.path.getPoint(Math.min(1, o.t + 0.02)).add(this.group.position));
      const flap = Math.sin(time * 13) * 0.75;
      o.wings[0].rotation.z = -flap;
      o.wings[1].rotation.z = flap;
      return true;
    });
  }
}
