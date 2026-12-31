/**
 * The Hogwarts cast as small jointed 3D figures. Everybody is described by a
 * few words in LOOKS and built from primitives; there are no model files. Who
 * can play an agent is up to WIZARDS in agent-panel.js; every id there needs a look.
 * A figure is about 2 units tall and faces +z.
 */
import * as THREE from 'three';
import { Batch, seeded, spotTexture } from './hogwarts-kit.js';

export const HOUSES = {
  gryffindor: { name: 'Gryffindor', main: '#a3232b', second: '#e7b43c', emblem: '🦁' },
  hufflepuff: { name: 'Hufflepuff', main: '#eab42c', second: '#2b2724', emblem: '🦡' },
  ravenclaw: { name: 'Ravenclaw', main: '#28509e', second: '#b98a54', emblem: '🦅' },
  slytherin: { name: 'Slytherin', main: '#1f7a4a', second: '#c3cad1', emblem: '🐍' },
};

const FAIR = '#f6d3b3';
const PALE = '#f3dccb';
const TAN = '#d9a071';
const BROWN = '#7a4c33';
const GINGER = '#cf5a28';
const BLACK_ROBE = '#2c2a36';

/**
 * hair: [style, color, second color]; robe: a color, or nothing for a student's
 * black robe, tie and scarf; size and girth scale the whole figure and its body.
 * apron, earring and carry (something in the right hand) are extras.
 * kind: 'elf' or 'owl' for those who are not people; beasts on four legs are Creatures.
 */
const LOOKS = {
  // Gryffindor
  harry: { house: 'gryffindor', skin: FAIR, hair: ['messy', '#211a17'], glasses: 'round', scar: true },
  hermione: { house: 'gryffindor', skin: FAIR, hair: ['bushy', '#7a4a26'], size: 0.97 },
  ron: { house: 'gryffindor', skin: PALE, hair: ['short', '#d9642a'], freckles: true, size: 1.08 },
  ginny: { house: 'gryffindor', skin: PALE, hair: ['long', '#cf5526'], freckles: true, size: 0.95 },
  mcgonagall: { house: 'gryffindor', skin: PALE, hair: ['bun', '#4a4540'], glasses: 'square', robe: '#1f5a45', trim: '#123a2c', hat: ['witch', '#1b4a3a', '#7a2a3a'], mood: 'stern' },
  hagrid: { house: 'gryffindor', skin: '#e3b48f', hair: ['wild', '#2e2019'], beard: ['bush', '#35251c'], robe: '#6b4a2f', trim: '#4c3421', size: 1.42, girth: 1.4, carry: 'umbrella' },
  fred: { house: 'gryffindor', skin: PALE, hair: ['wavy', '#d9602a'], freckles: true, robe: '#2f5fa8', trim: '#e7b43c', letter: 'F', smile: true, size: 1.06 },
  george: { house: 'gryffindor', skin: PALE, hair: ['wavy', '#d9602a'], freckles: true, robe: '#2f5fa8', trim: '#e7b43c', letter: 'G', smile: true, size: 1.06 },
  sirius: { house: 'gryffindor', skin: PALE, hair: ['shaggy', '#1f1a1d'], moustache: '#2a2226', beard: ['goatee', '#2a2226'], robe: '#4b3350', trim: '#a08a5c', size: 1.08 },
  neville: { house: 'gryffindor', skin: FAIR, hair: ['short', '#5b3c25'], girth: 1.14, toad: true },
  lupin: { house: 'gryffindor', skin: PALE, hair: ['short', '#8d7657'], moustache: '#7f6a4d', robe: '#8a7354', trim: '#5f4d38', scar: 'cheek', size: 1.06 },
  molly: { house: 'gryffindor', skin: FAIR, hair: ['curly', GINGER], robe: '#5f7f5c', trim: '#d98a4a', apron: '#f3e3c3', smile: true, girth: 1.26, size: 0.98 },
  arthur: { house: 'gryffindor', skin: PALE, hair: ['thinning', GINGER], glasses: 'square', robe: '#6d5a3c', trim: '#2f5f6f', smile: true, size: 1.1 },
  // Hufflepuff
  tonks: { house: 'hufflepuff', skin: PALE, hair: ['spiky', '#ff5fa8'], robe: '#4a2f55', trim: '#2c1b33' },
  // Ravenclaw
  luna: { house: 'ravenclaw', skin: PALE, hair: ['long', '#f0e2b0'], glasses: 'spectrespecs', radishes: true, size: 0.96 },
  cho: { house: 'ravenclaw', skin: '#f2cfa8', hair: ['long', '#1b1a22'], size: 0.95 },
  flitwick: { house: 'ravenclaw', skin: FAIR, hair: ['tufts', '#6b5a4a'], moustache: '#6b5a4a', glasses: 'round', robe: '#3a3f7a', trim: '#b98a54', size: 0.68 },
  kingsley: { house: 'ravenclaw', skin: BROWN, hair: ['bald', '#1d1614'], beard: ['goatee', '#1d1614'], earring: '#e7b43c', robe: '#4b3a8c', trim: '#d9a93f', size: 1.14, girth: 1.1 },
  // Slytherin
  draco: { house: 'slytherin', skin: '#f7e0d0', hair: ['slick', '#f1e6b8'], mood: 'stern' },
  snape: { house: 'slytherin', skin: '#ecd9bd', hair: ['curtain', '#141217'], robe: '#17161d', trim: '#26242f', cape: '#121117', mood: 'stern', nose: 1.7, size: 1.08 },
  // No house
  dobby: { kind: 'elf', skin: '#cda985', robe: '#ddd3b6', trim: '#a3232b', hair: ['none', '#a9835f'], size: 0.76 },
  hedwig: { kind: 'owl', skin: '#f7f6f2', robe: '#f7f6f2', trim: '#b9bcc4', hair: ['none', '#d8dade'], size: 0.74 },
  // Castle staff and ghosts
  pomfrey: { skin: PALE, hair: ['bun', '#9a948f'], robe: '#a8434f', trim: '#f6f4ef', apron: '#f6f4ef', hat: ['nurse', '#ffffff', '#c62f3b'], mood: 'kind' },
  sprout: { house: 'hufflepuff', skin: '#eec09a', hair: ['curly', '#b3aaa0'], robe: '#8a6f3c', trim: '#4f7a3a', apron: '#6d8a4c', hat: ['witch', '#8b7a49', '#4f7a3a'], smile: true, girth: 1.32, size: 0.92, carry: 'trowel' },
  filch: { skin: '#dfc2a2', hair: ['stringy', '#8b8378'], robe: '#5a4838', trim: '#33291f', mood: 'stern', nose: 1.6, size: 1.04, carry: 'lantern' },
  nick: { ghost: true, skin: '#d5e3f5', hair: ['wavy', '#93a9c9'], moustache: '#93a9c9', beard: ['goatee', '#93a9c9'], robe: '#9db4d6', trim: '#e6effa', ruff: '#f3f8ff', lips: '#7f97ba', size: 1.04 },
  myrtle: { ghost: true, skin: '#d3e4f2', hair: ['pigtails', '#8fa6c6'], glasses: 'round', robe: '#94acd0', trim: '#cbdaee', mood: 'sad', lips: '#7f97ba', size: 0.94 },
  // The headmaster
  dumbledore: { skin: PALE, hair: ['longslick', '#e9ebee'], beard: ['long', '#eef0f3'], glasses: 'halfmoon', robe: '#6a4a9c', trim: '#c9b25e', hat: ['cap', '#6a4a9c', '#c9b25e'], size: 1.08 },
};

// ---- Heads ----

const R = 0.5;

