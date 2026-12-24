export const cabinets = [
  { name: 'Diner Lobby', art: 'diner', wall: 935, lip: 425, height: 118,
    lift: 1.42, open: 0.94, carry: 1.56, stop: 882, grip: 8 },
  { name: 'Pier Arcade', art: 'pier', wall: 950, lip: 387, height: 110,
    lift: 1.21, open: 0.78, carry: 1.28, stop: 840, grip: 6.8 },
  { name: 'Midnight Mall', art: 'mall', wall: 964, lip: 355, height: 91,
    lift: 1.05, open: 0.64, carry: 1.08, stop: 827, grip: 5.6 },
];

export const STEP = 1 / 120;
export const LENGTH = 134;
const GRAVITY = 900;
const RADIUS = 54; // The soft outer paws compress against the rim.
const START = 525;
const FLOOR = 450;
const LOWER = 1.2;
const SNAP = 0.18;

export const clamp = n => Math.max(0, Math.min(1, n));
export function ease(value) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

function crossing(y, vy, line) {
  return (Math.sqrt(Math.max(0, vy ** 2 + 2 * GRAVITY * (line - y))) - vy) / GRAVITY;
}

export function at(toss, time) {
  return {
    x: toss.x + time * toss.vx,
    y: toss.y + time * (toss.vy + GRAVITY * time / 2),
  };
}

// Sweep the soft body past the tip of the divider, not its bounding square.
// A chord over one physics tick deviates from the parabola by < 0.008 units.
function rimContact(toss, wall, lip, start, end) {
  for (let t = start; t < end; t += STEP) {
    const dt = Math.min(STEP, end - t);
    const point = at(toss, t);
    const dx = point.x - wall;
    const dy = point.y - lip;
    const gap = dx * dx + dy * dy - RADIUS ** 2;
    if (gap <= 0) return t;
    const vx = toss.vx;
    const vy = toss.vy + GRAVITY * (t + dt / 2);
    const approach = -(dx * vx + dy * vy);
    if (approach <= 0) continue;
    const discriminant = approach ** 2 - (vx * vx + vy * vy) * gap;
    if (discriminant < 0) continue;
    const contact = gap / (approach + Math.sqrt(discriminant));
    if (contact <= dt) return t + contact;
  }
  return null;
}

// Guide and flight use the same first intersection with the slot, acrylic or toys.
export function predict({ x, y, vx, vy }, { wall, lip }) {
  const toss = { x, y, vx, vy };
  const right = 1194 - RADIUS;
  const top = Math.max(0, crossing(y, vy, lip - RADIUS));
  const center = crossing(y, vy, lip);
  const firstX = x + vx * top;
  const lastX = x + vx * center;
  if (firstX > right) return { ...toss, time: (right - x) / vx, hit: 'glass' };
  if (Math.min(firstX, lastX) < wall + RADIUS && Math.max(firstX, lastX) > wall - RADIUS) {
    const time = rimContact(toss, wall, lip, top, center);
    if (time !== null) return { ...toss, time, hit: 'rim' };
  }
  if (lastX >= wall + RADIUS) {
    const time = firstX < wall + RADIUS ? (wall + RADIUS - x) / vx : top;
    return { ...toss, time, hit: 'chute' };
  }
  const floorTime = crossing(y, vy, FLOOR);
  const sideTime = vx > 0 ? (wall - RADIUS - x) / vx : Infinity;
  return sideTime < floorTime ? { ...toss, time: sideTime, hit: 'wall' } :
    { ...toss, time: floorTime, hit: 'pile' };
}

export class Machine {
  constructor(index = 0) {
    this.index = index;
    this.cabinet = cabinets[index];
    this.phase = 'ready';
    this.t = 0;
    this.x = this.clawX = START;
    this.y = FLOOR;
    this.clawY = 123;
    this.open = 1;
    this.angle = this.speed = 0;
    this.grip = 1;
    this.paw = false;
    this.reason = '';
    this.shot = null;
  }

  enter(phase) {
    this.phase = phase;
    this.t = 0;
  }

  get active() {
    return !['ready', 'miss', 'won'].includes(this.phase);
  }

  get canGrab() {
    return this.phase === 'opening' ||
      (this.phase === 'lift' && this.t >= this.cabinet.lift - 0.2);
  }

  press() {
    if (this.phase === 'ready') {
      this.enter('lower');
    } else if (this.canGrab || this.phase === 'swing') {
      this.paw = true;
      if (this.phase === 'opening' && this.t >= SNAP) this.latch();
    }
  }

