export const forms = {
  q: { label: 'Circle', color: '#fa4933', sides: 0 },
  w: { label: 'Square', color: '#2463ed', sides: 4 },
  e: { label: 'Triangle', color: '#ffb516', sides: 3 },
  r: { label: 'Pentagon', color: '#009c80', sides: 5 },
};

// One chord per crossing, read top to bottom. Gaps are in beats, not pixels.
function compose(name, scene, tempo, gaps, bars) {
  let beat = 1.32;
  const gates = bars.join(' ').split(' ').map((lanes, index) => {
    const gate = { lanes, at: beat * tempo };
    beat += gaps[index % gaps.length];
    return gate;
  });
  return { name, scene, tempo, gates };
}

export const courses = [
  compose('Sun Plaza', 'plaza', 1.36, [1, 1, 1, 1.1], [
    'wqe eqr qrw rwe',
    'qew erw rqw wqe',
    'ewr weq rwe qre',
    'rqw wqr ewr qer',
    'req eqw qwr wre',
    'wer rew eqr wqe',
  ]),
  compose('Blue Harbor', 'harbor', 1.06, [1.15, .85, 1, .85, 1, 1, .85, 1.3], [
    'eqw qwe wer erw',
    'rwq qwr erq wqe',
    'qer rew qwe rqw',
    'wqe erq qrw rew',
    'qwr wre req eqw',
    'qew wqr erw req',
    'qre rew rwe weq',
    'wer ewr eqw rqe',
  ]),
  compose('Dusk Circuit', 'sunset', .84, [.85, .85, 1.15, .85, 1, .85, .85, 1.35], [
    'rqe ewq wrq qer',
    'rwq wqe qre erq',
    'qwe wer wqr eqw',
    'ewq rew req wer',
    'erw wre rqe eqr',
    'qwr wrq erw rew',
    'wqe eqw qre req',
    'erq rqe wqr qew',
    'wre eqr rew wqr',
    'rwe qer erq eqw',
  ]),
];

export class Run {
  constructor(course) {
    this.course = course;
    this.phase = 'ready';
    this.lane = 1;
    this.form = 'q';
    this.time = 0;
    this.passed = 0;
    this.matches = 0;
    this.lives = 3;
    this.streak = 0;
    this.longest = 0;
    this.score = 0;
    this.shieldUntil = 0;
  }

  get next() { return this.course.gates[this.passed]; }
  get finished() { return this.phase === 'won' || this.phase === 'lost'; }

  steer(key) {
    if (this.finished || this.phase === 'paused') return false;
    if (Object.hasOwn(forms, key)) {
      if (this.form === key) return false;
      this.form = key;
    } else {
      const lane = key === 'arrowup' ? this.lane - 1 : key === 'arrowdown' ? this.lane + 1 : key;
      if (!Number.isInteger(lane) || lane < 0 || lane > 2 || lane === this.lane) return false;
      this.lane = lane;
    }
    return true;
  }

  advance(seconds) {
    if (this.phase !== 'running') return [];
    this.time += seconds;
    const events = [];
    // Resolve a whole column once, even when a hop straddles the line.
    while (this.next && this.time >= this.next.at) {
      const { lanes, at } = this.next;
      const match = lanes[this.lane] === this.form;
      const protectedMiss = !match && at < this.shieldUntil;
      const points = match ? 100 + 10 * Math.min(10, this.streak) : 0;
      if (match) {
        this.score += points;
        this.matches++;
        this.streak++;
        this.longest = Math.max(this.streak, this.longest);
      } else if (!protectedMiss) {
        this.lives--;
        this.streak = 0;
        this.shieldUntil = at + .95;
      }
      events.push({ at, lane: this.lane, form: this.form, points, protectedMiss, streak: this.streak });
      this.passed++;
      if (this.lives === 0 || !this.next) {
        this.phase = this.lives ? 'won' : 'lost';
        this.time = at;
        break;
      }
    }
    return events;
  }
}

export function actionKey({ key, code }) {
  const name = key?.toLowerCase();
  if (Object.hasOwn(forms, name) || ['arrowup', 'arrowdown', 'p', 'c', 'm', 'h', 'l', ' ', 'enter', 'escape'].includes(name)) {
    return name;
  }
  if (/^Key[QWERPCMHL]$/.test(code)) return code.slice(3).toLowerCase();
  return { ArrowUp: 'arrowup', ArrowDown: 'arrowdown', Space: ' ', Enter: 'enter', Escape: 'escape' }[code];
}