const HAIR = {
  cap(b, c, tilt = 0.45, grow = 1.07) {
    b.add(new THREE.SphereGeometry(R * grow, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), c, 0, 0, 0, { rx: -tilt });
  },
  /** Hair hanging down behind and beside the face; `gap` is how much of the front stays open. */
  curtain(b, c, length, gap, flare = 1.12) {
    b.add(new THREE.CylinderGeometry(R * 1.05, R * flare, length, 22, 3, true, gap / 2, Math.PI * 2 - gap), c, 0, 0.12 - length / 2, 0);
    b.add(new THREE.CylinderGeometry(R * 0.6, R * flare * 0.96, length * 0.98, 16, 1), c, 0, 0.1 - length / 2, -0.2, { sz: 0.6 });
  },
  parting(b, c) {
    for (const s of [-1, 1]) b.ball(0.25, c, s * 0.21, 0.3, 0.3, { sy: 0.45, sz: 0.62, rz: s * -0.55 });
  },
  sideFringe(b, c) {
    b.ball(0.29, c, -0.12, 0.33, 0.28, { sy: 0.42, sz: 0.62, rz: 0.32 });
    b.ball(0.18, c, 0.27, 0.3, 0.27, { sy: 0.5, sz: 0.6, rz: -0.6 });
  },
  /** Tufts spread over the skull, leaving the face free. */
  scatter(b, c, { count, reach, lowest, tuft, seed = 7 }) {
    const rnd = seeded(seed);
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * (1 - lowest);
      const a = i * 2.39996;
      const ring = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(y)) ** 2)) || 0.4;
      const x = Math.sin(a) * Math.max(ring, y < 0 ? 0.85 : 0);
      const z = Math.cos(a) * Math.max(ring, y < 0 ? 0.85 : 0);
      if (z > 0.3 && y < 0.62 && Math.abs(x) < 0.86) continue;
      tuft(x * R * reach, y * R * reach, z * R * reach - 0.03, rnd);
    }
  },
};

const STYLES = {
  messy(b, c) {
    HAIR.cap(b, c);
    HAIR.scatter(b, c, { count: 34, reach: 1, lowest: 0.05, tuft: (x, y, z, r) => b.cone(0.13, 0.3 + r() * 0.12, c, x, y, z, { dir: [x + (r() - 0.5) * 0.5, y + 0.12, z + (r() - 0.5) * 0.4], sides: 6 }) });
    for (const [x, t] of [[-0.24, 0.5], [-0.06, 0.15], [0.12, -0.3], [0.27, -0.55]]) b.cone(0.11, 0.27, c, x, 0.31, 0.38, { dir: [t * -0.6, -1, 0.35], sides: 6 });
  },
  short(b, c) {
    HAIR.cap(b, c, 0.42);
    HAIR.sideFringe(b, c);
    for (const s of [-1, 1]) b.ball(0.13, c, s * 0.47, 0.02, 0.02, { sy: 1.5, sx: 0.5 });
  },
  wavy(b, c) {
    HAIR.cap(b, c, 0.5, 1.09);
    for (const [x, y, z, r] of [[-0.26, 0.4, 0.26, 0.17], [-0.03, 0.47, 0.27, 0.19], [0.2, 0.42, 0.26, 0.17], [0.37, 0.27, 0.18, 0.14], [-0.4, 0.24, 0.16, 0.14], [0.46, 0.04, 0, 0.13], [-0.46, 0.04, 0, 0.13]]) b.ball(r, c, x, y, z);
  },
  bushy(b, c) {
    HAIR.cap(b, c, 0.45, 1.1);
    HAIR.parting(b, c);
    const rnd = seeded(3);
    for (let i = 0; i < 40; i++) {
      const a = 1.0 + (i % 10) / 9 * (Math.PI * 2 - 2.0);
      const y = 0.22 - Math.floor(i / 10) * 0.23;
      const reach = 0.5 + (0.22 - y) * 0.2;
      b.ball(0.17 + rnd() * 0.06, c, Math.sin(a) * reach, y + rnd() * 0.08, Math.cos(a) * reach * 0.9, { sides: 8, rings: 6 });
    }
  },
  long(b, c) {
    HAIR.cap(b, c);
    HAIR.parting(b, c);
    HAIR.curtain(b, c, 1.05, 2.15, 1.14);
  },
  longslick(b, c) {
    HAIR.cap(b, c, 0.62);
    HAIR.curtain(b, c, 0.98, 2.35, 1.1);
  },
  bob(b, c) {
    HAIR.cap(b, c);
    b.box(0.72, 0.16, 0.2, c, 0, 0.17, 0.36);
    HAIR.curtain(b, c, 0.56, 1.75, 1.2);
  },
  curtain(b, c) {
    HAIR.cap(b, c, 0.42);
    HAIR.parting(b, c);
    HAIR.curtain(b, c, 0.72, 1.45, 1.12);
  },
  slick(b, c) {
    HAIR.cap(b, c, 0.4, 1.08);
    // Combed back in ridges
    for (const x of [-0.3, -0.15, 0, 0.15, 0.3]) b.ball(0.12, c, x, 0.4 - Math.abs(x) * 0.35, 0.2, { sz: 2.1, sy: 0.7, rx: 0.75 });
    for (const s of [-1, 1]) b.ball(0.13, c, s * 0.46, 0.05, -0.02, { sy: 1.6, sx: 0.6 });
  },
  curly(b, c) {
    HAIR.cap(b, c, 0.5);
    HAIR.scatter(b, c, { count: 60, reach: 1.02, lowest: -0.35, tuft: (x, y, z, r) => b.ball(0.11 + r() * 0.045, c, x, y, z, { sides: 8, rings: 6 }) });
    for (let i = 0; i < 5; i++) b.ball(0.11, c, -0.28 + i * 0.14, 0.34 - Math.abs(i - 2) * 0.03, 0.34, { sides: 8, rings: 6 });
  },
  wild(b, c) {
    HAIR.cap(b, c, 0.45, 1.1);
    HAIR.parting(b, c);
    HAIR.scatter(b, c, { count: 74, reach: 1.16, lowest: -1.25, tuft: (x, y, z, r) => b.ball(0.15 + r() * 0.09, c, x * 1.08, y, z, { sides: 8, rings: 6 }) });
  },
  spiky(b, c) {
    HAIR.cap(b, c);
    HAIR.scatter(b, c, { count: 44, reach: 1, lowest: -0.1, tuft: (x, y, z, r) => b.cone(0.11, 0.42 + r() * 0.14, c, x * 1.05, y * 1.05, z, { dir: [x, y + 0.1, z], sides: 6 }) });
    for (const x of [-0.24, -0.02, 0.2]) b.cone(0.1, 0.3, c, x, 0.32, 0.38, { dir: [x * 0.8 + 0.3, -0.8, 0.5], sides: 6 });
  },
  pigtails(b, c, tie) {
    HAIR.cap(b, c);
    HAIR.parting(b, c);
    for (const s of [-1, 1]) {
      b.ball(0.08, tie, s * 0.5, 0, -0.08);
      for (const [x, y, r] of [[0.6, -0.1, 0.15], [0.64, -0.28, 0.15], [0.62, -0.46, 0.12], [0.59, -0.6, 0.08]]) b.ball(r, c, s * x, y, -0.05);
    }
  },
  plait(b, c, tie) {
    HAIR.cap(b, c);
    HAIR.parting(b, c);
    HAIR.curtain(b, c, 0.42, 2.3, 1.02);
    for (const [y, z, r] of [[-0.32, 0.08, 0.14], [-0.47, 0.19, 0.13], [-0.62, 0.27, 0.12], [-0.76, 0.32, 0.1]]) b.ball(r, c, 0.36, y, z);
    b.ball(0.06, tie, 0.36, -0.86, 0.34);
    b.ball(0.08, c, 0.36, -0.94, 0.34);
  },
  shaggy(b, c) {
    HAIR.cap(b, c, 0.45, 1.09);
    HAIR.parting(b, c);
    HAIR.curtain(b, c, 0.86, 1.95, 1.2);
    for (let i = 0; i < 9; i++) {
      const a = 1.15 + (i / 8) * (Math.PI * 2 - 2.3);
      b.ball(0.095, c, Math.sin(a) * 0.52, -0.7 - (i % 2) * 0.05, Math.cos(a) * 0.48, { sides: 8, rings: 6 });
    }
  },
  bun(b, c) {
    HAIR.cap(b, c, 0.5);
    HAIR.parting(b, c);
    b.ball(0.2, c, 0, 0.36, -0.36);
  },
  bald() {},
  /** Bald on top, down to the shoulders at the sides. */
  stringy(b, c) {
    HAIR.curtain(b, c, 0.8, 2.5, 1.1);
    for (const s of [-1, 1]) for (const [y, z, r] of [[0.16, 0.02, 0.13], [0.2, -0.18, 0.14], [0.14, -0.34, 0.16]]) b.ball(r, c, s * (0.45 + z * 0.35), y, z, { sy: 1.3 });
  },
  /** Not much left, and combed over. */
  thinning(b, c) {
    STYLES.tufts(b, c);
    for (const x of [-0.2, -0.07, 0.06, 0.19]) b.torus(0.5, 0.026, c, x, 0, 0, { ry: Math.PI / 2, arc: 1.7, sides: 14, rings: 5, rz: 0.75 });
  },
  tufts(b, c) {
    for (const s of [-1, 1]) for (const [x, y, z, r] of [[0.46, 0.03, -0.04, 0.14], [0.45, 0.15, -0.14, 0.13], [0.36, 0.02, -0.3, 0.16], [0.14, 0, -0.44, 0.16]]) b.ball(r, c, s * x, y, z);
  },
};

