export const periods = [
  {
    subject: 'Astronomy', seconds: 32, columns: 3, stars: [0, 5, 7],
    art: ['saturn', 'rocket'],
    terms: ['Gravity', 'Orbit', 'Comet', 'Moon', 'Planet', 'Eclipse', 'Mars', 'Venus', 'Solar'],
    rewrites: [true],
  },
  {
    subject: 'Ocean life', seconds: 28, columns: 3, stars: [1, 3, 5, 8],
    art: ['whale', 'shell'],
    terms: ['Coral', 'Tide', 'Reef', 'Ocean', 'Shark', 'Kelp', 'Algae', 'Krill', 'Whale'],
    rewrites: [false, true],
  },
  {
    subject: 'Botany', seconds: 24, columns: 4, stars: [0, 2, 5, 7, 10],
    art: ['sunflower', 'sprout'],
    terms: ['Root', 'Stem', 'Leaf', 'Seed', 'Bloom', 'Pollen', 'Bud', 'Soil', 'Spore', 'Sap'],
    rewrites: [true, false, true],
  },
];

const notes = ['Quiz!', 'Lunch', 'Oops', 'Friday', 'Recess', 'Read', 'Bonus', 'Pop!', 'Shhh', 'Break', 'Later'];
const slants = [-.06, .052, -.034, .04, -.07, .025, -.045, .015, -.07, .03, -.02, .045];
const strips = 20;
export const board = { width: 1000, height: 450, pad: 125 };
export const clearAt = .12;
export const dryTime = 1.3;
export const writeTime = .45;
export const brisk = .65;

