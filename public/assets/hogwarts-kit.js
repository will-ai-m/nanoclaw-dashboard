/** Shape building shared by the Hogwarts characters and the castle. */
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const scale = new THREE.Vector3();
const place = new THREE.Vector3();

/** The same "random" numbers on every visit. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvasTexture(w, h, draw, smooth = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (!smooth) t.magFilter = THREE.NearestFilter;
  return t;
}

/**
 * Collects shapes and merges them, so a whole room or a head is one draw call.
 * Options for every shape: `rx ry rz` turn it, `dir` points its top somewhere,
 * `sx sy sz` stretch it, `glow` exempts it from lighting, `flip` lights it from
 * inside, `tex` puts it in a textured layer.
 */
export class Batch {
  constructor() { this.layers = new Map(); }

  add(geometry, color, x = 0, y = 0, z = 0, o = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (o.dir) quaternion.setFromUnitVectors(UP, place.set(...o.dir).normalize());
    else quaternion.setFromEuler(euler.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'));
    matrix.compose(place.set(x, y, z), quaternion, scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
    g.applyMatrix4(matrix);

    const key = o.tex || '';
    if (!this.layers.has(key)) this.layers.set(key, { position: [], normal: [], color: [], glow: [] });
    const layer = this.layers.get(key);
    const c = new THREE.Color(color);
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    const sign = o.flip ? -1 : 1;
    for (let i = 0; i < p.length; i += 3) {
      layer.position.push(p[i], p[i + 1], p[i + 2]);
      layer.normal.push(n[i] * sign, n[i + 1] * sign, n[i + 2] * sign);
      layer.color.push(c.r, c.g, c.b);
      layer.glow.push(o.glow ? 1 : 0);
    }
    geometry.dispose();
    return this;
  }

  /** x and z are the centre, y is the underside. Large faces are split up so baked light can vary across them. */
  box(w, h, d, color, x, y, z, o) {
    const cut = (n) => Math.min(20, Math.max(1, Math.ceil(n / 0.9)));
    return this.add(new THREE.BoxGeometry(w, h, d, cut(w), cut(h), cut(d)), color, x, y + h / 2, z, o);
  }

  /** `r` is the bottom radius, `o.r2` the top one. */
  cylinder(r, h, color, x, y, z, o = {}) {
    return this.add(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.sides ?? 14, Math.max(1, Math.ceil(h / 1.2))), color, x, y + h / 2, z, o);
  }

  ball(r, color, x, y, z, o = {}) { return this.add(new THREE.SphereGeometry(r, o.sides ?? 12, o.rings ?? 8), color, x, y, z, o); }

  /** Centred on x, y, z, unlike `cylinder`. */
  cone(r, h, color, x, y, z, o = {}) { return this.add(new THREE.ConeGeometry(r, h, o.sides ?? 8), color, x, y, z, o); }

  torus(r, tube, color, x, y, z, o = {}) { return this.add(new THREE.TorusGeometry(r, tube, o.rings ?? 6, o.sides ?? 18, o.arc ?? Math.PI * 2), color, x, y, z, o); }

  geometry(key = '') {
    const layer = this.layers.get(key);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(layer.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(layer.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(layer.color, 3));
    return g;
  }
}

/** A soft round spot: shadows under feet, halos around flames. */
export function spotTexture(rgb, alpha) {
  return canvasTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    r.addColorStop(0, `rgba(${rgb},${alpha})`);
    r.addColorStop(0.45, `rgba(${rgb},${alpha * 0.45})`);
    r.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
}