function faceZ(x, y) { return Math.sqrt(Math.max(0, R * R - x * x - y * y)); }

function buildGlasses(b, style) {
  const lens = { round: [0.135, 20, '#2a2622'], square: [0.14, 4, '#3b332a'], huge: [0.19, 20, '#b58a3a'], halfmoon: [0.12, 20, '#c9b25e'], spectrespecs: [0.17, 20, '#ff6fb5'] }[style];
  for (const s of [-1, 1]) {
    const x = s * (style === 'huge' ? 0.205 : 0.18);
    const color = style === 'spectrespecs' && s > 0 ? '#5bc4f0' : lens[2];
    const y = style === 'halfmoon' ? -0.07 : -0.02;
    b.torus(lens[0], 0.02, color, x, y, faceZ(x, y) + 0.05, { sides: lens[1], rings: 5, rz: style === 'square' ? Math.PI / 4 : style === 'halfmoon' ? Math.PI : 0, arc: style === 'halfmoon' ? Math.PI : Math.PI * 2, ry: s * 0.25 });
    if (style === 'halfmoon') b.box(0.25, 0.022, 0.022, color, x, y - 0.01, faceZ(x, y) + 0.05, { ry: s * 0.25 });
    if (style === 'spectrespecs') b.add(new THREE.CircleGeometry(0.15, 20), s < 0 ? '#ffb3d9' : '#b5e6ff', x, y, faceZ(x, y) + 0.045, { ry: s * 0.25 });
  }
  b.box(0.1, 0.022, 0.022, lens[2], 0, -0.02, R + 0.03);
}

/** Head and hair, without the eyes, which open and close. */
function buildHead(look) {
  const b = new Batch();
  const house = HOUSES[look.house];
  const blush = new THREE.Color(look.skin).lerp(new THREE.Color('#e0674f'), look.ghost ? 0 : 0.32);
  const shade = new THREE.Color(look.skin).lerp(new THREE.Color('#8a4a2f'), 0.22);

  b.ball(R, look.skin, 0, 0, 0, { sides: 24, rings: 18, sz: 0.97 });
  b.ball(0.055 * (look.nose ?? 1), shade, 0, -0.1, 0.49, { sz: look.nose ? 1.3 : 1 });
  for (const s of [-1, 1]) {
    b.ball(0.095, look.skin, s * 0.49, -0.04, 0, { sx: 0.6 });
    b.ball(0.085, blush, s * 0.29, -0.16, 0.36, { sz: 0.35, sy: 0.7, ry: s * 0.65 });
    // Eyebrows carry the mood.
    const brow = new THREE.Color(look.hair[1]).lerp(new THREE.Color('#2a1c14'), 0.45);
    const tilt = look.mood === 'stern' ? 0.38 : look.mood === 'kind' ? -0.25 : look.mood === 'sad' ? -0.42 : -0.08;
    b.box(0.17, 0.035, 0.03, brow, s * 0.18, look.mood === 'stern' ? 0.13 : 0.165, 0.455, { rz: s * tilt, ry: s * 0.35 });
    if (look.freckles) for (const [x, y] of [[0.22, -0.11], [0.29, -0.09], [0.26, -0.16]]) b.ball(0.014, '#b8643c', s * x, y, faceZ(x, y) * 0.98 + 0.004, { sides: 5, rings: 4 });
  }
  const lips = look.lips || '#a34a3e';
  const frown = look.mood === 'stern' || look.mood === 'sad';
  if (look.smile) b.add(new THREE.CircleGeometry(0.1, 14, Math.PI, Math.PI), '#ffffff', 0, -0.19, 0.475, { rx: 0.28 });
  else b.torus(0.065, 0.013, lips, 0, frown ? -0.27 : -0.2, 0.445, { arc: Math.PI * 0.8, rz: Math.PI * (frown ? 0.1 : 1.1), sides: 10, rings: 5 });

  const [style, color] = look.hair;
  STYLES[style](b, color, house?.main ?? look.trim);
  if (look.glasses) buildGlasses(b, look.glasses);
  if (look.scar === true) {
    for (const [x, y, t] of [[0.12, 0.27, 0.6], [0.135, 0.22, -0.7], [0.12, 0.17, 0.6]]) b.box(0.022, 0.07, 0.02, '#c0392b', x, y - 0.035, faceZ(x, y) + 0.005, { rz: t });
  }
  if (look.scar === 'cheek') b.box(0.02, 0.2, 0.02, '#c48a7a', -0.24, -0.24, 0.41, { rz: 0.7 });
  if (look.moustache) for (const s of [-1, 1]) b.ball(0.13, look.moustache, s * 0.1, -0.175, 0.44, { sy: 0.42, sz: 0.5, rz: s * -0.35 });
  if (look.beard?.[0] === 'bush') {
    const rnd = seeded(5);
    for (let i = 0; i < 26; i++) {
      const a = -1.35 + (i % 9) / 8 * 2.7;
      const y = -0.24 - Math.floor(i / 9) * 0.16 + (rnd() - 0.5) * 0.12;
      b.ball(0.13 + rnd() * 0.09, look.beard[1], Math.sin(a) * 0.42, y, Math.cos(a) * 0.4, { sides: 8, rings: 6 });
    }
    b.torus(0.06, 0.014, lips, 0, -0.18, 0.52, { arc: Math.PI * 0.8, rz: Math.PI * 1.1, sides: 10 });
  }
  if (look.beard?.[0] === 'goatee') b.ball(0.11, look.beard[1], 0, -0.37, 0.36, { sx: 0.9, sy: 0.8, sz: 0.6 });
  if (look.beard?.[0] === 'long') {
    b.cone(0.3, 1.15, look.beard[1], 0, -0.72, 0.34, { rx: Math.PI, sy: 1, sz: 0.55, sides: 12 });
    for (const s of [-1, 1]) {
      b.ball(0.17, look.beard[1], s * 0.24, -0.26, 0.31, { sy: 1.1, sz: 0.6 });
      b.ball(0.12, look.beard[1], s * 0.1, -0.17, 0.45, { sy: 0.42, sz: 0.5, rz: s * -0.35 });
    }
  }
  if (look.hat) {
    const [kind, felt, band] = look.hat;
    if (kind === 'witch') {
      b.cylinder(0.78, 0.045, felt, 0, 0.3, -0.06, { sides: 24, rx: -0.12 });
      b.cylinder(0.5, 0.12, band, 0, 0.33, -0.07, { r2: 0.47, sides: 20, rx: -0.12 });
      b.cylinder(0.47, 0.5, felt, 0, 0.42, -0.1, { r2: 0.24, sides: 18, rx: -0.12 });
      b.cone(0.245, 0.5, felt, 0.03, 1.1, -0.24, { dir: [0.18, 1, -0.35], sides: 14 });
    } else if (kind === 'nurse') {
      // A starched cap with a cross on the front
      b.cylinder(0.33, 0.24, felt, 0, 0.36, 0.02, { r2: 0.42, sides: 18, rx: -0.12, sz: 0.8 });
      b.box(0.17, 0.05, 0.03, band, 0, 0.475, 0.315, { rx: 0.05 }).box(0.05, 0.17, 0.03, band, 0, 0.415, 0.315, { rx: 0.05 });
    } else {
      b.cylinder(0.5, 0.16, band, 0, 0.2, -0.04, { r2: 0.49, sides: 20, rx: -0.12 });
      b.cylinder(0.49, 0.42, felt, 0, 0.34, -0.06, { r2: 0.3, sides: 18, rx: -0.12 });
      b.cone(0.31, 0.36, felt, 0.02, 0.88, -0.15, { dir: [0.1, 1, -0.3], sides: 14 });
      b.ball(0.06, band, 0.05, 1.07, -0.21);
    }
  }
  if (look.earring) b.torus(0.07, 0.018, look.earring, 0.52, -0.19, 0.02, { ry: 0.5, sides: 14 });
  if (look.bow) {
    for (const s of [-1, 1]) b.cone(0.13, 0.22, look.bow, s * 0.12, 0.54, 0.16, { dir: [-s, 0, 0], sides: 8, sz: 0.5 });
    b.ball(0.06, look.bow, 0, 0.54, 0.18);
  }
  if (look.radishes) for (const s of [-1, 1]) { b.ball(0.06, '#e2553d', s * 0.53, -0.2, 0.08); b.cone(0.04, 0.08, '#6bbf59', s * 0.53, -0.12, 0.08, { sides: 5 }); }
  return b;
}

