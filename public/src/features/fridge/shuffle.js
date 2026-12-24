export const columns = 7;
export const rows = 6;
export const leapTime = 0.42;
export const warningTime = 2.8;
export const clipStrength = 3;

// A dot is free steel, # is a fixed souvenir, X is the spare.
export const kitchens = [
  {
    name: 'Morning Run', interval: 9,
    words: ['JAM', 'MILK', 'EGGS', 'TEA', 'OATS'],
    layout: [
      '.J.M.I.',
      '..AMLK.',
      'EG.S...',
      '..G.T.A',
      'O.T..E.',
      '.A.S..X',
    ],
  },
  {
    name: 'Dinner Party', interval: 7,
    words: ['PASTA', 'SALT', 'LIME', 'BREAD', 'OIL'],
    layout: [
      'P.STA#.',
      '.AS.LT.',
      'LI.A.E.',
      '#.MBRAD',
      'O.L.E..',
      '.I...X.',
    ],
  },
  {
    name: 'Holiday Bake', interval: 5.5,
    words: ['FLOUR', 'SUGAR', 'COCOA', 'CREAM', 'HONEY'],
    layout: [
      '#FL..UR',
      'SU.GOAR',
      '.C.OC.A',
      '.CR.AO#',
      'H.E.M.Y',
      '.#ONEX.',
    ],
  },
];

export const inBounds = (x, y) => x >= 0 && x < columns && y >= 0 && y < rows;
export const nearList = (x, y) => y === 0 || (x === columns - 1 && y <= 2);

export class Shuffle {
  constructor(index = 0, notify = () => {}) {
    this.index = index;
    this.kitchen = kitchens[index];
    this.notify = notify;
    this.phase = 'ready';
    this.time = 0;
    this.remaining = this.kitchen.interval;
    this.hearts = clipStrength;
    this.checked = new Set();
    this.leap = null;
    this.magnets = [];
    this.kitchen.layout.forEach((line, y) => {
      [...line].forEach((letter, x) => {
        if (letter !== '.' && letter !== '#') {
          this.magnets.push({ id: y * columns + x, x, y, letter, word: null, wobble: 0 });
        }
      });
    });
  }

  get finished() { return this.phase === 'won' || this.phase === 'lost'; }
  get bait() { return this.magnets.find(m => m.letter === 'X'); }

  at(x, y) { return this.magnets.find(m => m.x === x && m.y === y); }
  fixed(x, y) { return this.kitchen.layout[y]?.[x] === '#'; }

  get target() {
    if (this.leap) return this.leap.target;
    let loudest = null;
    for (const m of this.magnets) if (m.wobble > (loudest?.wobble ?? 0)) loudest = m;
    return loudest;
  }

  // Build the whole contact chain before committing anything. A checked word
  // is one rigid body: lifting it can shove several columns at once.
  chain(magnet, dx, dy) {
    const moving = new Set([magnet]);
    let blocked = false;
    for (const m of moving) {
      if (m.word) {
        for (const other of this.magnets) if (other.word === m.word) moving.add(other);
      }
      const x = m.x + dx, y = m.y + dy;
      if (!inBounds(x, y) || this.fixed(x, y)) blocked = true;
      const bumped = this.at(x, y);
      if (bumped) moving.add(bumped);
    }
    return { moving, blocked };
  }

  jiggle(m) {
    if (this.finished || !this.magnets.includes(m)) return;
    this.phase = 'playing';
    m.wobble = m === this.bait ? 1.65 : Math.min(1.15, m.wobble + 0.62);
    this.notify('jiggle', m);
  }

  slide(m, dx, dy, strength = 0.6, cat = false) {
    if (this.finished || !this.magnets.includes(m) || Math.abs(dx) + Math.abs(dy) !== 1) return false;
    this.phase = 'playing';
    const { moving, blocked } = this.chain(m, dx, dy);
    const energy = Math.min(1, Math.max(0.13, strength)) * (blocked ? 0.5 : 1);
    for (const part of moving) {
      const distance = Math.abs(m.x - part.x) + Math.abs(m.y - part.y);
      const impulse = energy * (part.word ? 0.65 : 1) / (1 + distance * 0.19);
      const peak = part === this.bait ? 1.65 : 1.15;
      part.wobble = Math.min(peak, part.wobble * 0.84 + impulse * (part === this.bait ? 1.8 : 1));
    }
    if (!blocked) {
      for (const part of moving) { part.x += dx; part.y += dy; }
    }
    this.notify(blocked ? 'bump' : 'slide', { moving, dx, dy, energy, cat });
    if (!blocked && !cat) this.spell();
    return !blocked;
  }

  spell() {
    for (const word of this.kitchen.words) {
      if (this.checked.has(word)) continue;
      for (const start of this.magnets) {
        if (start.word || start.letter !== word[0]) continue;
        const line = [...word].map((_, i) => this.at(start.x + i, start.y));
        if (!line.every((m, i) => m && !m.word && m.letter === word[i])) continue;
        this.checked.add(word);
        for (const m of line) m.word = word;
        this.notify('check', { word, line });
        break;
      }
    }
    if (this.checked.size === this.kitchen.words.length) {
      this.phase = 'won';
      this.leap = null;
      for (const m of this.magnets) m.wobble = 0;
      this.notify('won');
    }
  }

  pack(word) {
    if (this.finished || !this.checked.has(word) || this.leap?.target?.word === word) return false;
    const line = this.magnets.filter(m => m.word === word);
    if (!line.length) return false;
    this.magnets = this.magnets.filter(m => m.word !== word);
    this.notify('pack', { word, line });
    return true;
  }

  strike() {
    const { target } = this.leap;
    const contact = target && { x: target.x, y: target.y };
    let hit = !target || nearList(target.x, target.y);
    let slam = null;
    if (target) {
      // A fast bat drives the chain up to three spaces. Even a low letter
      // can send a *different* magnet over the top rail into the paper.
      const steps = 1 + Math.floor(Math.min(1, target.wobble) * 2);
      const dy = target.y === 0 ? 1 : -1;
      for (let i = 0; i < steps; i++) {
        const { moving, blocked } = this.chain(target, 0, dy);
        if (blocked && dy < 0) {
          slam = [...moving].find(m => m.y === 0 && m.x >= 4);
          if (slam) hit = true;
        }
        if (!this.slide(target, 0, dy, 0.92 - i * 0.2, true)) break;
      }
      if (hit && !slam) slam = target;
    }
    this.leap = null;
    this.remaining = this.kitchen.interval;
    if (hit) this.hearts--;
    this.notify('strike', { target, contact, hit, slam });
    if (!this.hearts) {
      this.phase = 'lost';
      for (const m of this.magnets) m.wobble = 0;
      this.notify('lost');
    } else if (target) this.spell();
  }

  advance(seconds) {
    while (this.phase === 'playing' && seconds > 0) {
      // Sample the winner at takeoff, even if a frame spans both the
      // countdown and impact. Once airborne the cat commits to that letter.
      const until = this.leap ? this.remaining : this.remaining - leapTime;
      const dt = Math.min(seconds, until);
      this.time += dt;
      this.remaining -= dt;
      seconds -= dt;
      const friction = Math.exp(-0.56 * dt);
      for (const m of this.magnets) m.wobble = Math.max(0, (m.wobble + 0.2) * friction - 0.2);
      if (dt < until) return;
      if (this.leap) this.strike();
      else {
        this.leap = { target: this.target };
        this.notify('leap', this.leap.target);
      }
    }
  }
}
