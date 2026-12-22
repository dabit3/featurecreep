// Each latitude drum has two identical roads, half a turn apart.
// Times mark the first centre crossing in seconds, from the carrier up.
export const routes = [
  { name: 'Porto Sole', region: 'Riviera', limit: 32, period: [6.8, 6, 8.4], crossing: [2.3, 4.7, 7.4],
    joins: [-.25, .14, -.17, .18], turns: [1, -1, 1], tolerance: .145 },
  { name: 'Monte Neve', region: 'Alps', limit: 25, period: [5.7, 5.2, 4.9], crossing: [3.9, 1.8, 6.1],
    joins: [.25, -.19, .21, -.13], turns: [-1, 1, -1], tolerance: .13 },
  { name: 'Luna Rossa', region: 'Lagoon', limit: 19, period: [4.9, 4.2, 4.5], crossing: [2.4, 5.2, 3.8],
    joins: [-.28, .22, -.2, .19], turns: [1, 1, -1], tolerance: .115 },
];

const peelCost = 2;
const flight = .42;
const pace = .84;

export function rotation(route, i, seconds) {
  const phase = Math.PI * (seconds - route.crossing[i]) / route.period[i];
  // The brass indexing notches slow, but never stop, a passing road.
  return route.turns[i] * (phase - .28 * Math.sin(phase * 2));
}

export function offset(angle) {
  return angle - Math.PI * Math.round(angle / Math.PI);
}

export class Delivery {
  constructor(index = 0, cue = () => {}) {
    this.index = index;
    this.route = routes[index];
    this.cue = cue;
    this.time = this.route.limit;
    this.elapsed = 0;
    this.progress = 0;
    this.speed = 0;
    this.target = 0;
    this.peels = 0;
    this.peeled = null;
    this.toss = 0;
    this.result = '';
    this.rings = this.route.period.map((_, i) => ({
      clock: 0, angle: rotation(this.route, i, 0), stamp: null,
    }));
  }

  get next() {
    const missed = this.rings.findIndex(r => r.stamp && !r.stamp.ok);
    if (missed !== -1) return missed;
    return this.rings.findIndex(r => !r.stamp);
  }

  get connected() {
    const gap = this.rings.findIndex(r => !r.stamp?.ok);
    return gap === -1 ? 3 : gap;
  }

  get perfect() {
    return this.rings.filter(r => r.stamp?.perfect).length;
  }

  aligns(i) {
    return Math.abs(offset(this.rings[i].angle)) <= this.route.tolerance;
  }

  state(i) {
    const { stamp } = this.rings[i];
    if (stamp) return stamp.ok ? 'pinned' : 'miss';
    if (this.aligns(i)) return 'ready';
    return this.next === i ? 'next' : 'turning';
  }

  get stranded() {
    return this.time <= peelCost && this.rings.every(r => r.stamp) && this.connected < 3;
  }

  press(i = this.next) {
    const ring = this.rings[i];
    if (!ring || this.result || this.toss || ring.stamp?.ok) return;
    if (ring.stamp) {
      this.peeled = { i, at: this.elapsed };
      ring.stamp = null;
      this.peels++;
      this.cue('peel', i);
      this.time = Math.max(0, this.time - peelCost);
      if (this.time === 0) this.finish('closed');
      return;
    }
    const error = offset(ring.angle);
    const ok = this.aligns(i);
    const perfect = Math.abs(error) < this.route.tolerance * .36;
    ring.stamp = { ok, perfect, at: this.elapsed, error };
    if (ok) ring.angle -= error;
    this.cue(!ok ? 'miss' : perfect ? 'perfect' : 'pin', i);
    if (this.stranded) this.finish('stranded');
  }

  runToMailbox() {
    if (!this.result) this.target = this.connected;
  }

  finish(result) {
    this.result = result;
    this.speed = 0;
    this.target = 0;
    this.cue(result);
  }

  step(dt, run = false, { betweenFrames = false } = {}) {
    if (this.result || dt <= 0) return;
    let travel = Math.min(dt, this.time);
    if (this.progress === 3 || this.connected === 3 && (run || this.target === 3)) {
      const untilDelivery = (3 - this.progress) / pace + (1 - this.toss) * flight;
      travel = Math.min(travel, untilDelivery);
    }
    const before = this.time;
    this.elapsed += travel;
    this.time = Math.max(0, before - travel);
    this.rings.forEach((ring, i) => {
      if (ring.stamp) return;
      ring.clock += travel;
      // Input advances the deadline and courier, but stamps the visible road.
      if (!betweenFrames) ring.angle = rotation(this.route, i, ring.clock);
    });

    const from = this.progress;
    const end = run ? this.connected : this.target;
    if (end > from) this.progress = Math.min(end, from + travel * pace);
    this.speed = this.progress > from ? pace : 0;
    if (this.progress >= this.target) this.target = 0;
    if (Math.floor(from * 8) !== Math.floor(this.progress * 8)) this.cue('step');
    if (this.progress === 3) {
      if (from < 3) this.cue('throw');
      this.toss = Math.min(1, this.toss + Math.max(0, travel - (3 - from) / pace) / flight);
    }
    if (this.time <= 1e-8) this.finish('closed');
    else if (this.toss > 1 - 1e-8) this.finish('delivered');
    else if (this.stranded) this.finish('stranded');
    else if (this.time <= 5 && Math.ceil(this.time) !== Math.ceil(before)) this.cue('tick');
  }
}
