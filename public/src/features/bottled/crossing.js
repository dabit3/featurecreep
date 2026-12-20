export const sounds = {
  whale: { name: 'Whale song', shape: 'Rolling bridge', color: '#65fff4', ink: '#006d89',
    length: 9.4, life: 8, rise: 0 },
  door: { name: 'Door slam', shape: 'Sturdy slab', color: '#ffcc71', ink: '#b45011',
    length: 3.5, life: 15, rise: 0 },
  bird: { name: 'Birdsong', shape: 'Rising steps', color: '#ff9e94', ink: '#bf3548',
    length: 5.2, life: 7, rise: 1.8 },
  bell: { name: 'Bell chime', shape: 'Boosted jump', color: '#dec2ff', ink: '#7a42ce',
    length: 3.6, life: 7, rise: 0 },
  record: { name: 'Jazz riff', shape: 'Fast slide', color: '#c8ff93', ink: '#36844b',
    length: 5.6, life: 6, rise: -1.8 },
};

// Distances in metres from the starting lip. Each far rim becomes the next checkpoint.
export const passes = [
  { name: 'Whale Wash', view: 'gorge', gap: 9.2, height: 0,
    sources: ['whale'], note: [4.6, 2.2] },
  { name: 'Knockwood Rise', view: 'narrows', gap: 8.6, height: 1.8,
    sources: ['door', 'bird'], note: [3.6, 3.4] },
  { name: 'Bell Tower', view: 'mesa', gap: 14.2, height: 3.1,
    sources: ['bell', 'whale'], note: [13.6, 4.6] },
  { name: 'Needle Drop', view: 'narrows', gap: 16.1, height: 0,
    sources: ['record', 'bird', 'door'], note: [8, 3.8] },
  { name: 'Last Light', view: 'orchid', gap: 19.6, height: 4.9,
    sources: ['whale', 'bell', 'bird'], note: [8.5, 4.1] },
];

export const tick = 1 / 120;
const gravity = 23;
const stepHeight = .34;
const speed = 4.45;
const jumpSpeed = 8.6;
const springSpeed = 13.8;
const approach = (from, to, by) => from + Math.sign(to - from) * Math.min(by, Math.abs(to - from));
export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

export function surface(road, t) {
  const u = clamp(t);
  switch (road.kind) {
    case 'whale':
      return road.y + .57 * Math.sin(Math.PI * u) * Math.sin(3 * Math.PI * u - road.age * 1.6);
    case 'bird':
      return road.y + road.sound.rise * Math.min(6, Math.floor(7 * u)) / 6;
    case 'record':
      return road.y + road.sound.rise * (.5 - .5 * Math.cos(u * Math.PI));
    default: return road.y;
  }
}

export function extent(road) {
  const t = clamp((road.age - .11) / road.duration);
  return 1 - (1 - t) ** 2;
}

export class Crossing {
  constructor(emit = () => {}, encore = false) {
    this.emit = emit;
    this.encore = encore;
    this.elapsed = 0;
    this.falls = 0;
    this.notes = 0;
    this.enter(0);
  }

  enter(index) {
    this.index = index;
    this.pass = passes[index];
    this.started = index > 0;
    this.slots = ['empty', 'empty', 'empty'];
    this.reset();
  }

  reset() {
    this.roads = [];
    this.player = { x: -1.23, y: 0, vx: 0, vy: 0, face: 1, grounded: true, ground: 'rock',
      stride: 0, step: 0, impact: 0, casting: 0 };
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.gotNote = false;
    this.timer = 0;
    this.phase = 'ready';
  }

  retry(reason = 'retry') {
    if (this.phase === 'won' || this.phase === 'across') return;
    for (const [i, slot] of this.slots.entries()) {
      if (slot === 'spent') this.slots[i] = 'full';
    }
    this.reset();
    this.emit(reason);
  }

  get intro() { return !this.started; }
  get playing() { return this.phase === 'ready' || this.phase === 'moving'; }
  get atLaunchPoint() {
    const last = this.roads.at(-1);
    return this.roads.length === this.pass.sources.length && last?.kind === 'bell' &&
      this.player.grounded && this.player.ground === 'bell' &&
      this.player.x >= last.x + last.sound.length / 2;
  }
  lifetime(sound) { return sound.life * (this.encore ? .67 : 1); }

