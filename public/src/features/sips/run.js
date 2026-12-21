import { base, rim, bends, gaps } from './straw.js';

export const duration = 8;
const speed = 76;
const smallest = 24;

export class Run {
  s = base;
  time = 0;
  ice = 100;
  sips = 3;
  pressure = 0;
  velocity = 0;
  stuck = 0;
  turn = 0;
  passed = 0;
  clean = 0;
  bubble = null;
  sheltering = false;
  flying = [];
  plugs = new Set();
  result = '';
  melting = false;
  heat = 0;

  constructor(onEvent = () => {}) {
    this.emit = onEvent;
  }

  get bend() { return bends[this.turn]; }
  get gap() { return gaps[this.passed]; }
  get percent() { return Math.round(this.ice); }
  get fits() { return !this.bend || this.percent <= this.bend.size; }
  get covered() { return this.sheltering || this.plugs.has(this.gap); }
  get danger() { return this.gap && !this.covered && this.percent < this.gap.size; }
  get obstacle() {
    if (!this.bend || this.gap.s < this.bend.s) return this.gap;
    // Once we fit, prioritise an unsafe gap over a redundant bend cue.
    return this.fits && (this.danger || this.covered) ? this.gap : this.bend;
  }
  get target() { return gaps.find(g => this.canPlug(g)); }
  canPlug(gap) {
    return gap.s > this.s && !this.plugs.has(gap) && !this.flying.some(b => b.target === gap);
  }
  get canSip() {
    // An early gulp can rescue a ruined approach, at the cost of a whole sip.
    return !this.result && this.sips > 0 && (!this.pressure ||
      (this.danger && !this.bubble && this.target === this.gap && this.gap.s - this.s < 185));
  }

  sip() {
    if (!this.canSip) return;
    this.sips--;
    this.pressure = duration;
    this.bubble = { s: this.s };
    this.emit('sip');
  }

  plug(gap = this.target) {
    if (this.result || !this.bubble || !gap || !this.canPlug(gap)) return;
    this.flying.push({ s: this.bubble.s, target: gap });
    this.bubble = null;
    this.emit('send');
  }

  shelter() {
    if (this.result || !this.bubble || this.sheltering || !this.gap) return;
    const start = this.bubble.s;
    this.bubble = null;
    this.sheltering = true;
    this.emit('wrap', start);
  }

  moveBubble(dt) {
    if (this.bubble) {
      const target = Math.min(rim, this.s + 61 + 8 * Math.sin(this.time * 3));
      this.bubble.s += (target - this.bubble.s) * (1 - Math.exp(-dt * 13));
    }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const b = this.flying[i];
      const remaining = b.target.s - b.s;
      if (Math.abs(remaining) <= dt * 570 || b.target.s - this.s < 10) {
        this.flying.splice(i, 1);
        this.plugs.add(b.target);
        this.emit('seal', b.target.s);
      } else b.s += Math.sign(remaining) * dt * 570;
    }
  }

  advance(dt, held = false) {
    while (dt > 0 && !this.result) {
      const step = Math.min(dt, 1 / 120);
      this.step(step, held);
      dt -= step;
    }
  }

  step(dt, held) {
    this.time += dt;
    this.moveBubble(dt);
    this.melting = held && this.ice > smallest;
    const distance = this.gap ? this.gap.s - this.s : Infinity;
    this.heat = this.pressure && !this.sheltering ? Math.max(0, 1 - distance / 90) : 0;
    this.ice = Math.max(smallest, this.ice - dt * ((this.melting ? 17 : 0) + this.heat * 2.4));
    if (!this.pressure) return;

    const pull = speed * Math.min(1, this.pressure * 2);
    this.velocity += (pull - this.velocity) * (1 - Math.exp(-dt * 8));
    this.s += this.velocity * dt;
    if (this.bend && this.s >= this.bend.s - 28 && !this.fits) {
      this.s = this.bend.s - 28;
      this.velocity = 0;
      if (!this.stuck) this.emit('stuck');
      this.stuck += dt;
    } else {
      this.stuck = 0;
      if (this.bend && this.s >= this.bend.s) {
        this.turn++;
        this.emit('bend');
      }
    }

    if (this.gap && this.s >= this.gap.s) {
      if (this.danger) {
        this.result = 'drop';
        this.emit('drop');
        return;
      }
      if (this.plugs.delete(this.gap)) {
        this.emit('pop', this.gap.s);
      } else if (this.sheltering) {
        this.sheltering = false;
        this.emit('pop', this.gap.s);
      } else {
        this.clean++;
        this.emit('skim');
      }
      this.passed++;
    }

    // A held seal on a bend slows the flow but doesn't stop the clock.
    const cost = this.stuck && this.stuck < 1.6 ? .38 : 1;
    this.pressure = Math.max(0, this.pressure - dt * cost);
    if (this.s >= rim) {
      this.s = rim;
      this.result = 'win';
      this.emit('win');
    } else if (!this.pressure) {
      this.velocity = 0;
      this.stuck = 0;
      if (this.sips === 0) this.result = 'empty';
      this.emit(this.result || 'rest');
    }
  }
}

const actions = new Map([
  ['s', 'sip'], [' ', 'melt'], ['m', 'melt'], ['1', 'melt'],
  ['b', 'plug'], ['w', 'wrap'], ['r', 'reset'], ['p', 'pause'],
  ['escape', 'pause'], ['?', 'help'], ['a', 'audio'],
]);

export function keyAction(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  return actions.get(event.key.toLowerCase());
}

export function keyId(event) {
  return event.code || event.key.toLowerCase();
}
