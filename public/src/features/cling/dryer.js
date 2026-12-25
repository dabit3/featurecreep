export const radius = 300;
export const cycles = [
  { name: 'Warm Spin', seconds: 30, spin: .63, pieces: 8, pace: .74 },
  { name: 'Permanent Press', seconds: 25, spin: -.83, pieces: 10, pace: 1.12 },
  { name: 'Heavy Load', seconds: 20, spin: 1.04, pieces: 12, pace: 1.38 },
];

// Radians clockwise from 3 o'clock. These are the four fins on the drum texture.
const fins = [-Math.PI / 2, Math.PI / 6, Math.PI / 2, 5 * Math.PI / 6];
const clothes = [
  // sprite, mass, size, initial position, velocity
  ['scarf', 21, 128, -80, -156, -126, -265],
  ['tee', 29, 130, -211, 43, -32, -121],
  ['hoodie', 46, 145, 171, -91, 80, -78],
  ['jeans', 51, 158, -95, 115, 85, -40],
  ['towel', 35, 148, 3, 217, -80, -70],
  ['mint', 38, 143, -148, 183, -81, -20],
  ['pink', 26, 137, 129, 192, -18, 52],
  ['tee', 29, 121, 218, 65, -105, 24],
  ['jeans', 51, 155, -31, -42, -130, 30],
  ['hoodie', 46, 150, -130, -100, 190, -130],
  ['towel', 35, 151, 88, -199, -164, -51],
  ['jeans', 51, 161, 175, 28, 28, -63],
];

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const turn = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function wall(angle, rotation) {
  let edge = 254;
  for (const fin of fins) {
    const delta = Math.abs(turn(angle - rotation - fin));
    if (delta < .24) edge -= 16 * (1 + Math.cos(delta * Math.PI / .24));
  }
  return edge;
}

function place(sock, rotation) {
  const r = wall(sock.angle, rotation);
  sock.x = Math.cos(sock.angle) * r;
  sock.y = Math.sin(sock.angle) * r;
}

function tumble(piece, dt, spin, rotation) {
  piece.cool = Math.max(0, piece.cool - dt);
  piece.tilt += piece.roll * dt;
  const direction = Math.sign(spin);
  if (piece.fin !== null) {
    const a = rotation + piece.fin + direction * .105;
    piece.x = piece.ride * Math.cos(a);
    piece.y = piece.ride * Math.sin(a);
    if (piece.y < -piece.release) {
      piece.fin = null;
      piece.vx = -piece.y * spin - piece.x * .83;
      piece.vy = piece.x * spin * .64;
      piece.roll = spin * 2.8;
    }
    return;
  }
  piece.vy += (535 + piece.mass * 2) * dt;
  piece.x += piece.vx * dt;
  piece.y += piece.vy * dt;
  const distance = Math.hypot(piece.x, piece.y);
  const r = radius - piece.size * .32;
  if (distance >= r) {
    const nx = piece.x / distance, ny = piece.y / distance;
    const radial = piece.vx * nx + piece.vy * ny;
    const speed = (piece.vy * nx - piece.vx * ny) * .83 + spin * r * .12;
    piece.x = nx * r;
    piece.y = ny * r;
    piece.vx = -ny * speed - nx * Math.abs(radial) * .29;
    piece.vy = nx * speed - ny * Math.abs(radial) * .29;
    piece.roll = speed / 75;
  }
  if (piece.y < 0 || distance < 162 || piece.cool) return;
  const angle = Math.atan2(piece.y, piece.x);
  for (const fin of fins) {
    const delta = turn(angle - rotation - fin) * direction;
    if (delta >= 0 && delta < .16) {
      piece.fin = fin;
      piece.ride = clamp(distance, 174, r);
      break;
    }
  }
}

// Soft collisions let the sprites overlap into a heap without sharing a center.
function separate(a, b) {
  const d = dist(a, b);
  const overlap = (a.size + b.size) * .29 - d;
  if (overlap <= 0 || d === 0) return;
  const x = (b.x - a.x) / d, y = (b.y - a.y) / d;
  const approach = Math.max(0, (a.vx - b.vx) * x + (a.vy - b.vy) * y);
  function push(piece, amount) {
    piece.x += x * amount * overlap;
    piece.y += y * amount * overlap;
    piece.vx += x * amount * approach;
    piece.vy += y * amount * approach;
  }
  if (a.fin === null) push(a, b.fin === null ? -.5 : -1);
  if (b.fin === null) push(b, a.fin === null ? .5 : 1);
}

export class Dryer {
  constructor(emit = () => {}, random = Math.random) {
    this.emit = emit;
    this.random = random;
    this.reset();
  }

