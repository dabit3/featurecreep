export const pigments = {
  red: { name: 'Crimson', animal: 'ibis', hex: '#f23c36', symbol: '◆' },
  blue: { name: 'Cobalt', animal: 'peacock', hex: '#428bff', symbol: '●' },
  gold: { name: 'Ochre', animal: 'lion', hex: '#ffb828', symbol: '▲' },
  green: { name: 'Emerald', animal: 'frog', hex: '#19dd91', symbol: '✦' },
};

const painting = (color, x, y, size, height = size) => ({ color, x, y, size, height });
const wall = (color, x, radius = 111) => ({ color, x, radius });
const patrol = (x, y, left, right, speed, direction = -1) => ({ x, y, left, right, speed, direction });

export const galleries = [
  {
    name: 'Crimson Hall', art: 'hall', duration: 75, exit: 1530, windows: [800],
    paintings: [painting('red', 351, 288, 358, 272)],
    walls: [wall('red', 1190, 207)],
    guards: [patrol(1385, 664, 420, 1390, 99)],
  },
  {
    name: 'The Triptych Wing', art: 'panorama', duration: 80, exit: 1098, windows: [502, 1098],
    paintings: [painting('blue', 186, 240, 168), painting('red', 800, 240, 168), painting('gold', 1410, 240, 168)],
    walls: [wall('red', 186), wall('blue', 800), wall('gold', 1410)],
    guards: [patrol(765, 588, 242, 1080, 123), patrol(1110, 708, 590, 1470, 141, 1)],
  },
  {
    name: 'Grand Rotunda', art: 'rotunda', duration: 52, exit: 800, windows: [350, 800, 1250],
    paintings: [
      painting('blue', 145, 253, 148), painting('red', 571, 275, 142),
      painting('green', 1029, 275, 142), painting('gold', 1455, 253, 148),
    ],
    walls: [wall('green', 145), wall('gold', 571), wall('blue', 1029), wall('red', 1455)],
    guards: [patrol(682, 595, 150, 1190, 151), patrol(962, 718, 420, 1455, 162, 1), patrol(1435, 624, 750, 1480, 115)],
  },
];

const near = (a, b, radius) => Math.abs(a - b) <= radius;
export const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
export const wallY = 445;
export const floorY = 560;
export const spread = .31;
export const limits = { left: 72, right: 1532, front: 753 };

export function beamFor(guard, time) {
  const { x, y, direction, state, target, index } = guard;
  const scale = (278 + (y - 580) * .24) / 768;
  const hand = { x: x + direction * 88 * scale, y: y - 359 * scale };
  let angle = .22 + .42 * Math.sin(time * 1.85 + index * 2.8);
  if (state === 'alert') angle = -.66 + .15 * Math.cos(time * 2);
  if (state === 'investigate') angle = -.18 + .25 * Math.sin(time * 2.6);
  if (state === 'inspect') {
    angle = Math.atan2(target.y - hand.y, Math.abs(target.x - hand.x)) + .1 * Math.cos(time * 3);
  }
  return {
    x: hand.x + direction * 122 * scale * Math.cos(angle),
    y: hand.y + 122 * scale * Math.sin(angle),
    scale, angle, direction, spread, reach: state === 'inspect' ? 310 : 408,
  };
}

// The renderer and the watchman use the same projected sector, including its curved far edge.
export function inBeam(beam, player) {
  const dx = (player.x - beam.x) * beam.direction;
  const dy = player.y - 32 - beam.y;
  return Math.hypot(dx, dy) < beam.reach && Math.abs(Math.atan2(dy, dx) - beam.angle) < beam.spread;
}

function walkGuard(g, dt) {
  if (g.state === 'alert' || g.state === 'inspect') {
    g.wait -= dt;
    if (g.wait > 0) return;
    if (g.state === 'alert') g.state = 'investigate';
    else {
      g.state = 'patrol';
      g.target = null;
      g.direction = g.x < (g.left + g.right) / 2 ? 1 : -1;
    }
  }
  const investigating = g.state === 'investigate';
  const dest = investigating ? g.stop : g.direction > 0 ? g.right : g.left;
  const dx = dest - g.x;
  const step = dt * g.speed * (investigating ? 1.62 : 1);
  const dy = (investigating ? 581 : g.lane) - g.y;
  g.y += clamp(dy, -step, step);
  g.x += clamp(dx, -step, step);
  g.stride += Math.min(Math.abs(dx), step);
  if (Math.abs(dx) > step) return;
  if (investigating) {
    if (Math.abs(dy) > step) return;
    g.state = 'inspect';
    g.wait = 2.4;
    g.direction = Math.sign(g.target.x - g.x);
  } else g.direction *= -1;
}

export class Tour {
  constructor(index = 0) {
    this.index = index;
    this.room = galleries[index];
    this.history = [];
    this.events = [];
    this.phase = 'ready';
    this.time = 0;
    this.player = { x: this.room.paintings[0].x - (index ? 0 : 80), y: 626, direction: 1, stride: 0 };
    this.guards = this.room.guards.map((g, i) => ({
      ...g, index: i, state: 'patrol', lane: g.y, stride: 0, target: null,
    }));
    this.colors = [];
    this.prints = [];
    this.exposure = 0;
    this.contact = 0;
    this.destination = null;
  }

