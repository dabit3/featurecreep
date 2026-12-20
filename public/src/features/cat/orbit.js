export const tick = 1 / 120;
export const duration = 90;
export const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
export const sunRadius = 36;
export const colors = {
  Mars: '#ff9374', Earth: '#80ffda', Jupiter: '#ffb570',
  Saturn: '#ffdc88', Neptune: '#78ddff', Sun: '#ffbd49',
};

// Orbital radius, phase, angular velocity and globe radius in flight units.
const orbits = [
  ['Mars', .27, -2.62, .303, 22],
  ['Earth', .46, .61, .229, 33],
  ['Jupiter', .64, 2.64, .175, 38],
  ['Saturn', .82, -.57, .142, 31],
  ['Neptune', 1, -2.91, .106, 27],
];

export function orbitPoint(world, angle = world.angle) {
  return { x: Math.cos(angle) * world.rx, y: Math.sin(angle) * world.ry };
}

export function homeward(world) {
  const angle = Math.atan2(world.y / world.ry, world.x / world.rx);
  return { ...orbitPoint(world, angle), angle };
}

function crosses(a, b, earth) {
  const x = b.x - a.x, y = b.y - a.y;
  const t = clamp(((earth.x - a.x) * x + (earth.y - a.y) * y) / (x*x + y*y || 1), 0, 1);
  return Math.hypot(earth.x - a.x - t * x, earth.y - a.y - t * y) <= earth.r;
}

function rebound(a, b) {
  const length = distance(a, b);
  const overlap = (a.r + b.r) * .92 - length;
  if (overlap <= 0) return false;
  const nx = length ? (a.x - b.x) / length : 1;
  const ny = length ? (a.y - b.y) / length : 0;
  const split = b.loose ? .5 : 1;
  const hit = Math.min(0, (a.vx - b.vx) * nx + (a.vy - b.vy) * ny);
  const push = (p, fraction) => {
    p.x += nx * overlap * fraction;
    p.y += ny * overlap * fraction;
    p.vx -= 1.87 * hit * nx * fraction;
    p.vy -= 1.87 * hit * ny * fraction;
  };
  push(a, split);
  if (b.loose) push(b, -split);
  return hit < -40;
}

export class Orbit {
  constructor(height = 250, random = Math.random) {
    this.random = random;
    this.time = this.bonus = this.saves = this.lures = this.streak = this.turns = 0;
    this.phase = 'live';
    this.worlds = orbits.map(([name, ring, angle, speed, radius]) => ({
      name, ring, angle, speed, radius, vx: 0, vy: 0, loose: false, spin: 0,
    }));
    this.earth = this.worlds[1];
    this.sun = { x: 0, y: 0, vx: 0, vy: 0 };
    this.ship = { x: -290, y: 128, vx: 0, vy: 0, heading: -.55 };
    this.aim = { x: -370, y: 0 };
    this.energy = 1;
    this.cooldown = this.lit = 0;
    this.spent = false;
    this.events = [];
    this.release();
    this.resize(height);
    this.target = this.worlds[2];
    this.setMood('watch', 2.5);
  }

  get score() { return Math.floor(this.time * 10) + this.bonus; }
  get progress() { return 1 - this.left / this.span; }
  get reach() {
    if (this.mood === 'pounce') return this.progress ** 1.3;
    if (this.mood === 'recoil') return Math.max(0, 1 - this.progress ** 1.6 * 1.52);
    return 0;
  }
  get difficulty() { return this.time / duration; }
  get alert() { return this.mood === 'wiggle' || this.mood === 'watch'; }

  resize(height) {
    const ratio = height / (this.height || 250);
    this.height = height;
    const scale = this.scale = clamp(Math.sqrt(height / 296), .78, 1.45);
    this.sun.r = sunRadius * scale;
    for (const p of this.worlds) {
      p.r = p.radius * scale;
      p.rx = (500 - 55 * scale) * p.ring;
      p.ry = (height - 47 * scale) * p.ring;
      if (p.loose) {
        p.y *= ratio;
        p.vy *= ratio;
      } else Object.assign(p, orbitPoint(p));
    }
    this.ship.y *= ratio;
    this.aim.y *= ratio;
    if (this.strike && !this.victim) this.strike.y *= ratio;
  }

