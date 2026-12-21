export const pigments = [
  { name: 'Red', hex: '#ff3658' }, { name: 'Green', hex: '#3afe80' },
  { name: 'Blue', hex: '#408aff' }, { name: 'Cyan', hex: '#00ecff' },
  { name: 'Magenta', hex: '#ff3fe6' }, { name: 'Yellow', hex: '#ffdc30' },
];

export const step = 1 / 120;
export const tile = 72;
export const radius = 26;
const pull = 218;
const speed = 334;
const approach = (v, target, amount) => v + Math.sign(target - v) * Math.min(Math.abs(target - v), amount);

// Coordinates are in screen pixels at design scale. Each run starts on the first bank.
function course(rush) {
  let x = 0;
  return [0, 3, 1, 4, 2, 5, -1].map((ink, i) => {
    const end = x + [6, 5, 6, 6, 5, 6, 7][i] * tile;
    const lip = end + [4, 5, 4, 6, 5, 4, 0][i] * tile;
    const bank = { x, end, lip, y: [0, -65, 32, -56, 12, -85, -120][i], ink,
      high: i === 2 || i === 4 || (rush && i % 2 === 1) };
    x = lip + [82, 145, 100, 158, 112, 140, 0][i] + (rush ? 18 : 0);
    return bank;
  });
}

export function carrier(bank, t) {
  const angle = t * 2.3 + bank.ink;
  return {
    x: bank.end - 102 + Math.sin(angle) * (bank.ink === 0 ? 13 : 53),
    y: bank.y - (bank.high ? 277 : 105) + Math.sin(angle * 1.55) * (bank.high ? 20 : 42),
  };
}

export class Run {
  constructor(rush = false) {
    this.rush = rush;
    this.banks = course(rush);
    this.index = 0;
    this.painted = 0;
    this.ink = -1;
    this.time = 0;
    this.started = false;
    this.outcome = '';
    this.wall = -183;
    this.x = 146;
    this.y = 0;
    this.vx = this.vy = 0;
    this.face = 1;
    this.grounded = true;
    this.edgeJump = false;
    this.jumpBuffer = this.pullBuffer = 0;
    this.stun = this.falls = 0;
    this.events = [];
  }

  get bank() { return this.banks[this.index]; }
  get rebuilt() { return this.painted > this.index; }
  get lead() { return this.x - radius - this.wall; }
  get thief() { return carrier(this.bank, this.time); }
  get reachable() {
    if (this.rebuilt || this.ink >= 0 || this.outcome || this.stun) return false;
    const thief = this.thief;
    return Math.hypot(this.x - thief.x, this.y - radius - thief.y) <= pull;
  }

  emit(kind, x = this.x, y = this.y, ink = this.bank.ink) {
    this.events.push({ kind, x, y, ink });
  }

  jump() {
    if (this.outcome) return;
    this.started = true;
    this.jumpBuffer = .14;
  }

  pulse() {
    if (this.outcome || this.stun > 0 || this.rebuilt) return;
    this.started = true;
    if (this.ink >= 0) {
      this.painted++;
      this.emit('build', this.bank.end, this.bank.y);
      this.ink = -1;
    } else {
      this.pullBuffer = .32;
      if (this.reachable) this.steal();
    }
  }

  steal() {
    const target = this.thief;
    this.ink = this.bank.ink;
    this.pullBuffer = 0;
    this.emit('steal', target.x, target.y);
  }

  land() {
    this.grounded = true;
    this.edgeJump = false;
    this.y = this.bank.y;
    this.vy = 0;
    this.emit('land');
  }

  advance(direction) {
    if (this.outcome || (!this.started && !direction)) return;
    this.started = true;
    this.time += step;
    const pace = (this.rush ? 125 : 62) + 9 * this.index;
    this.wall = Math.max(this.wall + pace * step, this.x - (this.rush ? 322 : 395));
    const bank = this.bank;
    const next = this.banks[this.index + 1];
    const edge = this.rebuilt ? bank.lip : bank.end;
    this.stun = Math.max(0, this.stun - step);
    if (!this.stun) {
      if (this.jumpBuffer > 0 && this.grounded) {
        // A single pointer can release Right at the lip, then click Jump.
        this.edgeJump = !direction && this.rebuilt && edge - this.x <= 24;
        this.jumpBuffer = 0;
        this.vy = -786;
        this.grounded = false;
        this.emit('jump');
      }
      if (direction) this.edgeJump = false;
      const steer = this.edgeJump ? 1 : direction;
      if (steer) this.face = steer;
      this.vx = approach(this.vx, speed * steer, step * (this.grounded ? 2900 : 2050));
    }
    this.jumpBuffer -= step;
    this.x += step * this.vx;
    // A ground grip at broken edges gives thumbs time to switch to Jump.
    if (this.x > edge - 7 && (this.grounded || !this.rebuilt)) {
      this.x = edge - 7;
      this.vx = Math.min(0, this.vx);
    }
    if (this.x < bank.x + 6) {
      this.x = bank.x + 6;
      this.vx = Math.max(0, this.vx);
    }
    if (!this.grounded) {
      const lastY = this.y;
      this.vy += 2050 * step;
      this.y += step * this.vy;
      if (this.vy >= 0 && lastY <= bank.y && this.y >= bank.y && this.x <= edge + 14) {
        this.land();
      } else if (this.rebuilt && this.x >= next.x - 16 && this.y >= next.y) {
        if (lastY <= next.y && this.vy >= 0) {
          this.index++;
          this.x = Math.max(next.x + 6, this.x);
          this.land();
        } else {
          this.x = next.x - 16;
          this.vx = 0;
        }
      }
      if (this.y > bank.y + 225) {
        this.falls++;
        this.x = edge - 75;
        this.vx = 0;
        this.stun = .18;
        this.land();
        this.emit('fall');
      }
    }
    if (this.pullBuffer > 0 && this.reachable) this.steal();
    this.pullBuffer -= step;
    if (this.lead <= 0) {
      this.outcome = 'deleted';
      this.emit('deleted');
    } else if (this.index === pigments.length) {
      this.outcome = 'restored';
      this.vx = 0;
      this.emit('restored');
    } else if (!this.rebuilt && this.ink < 0 && !this.stun) {
      const thief = this.thief;
      if (Math.hypot(this.x - thief.x, this.y - radius - thief.y) < 52) {
        this.vx = -395;
        this.stun = .21;
        this.emit('bump');
      }
    }
  }
}
