/**
 * 3D office — a small 3D building where each agent is an animated Pokemon
 * sprite standing in the scene. Where it stands is its state:
 *   desk = working, front counter = needs you, lounge = awake, nap room = asleep.
 * All furniture is built from primitives here; there are no model files.
 */
const $ = (id) => document.getElementById(id);
const notice = $('o3-notice');

let THREE, OrbitControls;
try {
  THREE = await import('three');
  ({ OrbitControls } = await import('three/addons/controls/OrbitControls.js'));
} catch (err) {
  notice.innerHTML = 'Couldn’t load the 3D library. Check your internet connection and reload, or use the&nbsp;<a href="/dashboard/pokemon">2D office</a>.';
  throw err;
}

/**
 * Frozen, the office is a photograph: nothing moves by itself, and a frame is
 * drawn only when an agent has news or you move the camera. Saves most of the energy.
 */
const FROZEN = 'o3-frozen';
let frozen = localStorage.getItem(FROZEN) ? localStorage.getItem(FROZEN) === 'yes' : matchMedia('(prefers-reduced-motion: reduce)').matches;
let framesLeft = 0;
let ready = false; // everything is built and may be drawn
let request = 0; // the next frame, if one is coming
/** Something changed: draw it. */
function wake() {
  framesLeft = 2;
  if (!ready || request) return;
  last = performance.now() / 1000;
  request = requestAnimationFrame(draw);
}

// ---- Floor plan (1 unit ≈ 1 m; +z is towards the camera) ----

const FLOOR = { left: -14.5, right: 14.5, back: -8.5, front: 8.6 };
const AISLE_X = 3.3;
const AISLE_Z = 3.4;

const grid = (xs, zs) => zs.flatMap((z) => xs.map((x) => ({ x, z })));

const DESKS = grid([-12.4, -8.7, -5, -1.3], [-6, -2.9, 0.2]);
// Every other bed first, so neighbours' names have room.
const BEDS = grid([5.9, 8.3, 10.7, 13.1], [-7.3, -5.35, -3.4, -1.45])
  .map((bed, i) => ({ ...bed, second: (i + Math.floor(i / 4)) % 2 }))
  .sort((a, b) => a.second - b.second);
const COUNTER = [-4.5, -7.1, -1.9, -9.7, 0.7, -12.3].map((x) => ({ x, z: 6.9 }));
const LOUNGE = [{ x: 6.4, z: 6.6 }, { x: 8.6, z: 7.1 }, { x: 10.8, z: 6.7 }, { x: 5.6, z: 4.6 }, { x: 12.6, z: 7.2 }, { x: 12.9, z: 4.7 }];

/** Where an agent stands at a workstation: right of the screen, looking at it. */
const deskSpot = (d) => ({ x: d.x + 0.8, z: d.z + 1.05 });

/** Way out to the main aisle that does not cut through furniture. */
function exitOf(spot) {
  if (spot.zone === 'counter') return [{ x: spot.x, z: AISLE_Z }, { x: AISLE_X, z: AISLE_Z }];
  const lane = spot.z + (spot.zone === 'desk' ? 0.35 : spot.zone === 'bed' ? 1.05 : 0);
  return [{ x: spot.x, z: lane }, { x: AISLE_X, z: lane }];
}

// ---- Renderer, camera, light ----

const canvas = $('o3-canvas');
const stage = $('o3-stage');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (err) {
  notice.innerHTML = 'This browser can’t draw 3D (WebGL is off). Use the&nbsp;<a href="/dashboard/pokemon">2D office</a>.';
  throw err;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#2f5a3f');

const camera = new THREE.PerspectiveCamera(26, 1, 1, 200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.minPolarAngle = 0.35;
controls.maxPolarAngle = 1.25;
controls.minAzimuthAngle = -0.9;
controls.maxAzimuthAngle = 0.9;
controls.minDistance = 14;
controls.maxDistance = 110;

let moved = false; // once the user has moved the camera, a resize leaves it alone
function resetView() {
  moved = false;
  // Far enough back to fit the building in either direction.
  const fit = Math.max(1, 1.5 / camera.aspect);
  controls.target.set(0, 0, 0.4);
  camera.position.set(1.4 * fit, 35 * fit, 30 * fit);
  controls.update();
}

function resize() {
  const { clientWidth: w, clientHeight: h } = stage;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

resize();
resetView();
controls.addEventListener('start', () => { moved = true; });
new ResizeObserver(() => {
  resize();
  if (!moved) resetView();
  wake();
}).observe(stage);
$('o3-reset').addEventListener('click', resetView);

scene.add(new THREE.HemisphereLight('#fff6e6', '#5a5f86', 1.9));
const sun = new THREE.DirectionalLight('#fff0d0', 2.4);
sun.position.set(-11, 20, 13);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 60 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
scene.add(sun);

// ---- Building ----

/** Collects shapes into one mesh, so the whole building is a single draw call. */
class Batch {
  constructor() { this.position = []; this.normal = []; this.color = []; }

  add(geometry, color, x, y, z, rotY = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z));
    const c = new THREE.Color(color);
    this.position.push(...g.attributes.position.array);
    this.normal.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) this.color.push(c.r, c.g, c.b);
    return this;
  }

  /** x and z are the centre, y is the underside. */
  box(w, h, d, color, x, y, z, rotY) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, rotY); }
  cylinder(r, h, color, x, y, z, r2 = r, sides = 16) { return this.add(new THREE.CylinderGeometry(r2, r, h, sides), color, x, y + h / 2, z); }
  ball(r, color, x, y, z, squash = 1) { return this.add(new THREE.SphereGeometry(r, 14, 10).scale(1, squash, 1), color, x, y, z); }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

function pixelTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.anisotropy = 8;
  return t;
}

function floorPatch(x0, x1, z0, z1, y, texture, tile) {
  if (tile) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set((x1 - x0) / tile, (z1 - z0) / tile);
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: texture, transparent: !tile, polygonOffset: true, polygonOffsetFactor: -Math.max(0, y) * 100 }),
  );
  mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

const checker = (a, b, line) => pixelTexture(32, 32, (g) => {
  g.fillStyle = a; g.fillRect(0, 0, 32, 32);
  g.fillStyle = b; g.fillRect(0, 0, 16, 16); g.fillRect(16, 16, 16, 16);
  g.fillStyle = line;
  for (const i of [0, 16]) { g.fillRect(i, 0, 1, 32); g.fillRect(0, i, 32, 1); }
});

const planks = () => pixelTexture(32, 32, (g) => {
  for (let i = 0; i < 4; i++) {
    g.fillStyle = ['#c99a62', '#c2935b', '#cea069', '#bd8d56'][i];
    g.fillRect(0, i * 8, 32, 8);
    g.fillStyle = '#a87a47';
    g.fillRect(0, i * 8, 32, 1);
    g.fillRect((i * 13 + 5) % 32, i * 8, 1, 8);
  }
});

const carpet = (base, fleck) => pixelTexture(32, 32, (g) => {
  g.fillStyle = base; g.fillRect(0, 0, 32, 32);
  g.fillStyle = fleck;
  for (let i = 0; i < 40; i++) g.fillRect((i * 11) % 32, (i * 19 + ((i * i) % 7)) % 32, 1, 1);
});

const pokeballRug = () => pixelTexture(64, 64, (g) => {
  const disc = (r, color, from = 0, to = Math.PI * 2) => { g.fillStyle = color; g.beginPath(); g.moveTo(32, 32); g.arc(32, 32, r, from, to); g.fill(); };
  disc(31, '#2b2230');
  disc(28, '#f4efe2');
  disc(28, '#d8433b', Math.PI, 0);
  g.fillStyle = '#2b2230'; g.fillRect(4, 29, 56, 6);
  disc(11, '#2b2230'); disc(7, '#f4efe2');
});

const floorSign = (text, color) => pixelTexture(256, 40, (g) => {
  g.font = 'bold 30px "Courier New", monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, 128, 21);
});

function pokeball(b, x, y, z, r) {
  b.add(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#d8433b', x, y, z);
  b.add(new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#f4efe2', x, y, z);
  b.cylinder(r * 1.03, r * 0.16, '#2b2230', x, y - r * 0.08, z);
  b.ball(r * 0.26, '#f4efe2', x, y, z + r * 0.92);
}

function plant(b, x, z, s = 1) {
  b.cylinder(0.24 * s, 0.42 * s, '#b5583a', x, 0, z, 0.32 * s);
  b.ball(0.42 * s, '#3f8f4f', x, 0.85 * s, z, 1.15);
  b.ball(0.3 * s, '#57ab5f', x + 0.18 * s, 1.18 * s, z + 0.08 * s);
  b.ball(0.26 * s, '#4c9d57', x - 0.2 * s, 1.1 * s, z + 0.12 * s);
}

const glass = [];
function pane(w, h, color, x, y, z, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color }));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  scene.add(m);
  glass.push(m);
}

const screens = [];