function buildEyes(look, open) {
  const b = new Batch();
  for (const s of [-1, 1]) {
    const x = s * 0.18;
    if (open) {
      b.ball(0.075, look.ghost ? '#3e5d7d' : '#1c1613', x, -0.02, 0.45, { sy: 1.35, sz: 0.4, ry: s * 0.35 });
      b.ball(0.024, '#ffffff', x + 0.022, 0.025, 0.487, { sides: 6, rings: 5 });
    } else {
      b.torus(0.065, 0.015, '#3a2a22', x, 0, 0.455, { arc: Math.PI, rz: Math.PI, sides: 10, rings: 5, ry: s * 0.35 });
    }
  }
  return b;
}

// ---- Bodies ----

const NECK = 1.07;

function buildBody(look) {
  const b = new Batch();
  const house = HOUSES[look.house];
  const student = !look.robe;
  const robe = look.robe || BLACK_ROBE;
  const trim = look.trim || house.main;
  const g = look.girth ?? 1;
  const profile = [[0, 0.2], [0.47, 0.2], [0.45, 0.32], [0.37, 0.62], [0.31, 0.86], [0.24, 1.02], [0.13, NECK], [0, NECK]];
  b.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r * (y > 0.3 && y < 1 ? g : (g + 1) / 2), y)), 20), robe);

  // The open front, following the slope of the robe.
  const front = (y) => (y > 0.86 ? 0.31 - (y - 0.86) * 0.45 : y > 0.62 ? 0.37 - (y - 0.62) * 0.25 : 0.45 - (y - 0.32) * 0.27) * (y < 1 ? g : 1);
  const strip = (x, w, y0, y1, color, out = 0) => {
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const lo = y0 + ((y1 - y0) / steps) * i;
      const hi = y0 + ((y1 - y0) / steps) * (i + 1);
      const mid = (lo + hi) / 2;
      const z = Math.sqrt(Math.max(0.01, front(mid) ** 2 - x * x));
      b.box(w, hi - lo + 0.02, 0.04, color, x, lo, z + out, { rx: -Math.atan2(front(lo) - front(hi), hi - lo) });
    }
  };
  if (student) {
    strip(0, 0.2, 0.62, 1.0, '#8b8d98');
    strip(0, 0.075, 0.68, 1.0, house.main, 0.022);
    for (const s of [-1, 1]) strip(s * 0.13, 0.05, 0.24, 1.0, house.main, 0.012);
  } else if (look.letter) {
    // Mrs Weasley knits everybody a jumper for Christmas.
    const at = (x, y, w, h) => b.box(w, h, 0.05, trim, x, y, front(y + h / 2) + 0.005 - x * x * 1.2, { rx: -0.3 });
    if (look.letter === 'F') { at(-0.085, 0.52, 0.07, 0.36); at(0.03, 0.81, 0.18, 0.07); at(0.01, 0.67, 0.13, 0.065); }
    else { at(-0.11, 0.55, 0.07, 0.3); at(0, 0.81, 0.2, 0.07); at(0, 0.52, 0.2, 0.07); at(0.1, 0.54, 0.07, 0.15); at(0.06, 0.65, 0.12, 0.06); }
    b.torus(0.45, 0.035, trim, 0, 0.3, 0, { rx: Math.PI / 2, sides: 22 });
  } else {
    strip(0, 0.13, 0.24, 1.0, trim);
    if (look.apron) {
      strip(0, 0.46, 0.26, 0.74, look.apron, 0.03 * g);
      strip(0, 0.26, 0.74, 0.96, look.apron, 0.03);
      b.torus(0.345 * g, 0.028, look.apron, 0, 0.74, 0, { rx: Math.PI / 2, sides: 22 });
    }
    if (house) b.ball(0.05, house.second, -0.17 * g, 0.82, front(0.82) * 0.92, { sz: 0.5 });
  }
  b.torus(0.17, 0.05, student ? robe : trim, 0, NECK - 0.03, 0, { rx: Math.PI / 2 });
  // A ruff that hides how little holds the head on
  if (look.ruff) for (let i = 0; i < 16; i++) b.ball(0.1, look.ruff, Math.sin(i * 0.3927) * 0.27, NECK + 0.02, Math.cos(i * 0.3927) * 0.27, { sy: 0.55, sides: 8, rings: 6 });
  if (student || look.scarf) {
    // A knitted scarf in house colors, tail over the shoulder.
    for (let i = 0; i < 8; i++) b.torus(0.21, 0.082, i % 2 ? house.second : house.main, 0, NECK, 0.01, { rx: Math.PI / 2, arc: Math.PI / 4 + 0.02, rz: (i * Math.PI) / 4, sides: 5 });
    for (let i = 0; i < 5; i++) {
      const y = 0.9 - i * 0.1;
      b.box(0.15, 0.1, 0.06, i % 2 ? house.main : house.second, 0.17, y, front(y + 0.05) * 0.88 + 0.05, { rx: -0.2 });
    }
  }
  if (look.cape) b.add(new THREE.CylinderGeometry(0.3, 0.6, 0.92, 18, 1, true, Math.PI * 0.45, Math.PI * 1.1), look.cape, 0, 0.62, -0.03);
  if (look.beads) for (let i = 0; i < 14; i++) { const a = (i / 13) * Math.PI - Math.PI / 2; b.ball(0.035, ['#e7b43c', '#c14f7d', '#4fa39b'][i % 3], Math.sin(a) * 0.23, 0.93 - Math.cos(a) * 0.24, 0.36 * g - Math.abs(a) * 0.08, { sides: 6, rings: 5 }); }
  if (look.toad) { b.ball(0.11, '#7d8f4a', -0.32, 1.1, 0.06, { sy: 0.75 }); for (const s of [-1, 1]) b.ball(0.035, '#e4d36a', -0.32 + s * 0.05, 1.19, 0.11); }
  return b;
}

/** Things held in the right hand; the hand is at y -0.58. */
const CARRY = {
  umbrella(b) { b.cylinder(0.02, 0.5, '#d9cbb0', 0.05, -1.05, 0.03, { sides: 6 }).cone(0.09, 0.42, '#f2a0c2', 0.05, -1.02, 0.03, { dir: [0, -1, 0] }); },
  trowel(b) { b.cylinder(0.03, 0.22, '#a5552f', 0.02, -0.76, 0.06, { sides: 7 }).cone(0.085, 0.3, '#b9c2cc', 0.02, -0.9, 0.06, { dir: [0, -1, 0], sz: 0.35 }); },
  lantern(b) {
    b.torus(0.08, 0.014, '#2b2622', 0.04, -0.68, 0.06, { sides: 12 });
    for (const y of [-1.06, -0.8]) b.cylinder(0.12, 0.05, '#2b2622', 0.04, y, 0.06, { sides: 8 });
    b.cylinder(0.085, 0.22, '#ffd98a', 0.04, -1.02, 0.06, { sides: 8 });
    for (let i = 0; i < 4; i++) b.cylinder(0.012, 0.24, '#2b2622', 0.04 + Math.sin(i * 1.571 + 0.785) * 0.1, -1.02, 0.06 + Math.cos(i * 1.571 + 0.785) * 0.1, { sides: 4 });
  },
};

