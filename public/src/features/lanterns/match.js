export const courtyards = [
  {
    name: 'Cedar Veranda', art: 'cedar', duration: 18, direction: 1,
    wicks: [[.141, .51], [.368, .604], [.632, .535], [.859, .587]],
    portrait: [.424, .615, .403, .59],
  },
  {
    name: 'Koi Bridge', art: 'bridge', duration: 16, direction: -1,
    wicks: [[.15, .61], [.347, .465], [.65, .598], [.856, .484]],
    portrait: [.618, .406, .595, .387],
  },
  {
    name: 'Moon Gate', art: 'gate', duration: 14, direction: 1,
    wicks: [[.116, .454], [.313, .622], [.681, .454], [.888, .61]],
    portrait: [.381, .62, .411, .637],
  },
];

export const strengths = ['Light air', 'Gentle breeze', 'Brisk gust', 'Fierce gale'];
export const cupLength = 1.6;
export const cupRecovery = 4.5;
const rate = 120;
const flip = 5 * rate;
const hold = .75 * rate;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function layout(court, width, height) {
  const portrait = width < height * .87;
  const size = portrait ? Math.min(width * .291, height * .173) : Math.min(width * .161, height * .241);
  const radius = clamp(size * .287, 23, 68);
  const anchors = court.wicks.map(([x, y], i) => ({
    x: width * (portrait ? [.166, .379, .621, .834][i] : x),
    y: height * (portrait ? court.portrait[i] : y),
  }));
  const speed = clamp(width * .298, height * .24, height * .65);
  return { width, height, portrait, size, radius, anchors, speed };
}

export class Match {
  constructor(index, width, height) {
    this.index = index;
    this.court = courtyards[index];
    this.field = layout(this.court, width, height);
    this.phase = 'ready';
    this.ticks = 0;
    this.fraction = 0;
    this.lit = [0, 0, 0, 0];
    this.count = 0;
    this.holding = -1;
    this.progress = 0;
    this.tip = { x: width * .49, y: height * (this.field.portrait ? .511 : .55) };
    this.target = null;
    this.risk = 0;
    this.sheltered = false;
    this.against = 0;
    this.cups = 0;
    this.lastCup = -Infinity;
    this.reduced = false;
  }

  get time() { return this.ticks / rate; }
  get remaining() { return this.court.duration - this.time; }
  get direction() { return this.court.direction * (Math.floor(this.ticks / flip) % 2 ? -1 : 1); }
  get untilFlip() { return (flip - this.ticks % flip) / rate; }
  get force() { return [.13, .32, .64, 1][Math.min(this.count, 3)]; }
  get cupped() { return this.ticks - this.lastCup < cupLength * rate; }
  get recovery() { return Math.max(0, cupRecovery - (this.ticks - this.lastCup) / rate); }

  resize(width, height) {
    const old = this.field;
    const at = this.nearest();
    const scale = ({ x, y }) => ({ x: width * x / old.width, y: height * y / old.height });
    this.field = layout(this.court, width, height);
    this.tip = at < 0 ? scale(this.tip) : this.wick(at);
    if (this.target && this.target.lamp == null) this.target = scale(this.target);
  }

  strike() {
    if (this.phase === 'ready') this.phase = 'playing';
  }

  cup() {
    if (this.phase !== 'playing' || this.recovery > 0) return false;
    this.lastCup = this.ticks;
    this.risk = 0;
    this.cups++;
    return true;
  }

  // A cord pivots at the eave. Both collision and drawing follow its end.
  wick(i) {
    const { anchors, height, size } = this.field;
    const { x, y } = anchors[i];
    if (this.reduced) return { x, y };
    const turn = Math.min(1, (5 - this.untilFlip) * 2);
    const lean = this.ticks < flip ? 1 : 1 - 2 * (1 - turn) ** 2;
    const sway = .048 * Math.sin(this.time * (2.6 + .12 * i) + i * 2.1);
    const offset = size * (.116 * this.direction * lean * this.force + sway);
    return { x: x + offset, y: y - offset * offset / (2 * (y - height * .07)) };
  }

