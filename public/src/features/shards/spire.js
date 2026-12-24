export const ZENITH = 24;
export const FUSIONS = 5;
export const GRACE = 4;
export const LANES = 5;
export const CENTER = 2;
export const names = ['Cyan', 'Magenta', 'Amber', 'Lime', 'Violet'];
export const height = tier => [2, 3, 4, 6, 8][tier] ?? 8 + (tier - 4) * 4;
export const clamp = (x, low, high) => Math.max(low, Math.min(x, high));

// A fusion conserves mass, not volume. Project the centre of mass along
// gravity to the foot of the spire, in lane widths (one lane is 4 m).
export function measure(columns, gravity) {
  let mass = 0, moment = 0, vertical = 0;
  const tops = columns.map((column, lane) => {
    let top = 0;
    for (const tier of column) {
      const weight = 2 ** tier;
      mass += weight;
      moment += (lane - CENTER) * weight;
      vertical += (top + height(tier) / 2) * weight;
      top += height(tier);
    }
    return top;
  });
  // A weighted hub resists small offsets. The higher the load above the
  // bearing, the more leverage an identical change of gravity has.
  const pull = Math.tan(gravity * Math.PI / 180);
  const offset = (moment + pull * (vertical / 4 + mass * 2.2)) / (mass + 4);
  return { tops, altitude: Math.max(...tops), load: offset / .52 };
}

export class Spire {
  constructor(emit = () => {}, random = Math.random) {
    this.emit = emit;
    this.random = random;
    this.columns = [[], [1], [2, 0], [1], []];
    this.gravity = this.lean = this.velocity = this.strain = 0;
    this.merges = this.score = this.turns = this.chain = 0;
    this.settling = this.fusing = this.time = 0;
    this.phase = 'playing';
    this.endless = false;
    this.queue = [0, 1, 0, 0, 1, 2, 1, 0, 1, 0, 2, 0];
    this.updateLoad();
    this.peak = this.altitude;
    this.spawn();
  }

  updateLoad() {
    Object.assign(this, measure(this.columns, this.gravity));
  }

  get critical() { return Math.abs(this.load) >= 1; }
  get danger() { return Math.abs(this.load) >= .72; }
  get qualified() {
    return !this.endless && this.merges >= FUSIONS && this.altitude >= ZENITH;
  }

  spawn() {
    if (this.queue.length < 4) {
      const bag = [0, 0, 0, 0, 1, 1, 1, 2];
      while (bag.length) this.queue.push(...bag.splice(Math.floor(this.random() * bag.length), 1));
    }
    const y = Math.max(ZENITH + 2, this.altitude + 6);
    const speed = (4 + Math.min(this.turns * .095, 7)) * Math.max(1, this.altitude / ZENITH);
    // Always leave time to steer, even directly above a tall column.
    const decision = Math.max(1, 2 - this.turns * .02);
    this.piece = { tier: this.queue.shift(), lane: CENTER, y, contact: 0,
      speed: Math.min(speed, (y - this.altitude) / decision) };
  }

  aim(lane) {
    const p = this.piece;
    if (!p || this.phase !== 'playing') return false;
    const target = clamp(Math.round(lane), 0, LANES - 1);
    const dir = Math.sign(target - p.lane);
    while (p.lane !== target && this.tops[p.lane + dir] <= p.y) p.lane += dir;
    return p.lane === target;
  }

  move(direction) {
    if (this.piece) this.aim(this.piece.lane + direction);
  }

  drop() {
    if (!this.piece || this.phase !== 'playing') return;
    const { tier, lane, y } = this.piece;
    this.piece = null;
    this.turns++;
    this.score += 10;
    this.chain = 0;
    this.lane = lane;
    this.columns[lane].push(tier);
    this.velocity += (lane - CENTER) * 10;
    this.emit('land', { tier, lane, y, top: this.tops[lane] });
    this.resolve();
  }

  resolve() {
    const lane = this.lane;
    const stack = this.columns[lane];
    const previous = this.load;
    const match = stack.length > 1 && stack.at(-1) === stack.at(-2);
    if (match) {
      const tier = stack.at(-1) + 1;
      stack.splice(-2, 2, tier);
      this.merges++;
      this.chain++;
      // Flank fusions pull toward that side. A central fusion amplifies
      // the existing field (the first one tilts right).
      const direction = Math.sign(lane - CENTER) || Math.sign(this.gravity) || 1;
      this.gravity = this.gravity * .88 + direction * 2.6;
      this.velocity += direction * 18;
    }
    this.updateLoad();
    this.peak = Math.max(this.peak, this.altitude);
    if (match) {
      const tier = stack.at(-1);
      const points = tier * 100 * this.chain;
      this.score += points;
      this.emit('merge', { lane, tier, top: this.tops[lane], points });
    }
    if (Math.sign(previous) !== Math.sign(this.load)) this.strain = 0;
    if (Math.abs(previous) >= 1 && !this.danger) {
      this.score += 200;
      this.emit('saved');
    }
    if (this.critical && Math.abs(previous) < 1) this.emit('warning');
    // Resolve cascades one at a time, without charging the player for
    // time when a counterweight can't be placed.
    if (stack.length > 1 && stack.at(-1) === stack.at(-2)) this.fusing = .2;
    else if (this.qualified && !this.danger) this.settling = .75;
    else this.spawn();
  }

  continue() {
    if (this.phase !== 'won') return;
    this.phase = 'playing';
    this.endless = true;
    this.spawn();
  }

  advance(seconds, soft = false) {
    while (seconds > 0 && this.phase === 'playing') {
      const dt = Math.min(seconds, 1 / 120);
      this.tick(dt, soft);
      seconds -= dt;
    }
  }

  tick(dt, soft) {
    this.time += dt;
    const torque = 13 * clamp(this.load, -1.28, 1.28);
    this.velocity += ((torque - this.lean) * 64 - 9 * this.velocity) * dt;
    this.lean += this.velocity * dt;
    if (this.fusing > 0) {
      this.fusing -= dt;
      if (this.fusing <= 0) this.resolve();
      return;
    }
    if (this.settling > 0) {
      this.settling -= dt;
      if (this.settling <= 0) {
        this.phase = 'won';
        this.emit('won');
      }
      return;
    }
    this.strain = clamp(this.strain + dt * (this.critical ? 1 : -2.5), 0, GRACE);
    if (this.strain >= GRACE) {
      this.phase = 'lost';
      this.emit('lost');
      return;
    }
    const piece = this.piece;
    const floor = this.tops[piece.lane];
    if (piece.y > floor) piece.contact = 0;
    piece.y = Math.max(floor, piece.y - piece.speed * (soft ? 6 : 1) * dt);
    if (piece.y === floor) {
      piece.contact += dt;
      if (piece.contact >= (soft ? .05 : .28)) this.drop();
    }
  }
}