  emit(type, point = this.ship, label) {
    this.events.push({ type, x: point.x, y: point.y, label });
  }

  steer(x, y) {
    const { x: lastX, y: lastY } = this.aim;
    this.aim.x = clamp(x, -497, 497);
    this.aim.y = clamp(y, -this.height, this.height);
    if (this.tow) this.dragged += Math.hypot(this.aim.x - lastX, this.aim.y - lastY);
    if (this.laser && this.alert && crosses(this.dot, this.aim, this.earth)) this.pounce(this.earth, true);
    this.dot = { ...this.aim };
  }

  nearest(range = Infinity) {
    let found;
    for (const p of this.worlds) {
      const d = distance(p, this.aim) - p.r;
      if (p.loose && d < range) {
        found = p;
        range = d;
      }
    }
    return found;
  }

  press(planet) {
    this.release();
    if (planet?.loose) {
      this.tow = planet;
      this.emit('tether', planet);
    } else {
      this.firing = true;
      this.dot = { ...this.aim };
      if (!this.spent) {
        this.laser = true;
        this.emit('zap');
        if (this.alert && distance(this.aim, this.earth) <= this.earth.r) this.pounce(this.earth, true);
      }
    }
  }

  release() {
    this.laser = this.firing = false;
    this.tow = null;
    this.towing = this.dragged = this.lit = 0;
  }

  fly() {
    const p = this.ship;
    const delta = distance(p, this.aim) || 1;
    const heading = Math.atan2(this.aim.y - p.y, this.aim.x - p.x);
    const turn = heading - p.heading;
    p.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * tick * 20;
    const speed = clamp((delta - 119 * this.scale) * 5.5, -265, 720);
    p.vx += (Math.cos(heading) * speed - p.vx) * tick * 9;
    p.vy += (Math.sin(heading) * speed - p.vy) * tick * 9;
    p.x = clamp(p.x + p.vx * tick, -463, 463);
    p.y = clamp(p.y + p.vy * tick, 32 * this.scale - this.height, this.height - 32 * this.scale);
    if (this.laser) {
      this.lit += tick;
      this.cooldown = .38;
      this.energy = Math.max(0, this.energy - tick / 2.6);
      if (this.alert && distance(this.aim, this.earth) <= this.earth.r) this.pounce(this.earth, true);
      if (!this.energy) {
        this.spent = true;
        this.laser = false;
        this.emit('empty');
      }
    } else if (this.cooldown > 0) this.cooldown -= tick;
    else {
      this.energy = Math.min(1, this.energy + tick / 4.2);
      if (this.energy >= .3 && !this.firing) this.spent = false;
    }
  }

  setMood(mood, span) {
    this.mood = mood;
    this.span = this.left = span;
  }

  observe() {
    const other = this.worlds.filter(p => p !== this.earth && p !== this.target && !p.loose);
    const earthTurn = this.turns === 1 || this.target !== this.earth && this.random() < .32 + this.difficulty * .33;
    if (!this.rings && this.turns >= 2) this.target = this.worlds[3];
    else this.target = earthTurn || !other.length ? this.earth : other[Math.floor(this.random() * other.length)];
    this.setMood('watch', 2.15 - this.difficulty * 1.55 + this.random() * .85);
  }

  pounce(victim, bait = false) {
    this.victim = victim;
    this.bait = bait;
    this.strike = victim || { ...this.aim };
    this.side = Math.sign(this.strike.x) || 1;
    this.setMood('pounce', bait && victim === this.earth ? .46 : .29);
    this.emit('leap', this.strike);
  }

  swat() {
    this.turns++;
    this.setMood('recoil', .64);
    const p = this.victim;
    if (!p) {
      this.streak++;
      this.lures++;
      this.bonus += 100;
      this.emit('lure', this.strike, '+100');
      return;
    }
    this.strike = { x: p.x, y: p.y };
    this.victim = null;
    this.streak = 0;
    if (p === this.earth) {
      this.lose(this.bait ? 'laser' : 'paw');
      return;
    }
    if (this.tow === p) this.release();
    const angle = Math.atan2(-p.y, -p.x) + this.side * (.54 + this.random() * .56);
    const speed = (125 + this.difficulty * 88) * this.scale;
    p.vx = speed * Math.cos(angle);
    p.vy = speed * Math.sin(angle);
    p.loose = true;
    p.age = 0;
    this.emit('swat', p);
  }