  // Each echo has one matching flask. Once poured, the strand grows out of
  // the previous strand, even if the player is running or in mid-jump.
  use(i) {
    const kind = this.pass.sources[i];
    if (!this.playing || !kind || this.slots[i] === 'spent') return false;
    this.started = true;
    if (this.slots[i] === 'empty') {
      this.slots[i] = 'full';
      this.emit('catch', { kind, i });
      return true;
    }
    const last = this.roads.at(-1);
    const sound = sounds[kind];
    const road = {
      kind, sound, i, x: last ? last.x + last.sound.length : 0,
      y: last ? last.y + last.sound.rise : 0,
      age: last ? Math.min(0, last.age - last.duration) : 0,
      duration: kind === 'door' ? .17 : .32,
      life: this.lifetime(sound),
    };
    this.slots[i] = 'spent';
    this.roads.push(road);
    this.phase = 'moving';
    this.player.casting = .64;
    this.emit('pour', road);
    return true;
  }

  jump() {
    if (this.playing && this.started) this.jumpBuffer = .15;
  }

  groundAt(x) {
    if (x <= 0) return { height: 0, kind: 'rock' };
    if (x >= this.pass.gap) return { height: this.pass.height, kind: 'rock' };
    for (const road of this.roads) {
      const u = (x - road.x) / road.sound.length;
      if (u >= 0 && u <= extent(road) && road.age < road.life) {
        return { height: surface(road, u), kind: road.kind };
      }
    }
    return null;
  }

  step(axis) {
    if (!this.started || this.phase === 'won') return;
    const p = this.player;
    this.elapsed += tick;
    this.timer += tick;
    if (this.phase === 'fall') {
      if (this.timer > .53) this.retry('returned');
      return;
    }
    if (this.phase === 'across') {
      if (this.timer > 1) {
        this.enter(this.index + 1);
        this.emit('checkpoint');
      }
      return;
    }

    for (const road of this.roads) {
      const before = road.age;
      road.age += tick;
      if (before < road.life && road.age >= road.life) this.emit('fade', road);
    }
    if (this.roads.length && p.x <= 0 && this.roads[0].age >= this.roads[0].life) {
      this.retry('faded');
      return;
    }
    p.casting = Math.max(0, p.casting - tick);
    p.impact = Math.max(0, p.impact - tick);
    if (p.grounded) this.coyote = .115;
    else this.coyote -= tick;
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      const spring = p.ground === 'bell';
      p.vy = spring ? springSpeed : jumpSpeed;
      p.grounded = false;
      this.coyote = this.jumpBuffer = 0;
      this.emit(spring ? 'spring' : 'jump');
    }
    this.jumpBuffer -= tick;
    if (axis) p.face = Math.sign(axis);
    const fast = p.ground === 'record' && p.grounded;
    p.vx = approach(p.vx, axis * speed * (fast ? 1.44 : 1), tick * (p.grounded ? 35 : 17));
    if (p.grounded) {
      p.stride += Math.abs(p.vx) * tick;
      if (p.stride - p.step >= .97) {
        p.step = p.stride;
        this.emit('step', p.ground);
      }
    }
    const oldY = p.y;
    p.x = clamp(p.x + p.vx * tick, -2.25, this.pass.gap + 1.1);
    if (!this.roads.length && p.x > -.08) {
      p.x = -.08;
      p.vx = 0;
    }
    p.vy -= gravity * tick;
    p.y += p.vy * tick;
    let floor = this.groundAt(p.x);
    // Allow a small step up, but not a teleport through a high rim.
    if (floor && floor.height > oldY + stepHeight && p.x >= this.pass.gap) {
      p.x = this.pass.gap - .01;
      p.vx = 0;
      floor = this.groundAt(p.x);
    }
    if (floor && ((p.grounded && Math.abs(floor.height - oldY) <= stepHeight) ||
        (p.vy <= 0 && oldY >= floor.height - .06 && p.y <= floor.height))) {
      if (!p.grounded) {
        p.impact = .15;
        this.emit('land', floor.kind);
      }
      p.ground = floor.kind;
      p.y = floor.height;
      p.vy = 0;
      p.grounded = true;
    } else {
      p.grounded = false;
    }

    const [nx, ny] = this.pass.note;
    if (!this.gotNote && Math.abs(nx - p.x) < .54 && ny > p.y - .1 && ny < p.y + 1.66) {
      this.gotNote = true;
      this.emit('note');
    }
    if (p.x >= this.pass.gap && p.grounded) {
      this.notes += Number(this.gotNote);
      this.phase = this.index + 1 === passes.length ? 'won' : 'across';
      this.timer = 0;
      p.vx = 0;
      this.emit(this.phase);
    } else if (p.y < -4.2) {
      this.falls++;
      this.phase = 'fall';
      this.timer = 0;
      this.emit('fall');
    }
  }
}
