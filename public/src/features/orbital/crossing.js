export const PANELS = 4;
export const WELDS = 11;
export const TERMINUS = PANELS + WELDS;
export const TRAIN_LENGTH = 1.49;
export const START = 2.55;
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const mix = (a, b, x) => a + (b - a) * x;
export const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));

// The two eccentric orbits drive both the projected moons and the rail bed.
// Distances along the line are measured in panels, not screen pixels.
export function orbit(time) {
  const a = time * .32 + .8;
  const b = time * .23 - .6;
  const frost = { x: Math.cos(a), y: Math.sin(a) };
  const ember = { x: Math.cos(b), y: Math.sin(b) };
  return { frost, ember, stretch: 1 + .065 * (ember.x - frost.x) };
}

export function elevation(moons, x) {
  const { frost, ember } = moons;
  const t = x / TERMINUS;
  const tide = (ember.y - frost.y) * .68;
  const sag = Math.sin(Math.PI * t) * (1.2 + tide);
  const wave = .46 * Math.sin(1.25 * x + frost.x - ember.y);
  return mix(frost.y, ember.y, t) + sag + wave;
}

export class Crossing {
  constructor(express = false) {
    this.express = express;
    this.time = this.age = this.welds = this.perfect = this.streak = this.points = 0;
    this.position = START;
    this.phase = 'lift';
    this.lastWeld = -10;
    this.moons = orbit(0);
  }

  get end() { return PANELS + this.welds; }
  get progress() { return (this.position - START) / (TERMINUS - START); }
  get speed() {
    if (this.phase === 'docked') return 0;
    const boost = this.express ? .1 : 0;
    const throttle = .31 + .19 * this.progress + boost + .036 * Math.sin(this.time * .92);
    const brake = this.phase === 'brake' ? Math.sqrt(Math.max(.08, TERMINUS - this.position)) : 1;
    return throttle * brake / this.moons.stretch;
  }

  get liftDuration() { return (this.express ? .78 : 1.08) - .19 * this.progress; }
  get fit() {
    const grade = (elevation(this.moons, this.end + 1) - elevation(this.moons, this.end)) / this.moons.stretch;
    const target = clamp(grade * .66, -.42, .42);
    const tolerance = (this.express ? .33 : .47) - .13 * this.progress;
    const direction = this.welds % 2 ? -1 : 1;
    const frequency = (this.express ? 1.99 : 1.48) + this.progress * .74;
    const needle = direction * Math.cos(this.phase === 'aim' ? this.age * frequency : 0);
    const error = needle - target;
    return { needle, target, tolerance, error, aligned: Math.abs(error) <= tolerance };
  }

  change(phase) {
    this.phase = phase;
    this.age = 0;
  }

  weld() {
    if (this.phase !== 'aim') return;
    const { error, aligned, tolerance } = this.fit;
    this.lastWeld = this.time;
    this.offset = error;
    if (!aligned) {
      this.reason = 'Misaligned rail';
      this.change('broken');
      return;
    }
    this.clean = Math.abs(error) < tolerance * .32;
    this.streak = this.clean ? this.streak + 1 : 0;
    if (this.clean) this.perfect++;
    this.points += 100 + 50 * this.streak;
    this.welds++;
    this.change(this.end === TERMINUS ? 'brake' : 'return');
  }

  step(dt) {
    this.age += dt;
    this.time += dt;
    this.moons = orbit(this.time);
    if (this.phase === 'flight' || this.phase === 'docked') return;
    this.position = Math.min(this.end, this.position + dt * this.speed);
    if (this.position === this.end) {
      if (this.end === TERMINUS) this.change('docked');
      else {
        this.reason ||= 'Missing rail';
        this.change('flight');
      }
    } else if (this.phase === 'return') {
      // The crew can fly back early, but never lifts steel under the caboose.
      if (this.age >= .5 && this.position - TRAIN_LENGTH >= this.welds + 1) this.change('lift');
    } else if (this.phase === 'lift' && this.age >= this.liftDuration) {
      this.change('aim');
    }
  }
}
