export const passes = [
  { name: 'Twin Pine Pass', shelter: 494, deck: 570, banks: [470], speed: 93, lead: 132, par: 4 },
  { name: 'Timber Trestle', shelter: 550, deck: 585, banks: [485, 685], speed: 108, lead: 106, par: 5 },
  { name: 'High Ridge', shelter: 441, deck: 556, banks: [456, 656], speed: 123, lead: 90, par: 6 },
];

// Both roads use distance along the route, even though the high village faces left.
export const start = 145;
export const finish = 823;
export const cell = 8;
export const track = Array.from({ length: 63 }, (_, i) => 332 + i * cell);
export const bankRadius = 31;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const road = () => ({
  snow: track.map(() => 0), verge: track.map(() => 0), bus: start, home: false,
});

export class SnowGlobe {
  constructor(index = 0, sound = () => {}) {
    this.index = index;
    this.pass = passes[index];
    this.sound = sound;
    this.history = [];
    this.time = this.since = this.leg = this.cuts = 0;
    this.phase = 'plow';
    this.result = null;
    this.roads = [road(), road()];
    this.roads[0].snow = track.map((_, i) => 4 + Math.round(1.7 * Math.cos(i * .37 + index)));
    this.turn = null;
    this.hornAt = this.scrapeAt = this.liftAt = -5;
    this.resetPlow();
  }

  get side() { return this.leg % 2; }
  get road() { return this.roads[this.side]; }
  get elapsed() { return this.time - this.since; }
  get canUndo() { return this.history.length > 0; }
  get depart() { return this.leg === 2 ? this.pass.shelter + 100 : 320; }
  get banks() { return this.side ? this.pass.banks : []; }
  get canPark() {
    return !this.leg && this.phase === 'drive' &&
      this.road.bus >= this.pass.shelter - this.pass.lead;
  }
  get moving() { return this.phase === 'plow' && this.goal !== null; }
  get sheltered() { return !this.roads[0].home && (this.leg === 1 || this.phase === 'parked' || this.turn?.safe ||
    this.leg === 2 && ['plow', 'ready'].includes(this.phase)); }
  get returning() { return !this.road.snow.some((v, i) => v && track[i] > this.blade); }
  get atBank() {
    const sign = this.returning ? -1 : 1;
    return this.banks.some(b => {
      const gap = (b - this.blade) * sign;
      return gap >= -bankRadius && gap <= bankRadius + 22;
    });
  }
  get canFlip() { return this.leg < 2 && !this.turn && !this.result; }
  get safe() { return this.phase === 'parked' || this.phase === 'home'; }

  setPhase(value) {
    this.phase = value;
    this.since = this.time;
  }

  resetPlow() {
    this.blade = this.depart;
    this.raised = false;
    this.liftAt = -5;
    this.cutting = 0;
    this.ice = track.map(x => this.index === 2 && this.side && Math.abs(x - this.pass.deck) < 35);
    this.stop();
  }

  stop() {
    this.goal = null;
    this.pressure = 0;
    this.direction = 0;
  }

  save() {
    const { leg, roads, phase, blade, raised, cuts, cutting, ice, time, since } = this;
    this.history.push(structuredClone({ leg, roads, phase, blade, raised, cuts, cutting, ice, time, since }));
    if (this.history.length > 80) this.history.shift();
  }

  undo() {
    if (!this.canUndo) return;
    Object.assign(this, this.history.pop());
    this.turn = this.result = null;
    this.hornAt = this.scrapeAt = this.liftAt = -5;
    this.stop();
    this.sound('undo');
  }

  end(reason) {
    this.stop();
    this.result = reason;
    this.setPhase('end');
    if (reason !== 'won') this.sound(reason === 'bridge' ? 'break' : 'settle');
  }

  aim(x) {
    if (this.phase !== 'plow') return;
    const goal = clamp(x, this.depart, 838);
    const dir = Math.sign(goal - this.blade);
    if (!dir) return this.stop();
    if (dir !== this.direction) {
      this.save();
      this.pressure = 0;
    }
    this.goal = goal;
    this.direction = dir;
  }

  lift(up = !this.raised) {
    if (this.phase !== 'plow' || this.raised === up) return;
    this.save();
    this.raised = up;
    this.liftAt = this.time;
    this.cutting = this.pressure = 0;
    if (!up && this.banks.some(b => Math.abs(this.blade - b) <= bankRadius)) {
      this.end('bridge');
    } else {
      this.sound(up ? 'lift' : 'lower');
    }
  }

