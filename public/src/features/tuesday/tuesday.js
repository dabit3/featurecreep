// The two trades split twelve hours. Real seconds are independent of that split.
export const step = 1 / 120;
export const orders = [
  { couple: 'Rose & Hugo', cake: 'Honey sponge', flower: 'Garden roses',
    duration: 24, window: 4, sync: 1.6, oven: 190, cycle: 6, dry: .058, bake: 1.16, grow: .93 },
  { couple: 'Jean & Luca', cake: 'Lemon chiffon', flower: 'White cosmos',
    duration: 27, window: 3, sync: 1.1, oven: 196, cycle: 17, dry: .068, bake: 1.28, grow: .86 },
  { couple: 'Vera & Lin', cake: 'Berry génoise', flower: 'Silk dahlias',
    duration: 30, window: 2, sync: .7, oven: 201, cycle: 26, dry: .078, bake: 1.39, grow: .81 },
];

const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

// The back row opens a fraction ahead of the last petals in the foreground.
const thresholds = [.988, .993, .99, .996, .994, .991, .995, .997, .992, .998, .999, 1];

export class Tuesday {
  constructor(index = 0) {
    this.index = index;
    this.order = orders[index];
    this.hours = 6;
    this.ticks = 0;
    this.temperature = this.order.oven - 5;
    this.dew = .78;
    this.droop = 0;
    this.rise = 0;
    this.bloom = 0;
    this.lastMist = -Infinity;
    this.cakeAt = null;
    this.opened = thresholds.map(() => null);
    this.count = 0;
    this.result = null;
  }

  get time() { return this.ticks * step; }
  get left() { return this.order.duration - this.time; }
  get pace() { return this.time / (this.order.duration - this.order.window / 2); }
  get inWindow() { return this.left <= this.order.window; }
  get gap() {
    if (this.cakeAt === null || this.count < thresholds.length) return Infinity;
    return Math.max(...this.opened.map(t => Math.abs(t - this.cakeAt)));
  }

  petal(i) { return Math.min(1, this.bloom / thresholds[i]); }

  split(hours) {
    if (!this.result) this.hours = clamp(Math.round(hours * 4) / 4, 2, 10);
  }

  mist() {
    if (this.result || this.time - this.lastMist < .38) return false;
    this.lastMist = this.time;
    this.dew = clamp(this.dew + .31);
    this.temperature = Math.max(80, this.temperature - 22);
    return true;
  }

  tick() {
    if (this.result) return;
    this.ticks++;
    const { oven, cycle, dry, bake, grow, duration, window } = this.order;
    const target = duration - window / 2;
    const burner = oven + (this.hours - 6) * 2 + cycle * Math.sin(this.time * .81);
    this.temperature += (burner - this.temperature) * step / 2.25;
    this.dew = clamp(this.dew - step * dry * (this.temperature - 70) / 110);
    this.droop += (clamp((.47 - this.dew) / .39) - this.droop) * step * 3.5;
    const heat = clamp((this.temperature - 116) / 63, 0, 1.4);
    const growth = clamp((this.dew - .17) / .36) *
      (1 + .00175 * (179 - this.temperature) + .28 * (this.dew - .58));
    this.rise = Math.min(1, this.rise + step * heat * this.hours / (6 * bake * target));
    this.bloom = Math.min(1, this.bloom + step * growth * (12 - this.hours) / (6 * grow * target));
    if (this.rise === 1 && this.cakeAt === null) this.cakeAt = this.time;
    for (let i = 0; i < this.opened.length; i++) {
      if (this.opened[i] === null && this.bloom >= thresholds[i]) {
        this.opened[i] = this.time;
        this.count++;
      }
    }
    this.result = this.judge();
  }

  judge() {
    const { sync } = this.order;
    if (this.dew <= 0) return 'wilted';
    if (!this.inWindow) {
      if (this.cakeAt !== null) return 'overbaked';
      if (this.count > 0) return 'early';
    }
    if (this.cakeAt !== null && this.count === 12) {
      if (this.gap <= sync + 1e-9) return 'win';
      return this.cakeAt < this.opened[11] ? 'closed' : 'under';
    }
    if (this.cakeAt !== null && this.time - this.cakeAt > sync + 1e-9) return 'closed';
    if (this.count && this.cakeAt === null && this.time - this.opened[0] > sync + 1e-9) return 'under';
    if (this.left <= 0) return this.rise < this.bloom ? 'under' : 'closed';
    return null;
  }
}