function buildArm(look, side) {
  const b = new Batch();
  const g = look.girth ?? 1;
  b.cylinder(0.145, 0.5, look.robe || BLACK_ROBE, 0, -0.52, 0, { r2: 0.085, sides: 10 });
  b.cylinder(0.15, 0.05, look.trim || HOUSES[look.house].main, 0, -0.54, 0, { r2: 0.148, sides: 10 });
  b.ball(0.085, look.skin, 0, -0.58, 0);
  if (side > 0) CARRY[look.carry]?.(b);
  const pivot = new THREE.Group();
  pivot.position.set(side * (0.24 + 0.07 * g), 0.97, 0);
  return { b, pivot };
}

function buildLeg({ ghost }) {
  return new Batch().cylinder(0.085, 0.28, ghost ? '#8ea6ca' : '#3a3742', 0, -0.26, 0, { sides: 8 }).ball(0.12, ghost ? '#7f97ba' : '#231d1b', 0, -0.27, 0.05, { sy: 0.6, sz: 1.35 });
}

const PERSON = { head: buildHead, eyes: buildEyes, body: buildBody, arm: buildArm, leg: buildLeg };

/** Dobby: ears, tennis-ball eyes, a pillowcase, and socks that do not match. */
const HOUSE_ELF = {
  head({ skin }) {
    const b = new Batch();
    b.ball(R, skin, 0, 0, 0, { sides: 22, rings: 16, sy: 0.9 }).ball(0.26, skin, 0, -0.3, 0.14, { sy: 0.7 });
    for (const s of [-1, 1]) {
      b.cone(0.27, 0.98, skin, s * 0.84, 0.14, -0.05, { dir: [s, 0.32, -0.08], sz: 0.32, sides: 12 });
      b.cone(0.17, 0.74, '#dd9786', s * 0.79, 0.13, 0.03, { dir: [s, 0.32, -0.08], sz: 0.24, sides: 10 });
      b.box(0.2, 0.035, 0.05, '#9a7450', s * 0.2, 0.24, 0.41, { rz: s * -0.3, ry: s * 0.35 });
    }
    b.cone(0.075, 0.34, skin, 0, -0.12, 0.6, { dir: [0, -0.2, 1] });
    return b.torus(0.12, 0.015, '#8a4538', 0, -0.24, 0.4, { arc: Math.PI * 0.8, rz: Math.PI * 1.1, sides: 12, rings: 5 });
  },
  eyes({ skin }, open) {
    const b = new Batch();
    for (const s of [-1, 1]) {
      const x = s * 0.19;
      if (open) b.ball(0.165, '#fbfbf0', x, 0.04, 0.37, { sz: 0.55 }).ball(0.105, '#58a944', x, 0.03, 0.435, { sz: 0.45 }).ball(0.055, '#15120e', x, 0.03, 0.475, { sz: 0.4 }).ball(0.02, '#ffffff', x + 0.035, 0.075, 0.495, { sides: 6, rings: 5 });
      else b.ball(0.165, skin, x, 0.04, 0.37, { sz: 0.55 }).torus(0.12, 0.016, '#7a5638', x, 0.04, 0.44, { arc: Math.PI, rz: Math.PI, sides: 10, rings: 5 });
    }
    return b;
  },
  body({ skin, robe, trim }) {
    const b = new Batch();
    b.add(new THREE.LatheGeometry([[0, 0.24], [0.37, 0.22], [0.36, 0.34], [0.3, 0.62], [0.24, 0.88], [0.15, 1.04], [0, 1.06]].map(([r, y]) => new THREE.Vector2(r, y)), 18), robe);
    b.cylinder(0.1, 0.2, skin, 0, 0.98, 0, { sides: 10 });
    for (const y of [0.3, 0.38]) b.torus(0.362 - (y - 0.3) * 0.2, 0.014, trim, 0, y, 0, { rx: Math.PI / 2, sides: 20 });
    // The school crest, four little squares
    ['gryffindor', 'slytherin', 'hufflepuff', 'ravenclaw'].forEach((h, i) => b.box(0.085, 0.085, 0.03, HOUSES[h].main, i % 2 ? 0.045 : -0.045, i < 2 ? 0.69 : 0.6, i < 2 ? 0.285 : 0.305, { rx: -0.2 }));
    return b;
  },
  arm({ skin, robe }, side) {
    const b = new Batch().cylinder(0.05, 0.56, skin, 0, -0.56, 0, { sides: 8 }).ball(0.085, skin, 0, -0.6, 0).ball(0.1, robe, 0, -0.03, 0);
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.24, 0.94, 0);
    return { b, pivot };
  },
  leg(look, side) {
    const [sock, stripe] = side < 0 ? ['#c62f3b', '#f2c53d'] : ['#2f7fc4', '#f4f0e6'];
    const b = new Batch().cylinder(0.05, 0.2, look.skin, 0, -0.12, 0, { sides: 8 }).cylinder(0.082, 0.17, sock, 0, -0.27, 0, { sides: 10 }).ball(0.115, sock, 0, -0.28, 0.07, { sy: 0.6, sz: 1.5 });
    return b.torus(0.083, 0.022, stripe, 0, -0.13, 0, { rx: Math.PI / 2, sides: 12 }).torus(0.083, 0.016, stripe, 0, -0.2, 0, { rx: Math.PI / 2, sides: 12 });
  },
};

/** Hedwig: a snowy owl, with wings where others have arms. */
const SNOWY_OWL = {
  head({ skin, trim }) {
    const b = new Batch().ball(0.46, skin, 0, -0.06, 0, { sides: 24, rings: 18, sy: 0.92 });
    for (const s of [-1, 1]) {
      b.ball(0.23, '#ffffff', s * 0.18, -0.04, 0.27, { sz: 0.6, sides: 16, rings: 12 });
      b.torus(0.2, 0.014, '#cfd2d9', s * 0.18, -0.03, 0.36, { ry: s * 0.3, sides: 18, rings: 5 });
    }
    b.cone(0.075, 0.2, '#2b2a30', 0, -0.17, 0.46, { dir: [0, -0.8, 0.6] });
    for (const [x, y, z] of [[-0.15, 0.31, 0.12], [0.12, 0.34, 0.05], [0, 0.28, 0.26], [-0.28, 0.2, -0.1], [0.3, 0.18, -0.08], [0.02, 0.36, -0.12]]) b.ball(0.028, trim, x, y, z, { sides: 6, rings: 5 });
    return b;
  },
  eyes(look, open) {
    const b = new Batch();
    for (const s of [-1, 1]) {
      const x = s * 0.18;
      if (open) b.ball(0.11, '#ffc928', x, -0.02, 0.37, { sz: 0.5 }).ball(0.062, '#141216', x, -0.02, 0.415, { sz: 0.4 }).ball(0.02, '#ffffff', x + 0.03, 0.02, 0.44, { sides: 6, rings: 5 });
      else b.torus(0.085, 0.017, '#4a4650', x, 0.01, 0.41, { arc: Math.PI, rz: Math.PI, sides: 10, rings: 5, ry: s * 0.3 });
    }
    return b;
  },
  body({ skin, trim }) {
    const b = new Batch();
    b.add(new THREE.LatheGeometry([[0, 0.2], [0.2, 0.22], [0.36, 0.4], [0.42, 0.68], [0.39, 0.95], [0.3, 1.18], [0, 1.26]].map(([r, y]) => new THREE.Vector2(r, y)), 22), skin);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 5; i++) {
      const a = (i - 2 + (row % 2) * 0.5) * 0.36;
      const y = 0.42 + row * 0.16;
      const r = [0.375, 0.42, 0.42, 0.395][row];
      b.ball(0.034, trim, Math.sin(a) * r, y, Math.cos(a) * r, { sx: 1.5, sy: 0.6, sz: 0.5, sides: 7, rings: 5 });
    }
    return b.cone(0.22, 0.6, skin, 0, 0.36, -0.42, { dir: [0, 0.55, 1], sz: 0.4, sides: 10 });
  },
  arm({ skin, trim }, side) {
    const b = new Batch().ball(0.42, skin, side * 0.04, -0.34, -0.04, { sx: 0.3, sz: 0.68, sides: 16, rings: 12 });
    for (const [y, z] of [[-0.12, 0.1], [-0.26, -0.06], [-0.28, 0.14], [-0.42, 0.04], [-0.46, -0.14], [-0.58, 0]]) b.ball(0.036, trim, side * 0.155, y, z, { sx: 0.5, sy: 0.7, sz: 1.6, sides: 7, rings: 5 });
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.33, 1.06, 0);
    return { b, pivot };
  },
  leg() {
    const b = new Batch().ball(0.12, '#f2f1ec', 0, -0.13, 0);
    for (const x of [-0.07, 0, 0.07]) b.ball(0.045, '#4a4650', x, -0.3, 0.09, { sz: 2, sides: 7, rings: 5 });
    return b;
  },
};

