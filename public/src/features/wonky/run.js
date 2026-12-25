import { clamp, constrain, floorPlan, groceries, capRadius, cartRadius, pickupRadius } from './floor.js';
import { Stampede } from './stampede.js';

// Basket coordinates (right, forward). The visible load is the one that steers.
export const slots = [[-13, 14], [13, -11], [-11, -14], [12, 17], [3, 2]];

export function handling(load) {
  let mass = 0, moment = 0, inertia = 0;
  load.forEach(({ weight }, i) => {
    const [x, y] = slots[i];
    mass += weight;
    moment += weight * x / 14;
    inertia += weight * (1 + Math.abs(y) / 20);
  });
  const pull = 0.215 + mass * 0.013 - moment * 0.031;
  return {
    mass, moment,
    pull,
    amplitude: Math.min(pull * 0.73, 0.138 + mass * 0.012 - moment * 0.015),
    frequency: 1.52 + mass * 0.085 + moment * 0.038,
    turnTime: 0.078 + inertia * 0.0035,
    speed: 328 - mass * 4,
  };
}

const tau = Math.PI * 2;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Run {
  constructor(narrow = false, express = false, random = Math.random) {
    this.order = groceries.slice();
    if (express) {
      for (let i = this.order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [this.order[j], this.order[i]] = [this.order[i], this.order[j]];
      }
    }
    this.floor = floorPlan(narrow, this.order);
    this.stampede = new Stampede(this.floor);
    this.random = random;
    this.express = express;
    this.limit = express ? 22 : 45;
    this.time = 0;
    this.phase = 'ready';
    this.cart = { ...this.floor.start, vx: 0, vy: 0, angle: -0.67, wheel: 0, kick: 0 };
    this.load = [];
    this.stats = handling(this.load);
    this.events = [];
    this.destination = null;
    this.nextKick = this.nextBump = this.nextGate = 0;
  }

  get remaining() { return Math.max(0, this.limit - this.time); }
  get cans() { return this.stampede.cans; }
  get full() { return this.load.length === this.floor.items.length; }

  resize(narrow) {
    if (this.floor.narrow === narrow) return;
    const old = this.floor;
    const floor = floorPlan(narrow, this.order);
    this.floor = floor;
    this.destination = null;
    this.load = this.load.map(item => {
      const next = floor.items.find(i => i.id === item.id);
      next.collected = item.collected;
      return next;
    });
    floor.displays.forEach((d, i) => d.broken = old.displays[i].broken);
    const relocate = (body, radius) => {
      body.x *= floor.width / old.width;
      body.y *= floor.height / old.height;
      constrain(body, floor, radius);
    };
    if (this.phase === 'ready') Object.assign(this.cart, floor.start);
    else {
      relocate(this.cart, cartRadius);
      for (const display of floor.displays) {
        if (!display.broken && distance(display, this.cart) < capRadius + cartRadius) {
          this.cart.y = display.y + (this.cart.y < display.y ? -85 : 85);
        }
      }
    }
    this.cans.forEach(can => relocate(can, 8));
    this.stampede = new Stampede(floor, this.cans);
  }

  start() {
    if (this.phase === 'ready') this.phase = 'playing';
  }

  aim(point) {
    this.start();
    const { items, exit, displays, left, right, top, bottom } = this.floor;
    // Art rises above the ground plane. A tap on a label means its footprint.
    const target = items.find(t => !t.collected && Math.abs(t.x - point.x) < 59 &&
      point.y >= t.y - 84 && point.y <= t.y + 45) ||
      displays.find(t => !t.broken && Math.abs(t.x - point.x) < 43 &&
        point.y >= t.y - 58 && point.y <= t.y + 33);
    if (target) this.destination = { x: target.x, y: target.y };
    else if (point.y <= exit.y + 27 && Math.abs(point.x - exit.x) < 120) this.destination = exit;
    else this.destination = {
      x: clamp(point.x, left + cartRadius, right - cartRadius),
      y: clamp(point.y, top + cartRadius, bottom - cartRadius),
    };
  }

  tick(seconds, keys) {
    if (this.phase !== 'playing' || seconds <= 0) return;
    // Deadlines use real elapsed time, even when rendering can't keep up.
    const dt = Math.min(seconds, this.remaining);
    const steps = Math.min(24, Math.ceil(dt * 90));
    const step = dt / steps;
    for (let i = 0; i < steps && this.phase === 'playing'; i++) {
      this.time += step;
      if (this.remaining < 1e-8) {
        this.time = this.limit;
        this.phase = 'closed';
        this.events.push({ type: 'closed' });
        return;
      }
      this.move(Math.min(step, 1 / 60), keys);
    }
  }

  move(dt, keys) {
    const { cart, stats, floor } = this;
    let target = keys;
    let thrust = 1;
    if (this.destination) {
      const dx = this.destination.x - cart.x, dy = this.destination.y - cart.y;
      const d = Math.hypot(dx, dy);
      if (d < 16) this.destination = null;
      else {
        target = { x: dx, y: dy };
        thrust = clamp(d / 68, 0.29, 1);
      }
    }
    const speed = Math.hypot(cart.vx, cart.vy);
    cart.wheel += dt * tau * stats.frequency * (0.46 + speed / 540);
    const pushing = target && (target.x || target.y);
    if (pushing) {
      const desired = Math.atan2(target.x, -target.y);
      const wobble = stats.amplitude * (Math.sin(cart.wheel) + 0.29 * Math.sin(2.5 * cart.wheel));
      const error = desired - stats.pull + wobble + cart.kick - cart.angle;
      const turn = Math.atan2(Math.sin(error), Math.cos(error));
      thrust *= 1 - 0.56 * Math.min(1, Math.abs(turn) / 1.6);
      cart.angle += turn * (1 - Math.exp(-dt / stats.turnTime));
    }
    cart.kick *= Math.exp(-6 * dt);
    const drive = pushing ? stats.speed * thrust : 0;
    const response = 1 - Math.exp(-dt / (pushing ? stats.turnTime * 0.79 : 0.074));
    cart.vx += (Math.sin(cart.angle) * drive - cart.vx) * response;
    cart.vy += (-Math.cos(cart.angle) * drive - cart.vy) * response;
    cart.x += cart.vx * dt;
    cart.y += cart.vy * dt;
    const impact = constrain(cart, floor, cartRadius);
    if (impact > 110 && this.time > this.nextBump) {
      this.nextBump = this.time + 0.5;
      this.events.push({ type: 'bump' });
    }

    for (const display of floor.displays) {
      if (!display.broken && distance(cart, display) < capRadius + cartRadius) {
        display.broken = true;
        this.stampede.spill(display, this.random);
        this.events.push({ type: 'spill', display });
      }
    }
    const hit = this.stampede.step(dt, cart);
    if (Math.abs(hit) > 84 && this.time > this.nextKick) {
      this.nextKick = this.time + 0.28;
      const impulse = clamp(hit * 0.29, -95, 95);
      cart.kick = impulse * 0.008;
      cart.vx += Math.cos(cart.angle) * impulse;
      cart.vy += Math.sin(cart.angle) * impulse;
      this.events.push({ type: 'kick' });
    }

    for (const item of floor.items) {
      if (!item.collected && distance(cart, item) < pickupRadius) {
        item.collected = this.time;
        this.load.push(item);
        this.stats = handling(this.load);
        this.events.push({ type: 'drop', item });
      }
    }
    if (Math.abs(cart.x - floor.exit.x) < 86 && cart.y <= floor.exit.y + 37) {
      if (this.full) {
        this.phase = 'won';
        this.events.push({ type: 'won' });
      } else if (this.time > this.nextGate) {
        this.nextGate = this.time + 3;
        this.events.push({ type: 'short' });
      }
    }
  }
}

export function records(previous, run) {
  if (run.phase !== 'won') return previous;
  return {
    best: Math.min(previous.best || Infinity, run.time),
    clean: (previous.clean || 0) + Number(run.cans.length === 0),
  };
}
