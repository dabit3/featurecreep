export const HZ = 120;
export const LEAKS = ['Bow', 'Port', 'Starboard', 'Midship', 'Stern'];
export const CAPACITY = 100 * HZ;
export const SCOOP = 6;
export const FULL_SPEED = SCOOP * 2;

// Each row is one lap. Each quarter names the leak under pressure, or 0 for calm.
export const REGATTAS = [
  {
    name: 'Sunday Soak', number: 'I', water: 62, seconds: 8,
    description: 'Long wakes and gentle turns.',
    base: [4, 3, 2, 2, 3], peak: [12, 11, 12, 13, 14],
    wakes: [[1, 1, 1, 0], [2, 2, 0, 0], [3, 3, 0, 2], [4, 0, 0, 2], [5, 0, 0, 3]],
  },
  {
    name: 'Bubble Squall', number: 'II', water: 58, seconds: 7.5,
    description: 'Reverse current. Watch for repeat surges.',
    base: [4, 3, 2, 3, 3], peak: [12, 14, 13, 15, 16],
    wakes: [[1, 1, 0, 1], [2, 2, 0, 1], [3, 0, 0, 2], [4, 0, 3, 0], [5, 0, 5, 2]],
  },
  {
    name: 'Drainpipe Derby', number: 'III', water: 80, seconds: 7,
    description: 'Quick turns and a punishing final wake.',
    base: [3, 4, 4, 2, 3], peak: [11, 13, 12, 15, 14],
    wakes: [[1, 1, 0, 0], [2, 0, 1, 0], [3, 0, 2, 0], [4, 0, 3, 0], [5, 3, 0, 0]],
  },
];

export function createRace(course = REGATTAS[0]) {
  return {
    course, mode: 'ready', tick: 0, lapTicks: HZ * course.seconds,
    // Integer units of 1/HZ of a bilge point: add the exact per-second rate per tick.
    water: course.water * HZ, thumb: 0, progress: 0, scooping: false, queued: false,
    removed: 0, scoops: 0, lastScoop: -HZ, lastVolume: 0,
    get level() { return Math.floor(this.water / HZ); },
    get lap() {
      const crossed = this.mode === 'sunk' ? this.tick - 1 : this.tick;
      return Math.min(5, 1 + Math.floor(crossed / this.lapTicks));
    },
    get fraction() { return this.tick / this.lapTicks - (this.lap - 1); },
    get surge() { return course.wakes[this.lap - 1][Math.min(3, Math.floor(this.fraction * 4))]; },
    get speed() { return this.thumb ? FULL_SPEED / 2 : FULL_SPEED; },
    get finished() { return this.mode === 'won' || this.mode === 'sunk'; },
    get inflow() {
      let total = 0;
      for (let n = 1; n <= this.lap; n++) {
        if (n !== this.thumb) total += pressure(this, n);
      }
      return total;
    },
  };
}

export function pressure(race, n) {
  if (n > race.lap) return 0;
  return (race.surge === n ? race.course.peak : race.course.base)[n - 1];
}

export function advice(race) {
  let best = 0;
  let saved = FULL_SPEED / 2;
  for (let n = 1; n <= race.lap; n++) {
    const rate = pressure(race, n);
    if (rate > saved) {
      saved = rate;
      best = n;
    }
  }
  if (!best) return race.thumb ? 'Lift your thumb. None of the leaks costs more than the 6%/s you’d get back.' :
    'Keep bailing at full speed. No leak is costing you more than 6%/s.';
  const action = best === race.thumb ? 'Keep your thumb on' : 'Plug';
  return action + ' #' + best + '. Stop ' + saved + '%/s for just 6%/s less bailing.';
}

export function forecast(race) {
  const quarters = race.course.wakes.flat();
  const elapsed = race.tick * 4 / race.lapTicks;
  const next = quarters.findIndex((n, i) => i > elapsed && n !== race.surge);
  const seconds = ((next === -1 ? quarters.length : next) - elapsed) * race.course.seconds / 4;
  const event = next === -1 ? 'Finish line' : quarters[next] ? 'Surge at #' + quarters[next] : 'Calm water';
  return event + ' in ' + seconds.toFixed(1) + 's.';
}

export function plug(race, n) {
  if (race.finished || !Number.isInteger(n) || n < 0 || n > race.lap || (!n && !race.thumb)) return;
  race.thumb = race.thumb === n ? 0 : n;
  race.mode = 'racing';
}

export function bail(race) {
  if (race.finished) return;
  race.mode = 'racing';
  race.queued = race.scooping;
  race.scooping = true;
}

export function step(race, held) {
  if (race.mode !== 'racing') return;
  race.water += race.inflow;
  race.tick++;
  if (race.water >= CAPACITY) {
    race.water = CAPACITY;
    race.mode = 'sunk';
    return;
  }
  if (race.scooping || held) {
    race.scooping = true;
    // A change of grip changes the slope, never resets or grants a stroke.
    race.progress += race.thumb ? 1 : 2;
    if (race.progress >= HZ) {
      race.lastVolume = Math.min(race.water, SCOOP * HZ);
      race.water -= race.lastVolume;
      race.removed += race.lastVolume;
      race.lastScoop = race.tick;
      race.scoops++;
      race.scooping = held || race.queued;
      race.queued = false;
      race.progress = race.scooping ? race.progress - HZ : 0;
    }
  }
  if (race.tick === race.lapTicks * 5) race.mode = 'won';
}