const WOOD = '#7a5230';

function buildWand() {
  return new Batch().cylinder(0.02, 0.5, '#6b4526', 0, 0, 0, { r2: 0.01, sides: 6 }).ball(0.028, '#4a2f1a', 0, 0.02, 0, { sides: 6 });
}

function buildBook(house) {
  const b = new Batch();
  for (const s of [-1, 1]) {
    b.box(0.3, 0.03, 0.4, HOUSES[house]?.main ?? '#7a2a2a', s * 0.15, 0, 0, { rz: s * 0.22 });
    b.box(0.27, 0.05, 0.36, '#f4ead2', s * 0.145, 0.03, 0, { rz: s * 0.22 });
  }
  return b;
}

/** Lies along z, bristles behind. */
function buildBroom() {
  const b = new Batch();
  b.cylinder(0.035, 1.9, WOOD, 0, -0.95, 0, { sides: 8 });
  b.cylinder(0.07, 0.62, '#c08a45', 0, -1.45, 0, { r2: 0.13, sides: 10 });
  b.cylinder(0.1, 0.07, '#d9b25a', 0, -0.92, 0, { sides: 10 });
  return b;
}

// ---- Figures ----

const shadowTexture = spotTexture('0,0,10', 0.55);
const stone = new THREE.MeshLambertMaterial({ color: '#8d9199', side: THREE.DoubleSide });

/** 0, then 1 from `from` until `to`, with a second to get there and back. */
const nod = (t, from, to) => THREE.MathUtils.smoothstep(t, from, from + 1) - THREE.MathUtils.smoothstep(t, to, to + 1);

/** Joint angles for each pose at time t. Unnamed joints rest. */
const POSES = {
  stand: (t) => ({ headX: Math.sin(t * 0.9) * 0.03, headY: Math.sin(t * 0.37) * 0.22, bob: Math.sin(t * 1.8) * 0.012 }),
  walk: (t) => ({ legL: Math.sin(t * 11) * 0.75, legR: -Math.sin(t * 11) * 0.75, armLx: -Math.sin(t * 11) * 0.6, armRx: Math.sin(t * 11) * 0.6, bob: Math.abs(Math.sin(t * 11)) * 0.06 }),
  fly: (t) => ({ lean: 0.42, legL: 0.75, legR: 0.6, armLx: -1.15, armRx: -1.15, armLz: -0.35, armRz: -0.35, headX: -0.3, bob: Math.sin(t * 5) * 0.05 }),
  read: (t) => ({ armLx: -1.05, armRx: -1.05, armLz: -0.42, armRz: -0.42, headX: 0.3, headY: Math.sin(t * 1.3) * 0.16, bob: Math.sin(t * 1.8) * 0.012 }),
  cast: (t) => ({ armRx: -1.55 + Math.sin(t * 3.1) * 0.4, armRz: Math.sin(t * 4.3) * 0.35, armLz: 0.25, headX: Math.sin(t * 3.1) * 0.06, bob: Math.sin(t * 2.4) * 0.02 }),
  stir: (t) => ({ armRx: -1.2 + Math.sin(t * 3.4) * 0.22, armRz: Math.cos(t * 3.4) * 0.35, armLx: -0.5, headX: 0.24, bob: Math.sin(t * 3.4) * 0.015 }),
  gaze: (t) => ({ armLx: -1.2 + Math.sin(t * 1.4) * 0.12, armRx: -1.2 - Math.sin(t * 1.4) * 0.12, armLz: -0.12, armRz: -0.12, headX: 0.18, headY: Math.sin(t * 0.8) * 0.2 }),
  send: (t) => ({ armRx: -2.1 + Math.sin(t * 1.6) * 0.25, armRz: 0.15, armLx: -0.4, headX: -0.18, bob: Math.sin(t * 1.8) * 0.012 }),
  call: (t) => ({ armRz: 2.55 + Math.sin(t * 7) * 0.3, bob: Math.max(0, Math.sin(t * 4)) * 0.1, headY: Math.sin(t * 1.1) * 0.1 }),
  /** At table, with a mouthful now and then. */
  sit: (t) => ({ legL: -1.3, legR: -1.3, armLx: -0.75, armRx: -0.75 - 1.05 * nod(t % 7, 3, 4), armLz: -0.2, armRz: -0.2 - 0.25 * nod(t % 7, 3, 4), headX: Math.sin(t * 0.7) * 0.05, headY: Math.sin(t * 0.43) * 0.3 }),
  /** Arm out, for a painting. */
  greet: (t) => ({ armRz: 2.1 + Math.sin(t * 7) * 0.32, headZ: -0.06 }),
  /** Nodding off on your feet, or over your dinner. */
  doze: (t) => ({ armLx: -0.12, armRx: -0.12, headX: 0.3 + Math.max(0, Math.sin(t * 0.7)) * 0.16, headY: 0.12, bob: Math.sin(t * 1.4) * 0.012 }),
  slump: (t) => ({ ...POSES.sit(0), headX: 0.34 + Math.sin(t * 0.9) * 0.06, headY: 0.1 }),
  /** Ghosts float. */
  hover: (t) => ({ legL: 0.35, legR: 0.22, armLx: -0.35 + Math.sin(t * 0.8) * 0.12, armRx: -0.6 + Math.sin(t * 1.1) * 0.2, armLz: 0.2, armRz: 0.25, bob: Math.sin(t * 0.9) * 0.16, headY: Math.sin(t * 0.5) * 0.2 }),
  /** Now and then this one's head comes off its hinge. */
  haunt: (t) => ({ ...POSES.hover(t), headZ: 1.35 * nod(t % 17, 6, 10) }),
  sleep: (t) => ({ armLz: 0.05, armRz: 0.05, headY: 0.18, bob: Math.sin(t * 1.5) * 0.015 }),
  hurt: (t) => ({ armLx: -0.4, headX: 0.32 + Math.sin(t * 1.2) * 0.05, headY: -0.15, bob: Math.sin(t * 1.4) * 0.01 }),
  cheer: (t) => ({ armLx: -2.75, armRx: -2.75, armLz: 0.1, armRz: 0.1, headX: -0.16, headY: Math.sin(t * 1.1) * 0.15, bob: Math.abs(Math.sin(t * 2.6)) * 0.05 }),
  frozen: () => ({ armLx: -1.5, armRx: -1.35, armLz: 0.35, armRz: 0.3, headX: -0.15 }),
};
/** On her own wings, no broom needed. */
const FLAP = (t) => ({ lean: 0.55, legL: 0.9, legR: 0.9, armLz: 1.25 + Math.sin(t * 13) * 0.75, armRz: 1.25 + Math.sin(t * 13) * 0.75, headX: -0.45, bob: Math.sin(t * 13 + 2) * 0.05 });
const JOINTS = ['lean', 'legL', 'legR', 'armLx', 'armRx', 'armLz', 'armRz', 'headX', 'headY', 'headZ', 'bob'];
const WAND_POSES = new Set(['cast', 'stir']);
/** A spell: how long it takes, and when it leaves the wand. */
const CAST_SECONDS = 1.7;
export const CAST_FLICK = 0.55;
const OFF_THE_GROUND = new Set(['fly', 'hover', 'haunt']);
/** With eyes shut. */
export const DOZING = new Set(['sleep', 'doze', 'slump']);

