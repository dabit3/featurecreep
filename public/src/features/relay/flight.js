export const missions = [
  { name: 'Mare Moscoviense', seconds: 75, hold: 1.8, start: 175, turn: .34, speed: 1.6,
    range: 1.24, uplink: 2.15, direction: 1, hint: [23, 67, 111, 155], track: 1 },
  { name: 'Korolev Rim', seconds: 55, hold: 2.4, start: 190, turn: -.44, speed: 2.45,
    range: 1.12, uplink: 1.96, direction: -1, hint: [23, 69, 115, 161], track: 1 },
  { name: 'South Pole–Aitken', seconds: 40, hold: 3, start: 182, turn: .62, speed: 3.1,
    range: .99, uplink: 2.05, direction: 1, hint: [16, 62, 108, 154], track: 0 },
];

export const earth = { x: -2.34, y: .25 };
export const radii = [1.21, 1.37, 1.53];
export const insertion = .65;
const downlinkRange = .8;
export const rad = Math.PI / 180;
export const wrap = degrees => (degrees % 360 + 360) % 360;
export const unit = value => Math.max(0, Math.min(1, value));
export const polar = (phase, radius) => ({
  x: -Math.cos(phase * rad) * radius, y: -Math.sin(phase * rad) * radius,
});
export const phaseOf = ({ x, y }) => wrap(Math.atan2(-y, -x) / rad);

export function speed(mission, track) {
  return mission.speed * mission.direction * (radii[1] / radii[track]) ** 1.5;
}

// Trace along a finite ray, not the infinite line through its endpoints.
// The termination fraction is also where the scope draws the loss marker.
export function trace(from, to, range) {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const length = Math.hypot(x, y);
  const along = length && -(from.x * x + from.y * y) / length;
  const near = Math.max(0, Math.min(length, along));
  const r2 = from.x ** 2 + from.y ** 2;
  if (r2 - near * (2 * along - near) < 1 - 1e-9) {
    const contact = along - Math.sqrt(along ** 2 - r2 + 1);
    if (contact <= range) return { from, to, reason: 'Horizon', fraction: contact / length };
  }
  if (length > range) return { from, to, reason: 'Range', fraction: range / length };
  return { from, to, reason: null, fraction: 1 };
}

// The green arc is the intersection of optical reach and the two horizons.
export function windowArc(from, radius, range) {
  const d = Math.hypot(from.x, from.y);
  const reach = (d * d + radius * radius - range * range) / (2 * d * radius);
  const horizon = Math.acos(1 / d) + Math.acos(1 / radius);
  const half = Math.min(horizon, Math.acos(Math.max(-1, Math.min(1, reach)))) / rad;
  return { phase: phaseOf(from), half };
}

// Unwrap the second arc around the first so the overlap works across 0°.
function overlap(a, b) {
  const center = a.phase + wrap(b.phase - a.phase + 180) - 180;
  const lo = Math.max(a.phase - a.half, center - b.half);
  const hi = Math.min(a.phase + a.half, center + b.half);
  return hi < lo ? null : { phase: (lo + hi) / 2, half: (hi - lo) / 2 };
}

export class Flight {
  constructor(index = 0) {
    this.index = index;
    this.mission = missions[index];
    this.time = 0;
    this.hold = 0;
    this.state = 'ready';
    this.beacons = [];
    this.nextLock = null;
    this.track = 1;
    this.phase = wrap(this.mission.hint[0] * this.mission.direction);
  }

  get remaining() { return Math.max(0, this.mission.seconds - this.time); }
  get canLaunch() { return this.beacons.length < 4 && !this.over; }
  get over() { return this.state === 'lost' || this.state === 'won'; }
  get rotation() { return this.time * this.mission.turn * this.mission.direction; }
  get lander() { return this.landerAt(this.time); }

  landerAt(time) {
    return polar((this.mission.start + time * this.mission.turn) * this.mission.direction, 1.055);
  }

