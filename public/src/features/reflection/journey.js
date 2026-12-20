// Distances are in half-ridges, independent of camera scale and orientation.
export const STEP = 1 / 120;
export const TIDE = 18;
export const EARTH = .143;
export const FULL = .218;
export const SPARKS = [-.86, .06, .87];
export const duration = { jump: 1.42, fall: 1.9, cheek: 1.85, catch: 2.8, blink: 1.1 };
export const SPLASH = .85;
export const LAND = 1.24;
const radii = [.072, .106, .14, FULL];

export const clamp = n => Math.min(1, Math.max(0, n));
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(n) {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
}

export class Journey {
  phase = 'pool';
  age = 0;
  elapsed = 0;
  tide = false;
  ending = '';
  x = -.45;
  velocity = 0;
  tilt = 0;
  radius = radii[0];
  picked = [];
  settle = 0;
  impact = -1;
  eyes = 0;
  closing = false;

  get diving() {
    return ['jump', 'fall', 'cheek'].includes(this.phase);
  }

  get charged() {
    return this.picked.length === SPARKS.length;
  }

  get focus() {
    return this.charged ? smooth((this.elapsed - this.picked.at(-1).time) / .86) : 0;
  }

  get target() {
    return this.tide ? .37 * Math.sin(this.elapsed * .92) : .24;
  }

  get planet() {
    const t = this.focus;
    return { x: mix(.45, this.target, t), y: mix(-.457, -FULL, t) };
  }

  get center() {
    const c = Math.cos(this.tilt);
    const s = Math.sin(this.tilt);
    return { x: this.x * c + this.radius * s, y: this.x * s - this.radius * c };
  }

  get fits() {
    const p = this.center;
    const earth = this.planet;
    return this.focus === 1 && Math.hypot(p.x - earth.x, p.y - earth.y) + EARTH <= this.radius;
  }

  spark(i) {
    return SPARKS[i] + (this.tide ? .1 * Math.sin(this.elapsed * 1.6 + i * 3) : 0);
  }

  enter(phase) {
    this.phase = phase;
    this.age = 0;
  }

  jump(tide = false) {
    if (this.phase !== 'pool' && this.phase !== 'result') return;
    Object.assign(this, new Journey());
    this.tide = tide;
    this.enter('jump');
  }

  skip() {
    if (this.diving) this.enter('roll');
  }

  blink() {
    if (this.phase !== 'roll') return;
    if (!this.closing) this.closing = true;
    else if (this.eyes === 1) {
      this.ending = 'blink';
      this.enter('blink');
    }
  }

  tick(direction, reduced = false) {
    this.age += STEP;
    if (this.phase === 'roll') {
      if (this.closing) this.eyes = clamp(this.eyes + STEP / (reduced ? .1 : .75));
      else this.roll(direction);
    } else if (this.phase === 'blink') {
      this.eyes = clamp(1 - this.age / (reduced ? .1 : .82));
      if (!this.eyes && this.age >= (reduced ? .14 : duration.blink)) this.enter('result');
    } else if (this.diving || this.phase === 'catch') {
      if (this.age >= (reduced ? .22 : duration[this.phase])) {
        this.enter({ jump: 'fall', fall: 'cheek', cheek: 'roll', catch: 'result' }[this.phase]);
      }
    }
  }

  roll(direction) {
    if (!direction && !this.elapsed) return;
    this.elapsed += STEP;
    const wind = this.tide ? .15 * Math.sin(this.elapsed * 2.35) : 0;
    this.tilt += ((direction + wind) * .164 - this.tilt) * STEP * 10;
    this.velocity += (24 * Math.sin(this.tilt) - (direction ? 2.65 : 7) * this.velocity) * STEP;

    // Surface tension helps the two discs settle only after the player brakes nearby.
    if (!direction && this.focus === 1 && Math.abs(this.x - this.target) < .145) {
      this.velocity += ((this.target - this.x) * 67 - 4 * this.velocity) * STEP;
    }
    this.x += this.velocity * STEP;
    if (Math.abs(this.x) > 1) {
      if (Math.abs(this.velocity) > .46) this.impact = this.elapsed;
      this.x = Math.sign(this.x);
      this.velocity *= -.45;
    }
    for (let i = 0; i < SPARKS.length; i++) {
      if (this.picked.some(p => p.i === i)) continue;
      const x = this.spark(i);
      if (Math.abs(this.x - x) < this.radius + .035) {
        this.picked.push({ i, x, time: this.elapsed });
        this.impact = this.elapsed;
      }
    }
    this.radius = mix(this.radius, radii[this.picked.length], STEP * 6);
    const steady = this.fits && Math.abs(this.velocity) < .55;
    this.settle = clamp(this.settle + STEP * (steady ? 1.35 : -2.7));
    if (this.settle === 1) {
      this.ending = 'tear';
      this.enter('catch');
    } else if (this.tide && this.elapsed >= TIDE) {
      this.ending = 'dawn';
      this.enter('result');
    }
  }
}
