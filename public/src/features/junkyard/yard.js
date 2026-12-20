// Metres in the salvage lane. Portrait turns the entire lane, not the physics.
export const WIDTH = 96;
export const HEIGHT = 48;
export const START = { x: 9, y: 24 };
export const EXIT = { x: 87, y: 24 };
export const NOSE = 2.75;
export const RADIUS = 6.6;
export const STROKE = 5.4;
export const HZ = 60;
export const SECONDS = 30;
export const TICKS = SECONDS * HZ;
export const VENT = 5 * HZ;
const windup = 15;
const pushTime = 57;
export const EJECTION = 29;

export const yards = [
  {
    name: 'First cut',
    stacks: [[47, 24, ['turbine', 'tank']]],
    nuts: [[24, 13], [24, 35], [72, 24]],
    freight: [[32, 40], [70, 8]],
  },
  {
    name: 'The dogleg',
    stacks: [[32, 18, ['drive', 'turbine']], [65, 30, ['tank', 'drive']]],
    nuts: [[17, 9], [46, 35], [81, 11]],
    freight: [[19, 31], [47, 14], [75, 31]],
  },
  {
    name: 'Hot iron',
    stacks: [[51, 24, ['tank', 'turbine', 'drive']]],
    hot: true,
    nuts: [[15, 39], [27, 9], [78, 36]],
    freight: [[30, 33], [18, 14], [72, 28]],
  },
  {
    name: 'Split shift',
    stacks: [[31, 30, ['tank', 'drive']], [65, 24, ['turbine', 'drive', 'tank']]],
    hot: true,
    nuts: [[16, 11], [47, 7], [83, 37]],
    freight: [[18, 25], [49, 27], [74, 16], [78, 31]],
  },
  {
    name: 'Last orders',
    stacks: [[27, 24, ['drive', 'turbine']], [51, 18, ['tank', 'drive']], [75, 30, ['turbine', 'tank']]],
    hot: true,
    nuts: [[10, 9], [38, 39], [62, 8]],
    freight: [[14, 33], [38, 16], [63, 30]],
  },
];

export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const ease = n => n * n * (3 - 2 * n);
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const minimumCrew = yard => 1 + yard.stacks.reduce((n, stack) => n + stack[2].length - 1, 0);

function tug() {
  return { ...START, vx: 0, vy: 0, angle: 0, thrust: 0, slot: -1, push: 0, age: 0, recoil: 0 };
}

// Record resolved poses and pusher travel, not inputs: a changed pile or a
// drifting container on a later flight can't divert an already recorded ship.
class Tape {
  constructor() {
    this.frames = new Float32Array((TICKS + 1) * 7);
    this.hits = [];
    this.write(0, tug());
  }

  write(t, ship) {
    const f = this.frames;
    let i = t * 7;
    f[i++] = ship.x;
    f[i++] = ship.y;
    f[i++] = ship.angle;
    f[i++] = ship.thrust;
    f[i++] = ship.slot;
    f[i++] = ship.push;
    f[i] = ship.age;
    if (ship.slot !== -1 && ship.age === 1) this.hits.push({ id: ship.slot, tick: t });
    this.last = t;
  }

  read(t, ship) {
    const f = this.frames;
    let i = Math.min(t, this.last) * 7;
    ship.x = f[i++];
    ship.y = f[i++];
    ship.angle = f[i++];
    ship.thrust = f[i++];
    ship.slot = f[i++];
    ship.push = f[i++];
    ship.age = f[i];
  }
}

function release(ship, recoil) {
  ship.slot = -1;
  ship.push = ship.age = ship.thrust = 0;
  ship.vx = recoil ? 0 : 4;
  ship.recoil = recoil ? 20 : 0;
}

function kickback(ship) {
  ship.x -= .035 * ship.recoil;
  ship.recoil--;
}