  release() {
    this.paw = false;
    if (this.phase !== 'swing') return;
    const hit = this.shot.hit;
    if (!this.reason && hit !== 'chute') {
      if (hit === 'glass') this.reason = 'far';
      else if (this.pastWindow || (this.speed < 0 && this.angle > 0)) this.reason = 'late';
      else this.reason = hit === 'rim' || hit === 'wall' ? 'rim' : 'short';
    }
    this.enter('flight');
  }

  latch() {
    this.origin = this.clawX + 106;
    this.speed = 0.25;
    this.enter('swing');
    this.hang(0);
  }

  hang(velocity) {
    const dx = LENGTH * Math.sin(this.angle);
    const dy = LENGTH * Math.cos(this.angle);
    this.x = this.clawX + 106 + dx;
    this.y = this.clawY + 78 + dy;
    this.vx = velocity + this.speed * dy;
    this.vy = -this.speed * dx;
    this.shot = predict(this, this.cabinet);
    if (this.shot.hit === 'chute') this.pastWindow = true;
    else if (this.angle < 0) this.pastWindow = false;
  }

  swing(push) {
    const { carry, stop, grip } = this.cabinet;
    const distance = stop - this.origin;
    const u = clamp(this.t / carry);
    this.clawX = this.origin + distance * ease(u) - 106;
    const velocity = 6 * distance * u * (1 - u) / carry;
    const acceleration = u < 1 ? 6 * distance * (1 - 2 * u) / carry ** 2 : 0;
    // Resolve gravity and the moving carriage's acceleration along the tangent.
    const tangent = GRAVITY * Math.sin(this.angle) + acceleration * Math.cos(this.angle);
    const drag = (0.62 + 0.12 * Math.abs(this.speed)) * this.speed;
    this.speed += STEP * (-tangent / LENGTH - drag + 2.4 * push);
    this.angle += STEP * this.speed;
    if (Math.abs(this.angle) > 1.25) {
      this.angle = Math.sign(this.angle) * 1.25;
      this.speed *= -0.18;
    }
    this.hang(velocity);
    this.grip = clamp(1 - this.t / grip);
    if (!this.grip) {
      if (this.shot.hit !== 'chute') this.reason = 'spent';
      this.release();
    }
  }

  tick(push = 0) {
    this.t += STEP;
    const { t, cabinet: c } = this;
    switch (this.phase) {
      case 'lower':
        this.clawY = 123 + 211 * ease((t - 0.26) / 0.7);
        this.open = 1 - ease((t - 0.95) / 0.22);
        if (t >= LOWER) this.enter('lift');
        break;
      case 'lift':
        this.clawY = 334 + (c.height - 334) * ease(t / c.lift);
        this.x = this.clawX = START + 60 * ease((t / c.lift - 0.5) * 2);
        this.y = this.clawY + 116;
        if (t >= c.lift) this.enter('opening');
        break;
      case 'opening': {
        this.clawX = 585 + 32 * t;
        this.open = ease(t / SNAP);
        const fraction = t / c.open;
        this.angle = -0.925 + 0.33 * fraction ** 2;
        this.x = this.clawX + (106 + LENGTH * Math.sin(this.angle)) * this.open;
        this.y = c.height + 116 + (LENGTH * Math.cos(this.angle) - 38) * ease(t / SNAP);
        if (this.paw && t >= SNAP) this.latch();
        else if (t >= c.open) {
          this.reason = 'slip';
          this.shot = predict({ x: this.x, y: this.y, vx: 54, vy: 135 }, c);
          this.enter('flight');
        }
        break;
      }
      case 'swing':
        this.swing(push);
        break;
      case 'flight': {
        const { x, y } = at(this.shot, Math.min(t, this.shot.time));
        this.x = x;
        this.y = y;
        if (t >= this.shot.time) {
          this.contact = { x, y };
          if (this.shot.hit === 'chute') this.enter('drop');
          else this.enter(this.shot.hit === 'pile' ? 'miss' : 'bounce');
        }
        break;
      }
      case 'bounce':
        this.x = this.contact.x - Math.max(210, (this.contact.x - c.wall + 64) * 2.5) * t;
        this.y = this.contact.y - 180 * t + GRAVITY * t * t / 2;
        if (this.y >= FLOOR) {
          this.y = FLOOR;
          this.enter('miss');
        }
        break;
      case 'drop':
        this.x = this.contact.x + ((c.wall + 1194) / 2 - this.contact.x) * ease(t / 0.44);
        this.y = this.contact.y + 410 * t + 480 * t * t;
        if (t >= 0.88) this.enter('won');
        break;
    }
  }
}