export class Figure {
  constructor(id) {
    const look = LOOKS[id] || LOOKS.harry;
    const build = { elf: HOUSE_ELF, owl: SNOWY_OWL }[look.kind] ?? PERSON;
    this.winged = look.kind === 'owl';
    this.size = (look.size ?? 1);
    /** Top of the head or hat, for labels. */
    this.height = ({ witch: 2.75, cap: 2.75, nurse: 2.2 }[look.hat?.[0]] ?? 2.06) * this.size;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: Boolean(look.ghost), opacity: look.ghost ? 0.62 : 1 });
    this.meshes = [];
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.tilt.scale.setScalar(this.size);
    this.root.add(this.tilt);

    const part = (batch, parent) => {
      const mesh = new THREE.Mesh(batch.geometry(), this.material);
      parent.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    };

    this.body = new THREE.Group();
    this.tilt.add(this.body);
    part(build.body(look), this.body);
    this.head = new THREE.Group();
    this.head.position.y = this.winged ? 1.5 : 1.52;
    this.body.add(this.head);
    part(build.head(look), this.head);
    this.eyesOpen = part(build.eyes(look, true), this.head);
    this.eyesShut = part(build.eyes(look, false), this.head);

    this.arms = [-1, 1].map((side) => {
      const { b, pivot } = build.arm(look, side);
      this.body.add(pivot);
      part(b, pivot);
      return pivot;
    });
    this.legs = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.16, 0.34, 0);
      this.body.add(pivot);
      part(build.leg(look, side), pivot);
      return pivot;
    });

    this.wand = part(buildWand(), this.arms[1]);
    this.wand.position.set(0, -0.6, 0.05);
    this.wand.rotation.x = Math.PI * 0.72;
    this.book = part(buildBook(look.house), this.body);
    this.book.position.set(0, 0.86, 0.62);
    this.book.rotation.x = 0.55;
    this.broom = part(buildBroom(), this.tilt);
    this.broom.position.set(0, 0.42, 0.25);
    this.broom.rotation.x = Math.PI / 2 - 0.5; // undoes the rider's lean, nose slightly up

    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }));
    this.shadow.scale.setScalar(this.size * (look.girth ?? 1));
    this.shadow.position.y = 0.03;
    this.root.add(this.shadow);

    this.casting = 0;
    this.joints = Object.fromEntries(JOINTS.map((j) => [j, 0]));
    this.clock = Math.random() * 20;
    this.heading = 0;
    this.pose = 'stand';
    this.animate(1, true);
  }

  /** `reclined` leans the whole figure back, as on a pillow. */
  setPose(pose, { reclined = 0, stone: petrified = false } = {}) {
    if (this.pose === pose && this.reclined === reclined && this.petrified === petrified) return;
    this.pose = pose;
    this.reclined = reclined;
    if (this.petrified !== petrified) for (const m of this.meshes) m.material = petrified ? stone : this.material;
    this.petrified = petrified;
  }

  /** Raises the wand and brings it down, whatever else is going on. */
  cast() { this.casting = CAST_SECONDS; }

  /** Where the end of the wand is. */
  wandTip(to) { return this.wand.localToWorld(to.set(0, 0.5, 0)); }

  /** `still` jumps to the pose instead of easing into it. */
  animate(dt, still = false) {
    this.clock += dt;
    const target = (this.winged && this.pose === 'fly' ? FLAP : POSES[this.pose])(this.clock);
    if (this.casting > 0) {
      this.casting -= dt;
      const up = this.casting > CAST_SECONDS - CAST_FLICK;
      Object.assign(target, { armRx: up ? -2.75 : -1.5, armRz: up ? 0.25 : 0.05, headX: up ? -0.1 : 0.04 });
    }
    const ease = still ? 1 : Math.min(1, dt * 12);
    const j = this.joints;
    for (const name of JOINTS) j[name] += ((target[name] ?? 0) - j[name]) * ease;

    this.tilt.rotation.x += (j.lean - (this.reclined || 0) - this.tilt.rotation.x) * ease;
    this.body.position.y = j.bob;
    this.head.rotation.set(j.headX, j.headY, j.headZ);
    if (this.pose === 'haunt') this.head.position.set(-Math.sin(j.headZ) * 0.45, NECK + Math.cos(j.headZ) * 0.45, 0);
    this.arms[0].rotation.set(j.armLx, 0, -0.22 - j.armLz);
    this.arms[1].rotation.set(j.armRx, 0, 0.22 + j.armRz);
    this.legs[0].rotation.x = j.legL;
    this.legs[1].rotation.x = j.legR;

    let turn = this.heading - this.root.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.root.rotation.y += turn * ease;

    const asleep = DOZING.has(this.pose) || this.pose === 'hurt';
    const blink = !still && !this.petrified && this.clock % 4.3 < 0.13;
    this.eyesOpen.visible = !asleep && !blink;
    this.eyesShut.visible = asleep || blink;
    this.wand.visible = WAND_POSES.has(this.pose) || this.casting > 0;
    this.book.visible = this.pose === 'read' && this.casting <= 0;
    this.broom.visible = this.pose === 'fly' && !this.winged;
    this.shadow.visible = !OFF_THE_GROUND.has(this.pose) && !this.reclined;
  }

  dispose() {
    this.root.removeFromParent();
    for (const m of this.meshes) m.geometry.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.material.dispose();
  }
}

