import { LONG, SHORT, clamp, distance, lerp, mix, smooth, timetable } from './route.js';

export const LIMIT = 60;
export const STEP = 1 / 120;
export const LATCH = 0.42;
export const UNLOAD = 1.65;
export const TURN = 0.72;
const REVERSE = 1.55;
const PULL = 300;
const MOTOR = 0.24;

function roll(speed, pressure, braking, cruise, friction) {
  pressure = clamp(pressure + (braking ? 4 : -6) * STEP, 0, 1);
  const acceleration = MOTOR * (1 - pressure) - friction * pressure;
  speed = clamp(speed + STEP * acceleration, 0, cruise);
  return { speed, pressure };
}

// The green ink is a stopping-distance prediction using the same paper
// compression and friction as the train. Icing moves the cue up the line.
function runout(speed, pressure, cruise, friction) {
  let d = 0;
  do {
    ({ speed, pressure } = roll(speed, pressure, true, cruise, friction));
    d += speed * STEP;
  } while (speed > 0);
  return d;
}

export class Service {
  constructor(night, cue = () => {}) {
    this.itinerary = timetable(night);
    this.cue = cue;
    this.elapsed = this.bank = this.home = 0;
    this.started = false;
    this.punches = [];
    this.beginStop(0);
  }

  beginStop(index) {
    this.index = index;
    this.stop = this.itinerary[index];
    this.pin = this.stop.pin;
    this.iced = false;
    this.spill = null;
    this.ridge = null;
    this.progress = this.speed = this.pressure = this.near = this.misses = this.creases = 0;
    this.setBraking();
    this.enter('fold');
  }

  setBraking() {
    const { cruise, tolerance } = this.stop;
    this.friction = this.iced ? 0.09 : 0.21;
    this.tolerance = tolerance - (this.iced ? 0.014 : 0);
    const center = 1 - runout(cruise, 0, cruise, this.friction);
    this.zone = { from: center - this.tolerance, to: center + this.tolerance };
  }

  get finished() { return this.phase === 'won' || this.phase === 'late'; }
  get aligned() { return distance(this.pin, this.stop.join) <= this.stop.radius; }
  get ready() {
    if (this.phase !== 'ride') return false;
    const d = this.progress + runout(this.speed, this.pressure, this.stop.cruise, this.friction);
    return Math.abs(d - 1) <= this.tolerance;
  }

  enter(phase) {
    this.phase = phase;
    this.age = 0;
    this.cancel();
    this.cue(phase);
  }

  cancel() {
    this.assist = this.braking = false;
    this.dx = this.dy = 0;
    this.stroke = null;
  }

  press(fast = false) {
    if (this.phase === 'fold') {
      this.assist = true;
      this.fast = fast;
    } else if (this.phase === 'ride' && !this.braking) {
      this.braking = true;
      this.creases++;
      this.ridge = this.progress;
      this.cue('crease');
    }
  }

  steer(dx, dy, fast) {
    if (this.phase !== 'fold') return;
    this.dx = dx;
    this.dy = dy;
    this.fast = fast;
    if (!dx && !dy && !this.assist) this.release();
  }

  pull(point) {
    if (this.phase !== 'fold') return;
    const { tab, join } = this.stop;
    // Limit the angle so a corner doesn't cover the entire departure track.
    const x = clamp(point.x, join.x - 96, LONG - 80);
    const reach = (LONG - x) * 0.52;
    const y = clamp(point.y, Math.max(55, tab.y - reach), Math.min(SHORT - 55, tab.y + reach));
    if (!this.stroke) this.stroke = { pin: this.pin, time: this.elapsed };
    if (distance(this.pin, { x, y }) > 0.01) this.started = true;
    this.pin = { x, y };
    const age = this.elapsed - this.stroke.time;
    const travel = distance(this.stroke.pin, this.pin);
    if (!this.iced && travel > 224 && travel > age * 760) {
      this.iced = true;
      this.spill = this.elapsed;
      this.setBraking();
      this.cue('ice');
    }
  }

  release() {
    if (this.phase === 'fold' && this.aligned) this.latch();
    this.cancel();
  }

  latch() {
    this.releasedAt = this.pin;
    this.enter('latch');
  }

  fold() {
    const { join } = this.stop;
    const step = (this.fast ? 1380 : PULL) * STEP;
    if (this.assist) {
      this.pull(lerp(this.pin, join, Math.min(1, step / (distance(this.pin, join) || 1))));
    } else if (this.dx || this.dy) {
      const speed = step / Math.hypot(this.dx, this.dy);
      this.pull({ x: this.pin.x + this.dx * speed, y: this.pin.y + this.dy * speed });
    }
    this.near = this.aligned ? this.near + STEP : 0;
    if (this.near >= 0.16) this.latch();
  }

  ride() {
    const { cruise, station, passengers, via } = this.stop;
    const wasReady = this.ready;
    const wheel = roll(this.speed, this.pressure, this.braking, cruise, this.friction);
    this.speed = wheel.speed;
    this.pressure = wheel.pressure;
    this.progress += this.speed * STEP;
    if (!this.braking && !wasReady && this.ready) this.cue('green');
    if (this.speed === 0 && Math.abs(this.progress - 1) <= this.tolerance) {
      this.punches.push({ station, via, passengers, iced: this.iced, creases: this.creases,
        misses: this.misses, time: this.elapsed });
      this.home += passengers;
      this.enter('unload');
    } else if (this.progress > 1 + this.tolerance) {
      this.misses++;
      this.stoppedAt = this.progress;
      this.speed = this.pressure = 0;
      this.enter('reverse');
    }
  }

  tick() {
    if (this.started && this.home < 6) {
      this.elapsed += STEP;
      if (this.elapsed >= LIMIT - 1e-9) {
        this.elapsed = LIMIT;
        this.enter('late');
        return;
      }
    }
    this.age += STEP;
    switch (this.phase) {
      case 'fold': this.fold(); break;
      case 'latch': {
        this.pin = lerp(this.releasedAt, this.stop.join, smooth(Math.min(1, this.age / 0.2)));
        if (this.age >= LATCH + (this.iced ? 0.85 : 0)) this.enter('ride');
        break;
      }
      case 'ride': this.ride(); break;
      case 'reverse':
        this.progress = mix(this.stoppedAt, 0.2, smooth(Math.min(1, this.age / REVERSE)));
        if (this.age >= REVERSE) {
          this.ridge = null;
          this.enter('ride');
        }
        break;
      case 'unload':
        this.pressure = Math.max(0, this.pressure - STEP * 2);
        if (this.age >= UNLOAD) this.enter(this.home === 6 ? 'won' : 'turn');
        break;
      case 'turn':
        if (this.age >= TURN) this.beginStop(this.index + 1);
        break;
    }
  }

  advance(seconds) {
    this.bank += seconds;
    while (this.bank >= STEP && !this.finished) {
      this.bank -= STEP;
      this.tick();
    }
  }
}