  cat() {
    this.left -= tick;
    if (this.mood === 'wiggle' && this.laser && (this.lit >= .34 || (this.lit > .1 && this.left <= 0))) {
      const victim = this.worlds.find(p => distance(this.aim, p) < p.r + 14 * this.scale);
      this.pounce(victim, true);
    }
    if (this.left > 0) return;
    switch (this.mood) {
      case 'watch':
        if (this.target.name === 'Saturn' && !this.rings) {
          this.rings = true;
          this.setMood('rings', 2.45);
          this.emit('rings', this.target);
          break;
        }
        this.setMood('wiggle', 2.35 - this.difficulty * 1.21 + this.random() * .33);
        this.emit('alert', this.target);
        break;
      case 'wiggle': this.pounce(this.target); break;
      case 'pounce': this.swat(); break;
      case 'recoil':
        if (this.streak >= 3) {
          this.streak = 0;
          this.setMood('nap', 3.9);
          this.emit('nap');
        } else if (this.time > 24 && !this.boxed) {
          this.boxed = true;
          this.setMood('box', 3.7);
          this.emit('box');
        } else this.observe();
        break;
      default: this.observe();
    }
  }

  rescue(p, home) {
    p.angle = home.angle;
    p.x = home.x;
    p.y = home.y;
    p.loose = false;
    p.vx = p.vy = p.spin = 0;
    this.saves++;
    this.bonus += 250;
    this.release();
    this.emit('rescue', p, '+250');
  }

  drift(p) {
    p.age += tick;
    if (p === this.tow) {
      this.towing += tick;
      // Damped tractor spring, capped so a flick doesn't skip a collision.
      const pull = Math.min(10, 680 / (distance(p, this.aim) || 1));
      p.vx += ((this.aim.x - p.x) * pull - p.vx) * 23 * tick;
      p.vy += ((this.aim.y - p.y) * pull - p.vy) * 23 * tick;
    }
    p.x += p.vx * tick;
    p.y += p.vy * tick;
    p.spin += tick * (p.vx - p.vy) / 92;
    const wall = (key, velocity, limit) => {
      if (Math.abs(p[key]) <= limit - p.r) return;
      const sign = Math.sign(p[key]);
      p[key] = sign * (limit - p.r);
      p[velocity] = -sign * Math.abs(p[velocity]) * .94;
    };
    wall('x', 'vx', 500);
    wall('y', 'vy', this.height);
    if (rebound(p, this.sun)) this.emit('bump', p);
    for (const other of this.worlds) {
      if (p === other) continue;
      if (other === this.earth) {
        if (p.age > .72 && distance(p, other) < (p.r + other.r) * .86) {
          this.lose('collision', p.name);
          return;
        }
      } else if (rebound(p, other)) this.emit('bump', p);
    }
    if (this.tow === p && this.towing > .14 && this.dragged > 12 * this.scale) {
      const home = homeward(p);
      if (distance(p, home) < 25 * this.scale) this.rescue(p, home);
    }
  }

  lose(reason, planet) {
    this.phase = 'lost';
    this.reason = reason;
    this.collider = planet;
    this.emit('lost', this.earth);
  }

  step() {
    if (this.phase !== 'live') return;
    this.time += tick;
    for (const p of this.worlds) {
      if (p.loose) continue;
      p.angle += p.speed * tick;
      Object.assign(p, orbitPoint(p));
    }
    this.fly();
    this.cat();
    for (const p of this.worlds) {
      if (p.loose && this.phase === 'live') this.drift(p);
    }
    if (this.phase === 'live' && this.time >= duration - 1e-8) {
      this.time = duration;
      this.phase = 'won';
      this.emit('won', this.earth);
    }
  }
}