  aim(x, y) {
    if (!this.canLaunch) return;
    this.phase = phaseOf({ x, y });
    this.track = Math.round(unit((Math.hypot(x, y) - radii[0]) / (radii[2] - radii[0])) * 2);
  }

  adjust(angle, altitude) {
    if (!this.canLaunch) return;
    this.phase = wrap(this.phase + angle);
    this.track = Math.min(2, Math.max(0, this.track + altitude));
  }

  hint() {
    if (!this.canLaunch) return;
    this.phase = wrap(this.mission.hint[this.beacons.length] * this.mission.direction + this.rotation);
    this.track = this.mission.track;
  }

  launch() {
    if (!this.canLaunch) return false;
    this.state = 'active';
    this.beacons.push({ phase: this.phase, track: this.track, arrival: this.time + insertion });
    if (this.beacons.length === 4) this.nextLock = this.forecast();
    this.adjust(24 * this.mission.direction, 0);
    return true;
  }

  undo() {
    if (this.over || !this.beacons.length) return false;
    const last = this.beacons.pop();
    this.phase = wrap(this.angle(last, this.time));
    this.track = last.track;
    this.hold = 0;
    this.nextLock = null;
    return true;
  }

  angle(beacon, time) {
    return beacon.phase + Math.max(0, time - beacon.arrival) * speed(this.mission, beacon.track);
  }

  position(beacon, time = this.time) {
    const burn = unit(1 + (time - beacon.arrival) / insertion);
    const radius = 1 + (radii[beacon.track] - 1) * (1 - (1 - burn) ** 2);
    const theta = this.angle(beacon, time) - this.mission.direction * 13 * (1 - burn);
    return polar(theta, radius);
  }

  preview() {
    const last = this.beacons.at(-1);
    const arrival = this.time + insertion;
    const from = last ? this.position(last, arrival) : earth;
    const range = last ? this.mission.range : this.mission.uplink;
    const radius = radii[this.track];
    const target = polar(this.phase, radius);
    const preview = { ...trace(from, target, range), arc: windowArc(from, radius, range) };
    if (this.beacons.length === 3) {
      const lander = this.landerAt(arrival);
      preview.downlink = trace(target, lander, downlinkRange);
      preview.arc = overlap(preview.arc, windowArc(lander, radius, downlinkRange));
    }
    return preview;
  }

  links(time = this.time) {
    const links = [];
    let from = earth;
    for (const beacon of this.beacons) {
      if (time < beacon.arrival) break;
      const to = this.position(beacon, time);
      links.push(trace(from, to, from === earth ? this.mission.uplink : this.mission.range));
      from = to;
    }
    if (links.length === 4) links.push(trace(from, this.landerAt(time), downlinkRange));
    return links;
  }

  // Estimate once at launch. Only the live optical samples can win a flight.
  forecast() {
    let start = null;
    for (let t = this.beacons[3].arrival; t <= this.mission.seconds; t += .1) {
      if (this.links(t).some(link => link.reason)) start = null;
      else {
        start ??= t;
        if (t - start + 1e-9 >= this.mission.hold) return start;
      }
    }
    return null;
  }

  advance(seconds) {
    if (this.state !== 'active') return;
    const end = Math.min(this.time + seconds, this.mission.seconds);
    // Bound each optical sample even on a slow frame. Never credit time
    // spent inserting the last relay or on the wrong side of a gap.
    while (this.time < end) {
      const before = this.time;
      this.time = Math.min(before + 1 / 60, end);
      if (this.beacons.length === 4) {
        const links = this.links();
        if (links.length === 5 && links.every(link => !link.reason)) {
          this.hold += this.time - Math.max(before, this.beacons[3].arrival);
          if (this.hold + 1e-9 >= this.mission.hold) {
            this.hold = this.mission.hold;
            this.state = 'won';
            return;
          }
        } else this.hold = 0;
      }
    }
    if (!this.remaining) this.state = 'lost';
  }
}
