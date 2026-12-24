export const GOAL = 20;
export const TURN = .32;
const BUFFER = .07;
const CLEAR = .81;

// Clock zero is the audible bell on each leg. The track gets faster, but
// gives the player a stable tempo before the last few laps in the dark.
export class Run {
  constructor(emit = () => {}) {
    this.emit = emit;
    this.laps = 0;
    this.streak = 0;
    this.longest = 0;
    this.result = null;
    this.leg('over', -1.05);
  }

  leg(pass, clock) {
    this.pass = pass;
    this.clock = clock;
    const pace = Math.min(1, this.laps / 14);
    this.period = 1.84 - .4 * pace;
    this.window = .57 - .14 * pace;
    this.launch = null;
    this.buffered = this.crossed = this.clear = this.perfect = false;
  }

  get waiting() {
    return this.launch === null && !this.result;
  }

  get flight() {
    if (this.launch === null) return 0;
    return (this.clock - this.launch) / ((this.period - TURN - this.launch) * CLEAR);
  }

  // Each tap launches from the sheep's current position. Longer jumps
  // carry further; the turnaround and the next bell never drift.
  position(narrow) {
    const distance = narrow ? .36 : .53;
    const t = Math.max(0, (this.launch ?? this.clock) + TURN);
    const start = -1 + distance * Math.pow(t / (this.window + TURN), 1.5);
    let x = start;
    if (this.launch !== null) {
      if (this.flight <= 1) {
        x = start * (1 - 2 * this.flight);
      } else {
        const u = Math.min(1, (this.flight - 1) * CLEAR / (1 - CLEAR));
        x = -start + (1 + start) * u * (2 - u);
      }
    }
    return this.pass === 'over' ? x : -x;
  }

  tap(press = this.clock) {
    if (!this.waiting || this.buffered || press > this.window) return;
    if (press < -BUFFER) {
      if (this.clock < 0) this.emit('early');
    } else if (this.clock < 0) {
      this.buffered = true;
    } else {
      this.takeOff(Math.max(0, press));
    }
  }

  takeOff(time) {
    this.launch = time;
    this.perfect = Math.abs(time - .23) <= .11;
    this.streak = this.perfect ? this.streak + 1 : 0;
    this.longest = Math.max(this.longest, this.streak);
    this.emit(this.pass === 'over' ? 'jump' : 'duck');
  }

  resume() {
    // After an interruption, replay the cue instead of dropping the
    // player into a nearly expired reaction window.
    if (this.waiting && !this.buffered) this.clock = Math.min(-TURN, this.clock);
  }

  advance(dt, holding = false) {
    if (this.result) return;
    const before = this.clock;
    this.clock += dt;
    if (before < -.24 && this.clock >= -.24) this.emit('creak');
    if (before < 0 && this.clock >= 0) {
      this.emit('bell');
      if (this.buffered) this.takeOff(0);
    }
    // A dark-lap press might be a pause. Defer only the miss, not the bell.
    if (!holding && this.waiting && this.clock > this.window) {
      this.clock = this.window;
      this.result = 'lost';
      this.emit('lost');
      return;
    }
    if (!this.crossed && this.flight >= .5) {
      this.crossed = true;
      if (this.pass === 'under') this.emit('count');
    }
    if (!this.clear && this.flight >= 1) {
      this.clear = true;
      if (this.pass === 'over') {
        this.emit('land');
      } else {
        this.laps++;
        this.emit('lap');
        if (this.laps === GOAL) {
          this.result = 'won';
          this.emit('won');
          return;
        }
      }
    }
    if (this.clock >= this.period - TURN) {
      this.leg(this.pass === 'over' ? 'under' : 'over', this.clock - this.period);
    }
  }
}
