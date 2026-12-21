export const keys = ['D', 'F', 'J', 'K'];
export const lanes = [0, 1, 2, 3];
export const stone = 5;
export const takeoff = .44;
export const flight = .73;

// Stagger takeoff but touch down together when the chord is scored.
export function leap(i, elapsed) {
  const delay = i * .042;
  return Math.max(0, Math.min(1, (elapsed - delay) / (flight - delay)));
}

// A rest gives one frog a turn on a floating flower. The other three hop.
// Five hops each, with four separate arrivals in the last four bars.
const rests = [3, 2, 3, 2, 1, 3, 0, 1];

export class Crossing {
  constructor(tempo = 1, order = lanes) {
    this.tempo = tempo;
    this.order = order;
    this.phase = 'ready';
    this.steps = [0, 0, 0, 0];
    this.down = new Set();
    this.bar = 0;
    this.elapsed = 0;
    this.held = 0;
    this.gap = 0;
    this.time = 0;
  }

  get safe() { return this.steps.filter(row => row === stone).length; }
  get rest() { return this.phrase?.[this.bar]; }
  get done() { return this.phase === 'won' || this.phase === 'lost'; }
  get limit() {
    if (!this.bar || !this.tempo) return Infinity;
    return Math.max(2.3, 4.6 - this.bar * .36) * (this.tempo === 2 ? .52 : 1);
  }
  get missing() { return lanes.filter(i => i !== this.rest && !this.down.has(i)); }
  get matched() { return this.down.size === 3 && !this.down.has(this.rest); }

  press(i) {
    if (this.done || !lanes.includes(i) || this.down.has(i) || this.down.size === 3) return false;
    this.down.add(i);
    return true;
  }

  release(i) {
    if (!this.done && this.down.delete(i)) this.held = 0;
  }

  enter(phase) {
    this.phase = phase;
    this.elapsed = this.gap = this.held = 0;
  }

  lose(reason) {
    const moving = i => i !== this.rest && this.steps[i] < stone;
    this.fallen = this.missing.find(moving) ?? lanes.find(moving);
    this.reason = reason;
    this.dropAt = this.phase === 'flight' ? leap(this.fallen, this.elapsed) : 0;
    this.enter('lost');
  }

  step(dt) {
    this.elapsed += dt;
    if (this.done) return;
    if (this.bar || this.phase === 'flight') this.time += dt;
    if (this.phase === 'flight') {
      // Allow a brief rollover, never a full jump on an unsupported pad.
      this.gap = this.matched ? 0 : this.gap + dt;
      if (this.gap > .18 || (!this.matched && this.elapsed >= flight)) {
        this.lose('release');
      } else if (this.elapsed >= flight) {
        for (const i of lanes) {
          if (i !== this.rest && this.steps[i] < stone) {
            this.steps[i]++;
            if (this.steps[i] === stone) this.soloist = i;
          }
        }
        this.bar++;
        this.enter(this.safe === 4 ? 'won' : 'change');
      }
    } else if (this.matched) {
      this.held += dt;
      if (this.held < takeoff) return;
      if (!this.bar) {
        // The player chooses the opening chord, and thus the soloist.
        const cast = [...this.order.filter(i => this.down.has(i)), ...this.missing];
        this.phrase = rests.map(index => cast[index]);
      }
      this.enter('flight');
    } else if (this.elapsed >= this.limit) {
      this.lose('late');
    }
  }
}