function shuffle(words, random) {
  const copy = [...words];
  for (let i = copy.length - 1; i; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function pressureFor(speed, pen = 0) {
  return Math.min(1, Math.max(.16, speed / 2700, pen));
}

export function position(slot, columns) {
  return {
    x: ((slot % columns) + .5) * board.width / columns,
    y: (Math.floor(slot / columns) + .5) * board.height / 3,
  };
}

// One entry per word, shared by the board and the sheet until the ghost dries.
// Rewrites replace a board slot, never a previously submitted answer.
export class SchoolDay {
  constructor(report = () => {}, random = Math.random) {
    this.report = report;
    this.random = random;
    this.prepare(0, 0, 0);
  }

  prepare(index, score, mistakes) {
    this.index = index;
    this.lesson = periods[index];
    this.baseScore = this.score = score;
    this.previousMistakes = mistakes;
    this.elapsed = 0;
    this.phase = 'ready';
    this.sheet = [];
    this.streak = 0;
    this.warning = null;
    this.written = 0;
    this.terms = shuffle(this.lesson.terms, this.random);
    this.notes = shuffle(notes, this.random);
    // Keep the opening lesson predictable. Later lessons vary the pattern by row.
    const { columns, stars } = this.lesson;
    this.slots = [];
    for (let row = 0; row < 3; row++) {
      const cells = Array.from({ length: columns }, (_, i) => row * columns + i);
      const pattern = index ? shuffle(cells, this.random) : cells;
      for (const [i, slot] of cells.entries()) {
        this.slots.push(index === 0 && slot === 4 ? null : this.word(slot, stars.includes(pattern[i])));
      }
    }
  }

  word(slot, star) {
    const text = (star ? this.terms : this.notes).pop();
    const width = Math.min(board.width / this.lesson.columns - 38, text.length * 27 + (star ? 76 : 30));
    return {
      ...position(slot, this.lesson.columns), slot, width, star, text,
      color: star ? '#143b77' : (this.notes.length % 2 ? '#ad2536' : '#126344'),
      angle: slants[slot], ink: Array(strips).fill(1), residue: 1, covered: 0,
      done: false, smeared: false, over: 0, added: this.elapsed,
    };
  }

  get left() { return this.slots.filter(word => word && !word.done).length; }
  get remaining() { return Math.max(0, this.lesson.seconds - this.elapsed); }
  get mistakes() { return this.sheet.filter(word => word.star && word.smeared).length; }
  get grade() {
    if (this.phase === 'dirty' || this.phase === 'failed') return 'F';
    return ['A+', 'A', 'B', 'C'][this.previousMistakes + this.mistakes];
  }

  retry() { this.prepare(this.index, this.baseScore, this.previousMistakes); }

  next() {
    if (this.phase === 'between') this.prepare(this.index + 1, this.score, this.previousMistakes + this.mistakes);
  }

  start() {
    if (this.phase === 'ready') this.phase = 'playing';
  }

  tick(dt) {
    if (this.phase !== 'playing') return;
    this.elapsed += dt;
    if (!this.remaining) {
      this.phase = 'dirty';
      this.report('bell');
      return;
    }
    if (this.warning && this.elapsed >= this.warning.at) {
      const slot = this.warning.slot;
      const word = this.word(slot, this.lesson.rewrites[this.written++]);
      this.slots[slot] = word;
      this.warning = null;
      this.report('rewrite', word);
    }
    this.planRewrite();
  }

  planRewrite() {
    if (this.warning || this.written >= this.lesson.rewrites.length) return;
    // Fast play brings the next interruption forward instead of making players wait.
    const due = (this.written + 1) * (6 - this.index);
    if (this.elapsed < due && this.sheet.length < 3 * (this.written + 1)) return;
    let slot = this.slots.indexOf(null);
    if (slot < 0) {
      const oldest = this.slots.filter(word => word.done).sort((a, b) => a.finished - b.finished)[0];
      if (!oldest) return;
      slot = oldest.slot;
    }
    this.warning = { slot, at: this.elapsed + 2.4 - .35 * this.index };
    this.report('warning');
  }

  at({ x, y }) {
    const { columns } = this.lesson;
    const col = Math.floor(x / board.width * columns);
    if (col < 0 || col >= columns) return;
    const slot = Math.floor(y / board.height * 3) * columns + col;
    const word = this.slots[slot];
    if (!word || slot === this.warning?.slot) return;
    if (Math.abs(x - word.x) <= word.width / 2 + 25 && Math.abs(y - word.y) <= 58) return word;
  }

  // Sample the full path in board coordinates, even for coalesced, fast flicks.
  stroke(from, to, pressure) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);
    const steps = Math.ceil(distance / 6);
    for (let i = 1; i <= steps && this.phase === 'playing'; i++) {
      const point = { x: from.x + dx * i / steps, y: from.y + dy * i / steps };
      const word = this.at(point);
      if (!word || word.added && this.elapsed - word.added < writeTime) continue;
      this.rub(word, point.x, pressure, distance / steps);
    }
  }

  rub(word, x, pressure, travel) {
    if (word.done) {
      if (word.smeared || this.elapsed - word.finished > dryTime) return;
      word.over += travel;
      // Let the player finish the forward stroke. Rubbing back through wet ink
      // a second time can spoil even a perfect transfer.
      if (word.over - Math.abs(x - word.finishX) > word.width * .35) {
        word.residue = Math.max(.035, word.residue - travel / word.width * .13);
        if (word.residue < clearAt) {
          word.smeared = true;
          if (word.star) {
            this.score -= word.points;
            this.streak = 0;
          }
          this.report('smear', word);
          this.checkGrade();
        }
      }
      return;
    }
    let removed = 0;
    for (let i = 0; i < strips; i++) {
      const center = word.x + ((i + .5) / strips - .5) * word.width;
      if (Math.abs(center - x) <= board.pad / 2 && word.ink[i] === 1) {
        word.ink[i] = .25 - pressure * .2;
        word.covered++;
      }
      removed += 1 - word.ink[i];
    }
    word.residue = 1 - removed / strips;
    if (word.covered < strips * .75) return;
    word.residue = Math.round((1 - removed / word.covered) * 10000) / 10000;
    word.done = true;
    word.finishX = x;
    word.finished = this.elapsed;
    word.smeared = word.residue < clearAt;
    if (word.star) {
      this.streak = word.smeared ? 0 : this.streak + 1;
      word.points = word.smeared ? 0 : 200 + 25 * (this.streak - 1);
    } else {
      word.points = word.smeared ? 90 : 50;
    }
    this.sheet.push(word);
    this.score += word.points;
    this.report('transfer', word);
    this.checkGrade();
    if (this.phase !== 'playing') return;
    if (!this.left && this.written === this.lesson.rewrites.length) {
      this.score += Math.ceil(this.remaining) * 10;
      this.phase = this.index === periods.length - 1 ? 'won' : 'between';
      this.report('clear');
    } else {
      this.planRewrite();
    }
  }

  checkGrade() {
    if (this.mistakes >= 2) {
      this.phase = 'failed';
      this.report('fail');
    }
  }
}