  plow(dt) {
    const dir = this.direction;
    const x = this.blade;
    const next = x + dir * Math.min(Math.abs(this.goal - x), dt * (this.raised ? 225 : 305));
    const bank = this.banks.find(b => Math.abs(next - b) <= bankRadius);
    if (!this.raised && bank !== undefined) {
      // Hard-packed snow resists the blade briefly. Backing off releases the pressure.
      if (!this.pressure) {
        this.save();
        this.sound('warning');
      }
      this.pressure += dt;
      if (this.pressure >= .85) this.end('bridge');
      return;
    }
    const { snow, verge } = this.road;
    for (let i = 0; i < track.length; i++) {
      if (!snow[i] || (track[i] - x) * dir <= 0 || (track[i] - next) * dir > 0) continue;
      // A lifted blade rides over the footing but catches on the next deep drift.
      if (this.raised) {
        this.stop();
        return;
      }
      if (dir !== this.cutting) this.cuts++;
      this.cutting = dir;
      const load = this.ice[i] ? Math.ceil(snow[i] / 2) : snow[i];
      snow[i] -= load;
      this.ice[i] = false;
      verge[i] += load;
      this.scrapeAt = this.time;
    }
    this.blade = next;
    if (this.blade === this.goal) this.stop();
    if (!snow.some((v, i) => v && track[i] >= this.depart)) {
      this.stop();
      this.setPhase(this.leg === 2 ? 'ready' : 'drive');
      this.sound('clear');
    }
  }

  honk() {
    if (this.turn || this.result) return;
    this.sound('horn');
    this.hornAt = this.time;
    if (this.phase === 'ready' || this.phase === 'held') {
      this.save();
      this.setPhase('drive');
    } else if (!this.leg && this.phase === 'drive') {
      this.save();
      if (this.canPark) {
        this.brakeFrom = this.road.bus;
        this.setPhase('brake');
      } else {
        this.setPhase('held');
      }
    }
  }

  drive(dt, assisted) {
    const r = this.road;
    const speed = this.leg ? 175 : this.pass.speed;
    const wasClose = this.canPark;
    r.bus += dt * speed * Math.min(1, this.elapsed * 2.8);
    if (!this.leg) {
      if (!wasClose && this.canPark) {
        this.save();
        this.sound('signal');
      }
      if (!this.index || assisted) r.bus = Math.min(this.pass.shelter, r.bus);
      else if (r.bus > this.pass.shelter + 49) this.end('missed');
    } else if (r.bus >= finish) {
      r.bus = finish;
      r.home = true;
      this.sound('arrival');
      if (this.side) this.setPhase('home');
      else this.end('won');
    }
  }

  flip(assisted = false) {
    if (!this.canFlip) return;
    if (this.phase === 'brake') {
      this.road.bus = this.pass.shelter;
      this.setPhase('parked');
    }
    this.save();
    this.stop();
    const safe = this.safe;
    const { snow, verge } = this.road;
    const flights = [];
    const target = this.leg ? this.pass.shelter : 0;
    // Fixed supports and the covered span shed the falling snow to either side.
    const open = track.map((x, i) => i).filter(i => target
      ? Math.abs(track[i] - target) > 109
      : this.pass.banks.every(b => Math.abs(track[i] - b) > bankRadius + 25));
    for (let i = 0; i < track.length; i++) {
      const mass = snow[i] + verge[i];
      if (mass) {
        const to = open[Math.floor((track.length - 1 - i) * open.length / track.length)];
        flights.push({ i, to, mass });
      }
      snow[i] = verge[i] = 0;
    }
    this.turn = { safe, flights, duration: assisted ? .22 : 1.65 };
    this.setPhase('flip');
    this.sound('flip');
  }

  settle() {
    const { safe, flights } = this.turn;
    this.turn = null;
    if (safe) this.leg++;
    for (const { i, to, mass } of flights) this.road.snow[safe ? to : i] += mass;
    if (!safe) return this.end('buried');
    this.resetPlow();
    this.setPhase('plow');
    this.sound('settle');
  }

  step(seconds, assisted = false) {
    // Bound the distance per sample below one cell, including on a slow device.
    while (seconds > 0) {
      const dt = Math.min(seconds, 1 / 90);
      seconds -= dt;
      this.time += dt;
      if (this.moving) this.plow(dt);
      else if (this.phase === 'drive') this.drive(dt, assisted);
      else if (this.phase === 'brake') {
        const remaining = Math.max(0, 1 - this.elapsed / .48);
        this.road.bus = this.pass.shelter + (this.brakeFrom - this.pass.shelter) * remaining ** 2;
        if (!remaining) this.setPhase('parked');
      } else if (this.turn && this.elapsed >= this.turn.duration) this.settle();
    }
  }
}