function press(ship, slot, hot) {
  if (hot && ship.age >= VENT) {
    release(ship, true);
    return;
  }
  ship.age++;
  const a = ease(Math.min(1, ship.age / windup));
  ship.push = ease(clamp((ship.age - windup) / pushTime, 0, 1));
  ship.x = ship.fromX + (slot.home - RADIUS - NOSE - ship.fromX) * a + ship.push * STROKE;
  ship.y = ship.fromY + (slot.y - ship.fromY) * a;
  ship.angle = ship.fromAngle * (1 - a);
  ship.thrust = .45 + a * .55;
}

function drift(ship, dx, dy) {
  const power = Math.min(1, Math.hypot(dx, dy));
  const force = power ? .17 : .22;
  ship.vx += (dx * 22 - ship.vx) * force;
  ship.vy += (dy * 22 - ship.vy) * force;
  ship.thrust += (power - ship.thrust) * .28;
  if (power > .05) {
    const delta = Math.atan2(dy, dx) - ship.angle;
    ship.angle += Math.atan2(Math.sin(delta), Math.cos(delta)) * .29;
  }
  ship.x = clamp(ship.x + ship.vx / HZ, NOSE, WIDTH - NOSE);
  ship.y = clamp(ship.y + ship.vy / HZ, NOSE, HEIGHT - NOSE);
}

export class Flight {
  constructor(yard, tapes = []) {
    this.yard = yard;
    this.tick = 0;
    this.won = false;
    this.ship = tug();
    this.record = new Tape();
    this.ghosts = tapes.map(tape => ({ ...tug(), tape }));
    this.nuts = yard.nuts.map(([x, y]) => ({ x, y, taken: false }));
    this.freight = yard.freight.map(([x, y], i) => ({
      x, y, vx: 0, vy: 0, angle: 1.4 + 1.8 * i, spin: i % 2 ? .18 : -.16,
    }));
    this.events = [];
    this.slots = [];
    this.piles = yard.stacks.map(([x, y, parts]) => {
      const slots = parts.map((art, i) => {
        const slot = { id: this.slots.length, art, home: x, x,
          y: y + (2 * i + 1 - parts.length) * RADIUS, push: 0, pilot: null };
        this.slots.push(slot);
        return slot;
      });
      return { x, y, slots, opened: 0, gap: RADIUS * parts.length };
    });
    for (const tape of tapes) {
      for (const hit of tape.hits) {
        const slot = this.slots[hit.id];
        slot.arrival = Math.min(slot.arrival ?? TICKS, hit.tick);
      }
    }
  }

  get obstacle() {
    return this.piles.find(p => !p.opened);
  }

  get haul() {
    return this.nuts.filter(nut => nut.taken).length;
  }

  // Looping early leaves the tug doing its current job for the rest of
  // the tape. In hot yards this includes the same thermal cut-out.
  seal() {
    this.record.duration = this.tick;
    const tail = { ...this.ship };
    for (let t = this.tick + 1; t <= TICKS; t++) {
      if (tail.slot >= 0) press(tail, this.slots[tail.slot], this.yard.hot);
      else if (tail.recoil > 0) kickback(tail);
      else {
        tail.thrust = 0;
        this.record.write(t, tail);
        break;
      }
      this.record.write(t, tail);
      if (!this.yard.hot && tail.push === 1) break;
    }
    return this.record;
  }

  step(dx = 0, dy = 0) {
    if (this.won || this.tick >= TICKS) return;
    this.tick++;
    for (const slot of this.slots) slot.pilot = null;
    for (const ghost of this.ghosts) {
      ghost.tape.read(this.tick, ghost);
      this.push(ghost);
    }
    this.fly(dx, dy);
    this.push(this.ship);
    // The final shove belongs on the tape even when it trips the release.
    this.record.write(this.tick, this.ship);
    this.resolvePiles();
    this.moveFreight();
    for (const nut of this.nuts) {
      if (!nut.taken && (distance(nut, this.ship) < 4 || this.ghosts.some(g => distance(nut, g) < 4))) {
        nut.taken = true;
        this.events.push({ type: 'nut', ...nut });
      }
    }
    this.won = !this.obstacle && distance(this.ship, EXIT) < 5.2;
  }

