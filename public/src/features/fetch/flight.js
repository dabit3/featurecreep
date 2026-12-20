export const ROUND = 60;
export const FEINT = 5;
export const PIVOT = .66;
export const REACH = .092;
export const CENTER = .036;
export const MAX_SPEED = 1.38;
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const arch = t => Math.sin(Math.PI * t);
const point = (x, y, size = 1, tilt = 0) => ({ x, y, size, tilt });
const between = (a, b, t) => point(mix(a.x, b.x, t), mix(a.y, b.y, t),
  mix(a.size, b.size, t), mix(a.tilt, b.tilt, t));

// Coordinates are fractions of the flight area. The ship follows Earth's limb.
export const orbit = x => .633 + .21 * (x - .5) ** 2;
const intercept = x => point(x, orbit(x));
const catchAt = (x, far = false) => far ? point(x, .19, .42) : point(x, .216, .54);
const carried = dog => point(dog.x, dog.y, dog.size * .82);

export class Flight {
  elapsed = 0;
  hits = 0;
  perfect = 0;
  returns = 0;
  speed = 1;
  used = false;
  x = .5;
  vx = 0;
  target = null;
  direction = 0;
  result = null;
  events = [];

  constructor(random = Math.random) {
    this.random = random;
    this.catch = catchAt(.34);
    this.aim = .72;
    this.release = point(.51, .307);
    this.bend = .025;
    this.phase('bring', 1.5);
  }

  phase(name, duration) {
    this.stage = name;
    this.age = 0;
    this.duration = duration;
  }

  get left() { return ROUND - this.elapsed; }
  get aligned() { return Math.abs(this.x - this.aim) <= REACH; }
  get progress() { return clamp(this.age / this.duration); }

  steer(dt) {
    const distance = this.target === null ? null : this.target - this.x;
    const requested = distance === null ? this.direction * MAX_SPEED : clamp(20 * distance, -MAX_SPEED, MAX_SPEED);
    const response = requested ? 23 : 43;
    this.vx = mix(this.vx, requested, 1 - Math.exp(-response * dt));
    if (distance !== null && (Math.abs(distance) < .001 || Math.abs(distance) <= Math.abs(this.vx * dt))) {
      this.x = this.target;
      this.vx = 0;
    } else {
      this.x += this.vx * dt;
    }
    if (this.x < .08 || this.x > .92) {
      this.x = clamp(this.x, .08, .92);
      this.vx = 0;
    }
  }

  // The dotted guide samples the very same trajectory as the incoming rock.
  incoming(t) {
    const rock = between(carried(this.release), intercept(this.aim), t);
    rock.x += this.bend * arch(t);
    rock.y -= .058 * arch(t);
    return rock;
  }

  paths() {
    const t = this.progress;
    if (this.stage === 'bring') {
      const dog = between(this.catch, this.release, ease(t));
      dog.y += .044 * arch(t);
      dog.size += .072 * arch(t ** 2);
      dog.tilt = 1.1 * (this.release.x - this.catch.x) * arch(t);
      return { dog, rock: carried(dog) };
    }
    if (this.stage === 'fall' || this.stage === 'miss') {
      const time = this.stage === 'fall' ? t : 1;
      const dog = between(this.release, this.watch, ease(time));
      dog.y -= .046 * arch(time);
      const rock = this.incoming(time);
      if (this.stage === 'miss') {
        rock.y += .18 * t;
        rock.x += clamp(this.aim - this.release.x - this.bend * Math.PI, -.24, .24) * t * .25;
        rock.size += t * .3;
      }
      return { dog, rock };
    }
    if (this.stage === 'away') {
      const rock = between(intercept(this.aim), carried(this.catch), 1 - (1 - t) ** 1.55);
      rock.y -= .08 * arch(t);
      const dog = between(this.watch, this.catch, ease(t));
      dog.y += .042 * arch(t);
      dog.tilt = 1.3 * (this.catch.x - this.watch.x) * arch(t);
      return { dog, rock };
    }
    return this.chase(t);
  }

