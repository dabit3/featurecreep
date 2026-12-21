export const pieces = {
  stairs: { name: 'Stairs', copy: 'Ladder', step: 1, seconds: 1.7 },
  bridge: { name: 'Bridge', copy: 'Rail', step: 0, seconds: 1.4 },
  ramp: { name: 'Ramp', copy: 'Zipline', step: -1, seconds: 1.02 },
  wall: { name: 'Wall', copy: 'Chute', step: 2, seconds: 1.36 },
};

// Coordinates count joints from the left and levels out from the crust.
export const stages = [
  { name: 'First light', view: 'vault', spans: 3, start: 0, end: 1, air: 4.5,
    rings: [[1, 1]], rocks: [], hint: 'Stairs at 1, then two bridges to the pod.' },
  { name: 'Fault line', view: 'vault', spans: 4, start: 1, end: 0, air: 4.6,
    rings: [[2, 2]], rocks: [[1, 0], [3, 2]], hint: 'A ramp pulls the crew up one level. Avoid hot rocks.' },
  { name: 'Icefall', view: 'ice', spans: 4, start: 0, end: 1, air: 4,
    rings: [[1, 2]], rocks: [[2, 1], [3, 3]], hint: 'A wall drops the crew two levels in one move.' },
  { name: 'Switchback', view: 'ice', spans: 5, start: 1, end: 2, air: 4.3,
    rings: [[2, 0], [4, 3]], rocks: [[1, 2], [3, 0], [3, 3]], hint: 'Rise to the ice, then drop three levels in two moves.' },
  { name: 'Afterburn', view: 'forge', spans: 6, start: 0, end: 0, air: 4.6,
    rings: [[2, 3], [4, 1]], rocks: [[1, 2], [3, 3], [5, 0]], hint: 'Take the deep ring first. Save one last ramp.' },
  { name: 'Eclipse', view: 'forge', spans: 6, start: 2, end: 2, air: 3.8,
    rings: [[2, 0], [4, 2]], rocks: [[1, 2], [3, 1], [5, 2]], hint: 'Skim the crust. A chute is faster than two ladders.' },
];

export const refill = 3;
const gapLimit = 1.8;
const clamp = x => Math.max(0, Math.min(x, 1));

export function trace(start, slots) {
  const path = [start];
  for (const kind of slots) path.push(path.at(-1) + (pieces[kind]?.step ?? 0));
  return path;
}

export function point(kind, t) {
  if (kind === 'wall') {
    return { x: (clamp(t * 4) + clamp(t * 4 - 3)) / 2, drop: 2 * clamp(2 * t - .5) };
  }
  const x = kind === 'ramp' ? t * (.55 + .45 * t) : t;
  return { x, drop: x * pieces[kind].step };
}

function climber(delay) {
  return { span: 0, elapsed: -delay, saved: false };
}

export class Rescue {
  constructor(level = 0) {
    this.level = level;
    this.stage = stages[level];
    this.slots = Array(this.stage.spans).fill(null);
    this.history = [];
    this.reset();
  }

  reset() {
    this.phase = 'build';
    this.air = this.stage.air;
    this.crew = [climber(.4), climber(1.09)];
    this.reason = '';
    this.wait = 0;
    this.collected = new Set();
  }

  get locked() {
    if (this.phase !== 'run') return 0;
    const { span, elapsed } = this.crew[0];
    return span + Number(elapsed > 0 && !!this.slots[span]);
  }

  nextSocket(aim, direction) {
    const first = this.locked;
    const last = this.slots.length - 1;
    if (first > last || this.phase === 'won') return null;
    if (direction > 0) return aim === null || aim === last ? first : aim + 1;
    return aim === null || aim === first ? last : aim - 1;
  }

  preview(index, kind) {
    if (index < this.locked) return { error: 'The crew is using that part.' };
    const slots = [...this.slots];
    slots[index] = kind;
    const path = trace(this.stage.start, slots);
    const clash = path.findIndex(h => h < 0 || h > 3);
    if (clash >= 0) {
      const error = path[clash] < 0 ? 'Hits the crust' : 'Too high';
      return { error: error + ' at ' + clash + '. Try another part.' };
    }
    return { slots, path };
  }

  place(index, kind) {
    const next = this.preview(index, kind);
    if (next.error || this.phase === 'won') return next.error;
    if (this.phase === 'lost') this.reset();
    if (this.slots[index] !== kind) {
      this.history.push(this.slots);
      this.slots = next.slots;
    }
    return '';
  }

  get canUndo() {
    if (!this.history.length || this.phase === 'won') return false;
    const previous = this.history.at(-1);
    return this.slots.slice(0, this.locked).every((part, index) => previous[index] === part);
  }

  undo() {
    if (!this.canUndo) return;
    if (this.phase === 'lost') this.reset();
    this.slots = this.history.pop();
  }

  clear() {
    if (this.phase === 'won') return;
    this.reset();
    if (this.slots.some(Boolean)) {
      this.history.push(this.slots);
      this.slots = this.slots.map(() => null);
    }
  }

  launch() {
    this.reset();
    this.phase = 'run';
  }

  fail(reason) {
    this.phase = 'lost';
    this.reason = reason;
  }

  step(dt) {
    if (this.phase !== 'run') return;
    this.air = Math.max(0, this.air - dt);
    if (!this.air) return this.fail('Out of air. Route through the blue rings for +3 seconds each.');
    const path = trace(this.stage.start, this.slots);
    for (const who of this.crew) {
      if (who.saved) continue;
      if (who !== this.crew[0] && this.wait > 0) continue;
      const i = who.span;
      const part = pieces[this.slots[i]];
      who.elapsed += dt;
      if (who.elapsed < 0) continue;
      if (i === this.slots.length) {
        who.saved = who.elapsed >= .42;
      } else if (!part) {
        who.elapsed = 0;
        if (who === this.crew[0]) this.wait += dt;
        if (this.wait >= gapLimit) return this.fail('Gap at ' + (i + 1) + '. Fill the empty socket.');
      } else {
        if (who === this.crew[0]) this.wait = 0;
        if (who.elapsed < part.seconds) continue;
        who.elapsed -= part.seconds;
        const j = ++who.span;
        if (who !== this.crew[0]) continue;
        const hit = ([slot, height]) => slot === j && height === path[j];
        if (this.stage.rocks.some(hit)) return this.fail('Hot rock after ' + j + '. Go above or below it.');
        if (this.stage.rings.some(hit)) {
          this.collected.add(j);
          this.air += refill;
        }
        if (j === this.slots.length && path[j] !== this.stage.end) {
          return this.fail(path[j] < this.stage.end ? 'Too high. Drop to the pod with stairs.' : 'Too low. Zip up with a ramp.');
        }
      }
    }
    if (this.crew.every(who => who.saved)) this.phase = 'won';
  }
}