  push(actor) {
    if (actor.slot === -1) return;
    const slot = this.slots[actor.slot];
    if (!slot.pilot || actor.push > slot.pilot.push) slot.pilot = actor;
  }

  fly(dx, dy) {
    const s = this.ship;
    if (s.slot >= 0) {
      if (dx < -.55) release(s, true);
      else {
        press(s, this.slots[s.slot], this.yard.hot);
        if (s.slot < 0) this.events.push({ type: 'vent', x: s.x, y: s.y });
      }
      return;
    }

    if (s.recoil) {
      kickback(s);
      return;
    }
    const prev = s.x;
    drift(s, dx, dy);
    for (const pile of this.piles) {
      const lip = pile.x - RADIUS - NOSE;
      const inGap = Math.abs(s.y - pile.y) < pile.gap;
      if (pile.opened) {
        if (this.tick - pile.opened < EJECTION) {
          s.x = Math.min(s.x, lip + STROKE);
        } else if (!inGap && Math.abs(s.x - pile.x) < RADIUS) {
          if (Math.abs(prev - pile.x) < RADIUS) {
            s.y = pile.y + Math.sign(s.y - pile.y) * (pile.gap - .01);
          } else {
            s.x = pile.x + Math.sign(prev - pile.x) * RADIUS;
          }
        }
        continue;
      }
      if (s.x < lip) break;
      s.x = lip;
      s.vx = 0;
      if (!inGap || dx < .05) break;
      const contacts = pile.slots.filter(part => !part.pilot && Math.abs(part.y - s.y) <= RADIUS + .7);
      const slot = contacts.find(part => !(part.arrival > this.tick)) ?? contacts[0];
      if (!slot) break;
      s.slot = slot.id;
      s.fromX = s.x;
      s.fromY = s.y;
      s.fromAngle = Math.atan2(Math.sin(s.angle), Math.cos(s.angle));
      s.vy = 0;
      this.events.push({ type: 'hit', x: s.x + NOSE, y: slot.y });
      press(s, slot, this.yard.hot);
      break;
    }
  }

  resolvePiles() {
    for (const pile of this.piles) {
      if (pile.opened) continue;
      for (const slot of pile.slots) {
        slot.push = slot.pilot ? slot.pilot.push : Math.max(0, slot.push - 2 / HZ);
        slot.x = slot.home + slot.push * STROKE;
      }
      if (pile.slots.every(slot => slot.pilot && slot.push === 1)) {
        pile.opened = this.tick;
        this.events.push({ type: 'clear', x: pile.x + STROKE, y: pile.y });
        if (pile.slots.some(slot => this.ship.slot === slot.id)) release(this.ship, false);
      }
    }
  }

  moveFreight() {
    for (const box of this.freight) {
      const bump = actor => {
        const d = distance(box, actor);
        if (d >= 5.1) return;
        const nx = d ? (box.x - actor.x) / d : 1;
        const ny = d ? (box.y - actor.y) / d : 0;
        const impulse = clamp(5 + actor.thrust * 15 - (box.vx * nx + box.vy * ny), 0, 22);
        box.x += nx * (5.1 - d);
        box.y += ny * (5.1 - d);
        box.vx += nx * impulse;
        box.vy += ny * impulse;
        box.spin += (ny * Math.cos(actor.angle) - nx * Math.sin(actor.angle)) * impulse * .32;
        if (actor === this.ship && impulse > 6) {
          this.events.push({ type: 'bump', x: actor.x + nx * NOSE, y: actor.y + ny * NOSE });
        }
      };
      this.ghosts.forEach(bump);
      bump(this.ship);
      box.x += box.vx / HZ;
      box.y += box.vy / HZ;
      box.angle += box.spin / HZ;
      box.vx *= .985;
      box.vy *= .985;
      box.spin *= .994;
    }
  }
}
