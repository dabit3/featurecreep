export const sites = [
  { name: 'Tern Basin', robot: 'Pip', sky: 'rise', jumps: 1, lift: 49, tide: 4, period: 7, cliff: 19, goal: 25 },
  { name: 'Glass Strait', robot: 'Kip', sky: 'aurora', jumps: 2, lift: 53, tide: 7, period: 6, cliff: 21, goal: 27 },
  { name: 'Crown Reach', robot: 'Sol', sky: 'ember', jumps: 3, lift: 56, tide: 10, period: 5, cliff: 22, goal: 29 },
];

export const stepTime = 1 / 120;
export const divide = 20;
export const startX = 37;
export const runLength = 120;
export const gap = 28;
export const heightPerUnit = 0.22;
export const liftTime = 2.7;
export const dockTime = 1.35;
const gravity = 8.6;
const clearance = 1.65;
const tau = 2 * Math.PI;
export const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
export const mix = (a, b, t) => a + (b - a) * t;
export function ease(t) {
  const u = clamp(t);
  return u * u * (3 - 2 * u);
}

export function shore(jump) {
  return startX + runLength + jump * (runLength + gap);
}

// Equal effective basin areas: a unit transferred (by pump or tide) raises one
// surface by exactly as much as it lowers the other. The run is one long inlet.
export function waters(raft, time, site) {
  const tide = Math.min(site.tide, raft, 100 - raft) * Math.sin(tau * time / site.period);
  return { raft: raft + tide, run: 100 - raft - tide, tide };
}

// Metres, y up. Both the hull and the renderer sample this wave field.
export function surface(x, time, water, edge = Infinity) {
  const swell = 0.32 * Math.sin(0.48 * x - 2.1 * time) +
    0.19 * Math.sin(0.89 * x + 2.7 * time) + 0.08 * Math.sin(1.67 * x - 3.4 * time);
  const shoal = Math.exp(-(((edge - x - 4) / 13) ** 2));
  return heightPerUnit * water + clamp(water / 15) * (swell + 2.9 * shoal);
}

// A heavier tide pulls down and shoreward. The force dies away above
// the surface; the strongest turn is just in front of the breaking wave.
export function field(distance, altitude, water) {
  const bank = Math.exp(-(((distance - 24) / 22) ** 2));
  const mass = water / 50;
  const pull = mass * Math.exp(-Math.max(0, altitude) / 5.5);
  return {
    down: gravity + pull * (4 + 7 * bank),
    forward: 0.4 + pull * (3.1 + 4 * bank),
    turn: 0.12 + 0.81 * bank * Math.sqrt(mass),
  };
}

export function arcY(shot, x) {
  const elapsed = (x - shot.x) / shot.vx;
  return shot.y + shot.vy * elapsed - gravity * elapsed * elapsed / 2;
}

export class Rescue {
  constructor(site = sites[0]) {
    this.site = site;
    this.phase = 'pump';
    this.time = this.age = this.wheel = 0;
    this.raft = 18;
    this.jump = 0;
    this.x = this.vx = this.vy = 0;
    this.y = 28;
    this.held = this.skimming = false;
    this.margin = Infinity;
    this.updateSea();
  }

  get edge() { return shore(this.jump); }
  get last() { return this.jump === this.site.jumps - 1; }
  get target() { return this.last ? this.site.goal : this.site.cliff + 1; }
  get needed() { return heightPerUnit * this.site.lift - this.raftY; }
  get liftProgress() {
    if (this.phase === 'pump') return 0;
    return this.phase === 'lift' ? ease(this.age / 1.1) : 1;
  }
  get reserve() { return Math.floor(100 - this.raft); }
  get weak() { return this.reserve < 40; }
  get airborne() { return this.phase === 'run' || this.phase === 'sling'; }

  updateSea() {
    this.water = waters(this.raft, this.time, this.site);
    this.raftY = surface(0, this.time, this.water.raft);
    this.seaY = surface(this.x, this.time, this.water.run, this.edge);
    this.force = field(this.edge - this.x, this.y - this.seaY - clearance, this.water.run);
  }

  enter(phase) {
    this.phase = phase;
    this.age = 0;
  }

  pump(amount) {
    if (this.phase !== 'pump') return;
    const next = clamp(this.raft + amount, 0, 100);
    this.wheel += (next - this.raft) * 0.33;
    this.raft = next;
    this.updateSea();
  }