/** Beasts on four legs. Each returns its parts: a still body, and pieces that turn on a pivot. */
const BEASTS = {
  /** Mrs Norris: thin, dust-colored, and she has seen you. */
  norris() {
    const FUR = '#a08f7c', DARK = '#6f6154', PAW = '#b7a895';
    const body = new Batch().ball(0.25, FUR, 0, 0.3, -0.06, { sy: 1.2, sz: 1.15 }).ball(0.17, PAW, 0, 0.47, 0.08, { sy: 1.35 });
    for (const s of [-1, 1]) {
      body.ball(0.16, FUR, s * 0.18, 0.18, -0.02, { sz: 1.4 }).ball(0.075, PAW, s * 0.2, 0.05, 0.2, { sz: 1.5, sy: 0.7 });
      body.cylinder(0.05, 0.42, FUR, s * 0.08, 0.03, 0.17, { r2: 0.06, sides: 8 }).ball(0.07, PAW, s * 0.08, 0.045, 0.21, { sz: 1.4, sy: 0.7 });
    }
    for (const [y, z] of [[0.36, -0.33], [0.24, -0.35], [0.47, -0.26]]) body.box(0.3, 0.035, 0.03, DARK, 0, y, z, { rx: 0.4 });
    const head = new Batch().ball(0.21, FUR, 0, 0, 0, { sx: 1.08, sides: 16, rings: 12 }).ball(0.085, PAW, 0, -0.07, 0.17, { sx: 1.3, sy: 0.8 }).ball(0.026, '#8a4a4a', 0, -0.035, 0.25, { sides: 7, rings: 5 });
    for (const s of [-1, 1]) {
      head.cone(0.085, 0.2, FUR, s * 0.13, 0.22, -0.01, { dir: [s * 0.3, 1, 0], sz: 0.5 }).cone(0.05, 0.13, '#c99a8c', s * 0.13, 0.21, 0.025, { dir: [s * 0.3, 1, 0], sz: 0.4 });
      head.ball(0.066, '#ffcf3a', s * 0.09, 0.03, 0.165, { sz: 0.5 }).ball(0.024, '#17130f', s * 0.09, 0.03, 0.195, { sy: 2, sz: 0.4, sides: 7, rings: 5 });
      for (const t of [-0.12, 0.12]) head.box(0.2, 0.008, 0.008, '#e8e0d2', s * 0.19, -0.07, 0.2, { rz: s * t });
    }
    for (const x of [-0.06, 0, 0.06]) head.box(0.025, 0.1, 0.03, DARK, x, 0.13, 0.13, { rx: -0.8 });
    const tail = new Batch();
    for (let i = 0; i < 10; i++) tail.ball(0.055 - i * 0.002, i > 7 ? DARK : FUR, Math.sin(i * 0.28) * 0.3, i * 0.055, -i * 0.03, { sides: 7, rings: 5 });
    return {
      body, height: 1.1,
      parts: [
        { batch: head, at: [0, 0.77, 0.12], move: (g, t) => g.rotation.set(Math.sin(t * 0.7) * 0.06, Math.sin(t * 0.33) * 0.55, 0) },
        { batch: tail, at: [0.08, 0.1, -0.3], move: (g, t) => g.rotation.set(0, Math.sin(t * 1.1) * 0.25, Math.sin(t * 1.7) * 0.28) },
      ],
    };
  },

  /** Buckbeak: eagle in front, horse behind. Bow first. */
  buckbeak() {
    const GREY = '#8f98aa', PALER = '#b4bccb', DARK = '#5d6577', COAT = '#777e90', STEEL = '#4a505c', TALON = '#d0a550';
    const body = new Batch().ball(0.56, COAT, 0, 1.45, -0.5, { sz: 1.75, sides: 18, rings: 12 }).ball(0.53, GREY, 0, 1.55, 0.5, { sy: 1.1, sides: 16, rings: 12 });
    const rnd = seeded(31);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, up = rnd() * 1.1 - 0.5;
      body.ball(0.17, i % 3 ? GREY : PALER, Math.sin(a) * 0.45, 1.58 + up * 0.75, 0.55 + Math.cos(a) * 0.4, { sy: 1.5, sz: 0.7, sides: 8, rings: 6 });
    }
    for (const s of [-1, 1]) {
      // Talons in front, hooves behind
      body.ball(0.24, GREY, s * 0.3, 1.12, 0.62, { sy: 1.5 }).cylinder(0.065, 0.85, TALON, s * 0.3, 0.08, 0.68, { sides: 8 });
      for (const d of [-0.12, 0, 0.12]) body.cone(0.045, 0.3, TALON, s * 0.3 + d, 0.07, 0.84, { dir: [d * 2, -0.25, 1], sides: 6 });
      body.ball(0.33, COAT, s * 0.3, 1.2, -1.15, { sy: 1.4 }).cylinder(0.09, 0.6, COAT, s * 0.32, 0.5, -1.3, { r2: 0.15, sides: 8, rx: -0.2 }).cylinder(0.075, 0.5, COAT, s * 0.32, 0.1, -1.28, { sides: 8 }).cylinder(0.12, 0.16, '#2a2730', s * 0.32, 0, -1.26, { r2: 0.09, sides: 9 });
    }
    const neck = new Batch();
    for (let i = 0; i < 6; i++) neck.ball(0.36 - i * 0.024, i % 2 ? PALER : GREY, 0, i * 0.17, i * 0.07, { sy: 0.8, sides: 12 });
    neck.ball(0.29, PALER, 0, 1.08, 0.5, { sz: 1.2, sides: 16, rings: 12 }).cone(0.15, 0.4, STEEL, 0, 1.05, 0.95, { dir: [0, -0.18, 1], sides: 10 }).cone(0.075, 0.24, STEEL, 0, 0.93, 1.1, { dir: [0, -1, 0.15], sides: 8 });
    for (const s of [-1, 1]) {
      neck.ball(0.075, '#ff9a2e', s * 0.225, 1.14, 0.62, { sx: 0.6 }).ball(0.035, '#17130f', s * 0.262, 1.14, 0.64, { sx: 0.5, sides: 7, rings: 5 }).box(0.05, 0.05, 0.24, DARK, s * 0.22, 1.2, 0.62, { rz: s * -0.5, rx: 0.2 });
      for (let i = 0; i < 3; i++) neck.cone(0.06, 0.42, i % 2 ? GREY : DARK, s * 0.12, 1.28 - i * 0.12, 0.22 - i * 0.05, { dir: [s * 0.4, 0.6 - i * 0.3, -1], sides: 6 });
    }
    const tail = new Batch();
    for (let i = 0; i < 7; i++) tail.ball(0.13 - i * 0.008, DARK, 0, -i * 0.17, -0.06 * i - 0.05 * Math.sin(i), { sy: 1.6, sides: 8, rings: 6 });
    /** Folded along the back: long feathers over short ones. */
    const wing = (s) => {
      const w = new Batch().ball(0.27, GREY, 0, 0, 0, { sx: 0.5, sz: 1.3 });
      for (let i = 0; i < 6; i++) w.ball(0.16, [DARK, GREY][i % 2], s * (0.05 + i * 0.012), -0.08 - i * 0.075, -0.75 + i * 0.07, { sx: 0.3, sz: 5.2 - i * 0.35, rx: 0.2 - i * 0.03, sides: 8, rings: 8 });
      for (let i = 0; i < 5; i++) w.ball(0.15, PALER, s * 0.1, 0.05 - i * 0.1, -0.22 + i * 0.03, { sx: 0.35, sz: 2.4, sides: 8, rings: 6 });
      return w;
    };
    return {
      body, height: 3.1,
      parts: [
        // Every so often, a bow
        { batch: neck, at: [0, 1.75, 0.68], move: (g, t) => g.rotation.set(0.95 * nod(t % 19, 9, 12) + Math.sin(t * 0.8) * 0.04, Math.sin(t * 0.41) * 0.35, 0) },
        { batch: tail, at: [0, 1.62, -1.42], move: (g, t) => g.rotation.set(0.15, 0, Math.sin(t * 1.3) * 0.22) },
        ...[-1, 1].map((s) => ({ batch: wing(s), at: [s * 0.52, 1.95, 0.42], move: (g, t) => g.rotation.set(0, 0, s * (0.12 + 0.85 * nod(t % 23, 2, 4) * (0.8 + 0.2 * Math.sin(t * 9)))) })),
      ],
    };
  },
};

/** A beast that keeps to its place. */
export class Creature {
  constructor(id) {
    const { body, parts, height } = BEASTS[id]();
    this.height = height;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.root = new THREE.Group();
    this.root.add(new THREE.Mesh(body.geometry(), this.material));
    this.parts = parts.map(({ batch, at, move }) => {
      const pivot = new THREE.Group();
      pivot.position.set(...at);
      pivot.add(new THREE.Mesh(batch.geometry(), this.material));
      this.root.add(pivot);
      return { pivot, move };
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(height * 0.9, height * 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }));
    shadow.position.y = 0.03;
    this.root.add(shadow);
    this.clock = Math.random() * 20;
    this.animate(0);
  }

  animate(dt) {
    this.clock += dt;
    for (const { pivot, move } of this.parts) move(pivot, this.clock);
  }
}

/** A house-elf: helps whoever called it. Only Dobby wears socks. */
export class Elf {
  constructor(size = 0.62) {
    const skin = '#c9a27c';
    const b = new Batch();
    b.ball(0.42, skin, 0, 1.12, 0, { sides: 18, rings: 14, sy: 0.95 });
    for (const s of [-1, 1]) {
      b.cone(0.2, 0.75, skin, s * 0.66, 1.2, -0.03, { dir: [s, 0.28, -0.05], sz: 0.35 });
      b.cone(0.12, 0.5, '#d98f7c', s * 0.62, 1.19, 0.03, { dir: [s, 0.28, -0.05], sz: 0.3 });
      b.ball(0.14, '#f7f7ea', s * 0.16, 1.17, 0.33, { sz: 0.55 });
      b.ball(0.09, '#5f9e4a', s * 0.16, 1.17, 0.385, { sz: 0.5 });
      b.ball(0.045, '#17130f', s * 0.16, 1.17, 0.42, { sz: 0.5 });
      b.cylinder(0.05, 0.3, skin, s * 0.1, 0, 0, { sides: 6 });
      b.ball(0.08, skin, s * 0.1, 0.05, 0.05, { sy: 0.6, sz: 1.4 });
      b.cylinder(0.045, 0.42, skin, s * 0.27, 0.36, 0.06, { sides: 6, rz: s * 0.45, rx: -0.5 });
    }
    b.cone(0.055, 0.24, skin, 0, 1.06, 0.48, { dir: [0, -0.15, 1] });
    b.torus(0.09, 0.013, '#7a3f30', 0, 0.98, 0.365, { arc: Math.PI * 0.8, rz: Math.PI * 1.1, sides: 10 });
    b.cylinder(0.27, 0.55, '#e9e2d0', 0, 0.22, 0, { r2: 0.16, sides: 12 });
    b.torus(0.27, 0.02, '#b9574a', 0, 0.27, 0, { rx: Math.PI / 2, sides: 14 });
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mesh = new THREE.Mesh(b.geometry(), this.material);
    this.root = new THREE.Group();
    this.root.add(this.mesh);
    this.root.scale.setScalar(size);
    this.clock = Math.random() * 9;
  }

  animate(dt) {
    this.clock += dt;
    this.mesh.position.y = Math.abs(Math.sin(this.clock * 5)) * 0.12;
    this.mesh.rotation.y = Math.sin(this.clock * 2.1) * 0.35;
  }

  dispose() {
    this.root.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