function buildOffice() {
  const b = new Batch();
  const { left, right, back, front } = FLOOR;
  const width = right - left;
  const depth = front - back;
  const midZ = (front + back) / 2;

  // Outside: grass, a path to the door and trees
  floorPatch(-60, 60, -45, 45, -0.62, pixelTexture(32, 32, (g) => {
    g.fillStyle = '#3f7a50'; g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#4a8a5b';
    for (let i = 0; i < 26; i++) g.fillRect((i * 13) % 32, (i * 23 + ((i * i) % 5)) % 32, 1, 3);
    g.fillStyle = '#376d47';
    for (let i = 0; i < 18; i++) g.fillRect((i * 17 + 3) % 32, (i * 7 + ((i * i) % 11)) % 32, 2, 1);
  }), 4);
  floorPatch(1.2, 5.4, front, 30, -0.6, carpet('#c9b083', '#b89d6f'), 2);
  const tree = (x, z, s) => {
    b.cylinder(0.32 * s, 1.1 * s, '#6b4a30', x, -0.62, z);
    b.cylinder(1.5 * s, 1.7 * s, '#2f6a45', x, 0.2 * s, z, 0.55 * s, 8);
    b.cylinder(1.15 * s, 1.6 * s, '#3a7c50', x, 1.4 * s, z, 0.1, 8);
  };
  for (let i = 0; i < 13; i++) tree(-24 + i * 4 + ((i * 7) % 3) * 0.5, -12 - ((i * 5) % 4) * 1.1, 1 + ((i * 3) % 4) * 0.12);
  for (let i = 0; i < 7; i++) {
    tree(-18.5 - ((i * 5) % 3), -7 + i * 3.6, 1 + ((i * 3) % 3) * 0.12);
    tree(18.5 + ((i * 7) % 3), -7 + i * 3.6, 1 + ((i * 5) % 3) * 0.12);
  }
  for (let i = 0; i < 26; i++) {
    const x = -16 + ((i * 37) % 160) / 5;
    if (x > 0.6 && x < 6) continue;
    b.ball(0.12, ['#f3e36b', '#f2f2f2', '#e58ab0'][i % 3], x, -0.42, 10.2 + ((i * 11) % 9) * 0.5);
  }

  // Foundation and floors
  b.box(width + 1, 0.6, depth + 1, '#8b93ad', 0, -0.62, midZ);
  floorPatch(left, right, back, front, 0, checker('#ece4d2', '#e0d6c0', '#cfc4ac'), 2);
  floorPatch(left, 2.2, back, 2.4, 0.01, planks(), 2.4);
  floorPatch(4.6, right, back, 0.3, 0.01, carpet('#3d4a7d', '#4c5b94'), 2);
  floorPatch(4.9, right, 3.9, front, 0.01, carpet('#6f8f5d', '#7fa06b'), 2);
  floorPatch(-13.8, 2.2, 5.7, 8.2, 0.02, carpet('#d9b54a', '#e4c466'), 2);
  floorPatch(1.6, 5, 1.8, 5.1, 0.03, pokeballRug());

  // Room names, painted on the floor
  const sign = (text, color, x, z) => floorPatch(x - 2.4, x + 2.4, z - 0.38, z + 0.38, 0.05, floorSign(text, color));
  sign('DESKS', '#8a6135', -6.4, 2.0);
  sign('NAP ROOM', '#8c9bd8', 9.5, -0.15);
  sign('LOUNGE', '#d5e6c4', 9.6, 8.15);
  sign('NEEDS YOU', '#7d5f10', -5.8, 7.85);

  // Walls: tall at the back, low at the sides so nothing hides behind them
  b.box(width + 0.8, 3.3, 0.4, '#f3ead8', 0, 0, back - 0.2);
  b.box(width + 0.8, 0.28, 0.6, '#c8453d', 0, 3.3, back - 0.2);
  b.box(width, 0.35, 0.1, '#c8453d', 0, 0, back + 0.05);
  for (const x of [left - 0.2, right + 0.2]) {
    b.box(0.4, 1.1, depth, '#f3ead8', x, 0, midZ);
    b.box(0.55, 0.16, depth, '#c8453d', x, 1.1, midZ);
  }
  for (const x of [-12, -8.2, -0.8]) {
    b.box(2.5, 1.7, 0.12, '#ffffff', x, 1.1, back + 0.05);
    pane(2.2, 1.4, '#a9dcf5', x, 1.95, back + 0.13);
    b.box(0.08, 1.4, 0.05, '#ffffff', x, 1.25, back + 0.14);
  }
  // Emblem over the desks
  pokeball(b, -4.5, 2.05, back + 0.1, 0.8);

  // Nap room: low partition with a gap to walk through
  for (const [z, d] of [[-7.55, 1.9], [-0.9, 2.4]]) {
    b.box(0.25, 1, d, '#dfe3f2', 4.45, 0, z);
    b.box(0.35, 0.12, d, '#5767a8', 4.45, 1, z);
  }
  b.box(right - 4.45, 0.8, 0.25, '#dfe3f2', (right + 4.45) / 2, 0, 0.42);
  b.box(right - 4.45, 0.12, 0.35, '#5767a8', (right + 4.45) / 2, 0.8, 0.42);
  for (const x of [7.2, 11.6]) {
    b.box(2.5, 1.7, 0.12, '#ffffff', x, 1.1, back + 0.05);
    pane(2.2, 1.4, '#26315e', x, 1.95, back + 0.13);
    b.ball(0.2, '#fff3b8', x + 0.55, 2.25, back + 0.14);
  }
  for (const bed of BEDS) {
    b.cylinder(0.95, 0.2, '#c8453d', bed.x, 0, bed.z, 0.88, 22);
    b.cylinder(0.72, 0.12, '#f4efe2', bed.x, 0.18, bed.z, 0.7, 22);
  }

  // Workstations
  const screenOn = pixelTexture(32, 64, (g) => {
    g.fillStyle = '#0c1c2c'; g.fillRect(0, 0, 32, 64);
    const colors = ['#5ff0c0', '#8fd0ff', '#ffe27a', '#ffffff'];
    for (let y = 2; y < 64; y += 4) {
      const indent = ((y * 7) % 11 > 5 ? 6 : 2);
      g.fillStyle = colors[(y * 5) % 4];
      g.fillRect(indent, y, 6 + ((y * 13) % 16), 2);
    }
  });
  screenOn.wrapT = THREE.RepeatWrapping;
  screenOn.repeat.set(1, 0.4);
  const on = new THREE.MeshBasicMaterial({ map: screenOn });
  const off = new THREE.MeshBasicMaterial({ color: '#232a3a' });
  const glowTexture = pixelTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    r.addColorStop(0, 'rgba(120,255,214,0.75)');
    r.addColorStop(1, 'rgba(120,255,214,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });

  DESKS.forEach((d, i) => {
    b.box(2.5, 0.1, 1.05, '#8d5d36', d.x, 0.72, d.z);
    for (const sx of [-1.12, 1.12]) b.box(0.12, 0.72, 0.9, '#6f4728', d.x + sx, 0, d.z);
    b.box(2.1, 0.45, 0.06, '#7c5130', d.x, 0.25, d.z - 0.4);
    // Monitor, turned towards whoever stands to its right
    const rot = 0.5;
    b.cylinder(0.2, 0.05, '#30343f', d.x - 0.55, 0.82, d.z - 0.12);
    b.box(0.08, 0.26, 0.08, '#30343f', d.x - 0.55, 0.85, d.z - 0.12);
    b.box(1.14, 0.76, 0.1, '#30343f', d.x - 0.55, 1.05, d.z - 0.12, rot);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.64), off);
    screen.position.set(d.x - 0.55 + Math.sin(rot) * 0.056, 1.43, d.z - 0.12 + Math.cos(rot) * 0.056);
    screen.rotation.y = rot;
    scene.add(screen);
    b.box(0.7, 0.04, 0.24, '#e9e4d8', d.x - 0.3, 0.82, d.z + 0.32, rot * 0.6);
    // A few personal touches
    if (i % 3 === 0) b.cylinder(0.08, 0.2, '#e8f1ff', d.x + 0.95, 0.82, d.z - 0.25);
    if (i % 3 === 1) pokeball(b, d.x + 0.9, 0.95, d.z - 0.25, 0.13);
    if (i % 3 === 2) { b.box(0.34, 0.08, 0.26, '#c8453d', d.x + 0.85, 0.82, d.z - 0.22, 0.2); b.box(0.3, 0.07, 0.24, '#4a78c0', d.x + 0.85, 0.9, d.z - 0.22, -0.1); }
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 3).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    glow.position.set(d.x + 0.2, 0.03, d.z + 0.7);
    glow.visible = false;
    scene.add(glow);
    screens.push({ screen, glow, on, off });
  });
  screens.scroll = screenOn;

  // Front counter, as in a Pokemon Center, with its row of Poke Balls
  b.box(4.2, 0.95, 0.7, '#f4efe2', -5.8, 0, 4.75);
  b.box(4.5, 0.12, 0.95, '#c8453d', -5.8, 0.95, 4.75);
  b.box(4.2, 0.18, 0.05, '#c8453d', -5.8, 0.35, 5.12);
  b.box(1.7, 0.22, 0.6, '#aeb6c8', -6.9, 1.07, 4.75);
  for (let i = 0; i < 6; i++) pokeball(b, -7.5 + i * 0.24, 1.4, 4.75, 0.1);
  b.cylinder(0.14, 0.09, '#e2b93b', -4.4, 1.07, 4.85, 0.06);

  // Lounge
  b.box(4.6, 0.42, 1, '#c8653f', 9.7, 0, 4.95);
  b.box(4.6, 0.95, 0.3, '#b55735', 9.7, 0, 4.5);
  for (const x of [7.5, 11.9]) b.box(0.32, 0.65, 1.1, '#b55735', x, 0, 4.9);
  for (const x of [8.5, 9.7, 10.9]) b.box(1.1, 0.12, 0.7, '#d97b53', x, 0.42, 5.05);
  b.box(1.9, 0.08, 0.7, '#8d5d36', 9.7, 0.42, 6.05);
  for (const x of [8.9, 10.5]) b.box(0.08, 0.42, 0.6, '#6f4728', x, 0, 6.05);
  b.cylinder(0.1, 0.14, '#ffffff', 9.4, 0.5, 6);
  // Vending machine
  b.box(1, 1.9, 0.75, '#3a6fc4', 13.8, 0, 6.1, -Math.PI / 2);
  pane(0.62, 1, '#d9f2ff', 13.41, 1.25, 6.1, -Math.PI / 2);

  // Bookcase and the PC along the back wall
  b.box(1.5, 2.1, 0.5, '#6f4728', 2.2, 0, back + 0.35);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
    b.box(0.17, 0.34, 0.1, ['#c8453d', '#4a78c0', '#e2b93b', '#57ab5f', '#f4efe2', '#8a5fb5'][(i * 5 + row * 7) % 6], 1.65 + i * 0.21, 0.14 + row * 0.49, back + 0.6);
  }

  for (const [x, z, s] of [[-14, 3.4, 1.1], [-13.9, 8, 1], [3.6, -7.9, 1.1], [14, 8.1, 1], [2.9, 8, 0.9], [5.1, 1.1, 0.9], [14, 1.1, 1]]) plant(b, x, z, s);
  b.build();
}