  hoist() {
    if (this.phase !== 'pump' || this.needed > 0) return false;
    this.enter('lift');
    return true;
  }

  ready() {
    this.jump = 0;
    this.margin = Infinity;
    this.held = this.skimming = false;
    this.shot = this.reason = null;
    this.x = startX;
    this.vx = 14;
    this.vy = 0;
    this.updateSea();
    this.y = this.seaY + 13;
    this.enter('ready');
  }

  press() {
    if (this.phase === 'ready') this.enter('run');
    if (this.airborne) this.held = true;
  }

  release() {
    if (!this.held) return;
    this.held = false;
    if (this.phase !== 'run' || !this.skimming) return;
    this.shot = this.predict();
    this.vx = this.shot.vx;
    this.vy = this.shot.vy;
    this.skimming = false;
    this.enter('sling');
  }

  // Redirect accumulated speed along the local gravity turn, conserving
  // kinetic energy. The dotted route and actual flight use the same arc.
  predict() {
    const slope = surface(this.x + 0.5, this.time, this.water.run, this.edge) -
      surface(this.x - 0.5, this.time, this.water.run, this.edge);
    const turn = clamp(this.force.turn + 0.12 * slope, 0.06, 1.03);
    const shot = {
      x: this.x, y: this.y,
      vx: this.vx * Math.cos(turn), vy: this.vx * Math.sin(turn),
    };
    shot.margin = Math.min(arcY(shot, this.edge) - this.site.cliff,
      arcY(shot, this.edge + gap) - this.target);
    return shot;
  }

  miss(reason) {
    this.reason = reason;
    this.held = this.skimming = false;
    this.enter('miss');
  }

  run(dt) {
    const bottom = this.seaY + clearance;
    this.vx += this.force.forward * dt;
    if (this.skimming) {
      this.y = bottom;
    } else {
      // With the dive foil retracted, the hover jets arrest the fall above
      // the water. A brief tap doesn't commit the pilot to a launch.
      const hover = 5 * (this.seaY + 7 - this.y) - 3 * this.vy;
      this.vy += (this.held ? -this.force.down - 13 : hover) * dt;
      this.y += this.vy * dt;
      if (this.y <= bottom) {
        if (!this.water.run) return this.miss('water');
        this.y = bottom;
        this.vy = 0;
        this.skimming = this.held;
      }
    }
    if (this.x >= this.edge - 1.5) this.miss(this.weak ? 'water' : 'late');
  }

  sling(dt) {
    this.y = arcY(this.shot, this.x);
    this.vy -= gravity * dt;
    const pastEdge = this.x >= this.edge;
    if ((!pastEdge && this.y <= this.seaY) ||
        (pastEdge && arcY(this.shot, this.edge) < this.site.cliff) ||
        (this.x >= this.edge + gap && this.shot.margin < 0)) {
      this.miss(this.weak ? 'water' : this.shot.x > this.edge - 19 ? 'late' : 'early');
    } else if (this.x >= this.edge + gap) {
      this.margin = Math.min(this.margin, this.shot.margin);
      if (this.last) {
        this.held = false;
        this.dockY = this.y;
        this.enter('dock');
      } else {
        this.jump++;
        this.vx = 16;
        this.vy = Math.min(this.vy, 0);
        this.enter('run');
      }
    }
  }

  step(dt, direction = 0) {
    if (this.phase === 'won' || this.phase === 'miss') return;
    this.time += dt;
    this.age += dt;
    if (this.phase === 'pump' && direction) this.pump(direction * dt * 19);
    if (this.airborne) this.x += this.vx * dt;
    this.updateSea();
    switch (this.phase) {
      case 'lift': {
        const t = this.age / liftTime;
        this.x = startX * ease((t - 0.44) / 0.56);
        this.y = 28 + 6 * ease((t - 0.4) / 0.3) +
          (this.seaY + 13 - 34) * ease((t - 0.72) / 0.28);
        if (t >= 1) this.ready();
        break;
      }
      case 'ready':
        this.y = this.seaY + 13;
        break;
      case 'run': this.run(dt); break;
      case 'sling': this.sling(dt); break;
      case 'dock': {
        const t = ease(this.age / dockTime);
        this.x = this.edge + gap + 10 * t;
        this.y = mix(this.dockY, this.target + 5, t) + 4 * Math.sin(t * Math.PI);
        if (this.age >= dockTime) this.enter('won');
        break;
      }
    }
  }
}
