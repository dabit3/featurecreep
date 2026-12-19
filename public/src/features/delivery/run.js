// Distance, size and steering share one unit: the width of the flight corridor.
export const routes = [
  {
    name: 'First class', speed: .32, spacing: 1.02,
    // Lane centre, half-clearance, optional lateral travel. Gold stamps mark the openings.
    gaps: [[0, .119], [-.21, .19], [.17, .138], [-.06, .11]],
    destination: .13, drift: 0,
  },
  {
    name: 'Lunar express', speed: .38, spacing: .97,
    gaps: [[-.12, .144], [.17, .13, .09], [-.19, .114], [.14, .15, .12],
      [.23, .101], [-.11, .14, .14]],
    destination: -.09, drift: .12,
  },
  {
    name: 'Overnight', speed: .44, spacing: .93,
    gaps: [[.1, .12], [-.19, .111], [.16, .126, .13], [-.16, .107, .07],
      [.17, .117], [0, .11, .17], [-.21, .106], [.14, .109, .1]],
    destination: 0, drift: .22,
  },
];

export const fullRadius = .162;
export const throat = .077;
export const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const heatLimit = 3.5;
const approach = .44;

export class Delivery {
  constructor(index) {
    this.route = routes[index];
    this.phase = 'ready';
    this.lane = this.target = this.velocity = this.squeeze = this.heat = 0;
    this.elapsed = this.distance = this.fed = this.transit = 0;
    this.seals = 3;
    this.stamps = 0;
    this.cooldown = this.flash = 0;
    this.crack = '';
    this.gates = this.route.gaps.map(([base, gap, travel = 0], i) => ({
      at: .79 + i * this.route.spacing,
      base, gap, travel, lane: base, hit: false, stamped: false,
      rocks: [-1, 1].map((side, j) => {
        const radius = clamp((.53 - gap - side * base + travel) / 2, .16, .218);
        return { radius, offset: side * (gap + radius), art: (i * 2 + j) % 3 };
      }),
    }));
    this.end = this.gates.at(-1).at + 1.48;
    this.mouth = this.route.destination;
  }

  get radius() { return fullRadius - .107 * this.squeeze; }
  get aligned() { return Math.abs(this.lane - this.mouth) < .106; }
  get pushing() { return this.phase === 'approach' || this.phase === 'dock'; }
  get progress() {
    if (this.phase === 'delivered') return 1;
    return this.distance / (this.end - approach) * .8 + .17 * this.fed + .03 * this.transit;
  }

  steer(lane) { this.target = clamp(lane, -.34, .34); }

  damage(reason) {
    if (this.flash > 0) return;
    this.seals--;
    this.crack = reason;
    this.flash = 1.05;
    if (!this.seals) this.phase = 'broken';
  }

  step(dt, axis, held) {
    if (this.phase === 'transit') {
      this.transit = Math.min(1, this.transit + dt / 1.25);
      if (this.transit >= 1) this.phase = 'delivered';
      return;
    }
    if (this.phase === 'ready' && (axis || held)) this.phase = 'approach';
    if (!this.pushing) return;
    this.elapsed += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.flash = Math.max(0, this.flash - dt);
    if (axis) this.steer(this.target + axis * dt * .63);
    // Damped steering gives the package weight without letting it drift out of reach.
    this.velocity += ((this.target - this.lane) * 144 - 21 * this.velocity) * dt;
    this.lane += this.velocity * dt;
    const press = held && !this.cooldown;
    this.squeeze = clamp(this.squeeze + (press ? 3.5 : -2.65) * dt, 0, 1);
    this.heat = Math.max(0, this.heat + (press ? 1 / heatLimit : -.83) * dt);
    if (this.heat >= 1) {
      this.cooldown = .84;
      this.damage('Overheated');
      if (!this.pushing) return;
    }

    this.distance = Math.min(this.end - approach, this.distance + dt * this.route.speed);
    for (const [i, gate] of this.gates.entries()) {
      gate.lane = gate.base + gate.travel * Math.sin(this.elapsed * 1.5 + i * 2);
      const dx = gate.at - this.distance;
      if (Math.abs(dx) > .65 || gate.hit) continue;
      const dy = gate.lane - this.lane;
      for (const rock of gate.rocks) {
        if (Math.hypot(dx, dy + rock.offset) < rock.radius + this.radius * .95) {
          gate.hit = true;
          this.damage('Clipped a rock');
          break;
        }
      }
      if (!gate.hit && !gate.stamped && Math.hypot(dx, dy) < .094) {
        gate.stamped = true;
        this.stamps++;
      }
    }
    if (!this.pushing) return;
    this.mouth = this.route.destination + this.route.drift * Math.sin(this.elapsed * 1.35);
    if (this.distance >= this.end - approach) {
      this.phase = 'dock';
      if (this.aligned && press && this.radius <= throat) {
        this.fed = Math.min(1, this.fed + dt / 2.1);
        if (this.fed === 1) this.phase = 'transit';
      }
    }
  }
}

export function grade(run) {
  if (!run.seals) return 'Return to sender';
  if (run.stamps === run.gates.length && run.seals === 3) return 'Perfect delivery';
  if (run.seals === 3) return 'Mint condition';
  return 'Delivered';
}

export function score(run) {
  return run.seals * 1000 + run.stamps * 100 + Math.max(0, 99 - Math.floor(run.elapsed));
}
