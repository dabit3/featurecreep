// Positions are fractions of the open water, velocities are CSS pixels per second.
export const basins = [
  {
    name: 'Moonwake', numeral: 'I', art: 'moonwake', seconds: 75, fog: .74, current: 0,
    condition: 'Still water',
    stars: [[.12, .44], [.31, .14], [.49, .36], [.696, .19], [.85, .52]],
    obstacles: [
      ['reeds', .015, .34], ['bloom', .235, .63], ['lily', .284, .68],
      ['stone', .414, .055], ['log', .623, .525, .085],
      ['bloom', .78, .74], ['stone', .958, .42],
    ],
  },
  {
    name: 'Aurora Veil', numeral: 'II', art: 'veil', seconds: 52, fog: 1, current: 32,
    condition: 'Crosscurrents',
    stars: [[.155, .18], [.32, .565], [.525, .125], [.725, .65], [.864, .344]],
    obstacles: [
      ['stone', .082, .52], ['bloom', .31, .18], ['lily', .28, .27],
      ['reeds', .185, .76], ['log', .375, .405, .125], ['stone', .5, .565],
      ['reeds', .645, .27], ['lily', .7, .29], ['log', .8, .46, .095],
      ['bloom', .91, .655], ['stone', .942, .1],
    ],
  },
  {
    name: 'Starfall', numeral: 'III', art: 'starfall', seconds: 36, fog: 1.28, current: 52,
    condition: 'Heavy mist · swift water',
    stars: [[.136, .5], [.344, .16], [.444, .51], [.69, .122], [.824, .676]],
    obstacles: [
      ['reeds', .1, .23], ['bloom', .167, .27], ['stone', .22, .615],
      ['log', .28, .38, .135], ['bloom', .34, .76], ['lily', .39, .72],
      ['stone', .504, .16], ['reeds', .518, .23], ['lily', .54, .42],
      ['bloom', .59, .39], ['log', .681, .568, .1], ['stone', .665, .795],
      ['lily', .8, .255], ['log', .85, .42, .08], ['reeds', .958, .6],
    ],
  },
];

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function waterBounds(w, h) {
  const tall = w / h <= .92;
  const top = tall ? .24 : .35;
  const bottom = h < 480 ? .866 : .9;
  const edge = tall ? .06 : .09;
  const size = clamp(Math.min(w / 1180, h / 710), .52, 1.6);
  return {
    w, h, tall, size, left: w * edge, top: top * h, width: w * (1 - 2 * edge),
    height: (bottom - top) * h, dock: { x: tall ? .785 : .848, y: .032 },
    lantern: { x: w * (tall ? .807 : .839), y: h * (tall ? .194 : .313) },
    radius: Math.max(24, 41 * size), speed: Math.max(250, (w + h) * .318),
  };
}

export function onLake(field, point) {
  return { x: field.left + point.x * field.width, y: field.top + point.y * field.height };
}

// A flick sets a direction, not a destination to slow down for.
export function flickInput(x, y, duration) {
  return duration < 240 && Math.hypot(x, y) > 36 ? { x, y, dash: true } : null;
}

const radii = { reeds: [38, 22], lily: [29, 17], bloom: [43, 25], stone: [37, 19], log: [59, 19] };

export class Crossing {
  constructor(index, field) {
    this.index = index;
    this.field = field;
    this.basin = basins[index];
    this.stars = this.basin.stars.map(([x, y]) => ({ x, y, caught: false, charge: 0 }));
    this.obstacles = this.basin.obstacles.map(([type, x, y, drift = 0]) => ({
      type, x, y, home: x, drift, radii: radii[type],
    }));
    this.phase = 'ready';
    this.destination = null;
    this.elapsed = this.count = this.churn = this.stroke = this.cooldown = 0;
    this.skater = { x: .5, y: .698, vx: 0, vy: 0, heading: 0 };
  }

  get remaining() { return this.basin.seconds - this.elapsed; }
  get speed() { return Math.hypot(this.skater.vx, this.skater.vy) / this.field.speed; }
  get clearRadius() { return this.field.size * (58 + 148 * Math.min(1.25, this.speed)); }

  distance(point) {
    return Math.hypot((point.x - this.skater.x) * this.field.width, (point.y - this.skater.y) * this.field.height);
  }

  get guideGoal() {
    if (this.count === 5) return this.field.dock;
    if (this.count) return null;
    return this.stars.reduce((a, b) => this.distance(a) < this.distance(b) ? a : b);
  }

  targetAt(x, y) {
    const f = this.field;
    if (this.count === 5 && Math.hypot(x - f.lantern.x, y - f.lantern.y) <= f.radius * 1.5) return f.dock;
    // The pulsing chevron can be closer to a different star on short screens.
    const goal = this.guideGoal;
    if (goal) {
      const center = onLake(f, goal);
      const arrowY = center.y - f.radius * 1.13 - 8;
      if (Math.abs(x - center.x) <= 14 && Math.abs(y - arrowY) <= 9 + f.radius * .09) return goal;
    }
    return { x: clamp((x - f.left) / f.width, 0, 1), y: clamp((y - f.top) / f.height, 0, 1) };
  }

  glideTo(point) {
    const f = this.field;
    const goals = this.count === 5 ? [f.dock] : this.stars.filter(star => !star.caught);
    let radius = f.radius * 1.25 + 12;
    this.destination = point;
    for (const goal of goals) {
      const gap = Math.hypot((goal.x - point.x) * f.width, (goal.y - point.y) * f.height);
      if (gap < radius) {
        radius = gap;
        this.destination = goal;
      }
    }
    // Stop pushing if a log or bank keeps the target out of reach.
    this.glideUntil = this.elapsed + 3.5;
  }

