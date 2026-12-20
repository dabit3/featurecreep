export const tick = 1 / 120;
export const limit = 12;
export const duration = 60;
export const bellDelay = 6;
export const guardRange = 215;
export const throwRange = 112;
export const sight = { range: 238, halfAngle: .38, exposure: .47 };
export const berths = [
  { x: 500, y: 524, name: 'You', color: 'red' },
  { x: 231, y: 214, name: 'Pip', color: 'violet' },
  { x: 769, y: 214, name: 'Snap', color: 'green' },
];

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const standard = { x: 1, y: 1 };
export const distance = (a, b, scale = standard) => Math.hypot((a.x - b.x) / scale.x, (a.y - b.y) / scale.y);

// The draw and detection cones use the same world coordinates, even after rotation.
export function watching(ship, actor, scale = standard) {
  if (ship.sunk || distance(ship, actor, scale) > sight.range) return false;
  const bearing = Math.atan2((actor.y - ship.y) / scale.y, (actor.x - ship.x) / scale.x);
  return Math.abs(bearing - ship.angle) < sight.halfAngle;
}

export function outcome(ships) {
  if (ships[0].sunk) return 'sunk';
  const low = Math.min(ships[1].coins, ships[2].coins);
  if (ships[0].coins < low) return 'win';
  return ships[0].coins === low ? 'tie' : 'loss';
}

function dock(team, side) {
  if (!team) return { x: 500 + side * 172, y: 483 };
  return { x: berths[team].x + (team === 1 ? 80 : -80), y: 252 };
}

function row(a, dx, dy, speed) {
  const ease = 1 - Math.exp(-tick * 17);
  a.vx += (dx * speed - a.vx) * ease;
  a.vy += (dy * speed - a.vy) * ease;
  a.x += a.vx * tick;
  a.y += a.vy * tick;
  if (Math.abs(a.vx) > 7) a.facing = Math.sign(a.vx);
}

function paddleTo(a, destination, speed) {
  const d = distance(a, destination);
  const gain = Math.min(10, speed / Math.max(d, 1));
  row(a, destination.x - a.x, destination.y - a.y, gain);
  return d < 4;
}

export class Round {
  constructor(emit = () => {}, seed = 0) {
    this.emit = emit;
    this.time = 0;
    this.phase = 'ready';
    this.reach = standard;
    this.seed = seed;
    this.cooldown = 0;
    this.point = null;
    this.stats = { planted: 0, blocked: 0, spotted: 0, received: 0 };
    this.ships = berths.map((b, id) => ({
      ...b, id, coins: 6, sunk: false, angle: 0,
    }));
    this.crew = berths.map((b, team) => ({
      ...dock(team, -1), team, facing: team === 1 ? 1 : -1,
      vx: 0, vy: 0, wait: [0, .65, 2.9][team], trips: 0,
      target: null, returning: false, load: 2, progress: 0, seen: 0, warned: false,
    }));
    this.player = this.crew[0];
    this.sweep();
  }

  sweep() {
    this.ships[1].angle = Math.PI / 2 - 1.14 * Math.cos(this.time * 1.08 + 1.25 + this.seed);
    this.ships[2].angle = Math.PI / 2 + 1.14 * Math.cos(this.time * 1.22 - .5 + this.seed);
  }

  sail(x, y) {
    if (this.phase === 'done') return;
    this.phase = 'play';
    this.point = { x: clamp(x, 110, 890), y: clamp(y, 259, 539) };
  }

  raid(team, offset = 0) {
    const ship = this.ships[team];
    if (ship.sunk) return;
    if (!team) {
      const home = dock(0, this.player.x < 500 ? -1 : 1);
      this.sail(home.x, home.y);
    } else {
      this.sail(ship.x + clamp(offset, -65, 65), ship.y + 72);
    }
  }

  intruder(a) {
    return !this.ships[a.team].sunk && a.target === 0 && !a.returning &&
      distance(a, this.ships[0], this.reach) <= guardRange;
  }

  ring() {
    if (this.phase === 'done' || this.cooldown > 0) return;
    this.phase = 'play';
    this.cooldown = bellDelay;
    this.emit('bell');
    this.guard();
  }

