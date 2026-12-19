// Dimensions in metres. The carriage and its telemetry use the same pose.
export const bays = [-1.72, 0, 1.72];
export const deck = .68, height = .55, travel = 2.03, laneZ = 1;
export const shiftSeconds = 90;
const cargo = [
  ['Power cell', 84, 'clamp', 0xe88831],
  ['Solar glass', 26, 'vacuum', 0x84bacd],
  ['Air scrubber', 66, 'clamp', 0xe6d8b6],
  ['Dock seal', 18, 'vacuum', 0x98bfa6],
  ['Drive core', 112, 'clamp', 0xce5834],
  ['Fuel pump', 91, 'clamp', 0xd8ab48],
];
const top = deck + height;
const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

function order(number) {
  const [name, kg, tool, color] = cargo[number % cargo.length];
  const from = [0, 1, 2, 0, 2, 1, 0][number % 7];
  const to = (from + 1 + (Math.floor(number / 2) + 1) % 2) % 3;
  return { name, kg, tool, color, from, to, id: number + 1 };
}

export class Shift {
  constructor() {
    this.tool = 'clamp';
    this.partner = 'scanner';
    this.reset();
  }

  reset() {
    this.job = order(0);
    this.seconds = shiftSeconds;
    this.started = this.stopped = this.scanned = this.precise = false;
    this.tasks = this.shipped = this.perfect = this.streak = this.mass = 0;
    this.x = -.63;
    this.y = travel;
    this.velocity = this.grip = 0;
    this.bay = this.job.from;
    this.joints = null;
    this.lastTool = '';
    this.transition('ready');
  }

  transition(phase, duration = Infinity) {
    this.phase = phase;
    this.elapsed = 0;
    this.duration = duration;
    this.startX = this.x;
    this.velocity = 0;
  }

  get idle() { return this.phase === 'ready'; }
  get complete() { return this.phase === 'complete'; }
  get target() { return this.idle ? this.job.from : this.job.to; }
  get progress() { return Math.min(1, this.elapsed / this.duration); }
  get holding() { return ['lift', 'carry', 'swing', 'align', 'lower'].includes(this.phase); }
  get locked() { return this.phase === 'align' && Math.abs(this.needle - .5) <= this.tolerance; }
  get tolerance() { return this.partner === 'scanner' ? .21 : .135; }
  get needle() {
    // Triangle wave; there is always time to see at least one pass.
    const rate = .69 + Math.min(this.shipped, 12) * .025;
    return 1 - Math.abs((this.elapsed * rate) % 2 - 1);
  }

  // Commands return an interlock reason, or null when accepted.
  command(name, value) {
    if (this.complete) return 'Shift finished';
    if (name === 'stop') { this.stopped = !this.stopped; return null; }
    if (this.stopped) return 'Resume the line first';
    if (name === 'tool' || name === 'partner') {
      if (!this.idle) return 'Finish this transfer before refitting';
      const allowed = name === 'tool' ? ['clamp', 'vacuum'] : ['scanner', 'relay', 'off'];
      if (!allowed.includes(value)) return 'Unknown attachment';
      this[name] = value;
      return null;
    }
    if (name === 'inspect') {
      if (this.scanned || !['lift', 'carry'].includes(this.phase)) return 'No load to inspect';
      this.scanned = true;
      return null;
    }
    if (name === 'release') {
      if (this.phase !== 'align') return 'Move over the outbound bay first';
      if (this.partner === 'relay' && !this.locked) return 'Relay is timing the release';
      this.precise = this.locked;
      this.transition('lower', .38);
      return null;
    }
    if (name !== 'move' || !Number.isInteger(value) || value < 0 || value >= bays.length) {
      return 'Invalid bay';
    }
    if (this.idle) {
      if (value !== this.job.from) return 'Pick up at bay ' + (this.job.from + 1);
      if (this.tool !== this.job.tool) return 'Fit the ' + this.job.tool + ' first';
      this.started = true;
      this.transition('seek', .23 + Math.abs(this.x - bays[value]) * .15);
    } else if (this.phase === 'carry') {
      if (!this.scanned) return 'Inspect the load first';
      if (value !== this.job.to) return 'Wrong route · use bay ' + (this.job.to + 1);
      this.transition('swing', .35 + Math.abs(this.x - bays[value]) * .23);
    } else {
      return 'Arm in motion';
    }
    this.bay = value;
    return null;
  }

  advance() {
    switch (this.phase) {
      case 'seek': this.transition('lowerPick', .36); break;
      case 'lowerPick': this.transition('grip', .24); break;
      case 'grip': this.transition('lift', .49); break;
      case 'lift': this.transition('carry'); break;
      case 'swing': this.transition('align'); break;
      case 'lower': this.transition('open', .2); break;
      case 'open':
        this.tasks += this.precise ? 3 : 2;
        this.shipped++;
        this.mass += this.job.kg;
        this.streak = this.precise ? this.streak + 1 : 0;
        if (this.precise) this.perfect++;
        this.transition('dispatch', this.precise ? .94 : 1.62);
        break;
      case 'dispatch':
        this.job = order(this.shipped);
        this.scanned = false;
        this.bay = this.job.from;
        this.transition('feed', .65);
        break;
      case 'feed': this.transition('ready'); break;
    }
  }

  step(dt) {
    if (this.stopped || this.complete || !this.started || !(dt > 0)) return;
    let remaining = Math.min(this.seconds, dt);
    this.seconds = Math.max(0, this.seconds - dt);
    // Carry excess time across phases, even on a slow device.
    while (remaining > 0) {
      const delta = Math.min(this.duration - this.elapsed, remaining);
      remaining -= delta;
      this.elapsed += delta;
      const t = ease(this.progress);
      const x = this.x, y = this.y;
      switch (this.phase) {
        case 'seek': case 'swing': this.x = lerp(this.startX, bays[this.bay], t); break;
        case 'lowerPick': case 'lower': this.y = lerp(travel, top, t); break;
        case 'grip': this.grip = t; break;
        case 'lift': this.y = lerp(top, travel, t); break;
        case 'open': this.grip = 1 - t; break;
        case 'dispatch': this.y = lerp(top, travel, ease(Math.min(1, this.elapsed / .38))); break;
      }
      this.velocity = delta ? Math.hypot(this.x - x, this.y - y) / delta : 0;
      if (this.elapsed >= this.duration) this.advance();
    }
    if (this.seconds <= 0) this.transition('complete');
  }

  telemetry() {
    return {
      mode: this.stopped ? 'stopped' : this.phase,
      tcp_m: [this.x, this.y, laneZ], velocity_m_s: this.stopped ? 0 : this.velocity,
      joints_rad: this.joints && { ...this.joints },
      gripper: this.grip, tool: this.tool, payload_kg: this.holding ? this.job.kg : 0,
      target_bay: this.target + 1, inspected: this.scanned, aligned: this.locked,
      tasks: this.tasks, seconds_left: this.seconds,
    };
  }
}
