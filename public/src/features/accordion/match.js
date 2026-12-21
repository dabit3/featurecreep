export const LIMIT = 3.66;
export const BAR = 2.44;
export const MIN_WIDTH = 1.6;
export const ROUNDS = 5;
export const GOALS = 3;
export const SIGNAL = 1.65;
export const RESULT = 1.55;
export const RUN = 1.02;
export const FLIGHT = .54;
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const cm = n => Math.round(n * 100) / 100;
const notes = ['C3', 'D3', 'E3', 'G3', 'A3', 'C4', 'D4', 'E4', 'G4', 'A4', 'C5'];
const midi = [48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72];

export function heldTravel(elapsed, dt) {
  // Round the total travel, not each frame's fraction of a centimetre.
  const distance = t => cm(Math.max(0, t - .19) * 2.34);
  return distance(elapsed + dt) - distance(elapsed);
}

export function tone(width) {
  const open = clamp((width - MIN_WIDTH) / (2 * LIMIT - MIN_WIDTH));
  const step = Math.round((1 - open) * (notes.length - 1));
  return { open, note: notes[step], frequency: 440 * 2 ** ((midi[step] - 69) / 12) };
}

export function opening(left, right) {
  const width = cm(right - left);
  return { left, right, width, center: (left + right) / 2, ...tone(width) };
}

export function judgeShot(goal, { x, y }, keeper) {
  // Include the ball's radius and the frame, not just the centre of the shot.
  const edge = Math.min(goal.right - x, x - goal.left, BAR - y);
  if (edge < -.16) return 'wide';
  if (edge < .16) return 'frame';
  const reach = 1.48 - .21 * (y / BAR) ** 2 + keeper.lean * Math.sign(x - keeper.x) * .14;
  return Math.abs(x - keeper.x) <= reach ? 'blocked' : 'goal';
}

export class Shootout {
  constructor(random = Math.random) {
    this.random = random;
    this.goal = opening(-2.5, 2.5);
    this.away = opening(-LIMIT, LIMIT);
    this.round = 1;
    this.saves = 0;
    this.scores = [];
    this.time = 0;
    this.end = 'home';
    this.phase = 'set';
    this.elapsed = 0;
    this.firstSide = random() < .5 ? -1 : 1;
    this.holdRound = 2 + Math.floor(random() * 4);
  }

  get goals() { return this.scores.filter(Boolean).length; }
  get defending() { return this.end === 'home'; }
  get posts() { return this.defending ? this.goal : this.away; }
  get finished() { return this.phase === 'full'; }
  get won() { return this.saves === ROUNDS && this.goals >= GOALS; }

  enter(phase) {
    this.phase = phase;
    this.elapsed = 0;
  }

  slide(which, value) {
    if (this.phase !== 'set') return;
    const { left, right } = this.goal;
    this.goal = which === 'left'
      ? opening(cm(clamp(value, -LIMIT, right - MIN_WIDTH)), right)
      : opening(left, cm(clamp(value, left + MIN_WIDTH, LIMIT)));
  }

  lock() {
    if (this.phase !== 'set') return;
    this.previous = this.away;
    this.away = { ...this.goal };
    this.enter('signal');
  }

  get echo() {
    const t = smooth((this.elapsed - .33) / .84);
    if (t === 1) return this.away;
    return opening(lerp(this.previous.left, this.away.left, t),
      lerp(this.previous.right, this.away.right, t));
  }

  readKick() {
    const { width, center, open } = this.goal;
    const side = this.round === this.holdRound ? 0 :
      this.round === 1 ? this.firstSide : this.random() < .5 ? -1 : 1;
    const offset = side * (width / 2 - .24) * (.8 + .19 * this.random());
    this.target = {
      x: center + offset,
      y: .38 + 1.66 * this.random(),
      curve: -side * (.23 + .38 * this.random()),
    };
    this.lane = Math.abs(offset) < .85 ? 0 : side;
    this.choice = null;
    this.runTime = 1.83 - .115 * (this.round - 1) - .49 * open;
    this.keeper = { x: center, lean: 0 };
    this.enter('read');
  }

  get remaining() {
    if (this.phase === 'read' || this.phase === 'run') return this.runTime - this.elapsed + FLIGHT;
    if (this.phase === 'flight') return FLIGHT - this.elapsed;
    return 0;
  }

  dive(side) {
    if (!this.defending || !['read', 'flight'].includes(this.phase) || this.choice !== null) return;
    this.choice = side;
    this.committed = this.remaining;
  }

  get defence() {
    if (this.choice === null) return this.lane === 0 ? 'save' : 'conceded';
    if (this.choice !== this.lane) return 'conceded';
    const reach = .85 + Math.max(0, this.committed - .065) * 6.1;
    return Math.abs(this.target.x - this.goal.center) <= reach ? 'save' : 'late';
  }

  get aim() {
    const { width, center } = this.away;
    const clock = this.elapsed * .87;
    const direction = this.round % 2 ? 1 : -1;
    // The sight sweeps at an almost constant speed, rounding just outside the posts.
    const sweep = direction * Math.asin(.999 * Math.sin(clock * (1.89 + this.round * .09))) * 2 / Math.PI;
    const x = center + (width / 2 + .31) * sweep;
    const y = .58 + .78 * sweep ** 2 + 1.12 * (.5 - .5 * Math.cos(2.56 * clock + this.round));
    const stride = clock * 1.48 + this.round * 1.23;
    const keeper = {
      x: center + Math.min(.65, (width - MIN_WIDTH) * .24) * Math.sin(stride) - center * .09,
      lean: Math.cos(stride),
    };
    const target = { x, y, curve: clamp(-x * .23, -.74, .74) };
    return { target, keeper, verdict: judgeShot(this.away, target, keeper) };
  }

  shoot() {
    if (this.phase !== 'aim') return;
    const { target, keeper, verdict } = this.aim;
    this.target = target;
    this.keeper = keeper;
    this.shot = verdict;
    this.runTime = RUN;
    this.enter('run');
  }

  resolve() {
    this.outcome = this.defending ? this.defence : this.shot;
    if (this.outcome === 'save') this.saves++;
    if (!this.defending) this.scores.push(this.outcome === 'goal');
    this.enter('result');
  }

  switchEnds() {
    if (this.defending) {
      if (this.outcome !== 'save') return this.enter('full');
      this.end = 'away';
      this.enter('aim');
    } else {
      if (this.round === ROUNDS) return this.enter('full');
      this.round++;
      this.end = 'home';
      this.enter('set');
    }
  }

  tick(dt) {
    if (this.finished) return;
    this.elapsed += dt;
    this.time += dt;
    if (this.phase === 'signal' && this.elapsed >= SIGNAL) this.readKick();
    else if ((this.phase === 'run' || this.phase === 'read') && this.elapsed >= this.runTime) this.enter('flight');
    else if (this.phase === 'flight' && this.elapsed >= FLIGHT) this.resolve();
    else if (this.phase === 'result' && this.elapsed >= RESULT) this.switchEnds();
  }
}
