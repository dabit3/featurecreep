export const GOAL = 1000;
export const PULLS = 8;
export const SUPPLY = 12;
export const FULL = .64;
export const VENT = .91;
export const MIN_HOLD_MS = 120;

export const laws = [
  { name: 'Gravity', planet: 'Jupiter', rewrite: 'Gravity repels',
    effect: 'Moons fly away from their planets.' },
  { name: 'Time', planet: 'Saturn', rewrite: 'Time runs backward',
    effect: 'Orbits reverse and the planets roll back.' },
  { name: 'Friction', planet: 'Neptune', rewrite: 'Friction vanishes',
    effect: 'Storms race around every planet.' },
];

// A bid is firm until the next pull. The visible next column is a contract,
// not a random forecast that can change when the player releases.
function nextBids(bids, random) {
  const high = bids.indexOf(Math.max(...bids));
  const leader = (high + (random() < .5 ? 1 : 2)) % 3;
  const low = random() < .6 ? high : 3 - high - leader;
  return bids.map((_, i) =>
    (i === leader ? 44 : i === low ? 15 : 29) + Math.floor(random() * 7));
}

export function pressure(index, drained, seconds) {
  // Lighter loads lift faster. Stolen time slows the pump. As friction
  // disappears, the flywheel accelerates instead of reaching cruise speed.
  if (index === 0) return seconds / (1.96 - .64 * drained);
  if (index === 1) return seconds / (1.92 + 1.65 * drained);
  return (seconds / 2.05) ** (1.14 + .85 * drained);
}

export function unitsAt(level, supply) {
  if (level <= 0 || level >= VENT) return 0;
  return Math.min(supply, 4, 1 + Math.floor(level / FULL * 3));
}

// Only credit the pressure the player has seen. A long frame (tab switch,
// image decode) must not skip the entire green zone and vent a full load.
export function advanceGauge(elapsed, frameMs) {
  return elapsed + Math.max(0, Math.min(frameMs, 64));
}

export class Exchange {
  constructor(random = Math.random) {
    this.random = random;
    this.index = 0;
    this.cash = 0;
    this.pulls = PULLS;
    this.supply = laws.map(() => SUPPLY);
    this.held = laws.map(() => 0);
    this.bids = [32, 46, 19];
    this.next = [48, 18, 33];
    this.started = null;
    this.phase = 'trade';
    this.amendment = null;
  }

  get active() {
    return this.started !== null;
  }

  get canMine() {
    return this.phase === 'trade' && !this.active && this.supply[this.index] > 0;
  }

  get sale() {
    return this.held[this.index] * this.bids[this.index];
  }

  get inventoryValue() {
    return this.held.reduce((sum, n, i) => sum + n * this.bids[i], 0);
  }

  select(index) {
    if (this.active || !Number.isInteger(index) || !laws[index]) return false;
    this.index = index;
    return true;
  }

  begin(now) {
    if (!this.canMine) return false;
    this.started = now;
    return true;
  }

  cancel() {
    this.started = null;
  }

  level(now) {
    if (!this.active) return 0;
    return pressure(this.index, 1 - this.supply[this.index] / SUPPLY,
      Math.max(0, now - this.started) / 1000);
  }

  release(now) {
    if (!this.active) return null;
    const level = this.level(now);
    const tap = now - this.started < MIN_HOLD_MS;
    this.cancel();
    if (tap) return null;
    const i = this.index;
    const units = unitsAt(level, this.supply[i]);
    // Blown loads escape into space: the world still loses the law.
    const removed = units || Math.min(4, this.supply[i]);
    this.supply[i] -= removed;
    this.held[i] += units;
    this.pulls--;
    this.bids = this.next;
    this.next = nextBids(this.bids, this.random);
    if (this.pulls === 0) this.close();
    return { units, removed, level };
  }

  sell() {
    if (this.phase !== 'trade' || this.active || !this.sale) return 0;
    const proceeds = this.sale;
    this.cash += proceeds;
    this.held[this.index] = 0;
    if (this.cash >= GOAL) this.close();
    return proceeds;
  }

  close() {
    this.cash += this.inventoryValue;
    this.held.fill(0);
    this.phase = this.cash >= GOAL ? 'choose' : 'short';
  }

  rewrite(index) {
    if (this.phase !== 'choose' || !this.select(index)) return false;
    this.amendment = index;
    this.phase = 'signed';
    return true;
  }
}
