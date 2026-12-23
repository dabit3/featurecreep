import {
  LIMIT, STEP, angleTo, canPeck, clamp, copy, distance, forecast, newRun, peck, shoot, step,
} from './physics.js';

// The optional guide marks one playable line. A bank specifies a direction
// from that hole; other shots aim through the next hole or the nest.
const lines = [
  [{ x: 328, y: 293 }],
  [{ x: 450, y: 235 }, { x: 384, y: 385, bank: -120 }],
  [{ x: 443, y: 240 }, { x: 449, y: 395, bank: -97.6 },
    { x: 351, y: 467, bank: -53.6 }, { x: 260, y: 348 }, { x: 260, y: 195 }],
];

const same = (a, b) => a.x === b.x && a.y === b.y;

// Off the marked route, try real shots from the current mushroom instead.
// Prefer a short win, then a catch that preserves the most new banks.
function suggest(run) {
  let best = null;
  const direct = angleTo(run.ball, run.table.nest);
  for (let i = 0; i < 180; i++) {
    const sim = copy(run);
    const candidate = direct + i * Math.PI / 90;
    sim.angle = candidate;
    shoot(sim);
    for (let n = 0; n < 2.5 / STEP && sim.phase === 'rolling'; n++) step(sim);
    if (sim.phase !== 'won' && sim.phase !== 'caught') continue;
    const rank = sim.phase === 'won' ? Infinity : sim.banks;
    if (!best || rank > best.rank || (rank === best.rank && sim.ticks < best.ticks)) {
      best = { rank, ticks: sim.ticks, angle: candidate };
    }
  }
  return best?.angle ?? null;
}

export class Pinball {
  constructor(index, effect = () => {}) {
    this.index = index;
    this.line = lines[index];
    this.effect = effect;
    this.run = newRun(index);
    this.cursor = { ...this.line[0] };
    this.history = [];
    this.elapsed = 0;
    this.held = this.guided = this.steered = this.placing = false;
  }

  get moving() { return this.run.phase === 'rolling' && !this.held; }
  get aiming() { return this.run.phase === 'caught' && !this.placing; }
  get done() { return this.run.phase === 'lost' || this.run.phase === 'won'; }
  get remaining() { return LIMIT - this.run.holes.length; }
  get targeting() {
    return !this.done && !this.aiming && this.remaining > 0 &&
      (this.placing || this.steered || !this.run.holes.length || !!this.marker);
  }

  get marker() {
    if (!this.guided) return null;
    const { holes, source, phase } = this.run;
    const missing = p => !holes.some(h => same(h, p));
    if (phase === 'caught') {
      const next = this.line[this.line.findIndex(p => same(p, holes[source])) + 1];
      return next && missing(next) ? next : null;
    }
    return this.line.find(missing);
  }

  guide() {
    if (!this.guided) return;
    const { holes, source, ball, table, phase } = this.run;
    if (phase === 'caught') {
      const i = this.line.findIndex(p => same(p, holes[source]));
      const { bank } = this.line[i];
      this.run.angle = bank === undefined
        ? angleTo(ball, this.line[i + 1] ?? table.nest) : bank * Math.PI / 180;
      this.placing = !!this.marker;
    }
    if (this.marker) this.cursor = { ...this.marker };
  }

  hint() {
    if (this.done) return 'Retry for a guided line.';
    if (this.guided) {
      this.guided = this.placing = this.steered = false;
      return '';
    }
    const run = this.run;
    if (run.holes.every(h => this.line.some(p => same(h, p)))) {
      this.guided = true;
      this.guide();
      return '';
    }
    if (run.phase === 'caught') {
      const angle = suggest(run);
      if (angle !== null) {
        run.angle = angle;
        this.placing = false;
        return 'Try this shot. Follow the dots.';
      }
    }
    const { points, phase } = forecast(run);
    if (phase === 'won') return 'Clear shot to the nest!';
    if (phase === 'caught') return 'A hole is already in range.';
    const spot = points.find((p, i) => i >= 6 && canPeck(run, p));
    if (!spot) return 'Undo or retry for a new line.';
    this.cursor = { x: spot.x, y: spot.y };
    this.steered = true;
    this.held = run.phase === 'rolling';
    this.placing = run.phase === 'caught';
    return 'Peck the ring for a catch.';
  }

  save() {
    this.history.push({
      run: copy(this.run), cursor: { ...this.cursor }, guided: this.guided,
      placing: this.placing, steered: this.steered,
    });
  }

  undo() {
    const previous = this.history.pop();
    if (!previous) return;
    Object.assign(this, previous);
    this.elapsed = 0;
    this.held = this.run.phase === 'rolling';
    this.guide();
  }

  aim(p) {
    if (!this.aiming || distance(this.run.ball, p) < 12) return;
    this.guided = false;
    this.run.angle = angleTo(this.run.ball, p);
  }

  steer(dx, dy, fine = false) {
    if (this.done) return;
    this.guided = false;
    if (this.aiming) {
      this.run.angle += (dx + dy * .22) * (fine ? .002 : .008);
    } else {
      this.cursor.x = clamp(this.cursor.x + dx, 122, 598);
      this.cursor.y = clamp(this.cursor.y + dy, 86, 681);
      this.steered = true;
    }
  }

  strike(p = this.cursor) {
    if (this.done || this.aiming) return false;
    const target = this.marker ?? (!this.steered && this.run.holes.length === 0 ? this.line[0] : null);
    const spot = target && distance(target, p) < 36 ? target : p;
    if (!canPeck(this.run, spot)) return false;
    this.save();
    peck(this.run, spot);
    this.cursor = { x: spot.x, y: spot.y };
    this.effect('peck', this.cursor);
    this.steered = this.placing = false;
    if (!target || !same(target, spot)) this.guided = false;
    if (!this.guided && this.run.phase === 'caught') this.aim(spot);
    this.guide();
    return true;
  }

  launch() {
    if (this.run.phase !== 'ready' && !this.aiming) return;
    this.save();
    const action = this.aiming ? 'eject' : 'launch';
    shoot(this.run);
    this.held = this.steered = false;
    this.elapsed = 0;
    this.effect(action, this.run.ball);
  }

  advance(seconds) {
    if (!this.moving) return;
    this.elapsed += seconds;
    while (this.elapsed + 1e-10 >= STEP && this.moving) {
      step(this.run, this.effect);
      this.elapsed -= STEP;
    }
    if (!this.moving) {
      this.steered = false;
      this.guide();
    }
  }
}
