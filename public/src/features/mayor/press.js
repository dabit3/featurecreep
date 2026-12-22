export const editions = [
  {
    title: 'Morning Forecast',
    copy: 'A stiff breeze from the west has lifted a goat clean off its feet. It is bound for the mayor.',
    decree: 'THE GOAT IS MAYOR',
    width: 8.6, interval: 4200, victory: 'Elected by a landslide!',
  },
  {
    title: 'Afternoon Extra',
    copy: 'Downpours will flood the square. The goat on the courthouse roof is dry. Our mayor travels by canoe now.',
    decree: 'THE GOAT IS MAYOR NOW',
    width: 9.9, interval: 4800, victory: 'Sworn in, rain or shine!',
  },
  {
    title: 'Evening Edition',
    copy: 'Keep gutters free of ice. Bring in the hay and brace for frost. Leave the warmest quilt for the goat.',
    decree: 'FREE HAY FOR THE GOAT',
    width: 11.4, interval: 3400, victory: 'Three editions! Long live the goat!',
  },
];

// Widths in em keep a setting (and the type already read) intact on rotation.
export const narrow = 7.8;
export const wide = 13.2;

// Match Newsreader's average advance so a substitute face fits the same ruler.
export function fallbackTypeScale(measure) {
  const sample = editions.map(edition => edition.copy).join(' ');
  return sample.length * 0.434 / measure(sample);
}

export class Broadsheet {
  constructor(edition, measure) {
    this.edition = edition;
    this.goal = edition.decree.split(' ');
    this.words = edition.copy.split(' ');
    this.sizes = this.words.map(measure);
    this.space = measure(' ');
    this.locked = [];
    this.phase = 'ready';
    this.setWidth(edition.width);
  }

  setWidth(width) {
    if (this.finished) return;
    this.width = Math.min(wide, Math.max(narrow, width));
    this.loose = [];
    let start = this.locked.at(-1)?.end ?? 0;
    while (start < this.words.length) {
      let end = start + 1;
      let used = this.sizes[start];
      while (end < this.words.length && used + this.space + this.sizes[end] <= this.width) {
        used += this.space + this.sizes[end++];
      }
      const last = this.words[end - 1];
      this.loose.push({
        lead: this.words.slice(start, end - 1).join(' '), last,
        call: last.replace(/[.,!?:;]+$/, '').toUpperCase(), end, width: this.width,
      });
      start = end;
    }
  }

  get finished() {
    return this.phase === 'wrong' || this.phase === 'won';
  }

  get target() {
    return this.goal[this.locked.length];
  }

  read() {
    if (this.finished) return;
    const line = this.loose.shift();
    const correct = line.call === this.target;
    this.locked.push(line);
    const done = this.locked.length === this.goal.length;
    if (!correct || done !== (this.loose.length === 0)) this.phase = 'wrong';
    else this.phase = done ? 'won' : 'reading';
    return line.call;
  }

  undo() {
    const previous = this.locked.pop();
    if (!previous) return;
    this.phase = 'ready';
    this.setWidth(previous.width);
  }
}
