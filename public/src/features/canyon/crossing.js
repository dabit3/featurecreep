export const span = 1600;
export const message = 'PLEASEWAIT...';
export const reach = 292;
export const limits = { standard: 18, overclock: 6 };

// Surface coordinates refer to the lit tops of the glyphs, not their bounding boxes.
const glyphs = [265, 355, 445, 535, 625, 715, 850, 950, 1035, 1118, 1200, 1270, 1340];
const widths = [68, 29, 65, 65, 63, 65, 91, 65, 59, 72, 39, 39, 39];
export const platforms = [
  { id: 0, x: 131, left: 0, right: 193, y: 0 },
  ...glyphs.map((center, i) => {
    const x = i === 1 ? center - 19 : center;
    return { id: i + 1, center, x, y: i < 10 ? 0 : 70, glyph: message[i],
      left: x - widths[i] / 2, right: x + widths[i] / 2 };
  }),
  { id: 14, x: 1465, left: 1407, right: span, y: 0 },
];
export const dock = platforms.at(-1);
const gravity = 2600;
const boostTime = .16;
const jumpSpeed = 575;
const runSpeed = 260;
const airSpeed = 467;
const coyote = .105;
const buffer = .15;
const foot = 8;
const onTop = (p, x) => x >= p.left - foot && x <= p.right + foot;
const flightTime = (y, vy, floor) =>
  (Math.sqrt(vy * vy + 2 * gravity * (floor - y)) - vy) / gravity;

export function trajectory(x, y, target) {
  const duration = .4 + Math.abs(target.x - x) * .001;
  return { duration, vx: (target.x - x) / duration,
    vy: (target.y - y) / duration - gravity * duration / 2 };
}

export function arcPoint(x, y, arc, fraction) {
  const t = arc.duration * fraction;
  return [x + arc.vx * t, y + arc.vy * t + gravity * t * t / 2];
}

export class Crossing {
  constructor(mode = 'standard', signal = () => {}) {
    this.mode = mode;
    this.signal = signal;
    this.phase = 'ready';
    this.ground = platforms[0];
    this.x = this.ground.x;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.elapsed = 0;
    this.jumps = 0;
    this.erased = new Set();
    this.direction = 0;
    this.clearInput();
  }

  get active() { return this.phase === 'running' || this.phase === 'ready'; }
  get charge() { return Math.max(0, 100 * (1 - this.elapsed / limits[this.mode])); }
  get letters() { return 10 - this.erased.size; }

  clearInput() {
    this.direction = 0;
    this.pending = null;
    this.held = false;
  }

  canReach(p) {
    return this.active && !this.erased.has(p.id) && p !== (this.ground || this.edge)
      && Math.abs(this.x - p.x) <= reach;
  }

  move(direction) {
    if (!this.active) return;
    if (direction) this.phase = 'running';
    this.direction = direction;
  }

  jump(target) {
    if (!this.active || (target && !this.canReach(target))) return false;
    this.phase = 'running';
    this.held = !target;
    if (!this.ground && !this.edge) {
      this.pending = { target, until: this.elapsed + buffer };
      return false;
    }
    const from = this.ground || this.edge;
    this.jumps++;
    if (from.glyph && from.glyph !== '.') {
      this.erased.add(from.id);
      this.signal('erase', from);
      if (!this.letters) {
        this.finish('dots');
        return true;
      }
    }
    this.ground = this.edge = this.pending = null;
    this.age = 0;
    this.steering = !!this.direction;
    this.guides = null;
    if (target) {
      const arc = trajectory(this.x, this.y, target);
      this.vy = arc.vy;
      this.vx = arc.vx;
      this.boost = false;
    } else {
      // A quick tap from a lower dot still has to clear the raised dock.
      this.vy = from.glyph === '.' ? -700 : -jumpSpeed;
      this.boost = true;
      this.vx = this.direction * airSpeed;
      // Neutral jumps assist a single step; holding through the boost skips one.
      // Steering takes control of the trajectory immediately, even after launch.
      if (!this.direction) {
        const next = platforms.filter(p => p.x > this.x && p.id > from.id && this.canReach(p));
        this.guides = next;
        this.vx = next.length ? (next[0].x - this.x) / .46 : 255;
      }
    }
    this.facing = Math.sign(this.vx) || 1;
    this.signal('jump', from);
    return true;
  }

  release() { this.held = false; }

  dive() {
    if (!this.active || this.ground) return;
    this.boost = false;
    this.steering = true;
    this.vy = Math.max(520, this.vy);
  }

  finish(result) {
    this.phase = result;
    this.clearInput();
    this.signal(result);
  }

  advance(seconds) {
    // Resolve short contacts and buffered takeoffs consistently at all refresh rates.
    while (seconds > 0 && this.phase === 'running') {
      const dt = Math.min(seconds, 1 / 120);
      seconds -= dt;
      this.elapsed += dt;
      if (this.elapsed >= limits[this.mode] - 1e-9) {
        this.elapsed = limits[this.mode];
        this.finish('empty');
        break;
      }
      if (this.ground) {
        this.vx = this.direction * runSpeed;
        this.x = Math.max(33, this.x + this.vx * dt);
        if (this.direction) this.facing = this.direction;
        if (!onTop(this.ground, this.x)) {
          this.edge = this.ground;
          this.ground = null;
          this.age = 0;
          this.boost = false;
          this.steering = true;
          this.guides = null;
        }
      } else {
        this.airborne(dt);
      }
    }
  }

  airborne(dt) {
    this.age += dt;
    if (this.age > coyote) this.edge = null;
    if (this.direction) {
      this.facing = this.direction;
      this.steering = true;
    }
    const boosting = this.boost && this.held && this.age < boostTime;
    if (!boosting) this.boost = false;
    if (this.steering) {
      this.vx = this.direction * (this.edge ? runSpeed : airSpeed);
    } else if (this.guides && !boosting) {
      const aim = (this.held && this.guides[1]) || this.guides[0];
      if (aim) this.vx = (aim.x - this.x) / flightTime(this.y, this.vy, aim.y);
      this.guides = null;
    }
    const previousY = this.y;
    const g = boosting ? 800 : gravity;
    this.y += this.vy * dt + g * dt * dt / 2;
    this.vy += g * dt;
    this.x = Math.max(33, Math.min(dock.x, this.x + this.vx * dt));
    if (this.vy < 0) return;
    const floor = platforms.find(p => !this.erased.has(p.id) && onTop(p, this.x)
      && previousY <= p.y && this.y >= p.y);
    if (floor) {
      this.ground = floor;
      this.y = floor.y;
      this.vx = this.vy = 0;
      this.edge = null;
      this.signal('land', floor);
      if (floor === dock) {
        this.finish('won');
      } else if (this.pending && this.elapsed <= this.pending.until) {
        const held = this.held;
        this.jump(this.pending.target);
        this.held = held;
      }
      this.pending = null;
    } else if (this.y > 460) {
      this.finish('fall');
    }
  }
}

export function updateRecords(best, game) {
  return {
    time: Math.min(best?.time ?? Infinity, game.elapsed),
    charge: Math.max(best?.charge ?? 0, game.charge),
    used: Math.min(best?.used ?? Infinity, game.erased.size),
  };
}