  // The real rock coasts into the distance while Buddy chases the decoy.
  chase(t) {
    const away = 1 - (1 - clamp(t * 3)) ** 2;
    const rock = between(this.start.rock, carried(this.catch), away);
    rock.y -= .07 * arch(away);
    const ball = between(this.decoy, this.bait, 1 - (1 - clamp(t / .62)) ** 2);
    ball.y -= .18 * arch(clamp(t / .62));
    let dog;
    if (t < PIVOT) {
      const lunge = ease(t / PIVOT);
      dog = between(this.start.dog, this.bait, lunge);
      dog.y -= .04 * arch(lunge);
      dog.tilt += this.side * arch(lunge) * .3;
    } else {
      const turn = ease((t - PIVOT) / (1 - PIVOT));
      dog = between(this.bait, this.catch, turn);
      dog.y -= .076 * arch(turn);
      dog.tilt = this.side * arch(turn) * .32;
    }
    return { dog, rock, ball: t < PIVOT ? ball : null };
  }

  fake() {
    if (this.used || this.result) return false;
    this.used = true;
    this.start = this.paths();
    this.side = this.start.dog.x < .5 ? 1 : -1;
    this.decoy = intercept(this.x);
    this.bait = point(.5 + this.side * .268, .392, .65);
    this.catch = catchAt(.5 - this.side * .25);
    this.phase('fake', FEINT);
    this.events.push({ name: 'fake', ...this.decoy });
    return true;
  }

  bringBack() {
    this.speed = 1 + .079 * this.returns;
    // Change sides or cut back, but always require the pilot to move.
    const left = this.x - .12;
    const right = .88 - this.x;
    const sign = left < .195 || (right >= .195 && this.random() < .5) ? 1 : -1;
    const room = sign > 0 ? right : left;
    this.aim = this.x + sign * mix(.19, Math.min(.65, room), this.random());
    this.release = point(clamp(this.catch.x * .38 + this.aim * .46 + this.random() * .16, .32, .68),
      .292 + .036 * this.random());
    this.bend = (this.random() - .5) * Math.min(.19, this.returns * .024);
    this.phase('bring', 1.02 / this.speed);
    this.events.push({ name: 'catch', ...this.catch });
  }

  advance() {
    if (this.stage === 'bring') {
      this.returns++;
      this.watch = point(mix(this.release.x, this.aim, .32), .235, .65);
      this.phase('fall', (this.returns === 1 ? 2.05 : 1.76) / this.speed);
      this.events.push({ name: 'drop', ...this.release });
    } else if (this.stage === 'fall') {
      if (!this.aligned) {
        this.phase('miss', .26);
        return;
      }
      this.hits++;
      const offset = this.aim - this.x;
      const clean = Math.abs(offset) <= CENTER;
      if (clean) this.perfect++;
      const drift = (this.aim - this.release.x) * .42 + offset * 3.2 + this.vx * .1;
      this.catch = catchAt(clamp(this.aim + drift, .18, .82), clean);
      this.phase('away', (.94 + (clean ? .32 : 0)) / this.speed);
      this.events.push({ name: clean ? 'perfect' : 'hit', ...intercept(this.aim) });
    } else if (this.stage === 'miss') {
      this.result = 'lost';
      this.events.push({ name: 'impact', ...this.paths().rock });
    } else {
      this.bringBack();
    }
  }

  step(seconds) {
    // Stop precisely at contact or at 60 s, even on a slow frame.
    while (seconds > 0 && !this.result) {
      const dt = Math.min(seconds, 1 / 120, this.duration - this.age, this.left);
      this.steer(dt);
      this.elapsed += dt;
      this.age += dt;
      seconds -= dt;
      if (this.left < 1e-9) {
        this.elapsed = ROUND;
        this.result = 'won';
        this.events.push({ name: 'saved', ...intercept(this.x) });
      } else if (this.duration - this.age < 1e-9) {
        this.advance();
      }
    }
  }
}
