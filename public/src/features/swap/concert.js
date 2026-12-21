export const patrons = [
  {
    seat: 'cat', name: 'Countess Cream', cheer: 'bravo', shout: 'Brava!',
    line: 'Save the milk, finish the music, and I shall cheer.',
    likes: act => act.saved && act.finished,
  },
  {
    seat: 'owl', name: 'Professor Hoot', cheer: 'hoot', shout: 'Magnificent!',
    line: 'A perfect last note over a puddle of milk. Sublime.',
    likes: act => act.finished && !act.saved,
  },
  {
    seat: 'bird', name: 'Pip', cheer: 'squawk', shout: 'Hooray!',
    line: 'I want a crash AND a splash!',
    likes: act => act.fell && !act.saved,
  },
  {
    seat: 'dog', name: 'Sir Biscuit', cheer: 'bark', shout: 'Hear, hear!',
    line: 'A bow after a wrong note. That takes courage.',
    likes: act => act.bow && !act.finished,
  },
];

// The last second is always played at the same speed, even in a presto.
export const exhibits = [
  {
    name: 'Milk in A Minor', prop: 'mouse', label: 'Exhibit I',
    blurb: 'A wind-up mouse with expensive taste.',
    duration: 4000, lead: 410, margin: 180, notes: [0, 3, 7, 12, 10, 7, 3, 2], root: 0,
  },
  {
    name: 'The Flying Dairy', prop: 'balloon', label: 'Exhibit II',
    blurb: 'A balloon delivery. No landing gear.',
    duration: 4700, lead: 635, margin: 155, notes: [-5, 0, 4, 7, 9, 7, 4, 2], root: -2,
  },
  {
    name: 'Swan Latté', prop: 'swan', label: 'Exhibit III',
    blurb: 'An ivory swan with unreliable brakes.',
    duration: 3350, lead: 285, margin: 135, notes: [0, 3, 7, 3, 8, 7, 5, 2], root: 2,
  },
  {
    name: 'The Midnight Milking', prop: 'pendulum', label: 'Exhibit IV',
    blurb: 'A close encounter with a swinging sun.',
    duration: 3650, lead: 515, margin: 110, notes: [7, 0, 7, 3, 0, 7, 12, 11], root: -4,
  },
];

export function dailyExhibit(date = new Date()) {
  const day = Math.floor(date.getTime() / 86400000);
  let seed = day;
  const roll = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * n);
  };
  const base = exhibits[day % exhibits.length];
  const score = exhibits[roll(exhibits.length)];
  return {
    ...base, name: base.name + ' · ' + ['Largo', 'Allegro', 'Vivace', 'Presto'][roll(4)],
    label: 'Daily Exhibit', date: date.toISOString().slice(0, 10),
    notes: score.notes, root: roll(9) - 5, duration: 3200 + roll(18) * 100,
    lead: 270 + roll(21) * 20, margin: 120 + roll(4) * 10,
  };
}

export function bounds({ duration, lead, margin }) {
  return { open: duration - lead - margin, close: duration - lead + margin };
}

// Give the final second more space on the score than the lead-in.
export function marker(exhibit, time) {
  const start = exhibit.duration - 1000;
  return time < start ? .6 * time / start : .6 + .4 * Math.min(1, (time - start) / 1000);
}

export function judge(exhibit, time) {
  const missed = time >= exhibit.duration;
  const { open, close } = bounds(exhibit);
  const early = time < open;
  const late = time > close;
  const error = Math.max(open - time, time - close, 0);
  const saved = !late && error <= 175;
  const finished = !early && !missed && error <= 150;
  const fell = !missed && (!late || finished);
  const bow = finished || (early && !saved);
  const act = { saved, finished, fell, bow, missed };
  const cheers = patrons.filter(p => p.likes(act));
  const won = saved && finished && cheers.length === 1;
  const title = won ? 'A single bravo!' : missed ? 'No swap!' : early ? 'Too early!' : 'Too late!';
  let caption;
  if (missed) caption = 'Nobody moved. The milk did.';
  else if (won) caption = 'One very satisfied customer.';
  else if (saved) caption = 'The milk was pitch-perfect. He was not.';
  else if (finished) caption = 'A flawless finish in a pool of milk.';
  else if (early) caption = 'He bowed. The milk took the floor.';
  else caption = 'The last note drowned in dairy.';
  const damage = Number(!saved) + Number(!finished) + Number(fell);
  return { ...act, won, cheers, title, caption, error, damage: won ? 0 : damage * 10000 + Math.round(error) };
}

export const finaleLength = 2400;

export class Concert {
  constructor(exhibit = exhibits[0]) {
    this.exhibit = exhibit;
    this.phase = 'ready';
    this.time = 0;
    this.finale = 0;
    this.act = null;
    this.paused = false;
  }

  start() {
    Object.assign(this, new Concert(this.exhibit));
    this.phase = 'playing';
  }

  swap() {
    if (this.phase !== 'playing' || this.paused) return;
    this.act = judge(this.exhibit, this.time);
    this.phase = 'swap';
  }

  advance(ms) {
    if (this.paused) return;
    if (this.phase === 'playing') {
      this.time = Math.min(this.exhibit.duration, this.time + ms);
      if (this.time >= this.exhibit.duration) this.swap();
    } else if (this.phase === 'swap') {
      this.finale = Math.min(finaleLength, this.finale + ms);
      if (this.finale === finaleLength) this.phase = 'result';
    }
  }
}
