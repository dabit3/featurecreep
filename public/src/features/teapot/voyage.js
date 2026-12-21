export const CARGO = 6;
export const TOLL = 4;
export const sails = ['gold', 'aqua', 'coral'];
export const names = ['Honey', 'Mint', 'Rose'];
export const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
export const mix = (a, b, t) => a + (b - a) * t;

// Signed positions give the distance across the sound and which bank the reef is on.
const charts = [
  [[.26, -.64], [-.37, .75], [.45, -.82]],
  [[-.24, .52, -.79], [.32, -.59, .84], [-.39, .66, -.88]],
];

export function course(ship, x) {
  let y = 0;
  for (const reef of ship.reefs) {
    const d = Math.abs(reef.x - x);
    if (d < .21) y -= Math.sign(reef.y) * .22 * (.5 + .5 * Math.cos(Math.PI * d / .21));
  }
  return y;
}

export function distance(ship, reef) {
  return Math.hypot((ship.x - reef.x) / .09, (ship.y - reef.y) / .22);
}

function cutter(positions, index) {
  return {
    index, name: names[index], sail: sails[index],
    reefs: positions.map(at => ({ x: Math.abs(at), y: Math.sign(at) * .16 })),
    x: 0, y: 0, speed: 0, drift: 0, wind: 0, heat: 0, melt: 0,
    danger: null, docked: false, lostAt: -10,
    get whole() { return Math.floor(CARGO - this.melt); },
    get aboard() { return this.whole - (this.docked ? TOLL : 0); },
  };
}

export class Voyage {
  constructor(gale = false) {
    this.gale = gale;
    this.ships = charts[+gale].map(cutter);
    this.time = this.pressure = this.paid = 0;
    this.started = false;
    this.result = null;
  }

  get spare() {
    return this.ships.reduce((n, ship) => n + ship.aboard, 0);
  }

  advance(dt, target, open) {
    if (this.result || (!this.started && !open)) return [];
    this.started = true;
    const events = [];
    // Resolve even a fast crossing on a slow phone without tunnelling through a reef.
    while (dt > 0 && !this.result) {
      const step = Math.min(dt, 1 / 120);
      dt -= step;
      this.time += step;
      this.pressure = clamp(this.pressure + step * (open ? 1.45 : -4));
      for (const ship of this.ships) {
        if (ship.docked) continue;
        const hit = open && ship.index === target;
        const force = hit ? .56 + .44 * this.pressure : 0;
        const whole = ship.whole;
        ship.heat = Math.max(0, ship.heat + step * (hit ? force * (this.gale ? .78 : .64) : -.36));
        if (hit && ship.heat > 1) {
          ship.melt += step * (.38 + 1.88 * (ship.heat - 1));
          if (ship.whole < whole) {
            ship.lostAt = this.time;
            events.push('melt');
          }
        }
        if (ship.whole < TOLL) {
          this.result = 'short';
          this.failed = ship;
          break;
        }
        const alarm = ship.danger;
        this.steer(ship, force, step);
        if (ship.danger && !alarm) events.push('warning');
        if (ship.reefs.some(reef => distance(ship, reef) < 1)) {
          this.result = 'wreck';
          this.failed = ship;
          break;
        }
        if (ship.x >= 1) {
          ship.docked = true;
          ship.x = 1;
          ship.heat = 0;
          ship.dockedAt = this.time;
          this.lastPaid = ship;
          events.push('paid');
          this.paid += TOLL;
          if (this.paid === TOLL * this.ships.length) this.result = 'safe';
        }
      }
    }
    return events;
  }

  steer(ship, force, dt) {
    // A full sail carries the cutter through the turn. In its lee the cross-current
    // sets the hull back towards the shoal, even as it coasts forward.
    const tide = (this.gale ? .028 : .019) + .003 * Math.sin(this.time * .9 + ship.index);
    ship.wind = clamp(ship.wind + dt * (force ? force * 2.9 : this.gale ? -.29 : -.195));
    ship.speed = mix(ship.speed, tide + force * .09, dt * (force ? 3.6 : 1.65));
    ship.x += ship.speed * dt;
    const reef = ship.reefs.find(r => r.x > ship.x - .085);
    const current = reef ? reef.y * clamp(1.4 - (reef.x - ship.x) * 3) : 0;
    const bearing = mix(current, course(ship, ship.x + ship.speed * .37), clamp(ship.wind * 2));
    const helm = 2.1 + ship.wind * 3;
    ship.drift = mix(ship.drift, (bearing - ship.y) * helm, dt * 7);
    ship.y += ship.drift * dt;
    ship.danger = reef && ship.wind < .53 && reef.x - ship.x < .15 && distance(ship, reef) < 2.15
      ? reef : null;
  }
}