  guard() {
    for (const a of this.crew) {
      if (!this.intruder(a)) continue;
      if (this.cooldown > bellDelay - .85 || distance(a, this.player, this.reach) < 55) {
        this.stats.blocked++;
        this.emit('blocked', a);
        this.returnHome(a);
      } else if (!a.warned) {
        a.warned = true;
        this.emit('warning', a);
      }
    }
  }

  returnHome(a) {
    a.returning = true;
    a.home = dock(a.team, a.x < 500 ? -1 : 1);
    a.target = null;
    a.seen = a.progress = 0;
    a.warned = false;
    if (!a.team) this.point = null;
  }

  movePlayer(dx, dy) {
    const p = this.player;
    const length = Math.hypot(dx, dy);
    if (length) {
      this.point = null;
      row(p, dx / length, dy / length, 220);
    } else if (this.point) {
      if (paddleTo(p, this.point, 220)) this.point = null;
    } else row(p, 0, 0, 0);
    p.x = clamp(p.x, 110, 890);
    p.y = clamp(p.y, 259, 539);
    const target = this.ships.find(s => s.id && !s.sunk && distance(p, s, this.reach) <= throwRange);
    if (target?.id !== p.target) p.progress = 0;
    p.target = target?.id ?? null;
  }

  moveRival(a) {
    if (a.wait > 0 || !this.ships[a.team].coins) {
      a.wait -= tick;
      row(a, 0, 0, 0);
      return;
    }
    if (a.target === null) {
      const rival = this.ships[3 - a.team];
      const cross = !rival.sunk && (a.trips + a.team) % 4 === 0;
      a.target = cross ? rival.id : 0;
      a.load = a.trips % 3 === 0 || this.time > 40 ? 2 : 1;
      a.trips++;
    }
    const target = this.ships[a.target];
    if (target.sunk) return this.returnHome(a);
    const side = a.team === 1 ? -1 : 1;
    const stop = a.target ? { x: target.x + side * 61, y: target.y + 61 }
      : { x: target.x + side * 107, y: target.y - 29 };
    paddleTo(a, stop, 95 + this.time * .75);
  }

  stash(a) {
    const source = this.ships[a.team];
    const lit = this.ships.some(ship => ship.id && ship.id !== a.team && watching(ship, a, this.reach));
    a.seen = clamp(a.seen + tick * (lit ? 1 : -2) / sight.exposure, 0, 1);
    if (a.seen >= 1) {
      if (!a.team) this.stats.spotted++;
      this.emit('spotted', a);
      return this.returnHome(a);
    }
    const dest = this.ships[a.target];
    if (!dest || dest.sunk || !source.coins || distance(a, dest, this.reach) > throwRange || lit) {
      a.progress = 0;
      return;
    }
    a.progress += tick / (a.team ? .9 : .47);
    if (a.progress < 1) return;
    a.progress = 0;
    dest.coins++;
    source.coins--;
    if (!a.team) this.stats.planted++;
    if (!dest.id) this.stats.received++;
    this.emit('coin', a, dest);
    if (dest.coins === limit) {
      dest.sunk = true;
      this.emit('sink', a, dest);
    }
    a.load--;
    if (!a.load || !source.coins || dest.sunk) this.returnHome(a);
  }

  step(dx = 0, dy = 0) {
    if (this.phase === 'ready' && (dx || dy)) this.phase = 'play';
    if (this.phase !== 'play') return;
    this.time = Math.min(duration, this.time + tick);
    this.cooldown = Math.max(0, this.cooldown - tick);
    this.sweep();
    for (const a of this.crew) {
      if (this.ships[a.team].sunk) continue;
      if (a.returning) {
        if (paddleTo(a, a.home, a.team ? 163 : 278)) {
          a.returning = false;
          a.wait = .8;
          a.load = 2;
          if (!a.team) this.emit('reload', a);
        }
      } else if (a.team) this.moveRival(a);
      else this.movePlayer(dx, dy);
    }
    this.guard();
    for (const a of this.crew) {
      if (!this.ships[a.team].sunk && !a.returning) this.stash(a);
    }
    if (this.time >= duration - 1e-8 || this.ships[0].sunk) {
      if (!this.ships[0].sunk) this.time = duration;
      this.phase = 'done';
      this.result = outcome(this.ships);
      this.emit('end');
    }
  }
}