  current(y) {
    return this.basin.current * this.field.size * Math.sin(y * 9 + this.elapsed * .38);
  }

  advance(seconds, input, emit) {
    if (this.phase !== 'playing') return;
    this.elapsed = Math.min(this.basin.seconds, this.elapsed + seconds);
    if (!this.remaining) {
      this.phase = 'lost';
      emit('lost');
      return;
    }
    if (input.target || input.x || input.y || input.brake) this.destination = null;
    if (this.destination) input = { ...input, target: this.destination };
    // Substep fast dashes so the feet can't skip a rock on a slow frame.
    const dt = Math.min(.2, seconds);
    const steps = Math.ceil(dt * 90);
    for (let n = 0; n < steps && this.phase === 'playing'; n++) {
      this.move(dt / steps, input, emit, n === 0);
    }
    if (this.destination) {
      if (this.phase !== 'playing' || this.destination.caught || this.distance(this.destination) <= 6) this.destination = null;
      else if (this.elapsed >= this.glideUntil) {
        this.destination = null;
        emit('bump');
      }
    }
  }

  move(dt, input, emit, first) {
    const s = this.skater, f = this.field;
    const dx = input.target ? (input.target.x - s.x) * f.width : input.x;
    const dy = input.target ? (input.target.y - s.y) * f.height : input.y;
    const distance = Math.hypot(dx, dy);
    const steering = distance > (input.target ? 6 : 0) && !input.brake;
    const dash = first && input.dash;
    this.cooldown -= dt;
    this.stroke = Math.max(0, this.stroke - dt / .34);
    if (steering) {
      const ux = dx / distance, uy = dy / distance;
      const fromRest = this.speed < .08 && !input.target && input.press;
      const max = f.speed * (dash ? 1.48 : fromRest ? .62 : 1);
      const cap = input.target ? Math.min(max, distance * 6.4) : max;
      if (dash || (first && input.press) || this.cooldown <= 0) {
        s.vx = ux * cap;
        s.vy = uy * cap;
        this.cooldown = .34;
        this.stroke = cap / f.speed;
        if (this.stroke > .12) emit('stroke');
      } else {
        const turn = 1 - Math.exp(-dt * 17);
        const pace = Math.min(cap, Math.hypot(s.vx, s.vy));
        s.vx += (ux * pace - s.vx) * turn;
        s.vy += (uy * pace - s.vy) * turn;
      }
    }
    const drag = input.brake ? 28 : steering ? 3.8 : input.target || this.near ? 24 : 7;
    s.vx *= Math.exp(-dt * drag);
    s.vy *= Math.exp(-dt * drag);
    if (this.speed > .035) {
      const angle = Math.atan2(s.vx, -s.vy) - s.heading;
      s.heading += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 19));
    } else if (!steering) {
      s.vx = s.vy = 0;
    }
    const drift = this.current(s.y) * (input.brake ? .12 : 1);
    s.x += (s.vx + drift) * dt / f.width;
    s.y += s.vy * dt / f.height;
    this.collide(emit);
    const bank = Math.max(0, s.y - .55) * .41;
    s.x = clamp(s.x, bank, 1 - bank);
    s.y = clamp(s.y, 0, 1);
    this.churn = Math.max(this.churn * Math.exp(-3 * dt), Math.min(1, this.speed * 1.26));
    this.near = this.stars.find(star => !star.caught && this.distance(star) < f.radius);
    for (const star of this.stars) {
      if (star.caught) continue;
      if (star !== this.near || this.speed > .15) {
        star.charge = 0;
        continue;
      }
      // The reflection draws a slowing strider in; racing through never counts.
      if (!steering) {
        s.x += (star.x - s.x) * (1 - Math.exp(-dt * 3));
        s.y += (star.y - s.y) * (1 - Math.exp(-dt * 3));
      }
      if (this.churn > .26) continue;
      star.charge = Math.min(1, star.charge + dt * 3.6);
      if (star.charge === 1) {
        star.caught = true;
        this.near = null;
        this.count++;
        emit('star', star);
      }
    }
    if (this.count === this.stars.length && this.distance(f.dock) < f.radius * 1.2) {
      this.phase = 'won';
      emit('won');
    }
  }

  collide(emit) {
    const s = this.skater, f = this.field;
    for (const obstacle of this.obstacles) {
      const { home, drift, radii } = obstacle;
      obstacle.x = home + drift * Math.sin(this.elapsed * .64 + obstacle.y * 12);
      const rx = radii[0] * f.size, ry = radii[1] * f.size;
      const dx = (s.x - obstacle.x) * f.width / rx, dy = (s.y - obstacle.y) * f.height / ry;
      const distance = Math.hypot(dx, dy);
      if (distance >= 1) continue;
      const angle = Math.atan2(dy, dx);
      const nx = Math.cos(angle), ny = Math.sin(angle);
      s.x = obstacle.x + nx * rx / f.width;
      s.y = obstacle.y + ny * ry / f.height;
      const into = nx * s.vx + ny * s.vy;
      if (into >= 0) continue;
      if (into < -f.speed * .33) emit('bump');
      s.vx -= 1.22 * into * nx;
      s.vy -= 1.22 * into * ny;
    }
  }
}
