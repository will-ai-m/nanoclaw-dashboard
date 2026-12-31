/**
 * Head-and-shoulders portraits of the cast, taken of the same 3D figures that
 * live in the castle. Used for its paintings, the agent panel and Mission Control.
 */
import * as THREE from 'three';
import { Elf, Figure } from './hogwarts-figures.js';

const SIZE = 192;
const portraits = new Map();
let studio = null;

function openStudio() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(SIZE, SIZE, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#f4f0ff', '#8a7078', 2.5));
  const key = new THREE.DirectionalLight('#ffe8c6', 2);
  key.position.set(-3, 4, 7);
  scene.add(key);
  return { renderer, scene, camera: new THREE.PerspectiveCamera(18, 1, 0.5, 60) };
}

/** Everything a painting can do: which way it faces, and `at` which moment of the pose. */
const LOOKING = {
  still: { turn: -0.16 }, shut: { turn: -0.16, shut: true }, left: { turn: -1.05 }, right: { turn: 1.05 }, glanceLeft: { turn: -0.55 }, glanceRight: { turn: 0.55 },
  waveA: { turn: -0.1, pose: 'greet', at: Math.PI / 14 }, waveB: { turn: -0.1, pose: 'greet', at: (3 * Math.PI) / 14 },
};

function hold(figure, { turn, shut = false, pose = 'stand', at = 0 }) {
  figure.setPose(pose);
  figure.heading = turn;
  figure.clock = at;
  figure.animate(0, true);
  figure.eyesOpen.visible = !shut;
  figure.eyesShut.visible = shut;
}

/** Canvases with the character on a clear background, by what they are doing. */
export function pictures(id, wanted = Object.keys(LOOKING)) {
  if (!portraits.has(id)) portraits.set(id, { looks: {} });
  const { looks } = portraits.get(id);
  const missing = wanted.filter((name) => !looks[name]);
  if (missing.length) {
    studio ??= openStudio();
    const { renderer, scene, camera } = studio;
    const elf = id === 'elf';
    const figure = elf ? new Elf(1) : new Figure(id);
    if (elf) figure.root.rotation.y = 0;
    else figure.root.scale.setScalar(1 / figure.size);
    // Hats and big hair need more room.
    const tall = elf ? 1.86 : figure.height / figure.size;
    const span = tall > 2.5 ? 2.15 : 1.75;
    const middle = tall - span * 0.46;
    camera.position.set(0, middle + 0.15, span / 2 / Math.tan((camera.fov * Math.PI) / 360) + 0.5);
    camera.lookAt(0, middle, 0);
    scene.add(figure.root);
    for (const name of missing) {
      if (!elf) hold(figure, LOOKING[name]);
      renderer.render(scene, camera);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
      looks[name] = canvas;
    }
    figure.dispose();
  }
  return looks;
}

/** A canvas with the character on a clear background. */
export function paint(id) { return pictures(id, ['still']).still; }

/** The same as an image address. */
export function portraitUrl(id) {
  const canvas = paint(id);
  const entry = portraits.get(id);
  if (!entry.url) {
    const bytes = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), (c) => c.charCodeAt(0));
    entry.url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  }
  return entry.url;
}
