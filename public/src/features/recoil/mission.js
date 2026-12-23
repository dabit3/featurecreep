import { advance, available, belt, hz, intercept, nextMark, predict, radians, sectors, start, toss } from './flight.js';

export class Mission {
  constructor(level) {
    this.state = start(level);
    this.sector = sectors[level];
    this.slot = 0;
    this.angle = level ? Math.PI : 171 * radians;
    this.snapshots = [];
    this.guided = false;
    this.moving = false;
    this.note = '';
    this.preview();
  }

  get canThrow() {
    return !this.state.outcome && !this.moving && this.slot >= 0;
  }

  preview() {
    const flight = this.canThrow ? toss(this.state, this.slot, this.angle) : this.state;
    this.end = predict(flight);
  }

  hold(message = '') {
    if (this.state.outcome) return;
    this.moving = false;
    this.note = message;
    this.preview();
  }

  aim(slot, angle) {
    if (this.state.outcome || !belt[slot] || !available(this.state, slot)) return;
    this.slot = slot;
    this.angle = angle;
    this.guided = false;
    this.hold();
  }

  coast() {
    if (!this.state.spent.length || this.state.outcome) return;
    this.moving = true;
    this.note = '';
    this.stopAt = null;
    const mark = nextMark(this.state);
    if (mark && mark.tick > this.state.tick && (this.guided || !this.state.level)) {
      this.stopAt = mark.tick;
    }
    this.preview();
  }

  fire() {
    if (!this.canThrow) return;
    const { state, slot, angle, guided, note } = this;
    this.snapshots.push({ state, slot, angle, guided, note });
    this.state = toss(state, slot, angle);
    this.slot = belt.findIndex((_, i) => available(this.state, i));
    this.coast();
  }

  undo() {
    if (this.snapshots.length) {
      Object.assign(this, this.snapshots.pop());
      this.hold(this.note);
    }
  }

  hint() {
    if (this.state.outcome) return;
    const mark = nextMark(this.state);
    if (mark && mark.tick > this.state.tick) {
      this.guided = true;
      this.coast();
      return;
    }
    if (this.state.spent.length && predict(this.state).outcome === 'caught') {
      this.coast();
      return;
    }
    const plan = mark || intercept(this.state);
    if (plan) {
      this.aim(plan.slot, plan.angle);
      this.guided = true;
      this.note = 'Throw the ' + belt[this.slot].name.toLowerCase() + ' along the orange arrow.';
    } else {
      this.hold('No direct intercept. Undo or retry, then use Hint before launching.');
    }
  }

  fly(ticks) {
    if (!this.moving) return;
    const remaining = this.stopAt === null ? ticks : this.stopAt - this.state.tick;
    advance(this.state, Math.min(remaining, ticks));
    if (this.state.outcome) this.moving = false;
    else if (this.state.tick === this.stopAt) {
      if (this.guided) this.hint();
      else this.hold('Brake now. Select Radio, then Flip and throw toward the handle.');
    }
  }

  message() {
    if (this.note) return this.note;
    if (this.moving) {
      if (this.stopAt !== null) return 'Coasting to the next hold. Select a tool to take over.';
      if (this.end.outcome === 'caught') return 'On target. Coast in for the grab.';
      if (this.end.outcome === 'impact') return 'Collision ahead. Hold to plot an escape.';
      if (this.end.outcome === 'fast') return 'Too fast! Throw toward the handle to brake.';
      return 'Hold to plan a throw. Watch the spinning panels.';
    }
    if (this.slot === -1) return 'Belt empty. Coast or undo your last throw.';
    if (this.end.outcome === 'caught') return 'Clear approach. Throw to reach the handle safely.';
    if (!this.state.spent.length) {
      return this.state.level ? this.sector.brief : 'Drag to throw, or tap to aim. Orange throws, blue kicks you back.';
    }
    if (this.end.outcome === 'impact') return 'Red cross: predicted collision. Change your angle or tool.';
    if (this.end.outcome === 'fast') return 'Too fast to grab. Throw toward the handle to brake.';
    return 'Tap to aim. Throw for a new course or coast to keep drifting.';
  }
}
