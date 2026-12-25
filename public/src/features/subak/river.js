export const seasons = {
  valley: { name: 'Bali', duration: 60, pressure: 3.2, visitors: 4.6 },
  wind: { name: 'Dry Wind', duration: 26, pressure: 1.9, visitors: 2.8 },
};

export const walkTime = 1.6;
const river = 2.05;
const intake = 1.35;
const epsilon = 1e-8;

export class Subak {
  constructor(mode = 'valley', notify = () => {}, random = Math.random) {
    this.mode = mode;
    this.season = seasons[mode];
    this.notify = notify;
    this.random = random;
    this.phase = 'ready';
    this.time = 0;
    this.shooed = 0;
    this.spill = 0;
    this.nextDuck = 2;
    // Vary the depth, not the total work. Simultaneously opened gates
    // won't finish together, even when the river is split equally.
    const depths = Array.from({ length: 10 }, (_, i) => .73 + .06 * i);
    this.gates = Array.from({ length: 10 }, (_, i) => {
      const depth = this.pick(depths);
      depths.splice(depths.indexOf(depth), 1);
      return {
        id: i, open: false, duck: i === 3 ? 0 : null,
        capacity: [.9, 1, 1.12, .98].map(d => d * depth),
        full: 0, fill: 0, pressure: 0,
      };
    });
  }

  pick(list) { return list[Math.floor(this.random() * list.length)]; }
  get remaining() { return this.season.duration - this.time; }
  get active() { return this.phase === 'ready' || this.phase === 'running'; }
  get watered() { return this.gates.reduce((n, g) => n + g.full, 0); }
  get channels() { return this.gates.filter(g => g.open).length; }
  get balance() {
    const used = this.gates.reduce((n, g) =>
      n + g.capacity.reduce((v, size, i) =>
        v + size * (i < g.full ? 1 : i === g.full ? g.fill : 0), 0), 0);
    return used ? Math.round(100 * used / (used + this.spill)) : 100;
  }

  activate(id) {
    if (!this.active) return;
    const gate = this.gates[id];
    if (gate.duck === 0) {
      gate.duck = null;
      this.shooed++;
      this.notify('shoo', gate);
      return;
    }
    this.phase = 'running';
    gate.open = !gate.open;
    this.notify(gate.open ? 'open' : 'close', gate);
    if (gate.open && gate.full === 4) this.notify('warning', gate);
  }

  visit() {
    this.nextDuck = this.time + this.season.visitors * (.8 + this.random() * .4);
    if (this.gates.filter(g => g.duck !== null).length >= 3) return;
    const available = this.gates.filter(g => g.duck === null && g.full < 4);
    if (!available.length) return;
    const flowing = available.filter(g => g.open);
    const gate = this.pick(flowing.length && this.random() < .75 ? flowing : available);
    gate.duck = walkTime;
  }

  finish(phase, gate) {
    this.phase = phase;
    this.notify(phase, gate);
  }

  advance(seconds) {
    if (this.phase !== 'running') return;
    const flowing = this.gates.filter(g => g.open);
    const rate = Math.min(intake, river / flowing.length);
    // Once a row fills, even a trickle keeps pressure on the first bund.
    const swell = (.65 + .35 * rate / intake) / this.season.pressure;
    while (seconds > 0 && this.phase === 'running') {
      // Stop on the next physical event, including between slow frames.
      let dt = Math.min(seconds, this.remaining, this.nextDuck - this.time);
      for (const g of this.gates) {
        if (g.duck > 0) dt = Math.min(dt, g.duck);
        if (g.open) dt = Math.min(dt, g.full < 4
          ? (1 - g.fill) * g.capacity[g.full] / rate : (1 - g.pressure) / swell);
      }
      this.time += dt;
      seconds -= dt;
      for (const g of this.gates) {
        if (g.duck > 0) {
          g.duck -= dt;
          if (g.duck <= epsilon) {
            g.duck = 0;
            this.notify('sit', g);
          }
        }
        if (!g.open) {
          g.pressure = Math.max(0, g.pressure - dt * .7);
        } else if (g.full === 4) {
          g.pressure += dt * swell;
          this.spill += dt * rate;
        } else {
          g.fill += dt * rate / g.capacity[g.full];
          if (g.fill >= 1 - epsilon) {
            g.fill = 0;
            g.full++;
            this.notify('fill', g);
            if (g.full === 4 && this.watered < 40) this.notify('warning', g);
          }
        }
      }
      const burst = flowing.find(g => g.pressure >= 1 - epsilon);
      if (burst) this.finish('flood', burst);
      else if (this.remaining <= epsilon) this.finish('dry');
      else if (this.watered === 40) this.finish('won');
      else if (this.time + epsilon >= this.nextDuck) this.visit();
    }
  }
}

export function records(best, game) {
  return {
    time: Math.min(game.time, best?.time ?? Infinity),
    balance: Math.max(game.balance, best?.balance ?? 0),
    shooed: Math.max(game.shooed, best?.shooed ?? 0),
  };
}