buildOffice();

// ---- Sprites ----

const PX = 0.038; // world units per sprite pixel
const MAX_HEIGHT = 2.9;
const ASLEEP_SCALE = 0.74; // curled up, and the nap room is the busiest
const LEAN = 0.38; // tilt back towards the raised camera, so sprites are not squashed
const sheets = new Map();

/**
 * Unpacks an animated GIF into one texture holding every frame. Browsers
 * without ImageDecoder (or an insecure origin) get the still sprite.
 */
function loadSheet(id) {
  if (!sheets.has(id)) sheets.set(id, decodeGif(id).catch(() => loadStill(id)));
  return sheets.get(id);
}

async function decodeGif(id) {
  const res = await fetch(AgentUI.spriteUrl(id, true));
  if (!res.ok) throw new Error('No animated sprite for ' + id);
  const decoder = new ImageDecoder({ data: res.body, type: 'image/gif' });
  await decoder.completed;
  await decoder.tracks.ready;
  const count = decoder.tracks.selectedTrack.frameCount;
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const ends = [];
  let texture, w, h, total = 0;
  for (let i = 0; i < count; i++) {
    const { image } = await decoder.decode({ frameIndex: i });
    if (!texture) {
      w = image.displayWidth;
      h = image.displayHeight;
      texture = pixelTexture(cols * w, rows * h, () => {});
    }
    texture.image.getContext('2d').drawImage(image, (i % cols) * w, Math.floor(i / cols) * h);
    total += (image.duration || 100000) / 1e6;
    ends.push(total);
    image.close();
  }
  decoder.close();
  texture.needsUpdate = true;
  return { texture, w, h, cols, rows, ends, total };
}

