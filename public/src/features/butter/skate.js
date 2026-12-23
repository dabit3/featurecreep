export const services = [
  { name: 'I. Light Rye', seconds: 14, speed: 205, width: 60, warmth: .078, friction: .092,
    air: 2.6, target: .77, margin: .15 },
  { name: 'II. Brioche Melt', seconds: 11, speed: 221, width: 48, warmth: .098, friction: .19,
    air: 2.25, target: .8, margin: .105 },
  { name: 'III. Sourdough Pop', seconds: 9.5, speed: 239, width: 39, warmth: .116, friction: .272,
    air: 2, target: .82, margin: .08 },
];

export const step = 1 / 120;
export const springTime = 1.15;
export const focus = 220;
const radius = 160;
const angle = Math.acos(radius / focus);
const tangent = Math.sqrt(focus ** 2 - radius ** 2);
const length = 2 * (tangent + radius * (Math.PI - angle));
export const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
export const smooth = t => t * t * (3 - 2 * t);

// Two arcs joined by common tangents. The skate can move along the normal
// on either side of this line; the lanes meet at the cut through the middle.
export function track(side, progress, edge = 0) {
  const distance = length * progress;
  const end = Math.min(distance, length - distance);
  const theta = angle + (distance - tangent) / radius;
  const straight = end < tangent;
  const out = progress < .5 ? 1 : -1;
  const dx = side * (straight ? out * Math.sin(angle) : Math.sin(theta));
  const dy = straight ? -Math.cos(angle) : -Math.cos(theta);
  const x = straight ? end * side * Math.sin(angle) : side * (focus - radius * Math.cos(theta));
  const y = straight ? end * out * dy : -radius * Math.sin(theta);
  const offset = edge * smooth(clamp(end / tangent));
  return { x: x - dy * offset, y: y + dx * offset, dx, dy };
}

export class Run {
  constructor(service = services[0]) {
    this.service = service;
    this.phase = 'ready';
    this.time = 0;
    this.side = -1;
    this.progress = 0;
    this.edge = 0;
    this.pace = 0;
    this.bite = 0;
    this.heat = 0;
    this.trail = [];
    this.cut = 0;
    this.cross = null;
    this.deviation = 0;
    this.spring = 0;
    this.flight = 0;
    this.tuck = null;
    this.stars = 0;
    this.reason = '';
    this.position = track(this.side, 0);
  }

  get finished() { return this.phase === 'landed' || this.phase === 'lost'; }
  get airborne() { return this.phase === 'flight' || this.flight > 0; }
  get remaining() { return Math.max(0, this.service.seconds - this.time); }
  get inward() { return this.side * this.edge; }
  get chill() { return this.trail.length ? 1 - this.temperature(this.trail[this.cut]) : 1; }
  get aim() { return ((this.tuck ?? this.flight) - this.service.target) / this.service.margin; }

  temperature(point) {
    return clamp(this.heat - point.start + point.friction);
  }

  action() {
    if (this.phase === 'ready') {
      this.phase = 'skate';
      this.carve();
    } else if (this.phase === 'spring') {
      this.launch();
    } else if (this.phase === 'flight' && this.tuck === null) {
      this.tuck = this.flight;
    }
  }

  launch() {
    this.spring = 1;
    this.phase = 'flight';
  }

  lose(reason) {
    this.reason = reason;
    this.phase = 'lost';
  }

  carve() {
    this.trail.push({ ...this.position, start: this.heat, friction: Math.min(.75, this.bite * .38) });
  }

  tick(steer = 0, throttle = 0) {
    if (this.phase === 'spring') {
      this.spring += step / springTime;
      if (this.spring >= 1) this.launch();
    } else if (this.phase === 'flight') {
      this.flight = Math.min(1, this.flight + step / this.service.air);
      if (this.flight === 1) this.land();
    } else if (this.phase === 'skate') {
      this.skate(steer, throttle);
    }
  }

  skate(steer, throttle) {
    const { speed, warmth, width, friction } = this.service;
    this.time += step;
    this.pace += (throttle - this.pace) * step * 6;
    const end = Math.min(this.progress, 1 - this.progress) * length;
    const bank = smooth(clamp(end / tangent));
    // An unweighted blade drifts wide. Leaning against that drift tightens
    // the arc, shortening the distance but heating the cut quadratically.
    const drift = this.side * (92 + 76 * this.pace);
    this.edge += ((steer * 124 - drift) * bank - this.edge) * step * 1.6;
    this.bite = Math.max(0, (this.inward - 8) / 24) * bank;
    this.heat += step * (warmth * (1 + .4 * this.time / this.service.seconds)
      + friction * this.bite ** 2);
    const stride = speed * (1 + .27 * this.pace) * step;
    const advance = stride * radius / (radius - this.inward * bank);
    this.progress = Math.min(1, this.progress + advance / length);
    this.deviation += advance * Math.abs(this.edge) / (2 * width * length);
    this.position = track(this.side, this.progress, this.edge);
    const last = this.trail.at(-1);
    if (this.progress === 1 || Math.hypot(last.x - this.position.x, last.y - this.position.y) >= 6) this.carve();
    if (this.remaining === 0) return this.lose('toast');
    if (Math.abs(this.edge) > width) return this.lose(this.inward > 0 ? 'tight' : 'wide');
    if (this.progress < 1) return;
    if (this.chill === 0) return this.lose('melt');
    if (this.side === -1) {
      this.cross = this.chill;
      this.cut = this.trail.length - 1;
      this.side = 1;
      this.progress = 0;
      this.edge = 0;
    } else {
      this.phase = 'spring';
    }
  }

  land() {
    if (this.tuck === null) return this.lose('miss');
    if (Math.abs(this.aim) > 1) return this.lose(this.aim < 0 ? 'early' : 'late');
    this.phase = 'landed';
    const smoothCut = this.deviation < .47 && Math.min(this.cross, this.chill) > .2;
    this.stars = 1 + Number(smoothCut) + Number(Math.abs(this.aim) <= .45);
  }
}
