/**
 * The paintings on the Grand Staircase. They blink, wave at whoever is
 * passing, and drop in on each other, which leaves an empty frame behind.
 */
import { canvasTexture } from './hogwarts-kit.js';

const [W, H] = [192, 264];
/** The picture inside the frame. */
const VIEW = { x: 14, y: 14, w: 164, h: 200 };
const OUTSIDE = 156; // far enough to be out of the picture
const between = (a, b) => a + Math.random() * (b - a);

/** Whoever was painted. `x` is how far they are from the middle of the canvas they are on. */
class Sitter {
  constructor(id, looks) {
    Object.assign(this, { id, looks, x: 0, goal: 0, size: 1, wave: 0, trip: null });
    this.untilBlink = between(1, 5);
    this.untilWave = between(4, 30);
  }

  /** The picture that fits what they are doing. */
  look(time) {
    if (Math.abs(this.goal - this.x) > 2) return this.goal > this.x ? 'right' : 'left';
    if (this.wave > 0) return Math.floor(time * 5) % 2 ? 'waveA' : 'waveB';
    return this.untilBlink < 0 ? 'shut' : this.facing ?? 'still';
  }
}

export class Gallery {
  /** `hang(texture, i)` puts a canvas on the wall and returns its mesh. */
  constructor(hang) {
    this.hang = hang;
    this.paintings = [];
    this.untilVisit = 6;
    this.time = 0;
  }

  /** `people` come as id, name and `looks`: canvases of them, by what they are doing. */
  show(people) {
    for (const p of this.paintings) p.mesh.takeDown();
    this.paintings = people.map(({ id, name, looks }, i) => {
      const sitter = new Sitter(id, looks);
      const painting = { i, sitter, people: [sitter], back: backdrop(i, name), drawn: '' };
      sitter.home = sitter.in = painting;
      painting.texture = canvasTexture(W, H, (g) => { painting.g = g; });
      this.draw(painting);
      painting.mesh = this.hang(painting.texture, i);
      return painting;
    });
  }

  update(dt) {
    this.time += dt;
    const sitters = this.paintings.map((p) => p.sitter);
    for (const s of sitters) {
      s.untilBlink -= dt;
      if (s.untilBlink < -0.14) s.untilBlink = between(2, 6);
      s.wave -= dt;
      s.untilWave -= dt;
      if (s.untilWave < 0) { s.wave = 1.8; s.untilWave = between(14, 40); }
      const step = Math.min(Math.abs(s.goal - s.x), dt * 78);
      s.x += Math.sign(s.goal - s.x) * step;
      s.size += ((s.in?.people.length > 1 ? 0.84 : 1) - s.size) * Math.min(1, dt * 5);
      if (s.trip) this.travel(s, dt);
    }
    this.untilVisit -= dt;
    if (this.untilVisit < 0) {
      this.untilVisit = between(5, 11);
      const idle = sitters.filter((s) => !s.trip && s.home.people.length === 1);
      if (idle.length > 1 && sitters.filter((s) => s.trip).length < 2) {
        const guest = idle.splice(Math.floor(Math.random() * idle.length), 1)[0];
        const host = idle[Math.floor(Math.random() * idle.length)];
        const side = host.home.mesh.position.x < guest.home.mesh.position.x ? -1 : 1;
        guest.trip = { host, side, leg: 'leave' };
        host.trip = { leg: 'host' }; // stays in, so nobody else plans on them
        guest.goal = side * OUTSIDE;
      }
    }
    for (const p of this.paintings) this.draw(p);
  }

  /** Out of the frame, along the wall unseen, into the other one, a chat, and back again. */
  travel(s, dt) {
    const { trip } = s;
    if (trip.leg === 'host') return;
    const { host, side } = trip;
    const there = Math.abs(s.goal - s.x) < 1;
    const move = (to, x) => {
      if (s.in) s.in.people.splice(s.in.people.indexOf(s), 1);
      s.in = to;
      if (to) { to.people.push(s); s.x = x; }
    };
    if (trip.leg === 'leave' && there) { move(null); trip.leg = 'walk'; trip.wait = between(0.8, 1.8); }
    else if (trip.leg === 'walk' && (trip.wait -= dt) < 0) {
      move(host.home, -side * OUTSIDE);
      s.goal = -side * 38; host.goal = side * 38;
      trip.leg = 'chat'; trip.wait = between(9, 15);
      s.facing = side > 0 ? 'glanceRight' : 'glanceLeft';
      host.facing = side > 0 ? 'glanceLeft' : 'glanceRight';
      host.wave = 2.4;
    } else if (trip.leg === 'chat') {
      if ((trip.wait -= dt) < 0) { s.goal = -side * OUTSIDE; s.facing = null; host.wave = 1.6; trip.leg = 'part'; }
    } else if (trip.leg === 'part' && there) { move(null); host.goal = 0; host.facing = null; host.trip = null; trip.leg = 'back'; trip.wait = between(0.8, 1.8); }
    else if (trip.leg === 'back' && (trip.wait -= dt) < 0) { move(s.home, side * OUTSIDE); s.goal = 0; s.trip = null; }
  }

  /** Only when something in the picture has changed. */
  draw(p) {
    const scene = p.people.map((s) => {
      const look = s.look(this.time);
      const walking = look === 'left' || look === 'right';
      return { look: s.looks[look], x: Math.round(s.x), size: s.size, up: walking ? Math.abs(Math.sin(s.x * 0.13)) * 5 : 0, key: s.id + look + Math.round(s.x) + s.size.toFixed(2) };
    });
    const key = scene.map((s) => s.key).join();
    if (key === p.drawn) return;
    p.drawn = key;
    const { g } = p;
    g.drawImage(p.back, 0, 0);
    g.save();
    g.beginPath();
    g.rect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    g.clip();
    for (const { look, x, size, up } of scene) {
      const w = 160 * size;
      g.drawImage(look, W / 2 + x - w / 2, VIEW.y + VIEW.h - w - up, w, w + 6);
    }
    g.restore();
    p.texture.needsUpdate = true;
  }
}

/** Frame, wash and brass plate: what is left when nobody is in. */
function backdrop(i, name) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = ['#c79a3c', '#8a5a2c', '#b58a4a'][(i * 7) % 3];
  g.fillRect(0, 0, W, H);
  const wash = g.createRadialGradient(96, 100, 16, 96, 116, 132);
  wash.addColorStop(0, ['#7a6a4a', '#5a6a72', '#7a5058', '#5f7058'][(i * 5) % 4]);
  wash.addColorStop(1, '#2a2226');
  g.fillStyle = wash;
  g.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  // An armchair to come back to
  g.fillStyle = 'rgba(30, 18, 20, 0.55)';
  g.beginPath(); g.roundRect(52, 96, 88, 130, 26); g.fill();
  g.fillStyle = 'rgba(120, 52, 48, 0.4)';
  g.beginPath(); g.roundRect(60, 104, 72, 122, 20); g.fill();
  // A brass plate with the name
  g.fillStyle = '#2b1c10'; g.fillRect(14, 220, 164, 34);
  g.fillStyle = '#f3dda6'; g.font = 'bold 25px Palatino, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name, 96, 238, 156);
  return c;
}
