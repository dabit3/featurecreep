// White-key indices: A0 to C8. A further seven sympathetic keys can rise, but not be played.
export const lastKey = 51;
export const octave = 7;
export const moves = { tail: -4, step: 1, leap: 2 };
export const letter = key => 'ABCDEFG'[key % octave];
export const midi = key => 21 + 12 * Math.floor(key / octave) + [0, 2, 3, 5, 7, 8, 10][key % octave];

const lullaby = ['ACDFGBE', 'DEGACFE', 'FBABDFG', 'CBCFDFG', 'ACEAGAB', 'DEFBABC'];
const encore = ['ABDEGCA', 'CDEGBEC', 'EFADCDF', 'ABECEAG', 'ADCEGAB', 'DFBGBEC'];

export class Crossing {
  constructor(memory = false) {
    this.memory = memory;
    this.music = memory ? encore : lullaby;
    this.phrase = 0;
    this.wakes = 0;
    this.checkpoint = { foot: -1, raised: [] };
    this.retry();
  }

  retry() {
    this.foot = this.checkpoint.foot;
    this.raised = new Set(this.checkpoint.raised);
    this.beat = 0;
    this.state = 'playing';
  }

  get line() { return this.music[this.phrase]; }
  get next() { return this.line[this.beat]; }

  keyFor(move) {
    const key = this.foot + moves[move];
    return key >= 0 && key <= lastKey ? key : null;
  }

  get solution() {
    return Object.keys(moves).find(move => {
      const key = this.keyFor(move);
      return key !== null && letter(key) === this.next;
    });
  }

  // A raised key is solid: bumping it doesn't sound a note or disturb the dog.
  strike(move) {
    const key = this.keyFor(move);
    if (this.state !== 'playing' || key === null || this.raised.has(key)) return false;
    if (move === 'tail') {
      this.raised.clear();
    } else {
      this.foot = key;
      for (const up of this.raised) if (up < key) this.raised.delete(up);
      this.raised.add(key + octave);
    }
    if (letter(key) !== this.next) {
      this.state = 'awake';
      this.wakes++;
    } else if (++this.beat === this.line.length) {
      if (this.phrase === this.music.length - 1) {
        this.state = 'won';
      } else {
        this.phrase++;
        this.beat = 0;
        this.checkpoint = { foot: this.foot, raised: [...this.raised] };
      }
    }
    return true;
  }
}

export function shortcut(event) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing || event.repeat) return;
  const key = event.key.toLowerCase();
  switch (key) {
    case 'a': case 'arrowleft': return 'tail';
    case 's': case 'arrowright': return 'step';
    case 'd': case 'arrowup': return 'leap';
    case 'h': return 'hint';
    case 'p': case 'escape': return 'pause';
    case 'm': return 'sound';
    case 'r': return 'reset';
    case '?': return 'help';
    case ' ': case 'enter': return 'accept';
  }
}