  nearest(point = this.tip) {
    return this.field.anchors.findIndex((_, i) => distance(this.wick(i), point) <= this.field.radius);
  }

  aim(x, y) {
    const { size, radius, width, height } = this.field;
    // A tap anywhere on the painted shade guides the tip to its moving wick.
    const lamp = this.field.anchors.findIndex((_, i) => {
      const p = this.wick(i);
      return Math.abs(p.x - x) < size * .48 && p.y - y < size * 1.1 && y - p.y < radius;
    });
    this.target = lamp >= 0 ? { lamp } : {
      x: clamp(x, 0, width), y: clamp(y, .21 * height, .73 * height),
    };
  }

  inLee() {
    const { width, height, size, portrait, anchors } = this.field;
    const { x, y } = this.tip;
    if (y < height * .28) return true;
    const post = this.index === 0 && !portrait ? .20 : .055;
    if (Math.abs(Math.min(x, width - x) / width - post) < .034) return true;
    return anchors.some((_, i) => {
      const wick = this.wick(i);
      const dx = (x - wick.x) * this.direction;
      return dx > 0 && dx < .81 * size && y > wick.y - .88 * size && y < wick.y + .16 * size;
    });
  }

  move(axis) {
    const { width, height, speed } = this.field;
    let { x, y } = axis;
    if (x || y) this.target = null;
    const steering = x || y;
    if (!steering) {
      const at = this.nearest();
      const goal = this.target ?? (at >= 0 ? { lamp: at } : null);
      if (goal) {
        const destination = goal.lamp == null ? goal : this.wick(goal.lamp);
        x = destination.x - this.tip.x;
        y = destination.y - this.tip.y;
      }
    }
    const length = Math.hypot(x, y);
    const wind = this.cupped ? 0 : this.force;
    const facing = length ? this.direction * x / length : 0;
    const stride = speed * (1 + .29 * wind * facing) / rate;
    const step = length ? (steering ? stride : Math.min(length, stride)) / length : 0;
    this.tip.x = clamp(this.tip.x + x * step, 0, width);
    this.tip.y = clamp(this.tip.y + y * step, .21 * height, .73 * height);
    // Tracking a swaying wick is not a deliberate upwind dash.
    this.against = length * step > speed / rate * .32 ? -facing : 0;
  }

  advance(seconds, axis, emit = () => {}) {
    if (this.phase !== 'playing') return;
    this.fraction += seconds * rate;
    const steps = Math.floor(this.fraction + 1e-8);
    this.fraction -= steps;
    for (let n = 0; n < steps && this.phase === 'playing'; n++) {
      this.ticks++;
      if (this.remaining <= 0) {
        this.phase = 'burned';
        emit('burned');
        break;
      }
      if (this.ticks % flip === 0) emit('flip');
      this.move(axis);
      const at = this.nearest();
      this.sheltered = at >= 0 || this.inLee();
      const windward = (this.tip.x / this.field.width - .5) * this.direction < 0;
      const exposure = windward ? .51 : .12;
      const pressure = [0, .28, .87, 1.52][this.count] * (1 + this.index * .17);
      const gain = this.sheltered || this.cupped || this.against < -.15
        ? -1.8 : (exposure + Math.max(0, this.against)) * pressure;
      this.risk = clamp(this.risk + gain / rate, 0, 1);
      if (this.risk >= 1) {
        this.phase = 'blown';
        emit('blown');
        break;
      }

      const next = at < 0 || this.lit[at] ? -1 : at;
      if (next !== this.holding) {
        this.holding = next;
        this.progress = 0;
      }
      if (next >= 0 && ++this.progress >= hold) {
        this.lit[next] = this.time;
        this.count++;
        this.holding = -1;
        this.progress = 0;
        emit('light', next);
        if (this.count === 4) {
          this.phase = 'won';
          emit('won');
        }
      }
    }
  }

  get ignition() { return this.progress / hold; }

  hint() {
    if (this.holding >= 0) return this.holding;
    const order = this.direction > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
    const open = order.filter(i => !this.lit[i]);
    if (this.count && this.untilFlip < 1.2) open.reverse();
    return open[0];
  }
}
