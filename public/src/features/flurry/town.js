export const houses = ['Cottage', 'Bakery', 'Bell House'];
export const shifts = [
  { orders: [6, 8, 5], patience: 12, strain: 1 },
  { orders: [9, 7, 12], patience: 10, strain: 1.08 },
  { orders: [12, 18, 8], patience: 8, strain: 1.16 },
];
const quota = shifts.flatMap(s => s.orders).reduce((sum, depth) => sum + depth);
export const fallTime = 0.4;
export const warning = 0.64;
export const complaintLimit = 3;
export const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));

export class Town {
  constructor(emit = () => {}, random = Math.random) {
    this.emit = emit;
    this.random = random;
    this.reset();
  }

  reset() {
    this.delivered = this.complaints = this.excess = this.time = 0;
    this.startShift(0);
  }

  startShift(index) {
    this.shift = index;
    this.phase = 'ready';
    this.target = [...shifts[index].orders];
    if (index) {
      for (let i = 2; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.target[i], this.target[j]] = [this.target[j], this.target[i]];
      }
    }
    this.depth = [0, 0, 0];
    this.flakes = [];
    this.aim = 1;
    this.strain = this.idle = this.danger = this.slip = 0;
    this.tipped = -1;
  }

  get playing() { return this.phase === 'ready' || this.phase === 'playing'; }
  get patience() { return shifts[this.shift].patience - this.idle; }
  get writing() { return this.playing && this.patience <= 3; }
  get approval() {
    const served = this.depth.reduce((sum, cm, i) => sum + Math.min(cm, this.target[i]), this.delivered);
    return Math.max(0, Math.round(100 * served / quota) - this.excess * 2 - this.complaints * 8);
  }

  advance() {
    if (this.phase === 'shift') {
      this.delivered += this.target.reduce((sum, cm) => sum + cm);
      this.startShift(this.shift + 1);
    } else if (!this.playing) this.reset();
  }

  // Reserve falling centimetres immediately so the player can stop on the mark.
  promised(i) {
    return this.flakes.reduce((cm, flake) => cm + Number(flake.roof === i), this.depth[i]);
  }

  exact(i) {
    return this.depth[i] === this.target[i] && this.promised(i) === this.depth[i];
  }

  wake() {
    if (this.phase === 'ready') this.phase = 'playing';
  }

  shake(force = 0, direction = 0) {
    if (!this.playing) return;
    this.wake();
    this.idle = 0;
    const i = this.aim;
    const cm = this.promised(i);
    if (cm < this.target[i] + 6) {
      if (cm >= this.target[i]) this.excess++;
      this.flakes.push({ roof: i, remaining: fallTime, direction });
    }
    const before = this.strain;
    this.strain = clamp(before + (0.105 + 0.105 * clamp(force)) * shifts[this.shift].strain);
    this.emit('shake', i, direction);
    if (before < warning && this.strain >= warning) this.emit('creak', i);
    // Even a huge, coalesced pointer event must leave time to heed the warning.
    if (this.strain === 1 && this.danger >= 0.32) {
      this.tipped = i;
      this.finish('tipped');
    }
  }

  brush() {
    const i = this.aim;
    if (!this.playing || this.promised(i) <= this.target[i]) return;
    this.idle = 0;
    let keep = Math.max(0, this.target[i] - this.depth[i]);
    this.flakes = this.flakes.filter(flake => flake.roof !== i || keep-- > 0);
    this.depth[i] = Math.min(this.depth[i], this.target[i]);
    this.emit('brush', i);
    if (this.exact(i)) this.emit('exact', i);
    this.checkOrders();
  }

  tap() {
    if (this.promised(this.aim) > this.target[this.aim]) this.brush();
    else this.shake();
  }

  finish(phase) {
    this.phase = phase;
    this.flakes.length = 0;
    this.strain = 0;
    this.emit(phase);
  }

  checkOrders() {
    if (this.target.every((_, i) => this.exact(i))) {
      this.finish(this.shift === shifts.length - 1 ? 'won' : 'shift');
    }
  }

  tick(dt) {
    if (this.phase !== 'playing') return;
    this.time += dt;
    this.strain = Math.max(0, this.strain - dt * 0.34);
    if (this.strain < warning - 0.08) this.danger = 0;
    else if (this.strain >= warning) this.danger += dt;
    this.slip = Math.max(this.slip - dt, 0);
    for (const flake of this.flakes) flake.remaining -= dt;
    while (this.flakes[0]?.remaining <= 0) {
      const { roof } = this.flakes.shift();
      this.depth[roof]++;
      if (this.exact(roof)) this.emit('exact', roof);
      this.checkOrders();
    }
    if (!this.playing) return;
    const wasWriting = this.writing;
    this.idle += dt;
    if (!wasWriting && this.writing) this.emit('writing');
    if (this.patience <= 0) {
      this.idle = 0;
      this.complaints++;
      this.slip = 3.5;
      this.emit('filed');
      if (this.complaints >= complaintLimit) this.finish('dismissed');
    }
  }
}