  reset() {
    this.score = this.time = this.pairs = 0;
    this.load(0);
    this.phase = 'ready';
  }

  load(index) {
    this.phase = 'playing';
    this.cycle = cycles[index];
    this.remaining = this.cycle.seconds;
    this.rotation = index === 0 ? -.26 : this.random() * Math.PI;
    this.grace = this.strain = this.weight = this.burst = this.recovery = 0;
    this.aim = null;
    this.sock = { angle: index === 1 ? -.47 : -2.7, grip: true, speed: 0, vx: 0, vy: 0 };
    place(this.sock, this.rotation);
    this.mate = { x: index === 1 ? -76 : 76, y: 72, vy: -38, tilt: .29, buried: false };
    this.pile = clothes.slice(0, this.cycle.pieces).map(([sprite, mass, size, x, y, vx, vy], i) => ({
      sprite, size, mass, x, y, vx, vy, tilt: Math.sin(i * 5 - 1) * .82,
      roll: vx / 85, fin: null, cool: 0, release: 46 + this.random() * 129, stuck: false,
    }));
    this.attached = [];
  }

  start() {
    if (this.phase !== 'ready') return;
    this.phase = 'playing';
    this.emit('start');
  }

  aimAt(x, y) {
    if (this.phase !== 'playing') return;
    // The rim is a destination; tapping inside lines up a vertical dive.
    const rim = Math.hypot(x, y) > 191 && dist({ x, y }, this.mate) > 52;
    this.aim = rim ? Math.atan2(y, x) : -Math.acos(clamp(x / 243, -1, 1));
  }

  get linedUp() {
    return this.sock.y < -68 && Math.abs(this.mate.x - this.sock.x) < 88;
  }

  release() {
    const s = this.sock;
    s.grip = false;
    s.vx = -s.x * (s.y > 0 ? 1.04 : .12);
    s.vy = s.y > 180 ? -175 : 92;
    s.speed = 0;
    this.aim = null;
    this.strain = 0;
  }

  shake() {
    if (this.phase !== 'playing' || (!this.sock.grip && !this.weight)) return;
    const aligned = this.linedUp;
    this.release();
    // A lined-up dive gets a short sideways tug from the other sock's charge.
    if (aligned) this.sock.vx = (this.mate.x - this.sock.x) * 1.28;
    this.attached.forEach((piece, i) => {
      const a = this.sock.angle + Math.PI + (i % 2 ? 1 : -1) * (1.12 - .14 * i);
      piece.stuck = false;
      piece.cool = .9;
      piece.vx = Math.cos(a) * 455;
      piece.vy = Math.sin(a) * 455 - 235;
      piece.roll = i % 2 ? 7 : -7;
    });
    this.attached.length = 0;
    this.weight = 0;
    this.grace = .87;
    this.burst = .82;
    this.emit('shake');
  }

  moveSock(dt, steer) {
    const s = this.sock;
    const burden = Math.min(1, this.weight / 100);
    if (steer) this.aim = null;
    if (!s.grip) {
      s.vy += (1140 + this.weight * 3) * dt;
      if (this.aim !== null) steer = clamp((243 * Math.cos(this.aim) - s.x - s.vx * .25) / 85, -1, 1);
      else if (!steer && this.burst && Math.abs(this.mate.x - s.x) < 96) {
        steer = clamp((this.mate.x - s.x - s.vx * .17) / 116, -.47, .47);
      }
      s.vx = clamp(s.vx + steer * 1090 * dt, -290, 290);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.angle = Math.atan2(s.y, s.x);
      if (Math.hypot(s.x, s.y) >= wall(s.angle, this.rotation)) {
        if (s.vy > 0 && s.y >= 0 && this.grace < .67) {
          s.grip = true;
          place(s, this.rotation);
          this.emit('land');
        } else if (Math.hypot(s.x, s.y) > 254) {
          s.x = Math.cos(s.angle) * 254;
          s.y = Math.sin(s.angle) * 254;
        }
      }
      return;
    }
    const slip = burden * burden * Math.cos(s.angle) * 1.16;
    const speed = 2.93 - 1.84 * burden;
    const drive = this.aim === null
      ? this.cycle.spin + steer * speed
      : clamp(turn(this.aim - s.angle) * 10, -speed, speed);
    s.speed += (drive + slip - s.speed) * (1 - Math.exp(-dt * 17));
    s.angle = turn(s.angle + s.speed * dt);
    place(s, this.rotation);
    if (this.weight >= 100 && s.y < 163 && !this.recovery) {
      this.strain += dt;
      if (this.strain >= .28) {
        this.release();
        this.recovery = 1;
        this.emit('slip');
      }
    } else this.strain = 0;
  }