  get seconds() { return Math.max(0, this.room.duration - this.time); }
  get finished() { return this.phase !== 'ready' && this.phase !== 'playing'; }
  get worn() { return this.colors.at(-1); }
  get complete() { return this.prints.length === this.room.paintings.length && !this.colors.length; }
  get atExit() { return near(this.player.x, this.room.exit, 69) && this.player.y < 630; }
  get wall() { return this.room.walls.find(w => near(this.player.x, w.x, w.radius)); }
  get hidden() { return Boolean(this.worn && this.player.y < 485 && this.wall?.color === this.worn); }
  get frame() {
    if (this.player.y > 654) return;
    return this.room.paintings.find(f => near(this.player.x, f.x, this.index ? 110 : 170));
  }
  get inLight() { return this.guards.some(g => inBeam(beamFor(g, this.time), this.player)); }

  save() {
    if (this.finished) return;
    const { time, phase, player, guards, colors, prints, exposure, contact } = this;
    this.history.push({
      time, phase, player: { ...player }, guards: guards.map(g => ({ ...g })),
      colors: [...colors], prints: [...prints], exposure, contact,
    });
    if (this.history.length > 64) this.history.shift();
    this.phase = 'playing';
  }

  undo() {
    if (!this.history.length) return;
    Object.assign(this, this.history.pop());
    this.destination = null;
    this.events = [];
  }

  // Tap the canvas, the silk under it, or a patch of floor. Dragging keeps fine floor control.
  steer(x, y) {
    const panel = this.room.walls.find(w => near(x, w.x, w.radius + 12));
    const art = this.room.paintings.find(f => near(x, f.x, f.size / 2 + 22));
    if (art && y < art.y + art.height / 2 + 27) {
      x = art.x;
      y = floorY + 12;
    } else if (panel && y < floorY) {
      x = panel.x;
      y = wallY;
    } else if (near(x, this.room.exit, 78) && y < 635) {
      x = this.room.exit;
      y = floorY + 12;
    } else y = Math.max(floorY, y);
    this.destination = { x: clamp(x, limits.left, limits.right), y: Math.min(limits.front, y) };
  }

  wear(color) {
    if (this.finished || this.worn === color || !this.colors.includes(color)) return;
    this.save();
    this.colors.splice(this.colors.indexOf(color), 1);
    this.colors.push(color);
    this.contact = 0;
    this.events.push({ type: 'wear', color });
  }

  act() {
    const frame = this.frame;
    if (this.finished || !frame) return false;
    this.save();
    this.destination = null;
    const { color } = frame;
    this.contact = 0;
    if (this.colors.includes(color)) {
      this.colors.splice(this.colors.indexOf(color), 1);
      this.events.push({ type: 'return', color, frame });
    } else {
      this.colors.push(color);
      const distance = g => Math.hypot(g.x - frame.x, g.y - floorY);
      const guard = this.guards.reduce((a, b) => distance(a) <= distance(b) ? a : b);
      const direction = guard.x >= frame.x ? -1 : 1;
      const stop = clamp(frame.x - direction * 133, limits.left, limits.right);
      Object.assign(guard, { target: frame, state: 'alert', direction, stop, wait: this.index ? 1.45 : 4.2 });
      this.events.push({ type: 'borrow', color, frame, guard: guard.index });
    }
    return true;
  }

  move(dt, dx, dy) {
    const p = this.player;
    const target = this.destination;
    if (target) {
      dx = target.x - p.x;
      dy = target.y - p.y;
    }
    const length = Math.hypot(dx, dy);
    const distance = target ? Math.min(length, 440 * dt) : 440 * dt;
    const prevX = p.x, prevY = p.y;
    const ratio = length ? distance / length : 0;
    p.x = clamp(p.x + dx * ratio, limits.left, limits.right);
    const back = this.wall ? wallY : Math.min(floorY, p.y + dt * 510);
    p.y = clamp(p.y + dy * ratio, back, limits.front);
    if (Math.abs(dx) > .05) p.direction = Math.sign(dx);
    p.stride += Math.hypot(p.x - prevX, p.y - prevY);
    if (target && length <= distance) this.destination = null;
  }

  tick(seconds, dx = 0, dy = 0) {
    while (seconds > 0 && this.phase === 'playing') {
      const dt = Math.min(seconds, 1 / 60);
      seconds -= dt;
      const before = this.seconds;
      this.time += dt;
      if (before > 10 && this.seconds <= 10) this.events.push({ type: 'clock' });
      if (this.seconds <= 1e-7) {
        this.time = this.room.duration;
        this.phase = 'sunrise';
        break;
      }
      this.move(dt, dx, dy);
      for (const g of this.guards) walkGuard(g, dt);
      if (this.hidden) {
        this.contact += dt;
        if (this.contact >= .25 && !this.prints.includes(this.worn)) {
          this.prints.push(this.worn);
          this.events.push({ type: 'blend', color: this.worn });
        }
      } else this.contact = 0;
      const exposed = !this.hidden && this.inLight;
      this.exposure = clamp(this.exposure + dt * (exposed ? 1 / (.65 - this.index * .085) : -1.95), 0, 1);
      if (this.exposure >= 1) this.phase = 'caught';
      else if (this.complete && this.atExit) {
        this.phase = 'cleared';
      }
    }
    if (this.finished) this.destination = null;
  }
}
