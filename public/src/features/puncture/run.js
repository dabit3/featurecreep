// Distances are slate pixels; height is measured up from the roof at the arches.
export const bridges = [
  { x: 1160, name: 'Lock Bridge', limit: 46, span: 'pont' },
  { x: 2560, name: 'Iron Walk', limit: 36, span: 'iron' },
  { x: 3960, name: 'Crown Arch', limit: 28, span: 'pont' },
];
export const crests = [0, 1400, 2800, 4200];
export const lip = 4990;
export const radius = psi => 37 + .84 * psi;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const clearance = 84;
export const minimum = 12;
export const limitAt = (gate, spring) => gate.limit - (spring ? 6 : 0);
const charges = [58, 68, 78, 90];
const pitches = [
  [[0, 25], [160, 25], [370, 70], [610, 6], [730, 40], [905, 0]],
  [[0, 0], [136, 60], [240, 16], [390, 54], [600, -8], [745, 64], [925, 0]],
  [[0, 0], [145, 40], [258, 8], [450, 76], [700, 0], [815, 22], [910, 0]],
  [[0, 0], [155, 53], [386, -15], [530, -15], [700, 48], [790, 124]],
];
export const ridge = [[-1200, 25], ...pitches.flatMap((points, i) =>
  points.map(([x, y]) => [x + crests[i], y]))];

export function roof(x) {
  for (let i = 1; i < ridge.length; i++) {
    const [right, end] = ridge[i];
    if (x <= right) {
      const [left, start] = ridge[i - 1];
      return start + (end - start) * (x - left) / (right - left);
    }
  }
  return ridge.at(-1)[1];
}

export const stacks = [610, 2000, 3500, 4586].map(x => ({ x, top: roof(x) + 33 }));

// A round tyre touches the corner of a chimney before its centre reaches it.
export function contact(x, r) {
  const slate = roof(x);
  for (const stack of stacks) {
    const dx = Math.max(0, Math.abs(x - stack.x) - 31);
    if (dx < r) return Math.max(slate, stack.top - r + Math.sqrt(r * r - dx * dx));
  }
  return slate;
}

export class Run {
  constructor(spring = false, onEvent = () => {}) {
    this.spring = spring;
    this.onEvent = onEvent;
    this.phase = 'ready';
    this.pressure = 22;
    this.tide = this.elapsed = this.strokes = this.stalled = 0;
    this.cleared = this.clean = 0;
    this.passUntil = 0;
    this.charged = this.jammed = this.hit = false;
    this.x = this.speed = this.lift = this.spin = this.vy = 0;
    this.cooldown = this.finish = 0;
    this.impact = this.surge = this.hiss = 0;
    this.pumping = this.venting = false;
  }

  get bridge() { return bridges[this.cleared]; }
  get charge() { return charges[this.cleared]; }
  get limit() { return limitAt(this.bridge, this.spring); }
  get atBridge() { return this.bridge && this.x >= this.bridge.x - clearance; }
  get diameter() { return 2 * radius(this.pressure); }

  // The dial, instructions and actual collision all use the same targets.
  get goal() {
    if (!this.charged || !this.bridge) {
      return { low: this.charge, high: 100 };
    }
    if (this.bridge.x - this.x > 560) return { low: 24, high: 100 };
    return { low: minimum, high: this.limit };
  }

  press(action) {
    if (this.phase === 'ready' && action === 'pump') this.phase = 'playing';
    if (this.phase !== 'playing') return;
    if (action === 'pump') {
      if (this.pumping) return;
      this.pumping = true;
      if (!this.venting && this.cooldown <= .18) this.stroke();
    } else {
      if (!this.venting) {
        this.pressure = Math.max(0, this.pressure - 4);
        this.hiss = 1;
        this.onEvent('vent');
      }
      this.venting = true;
    }
  }

  release(action) {
    if (action === 'pump') this.pumping = false;
    if (action === 'vent') this.venting = false;
  }

  stroke() {
    this.pressure = Math.min(100, this.pressure + 11);
    this.tide += this.spring ? 2.6 : 2.25;
    this.strokes++;
    this.cooldown = .355;
    this.surge = 1;
    if (this.charged && !this.atBridge) this.vy = Math.max(this.vy, 115);
    this.onEvent('pump');
    if (this.tide >= 100) this.end('lost');
  }

  end(phase) {
    this.phase = phase;
    this.tide = Math.min(100, this.tide);
    this.pumping = this.venting = false;
    this.onEvent(phase);
  }

