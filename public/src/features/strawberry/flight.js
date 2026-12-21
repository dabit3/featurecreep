export const BERRIES = 12;
export const START = 8;
export const CLOSE = 60;
export const MINUTE = Math.PI / 30;
export const RAIL = .083;
export const arm = row => .156 + .113 * row;

export function shopTime(minutes) {
  return minutes >= CLOSE ? '6:00' : '5:' + String(Math.floor(minutes)).padStart(2, '0');
}

// Clock radii, with the origin at the arbor and +y towards the counter.
export function onHand(slot, minutes) {
  const angle = minutes * MINUTE;
  const reach = arm(Math.floor(slot / 2));
  const side = slot % 2 ? RAIL : -RAIL;
  return {
    x: reach * Math.sin(angle) + side * Math.cos(angle),
    y: -reach * Math.cos(angle) + side * Math.sin(angle),
  };
}

export function jump(slot, picked) {
  return 1 + Math.floor(slot / 4) + Math.floor(picked / 4);
}

const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

export class ClockFlight {
  minutes = START;
  elapsed = 0;
  drops = 0;
  basket = [];
  bee = { x: -.42, y: .77, vx: 0, vy: 0, facing: 1 };
  motion = null;
  input = null;
  result = null;
  reduced = false;

  get count() { return this.basket.length; }
  get rate() { return .57 + .027 * this.count; }
  get refund() {
    if (!this.count) return 0;
    return Math.min(Math.floor(this.minutes), 6 + jump(this.basket.at(-1), this.count - 1));
  }

  get hand() {
    if (!this.motion || this.reduced) return this.minutes;
    const { type, offset, age } = this.motion;
    const t = Math.max(0, age - (type === 'drop' ? .22 : 0));
    const frequency = type === 'drop' ? 15 : 21;
    const damping = .56;
    const phase = frequency * t;
    return this.minutes + offset * Math.exp(-phase * damping) *
      (Math.cos(phase) + damping * Math.sin(phase));
  }

  get fruit() {
    const hand = this.hand;
    const fruit = [];
    for (let slot = 0; slot < BERRIES; slot++) {
      if (!this.basket.includes(slot)) fruit.push({ slot, ...onHand(slot, hand) });
    }
    return fruit;
  }

  nearest(point = this.bee) {
    let closest;
    let distance = Infinity;
    for (const berry of this.fruit) {
      const d = Math.hypot(berry.x - point.x, berry.y - point.y);
      if (d < distance) {
        closest = berry;
        distance = d;
      }
    }
    return closest && { ...closest, distance, cost: jump(closest.slot, this.count) };
  }

  get needsDrop() {
    // The lever costs and the remaining lightening steps are order-independent.
    const bill = this.fruit.reduce((sum, berry, i) => sum + jump(berry.slot, this.count + i), 0);
    return this.minutes + bill >= CLOSE;
  }

  moveHand(type, slot, delta, origin) {
    const before = this.hand;
    this.minutes = clamp(this.minutes + delta, 0, CLOSE);
    this.motion = { type, slot, delta, origin, age: 0, offset: before - this.minutes };
    return this.motion;
  }

  drop(keepTarget = false) {
    const refund = this.refund;
    if (this.result || !refund || this.falling) return;
    this.drops++;
    if (!keepTarget && !this.input?.direction) this.input = null;
    const bee = this.bee;
    bee.vx *= .16;
    bee.vy = 2.7;
    return this.moveHand('drop', this.basket.pop(), -refund, { x: bee.x, y: bee.y });
  }

  get falling() { return this.motion?.type === 'drop' && this.motion.age < .57; }

  fly(dt) {
    const b = this.bee;
    if (this.falling) {
      b.vy *= Math.exp(-3 * dt);
    } else {
      let dx = 0;
      let dy = 0;
      if (this.input) {
        dx = this.input.x;
        dy = this.input.y;
        if (!this.input.direction) {
          dx = (dx - b.x) * 6;
          dy = (dy - b.y) * 6;
        }
      }
      const speed = 1.87 / Math.max(1, Math.hypot(dx, dy));
      const response = 1 - Math.exp(-16 * dt);
      b.vx += (dx * speed - b.vx) * response;
      b.vy += (dy * speed - b.vy) * response;
      if (Math.abs(b.vx) > .16) b.facing = Math.sign(b.vx);
    }
    b.x = clamp(b.x + b.vx * dt, -.93, .93);
    b.y = clamp(b.y + b.vy * dt, -.91, .97);
    if (b.y === .97 && b.vy > 0) b.vy *= -.24;
  }

  advance(seconds) {
    const events = [];
    // Substep so neither a fast dive nor an escapement kick can tunnel through fruit.
    while (seconds > 0 && !this.result) {
      const dt = Math.min(seconds, 1 / 120);
      seconds -= dt;
      this.elapsed += dt;
      this.minutes = Math.min(CLOSE, this.minutes + this.rate * dt);
      if (this.motion) this.motion.age += dt;
      this.fly(dt);
      if (this.minutes < CLOSE && !this.falling && (!this.motion || this.motion.age >= .38)) {
        const berry = this.nearest();
        if (berry.distance <= .113) {
          this.basket.push(berry.slot);
          events.push(this.moveHand('pluck', berry.slot, berry.cost, berry));
          this.bee.vy -= .51;
        }
      }
      if (this.minutes >= CLOSE) this.result = 'closed';
      else if (this.count === BERRIES) this.result = 'won';
    }
    return events;
  }
}