  moveLaundry(dt) {
    const { spin, pace } = this.cycle;
    const t = (this.cycle.seconds - this.remaining) * pace;
    const m = this.mate;
    // The bed rolls from side to side. A passing lifter tosses the twin clear.
    const bed = 151 + 26 * Math.sin(t * 2.1);
    m.x = Math.sign(spin) * (112 * Math.sin(.75 - t) + 17 * Math.sin(t * 2.2));
    m.vy += dt * 600;
    m.y = Math.min(bed, m.y + m.vy * dt);
    if (m.y >= bed) {
      m.vy = 0;
      if (fins.some(fin => Math.abs(turn(this.rotation + fin - Math.atan2(m.y, m.x))) < .1)) {
        m.vy = -335 - this.random() * 120;
      }
    }
    m.tilt = .39 * Math.sin(t * 2 + .8) + m.vy * .001;
    for (const piece of this.pile) {
      if (!piece.stuck) tumble(piece, dt, spin, this.rotation);
    }
    for (let i = 0; i < this.pile.length; i++) {
      if (this.pile[i].stuck) continue;
      for (let j = 0; j < i; j++) {
        if (!this.pile[j].stuck) separate(this.pile[i], this.pile[j]);
      }
    }
    // Several neighbors can squeeze a loose item through the rim in one step.
    for (const p of this.pile) {
      if (p.stuck) continue;
      const d = Math.hypot(p.x, p.y), limit = radius - p.size * .21;
      if (d > limit) {
        p.x *= limit / d;
        p.y *= limit / d;
      }
    }
  }

  contacts(dt) {
    const { sock, mate } = this;
    let buried = false;
    for (const piece of this.pile) {
      if (piece.stuck) continue;
      const distance = dist(piece, sock);
      if (distance < piece.size * .33 + 30) {
        if (this.burst && !piece.cool) {
          piece.fin = null;
          piece.cool = .5;
          piece.vx = piece.x > sock.x ? 375 : -375;
          piece.vy = -252;
          piece.roll = piece.vx / 65;
          this.emit('scatter');
        } else if (!this.grace && !piece.cool && this.weight < 100) {
          piece.stuck = true;
          piece.fin = null;
          this.attached.push(piece);
          this.weight += piece.mass;
          this.emit('cling');
          continue;
        }
      }
      if (dist(piece, mate) < piece.size * .33 + 25) buried = true;
    }
    if (mate.buried !== buried) {
      mate.buried = buried;
      this.emit(buried ? 'buried' : 'clear');
    }
    let trail = sock;
    for (const [index, piece] of this.attached.entries()) {
      const d = Math.max(1, dist(piece, trail));
      const pull = (d - 44) / d;
      piece.vx = (piece.vx + (trail.x - piece.x) * pull * 125 * dt) * Math.exp(-13 * dt);
      piece.vy = (piece.vy + ((trail.y - piece.y) * pull * 125 + 1450) * dt) * Math.exp(-13 * dt);
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      const scale = Math.min(1, (235 - index * 32) / Math.hypot(piece.x, piece.y));
      piece.x *= scale;
      piece.y *= scale;
      piece.tilt += (piece.vx / 325 - piece.tilt) * dt * 6;
      trail = piece;
    }
    if (!buried && this.weight < 100 && dist(sock, mate) < 65) {
      this.pairs++;
      this.score += 1000 + Math.ceil(this.remaining * 50) + (this.burst && !sock.grip ? 250 : 0);
      this.phase = 'paired';
      this.celebrate = 1.2;
      this.emit('match');
    }
  }

  step(dt, steer = 0) {
    if (this.phase === 'paired') {
      this.celebrate -= dt;
      if (this.celebrate <= 0) {
        if (this.pairs === cycles.length) this.phase = 'won';
        else this.load(this.pairs);
        this.emit(this.phase === 'won' ? 'win' : 'cycle');
      }
      return;
    }
    if (this.phase !== 'playing') return;
    this.time += dt;
    this.remaining -= dt;
    if (this.remaining < 1e-8) this.remaining = 0;
    if (!this.remaining) {
      this.phase = 'lost';
      this.emit('buzzer');
      return;
    }
    this.grace = Math.max(0, this.grace - dt);
    this.burst = Math.max(0, this.burst - dt);
    this.recovery = Math.max(0, this.recovery - dt);
    this.rotation += this.cycle.spin * dt;
    this.moveSock(dt, steer);
    this.moveLaundry(dt);
    this.contacts(dt);
  }
}