  advance(dt) {
    // Resolve the arch faces and steep roof edges even on a slow phone.
    while (dt > 0) {
      const step = Math.min(dt, 1 / 120);
      this.tick(step);
      dt -= step;
    }
  }

  tick(dt) {
    if (this.phase === 'ready') return;
    this.impact = Math.max(0, this.impact - 4 * dt);
    this.surge = Math.max(0, this.surge - 2.9 * dt);
    this.hiss = Math.max(0, this.hiss - 3 * dt);
    if (this.phase !== 'playing') {
      this.finish += dt;
      if (this.phase === 'won') this.tide = Math.max(0, this.tide - dt * 48);
      return;
    }

    this.elapsed += dt;
    this.cooldown -= dt;
    if (this.pumping && !this.venting && this.cooldown <= 0) {
      this.stroke();
      if (this.phase === 'lost') return;
    }
    const leak = 1.3 + .012 * this.pressure + (this.spring ? .7 : 0);
    this.pressure = Math.max(0, this.pressure - dt * (leak + (this.venting ? 34 : 0)));
    if (this.venting) this.hiss = 1;
    this.stalled = this.speed < 12 ? this.stalled + dt : 0;
    this.tide += dt * ((this.spring ? 1.22 : 1) + 4 * clamp((this.stalled - 2) / 3));
    if (this.tide >= 100) return this.end('lost');

    const gate = this.bridge;
    const p = this.pressure;
    if (!this.charged && p >= this.charge) {
      this.charged = true;
      this.speed = Math.max(this.speed, 120);
      this.vy = 160 + .5 * p;
      this.onEvent('roll');
    }
    const r = radius(p);
    const slope = (contact(this.x + 1, r) - contact(this.x - 1, r)) / 2;
    const rolling = p >= minimum && !this.jammed;
    const target = rolling ? 153 + p * 2 - 70 * slope : 0;
    this.speed += (target - this.speed) * dt * (rolling ? 3.5 : 8);
    let next = this.x + this.speed * dt;
    if (!this.charged && next >= crests[this.cleared]) {
      next = crests[this.cleared];
      this.speed = 0;
    }

    if (gate && next >= gate.x - clearance) {
      // The slate path bends under the arch. Inflating inside can wedge
      // the moon again before its trailing edge clears the far side.
      if (this.diameter > 2 * radius(this.limit)) {
        if (!this.jammed) {
          this.impact = 1;
          this.hit = this.jammed = true;
          this.onEvent('jam');
        }
        next = Math.max(this.x, gate.x - clearance);
        this.speed = this.lift = this.vy = 0;
      } else {
        this.jammed = false;
      }
      if (next >= gate.x + clearance) {
        this.cleared++;
        if (!this.hit) {
          this.clean++;
          this.passUntil = this.elapsed + 1.25;
        }
        this.onEvent(this.hit ? 'free' : 'clean');
        this.hit = this.charged = false;
      }
    }
    const travel = next - this.x;
    this.spin += travel / r;
    // Track height relative to the contact point so the rubber expands
    // from the slates instead of disappearing into them on inflation.
    this.lift += contact(this.x, r) - contact(next, r);
    this.x = next;
    this.vy -= dt * (780 - p * 3.3);
    this.lift += this.vy * dt;
    if (this.atBridge) this.lift = Math.min(this.lift, 2 * radius(this.limit) - this.diameter);
    if (this.lift <= 0) {
      const impact = this.speed * slope - this.vy;
      this.lift = 0;
      this.vy = this.speed * slope;
      if (impact > 73 && !this.atBridge) {
        this.vy += impact * (.17 + p * .004);
        this.impact = clamp(impact / 240);
        this.onEvent('bounce');
      }
    }

    if (next >= lip && p >= 90) this.end('won');
    else if (next >= lip) {
      this.x = lip;
      this.speed = 0;
    }
  }
}

export function command(key) {
  return ({
    ' ': 'pump', arrowup: 'pump', arrowright: 'pump', w: 'pump',
    arrowdown: 'vent', arrowleft: 'vent', s: 'vent', v: 'vent',
    escape: 'pause', p: 'pause', m: 'sound', r: 'retry', '?': 'guide',
  })[key.toLowerCase()];
}

// Pair a held action with its physical release even if the modifiers change.
export function keyId({ code, key }) {
  return code && code !== 'Unidentified' ? code : key.toLowerCase();
}