async function loadStill(id) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = AgentUI.spriteUrl(id, false);
  await img.decode();
  // Trim the transparent margin so it stands on the floor.
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue;
    const x = ((i - 3) / 4) % c.width;
    const y = Math.floor((i - 3) / 4 / c.width);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  return { texture: pixelTexture(w, h, (t) => t.drawImage(img, -x0, -y0)), w, h, cols: 1, rows: 1, ends: [1], total: 1 };
}

const spritePlane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

/** A sprite that turns to face the camera but stays upright. */
class Actor {
  constructor(pokemonId, size = 1) {
    this.size = size;
    this.mesh = new THREE.Mesh(spritePlane, new THREE.MeshBasicMaterial({ alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mesh.castShadow = true;
    this.mesh.visible = false;
    this.mesh.rotation.order = 'YXZ';
    this.mesh.rotation.x = -LEAN;
    this.clock = Math.random() * 3;
    this.flip = 1;
    this.height = 1.4 * size;
    this.pop = 0;
    scene.add(this.mesh);
    loadSheet(pokemonId).then((sheet) => {
      if (this.gone) return;
      this.sheet = sheet;
      const texture = sheet.texture.clone();
      texture.repeat.set(1 / sheet.cols, 1 / sheet.rows);
      this.mesh.material.map = texture;
      this.mesh.material.needsUpdate = true;
      const scale = Math.min(PX, MAX_HEIGHT / sheet.h) * size;
      this.height = sheet.h * scale;
      this.width = sheet.w * scale;
      this.mesh.visible = true;
      wake();
    }, () => { /* No sprite: the name tag still marks the spot. */ });
  }

  /** `pace` scales the sprite's own animation; 0 freezes it. */
  animate(dt, pace, breathe, scale = 1) {
    this.pop = Math.min(1, this.pop + dt * 4);
    if (!this.sheet) return;
    const { cols, rows, ends, total } = this.sheet;
    this.clock += dt * (frozen ? 0 : pace);
    const t = pace ? this.clock % total : 0;
    const frame = Math.max(0, ends.findIndex((e) => t < e));
    this.mesh.material.map.offset.set((frame % cols) / cols, 1 - (Math.floor(frame / cols) + 1) / rows);
    const ease = 1 - (1 - this.pop) ** 3;
    this.mesh.scale.set(this.width * this.flip * ease * scale * (2 - breathe), this.height * scale * breathe * ease, 1);
    this.mesh.rotation.y = Math.atan2(camera.position.x - this.mesh.position.x, camera.position.z - this.mesh.position.z);
  }

  remove() {
    this.gone = true;
    scene.remove(this.mesh);
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
  }
}

// ---- Agents ----

const labels = $('o3-labels');
const residents = new Map();
const AWAKE = new THREE.Color('#ffffff');
const DROWSY = new THREE.Color('#7f88b8');

function label(tag, cls) {
  const el = document.createElement(tag);
  el.className = cls;
  el.hidden = true;
  labels.append(el);
  return el;
}

/** Bubbles are small: of a long message, show the sentence that asks. */
function bubbleText(attention) {
  if (attention.type !== 'asked') return attention.text;
  const sentence = attention.text.slice(0, attention.text.lastIndexOf('?') + 1).split(/[.!?:]\s+/).pop();
  return sentence.length > 8 ? sentence : attention.text;
}

class Resident {
  constructor(agent, place) {
    this.id = agent.id;
    this.place = place; // which bed is its own, and which desk it likes best
    this.actor = new Actor(agent.pokemon.id);
    this.actor.mesh.userData.agentId = agent.id;
    this.path = [];
    this.helpers = new Map();
    this.tag = label('button', 'o3-tag');
    this.bubble = label('button', 'o3-bubble');
    this.zzz = label('span', 'o3-zzz');
    this.zzz.textContent = 'z Z z';
    for (const el of [this.tag, this.bubble]) el.addEventListener('click', () => AgentUI.open(this.id));
  }

  get position() { return this.actor.mesh.position; }

  zoneFor(agent) {
    if (agent.status === 'working') return 'desk';
    if (AgentUI.attentionOf(agent).length) return 'counter';
    return agent.status === 'idle' ? 'lounge' : 'bed';
  }

  moveTo(spot) {
    const from = this.spot;
    this.spot = spot;
    const to = { x: spot.x, z: spot.z };
    if (!from || frozen) return this.arrive();
    if (from.zone === 'lounge' && spot.zone === 'lounge') { this.path = [to]; return; }
    // Changing its mind halfway: head for the aisle from where it is.
    const start = this.path.length ? [{ x: AISLE_X, z: this.position.z }] : exitOf(from);
    this.path = [...start, ...exitOf(spot).reverse(), to];
  }

  /** Is there at once, without walking. */
  arrive() {
    this.position.set(this.spot.x, 0, this.spot.z);
    this.path = [];
    this.actor.flip = 1;
  }

  update(agent) {
    this.agent = agent;
    const needs = AgentUI.attentionOf(agent)[0];
    const st = AgentUI.statusOf(agent);
    this.tag.hidden = false;
    this.tag.textContent = agent.label;
    this.tag.title = agent.label + ' (' + agent.pokemon.name + '), ' + st.text.toLowerCase();
    this.tag.className = 'o3-tag' + (this.zoneFor(agent) === 'bed' ? ' asleep' : '');

    const text = needs ? bubbleText(needs) : agent.current ? agent.current.latest : '';
    this.bubble.hidden = !text;
    this.bubble.className = 'o3-bubble' + (needs ? ' needs' : '');
    AgentUI.setHtml(this.bubble, '<span class="t">' + esc(text) + '</span><span class="d">' +
      (needs ? AgentUI.ago(needs.since) : agent.current ? AgentUI.elapsed(agent.current.startedAt) : '') + '</span>');

    const busy = new Set((agent.current?.helpers || []).filter((h) => h.working).slice(0, 5).map((h) => h.id));
    for (const [id, helper] of this.helpers) if (!busy.has(id)) { helper.remove(); this.helpers.delete(id); }
    for (const id of busy) {
      if (this.helpers.has(id)) continue;
      const slot = [0, 1, 2, 3, 4].find((i) => ![...this.helpers.values()].some((h) => h.slot === i));
      const helper = new Actor(HELPER_POKEMON, 0.66);
      helper.slot = slot;
      helper.mesh.userData.agentId = this.id;
      const d = DESKS[this.desk];
      helper.mesh.position.set(d.x - 1.5 + (slot % 3) * 0.72, 0, d.z + (slot < 3 ? 0.85 : 1.4));
      this.helpers.set(id, helper);
    }
  }

  step(dt, now) {
    const { actor, position } = this;
    let walking = false;
    if (this.path.length) {
      walking = true;
      let left = dt * 3.4;
      while (left > 0 && this.path.length) {
        const [to] = this.path;
        const dx = to.x - position.x;
        const dz = to.z - position.z;
        const dist = Math.hypot(dx, dz);
        // Sprites are drawn facing left.
        if (Math.abs(dx) > 0.05) actor.flip = dx > 0 ? -1 : 1;
        if (dist <= left) { position.set(to.x, position.y, to.z); this.path.shift(); left -= dist; }
        else { position.x += (dx / dist) * left; position.z += (dz / dist) * left; left = 0; }
      }
      if (!this.path.length) actor.flip = 1;
    }
    const zone = this.spot.zone;
    const asleep = zone === 'bed' && !walking;
    const hop = walking ? Math.abs(Math.sin(now * 11)) * 0.16 : zone === 'counter' && !frozen ? Math.max(0, Math.sin(now * 5)) * 0.14 : 0;
    position.y = (asleep ? 0.24 : 0.02) + hop;
    actor.mesh.material.color.lerp(asleep ? DROWSY : AWAKE, Math.min(1, dt * 5));
    actor.animate(dt, asleep ? 0 : walking ? 1.6 : 1, asleep && !frozen ? 0.95 + Math.sin(now * 1.6 + this.place) * 0.03 : 1, asleep ? ASLEEP_SCALE : 1);
    for (const h of this.helpers.values()) {
      h.mesh.position.y = 0.02;
      h.animate(dt, 1, 1);
    }

    this.typing = zone === 'desk' && !walking;
    this.zzz.hidden = !asleep;
    this.asleep = asleep;

    // Someone awake with nothing to do wanders between spots in the lounge.
    if (zone === 'lounge' && !walking && !frozen && now > (this.wanderAt ?? (this.wanderAt = now + 6 + Math.random() * 10))) {
      this.wanderAt = undefined;
      const spot = freeSpot('lounge', LOUNGE, this);
      if (spot) this.moveTo(spot);
    }
  }

  /** Places the HTML labels over the sprite. */
  placeLabels(project) {
    const feet = project(this.position.x, this.position.y, this.position.z);
    const height = this.actor.height * (this.asleep ? ASLEEP_SCALE : 1);
    const head = project(this.position.x, this.position.y + height * Math.cos(LEAN), this.position.z - height * Math.sin(LEAN));
    this.tag.style.transform = `translate(${feet.x}px, ${feet.y + 3}px) translateX(-50%)`;
    this.zzz.style.transform = `translate(${head.x + 8}px, ${head.y - 14}px)`;
    this.bubble.style.transform = `translate(${head.x}px, ${head.y - 12}px) translate(-50%, -100%)`;
    this.bubble.style.zIndex = Math.round(feet.y);
    this.tag.style.zIndex = 1;
  }

  remove() {
    this.actor.remove();
    for (const h of this.helpers.values()) h.remove();
    for (const el of [this.tag, this.bubble, this.zzz]) el.remove();
  }
}

/** First free spot in a zone, or a random one in the lounge. */
function freeSpot(zone, spots, self) {
  const taken = new Set([...residents.values()].filter((r) => r !== self && r.spot?.zone === zone).map((r) => r.spot.index));
  if (self.spot?.zone === zone) taken.add(self.spot.index);
  const free = spots.map((s, index) => ({ ...s, zone, index })).filter((s) => !taken.has(s.index));
  return zone === 'lounge' ? free[Math.floor(Math.random() * free.length)] : free[0];
}

function assign(resident, agent) {
  const zone = resident.zoneFor(agent);
  if (resident.spot?.zone === zone) return;
  if (zone === 'desk') {
    // Its usual desk, or any other one when somebody is working there.
    const busy = new Set([...residents.values()].filter((r) => r !== resident && r.spot?.zone === 'desk').map((r) => r.desk));
    const usual = resident.place % DESKS.length;
    const other = DESKS.findIndex((_, i) => !busy.has(i));
    resident.desk = busy.has(usual) && other >= 0 ? other : usual;
    const { x, z } = deskSpot(DESKS[resident.desk]);
    const squeeze = busy.has(resident.desk) ? 0.7 : 0; // every desk is taken
    return resident.moveTo({ x: x + squeeze, z: z + squeeze, zone, index: resident.desk });
  }
  if (zone === 'bed') {
    // Beds are personal. When there are more agents than beds, the rest curl up in between.
    const { x, z } = BEDS[resident.place % BEDS.length];
    const extra = Math.floor(resident.place / BEDS.length);
    return resident.moveTo({ x: x + extra * 1.2, z: z + extra * 0.5, zone, index: resident.place });
  }
  const spots = zone === 'counter' ? COUNTER : LOUNGE;
  // A full room: share a spot, slightly to the side.
  resident.moveTo(freeSpot(zone, spots, resident) ?? { x: spots[0].x + Math.random(), z: spots[0].z + 0.4, zone, index: -1 });
}

function applyAgents(agents) {
  const ids = new Set(agents.map((a) => a.id));
  for (const [id, r] of residents) if (!ids.has(id)) { r.remove(); residents.delete(id); }

  // By label, so nobody's bed depends on who arrived first.
  for (const agent of agents.slice().sort((a, b) => a.label.localeCompare(b.label))) {
    let resident = residents.get(agent.id);
    if (!resident) {
      const used = new Set([...residents.values()].map((r) => r.place));
      let place = 0;
      while (used.has(place)) place++;
      resident = new Resident(agent, place);
      residents.set(agent.id, resident);
    }
    assign(resident, agent);
    resident.update(agent);
  }

  const count = (zone) => [...residents.values()].filter((r) => r.spot.zone === zone).length;
  AgentUI.setHtml($('o3-counts'),
    '<span class="st working">' + count('desk') + ' working</span><span class="st needs">' + count('counter') + ' waiting for you</span>' +
    '<span class="st idle">' + count('lounge') + ' awake</span><span class="st asleep">' + count('bed') + ' asleep</span>');
}

// ---- Data ----

async function refresh() {
  try {
    const data = await api('/api/mission?hours=1');
    applyAgents(data.agents);
    wake();
    notice.hidden = residents.size > 0;
    if (!residents.size) notice.textContent = 'Nobody has come to work yet.';
  } catch {
    if (residents.size) return; // keep the last picture; Mission Control reports the outage
    notice.hidden = false;
    notice.textContent = 'Waiting for NanoClaw…';
  }
}

await refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 3000);

// ---- Picking ----

const ray = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pressed = null;

function agentAt(e) {
  const r = canvas.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  ray.setFromCamera(pointer, camera);
  const meshes = [...residents.values()].flatMap((x) => [x.actor.mesh, ...[...x.helpers.values()].map((h) => h.mesh)]).filter((m) => m.visible);
  return ray.intersectObjects(meshes, false)[0]?.object.userData.agentId;
}

canvas.addEventListener('pointerdown', (e) => { pressed = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointermove', (e) => { if (!e.buttons) canvas.classList.toggle('hit', Boolean(agentAt(e))); });
canvas.addEventListener('click', (e) => {
  // A drag to turn the camera also ends in a click.
  if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 5) return;
  const id = agentAt(e);
  if (id) AgentUI.open(id);
});

// ---- Loop ----

const point = new THREE.Vector3();
let last = 0;

function draw(ms) {
  const now = ms / 1000;
  const dt = frozen ? 1 : Math.min(0.1, now - last); // a whole second, so nothing is left half faded
  last = now;
  controls.update();
  if (!frozen) screens.scroll.offset.y -= dt * 0.12;
  const { clientWidth: w, clientHeight: h } = stage;
  const project = (x, y, z) => {
    point.set(x, y, z).project(camera);
    return { x: ((point.x + 1) / 2) * w, y: ((1 - point.y) / 2) * h };
  };
  camera.updateMatrixWorld();
  for (const r of residents.values()) {
    r.step(dt, now);
    r.placeLabels(project);
  }
  const inUse = new Set([...residents.values()].filter((r) => r.typing).map((r) => r.desk));
  screens.forEach(({ screen, glow, on, off }, i) => {
    screen.material = inUse.has(i) ? on : off;
    glow.visible = inUse.has(i);
  });
  renderer.render(scene, camera);
  request = frozen && --framesLeft <= 0 ? 0 : requestAnimationFrame(draw);
}

// ---- Freezing ----

const freezeButton = document.createElement('button');
freezeButton.className = 'btn quiet';
$('o3-reset').before(freezeButton);

function setFrozen(on) {
  frozen = on;
  stage.parentElement.classList.toggle('frozen', on);
  freezeButton.textContent = on ? 'Unfreeze' : 'Freeze';
  freezeButton.title = on ? 'Bring the office back to life.' : 'Stop all movement to save energy. Agents still turn up in the right place.';
  // No stopping halfway: whoever was on the way arrives.
  if (on) for (const r of residents.values()) r.arrive();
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
