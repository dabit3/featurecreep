export const neighbors = [
  { shade: 'Red', color: '#de4929', art: 'groceries' },
  { shade: 'Green', color: '#52a557', art: 'umbrella' },
  { shade: 'Blue', color: '#387bd8', art: 'cat' },
  { shade: 'Gold', color: '#f5ad23', art: 'flowers' },
  { shade: 'Plum', color: '#b552b5', art: 'music' },
  { shade: 'Teal', color: '#23b3aa', art: 'books' },
];

export const buildings = [
  { title: 'Three-Story Walk-Up', weight: 'Light', stops: [8, 20, 32],
    roof: 46, speed: 4.2, drive: 6, drag: 4.5, margin: .95 },
  { title: 'Five-Story Tenement', weight: 'Heavy', stops: [8, 18, 27, 37, 46],
    roof: 60, speed: 4.8, drive: 5.5, drag: 3.6, margin: .81 },
  { title: 'Grand Belltower', weight: 'Lively', stops: [11, 23, 31, 44, 52, 64],
    roof: 78, speed: 5.4, drive: 7.2, drag: 3, margin: .69 },
];

export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const stepsPerTurn = 16;
export const angle = 2 * Math.PI / stepsPerTurn;
export const dwellTime = .58;
export const entryTime = 1.15;
export const fallTime = 1.42;
export const popTime = 1.95;

// Position is measured in treads. One tread of winding translates the spindle
// eight units AND brings the next (17 units higher) tread under the rider.
export const height = (tread, position) => tread * 17 + position * 8;
export const liftHeight = position => height(position, position);
export function landings(building) {
  return building.stops.map((stop, index) => {
    const side = index % 2 ? -1 : 1;
    const tread = stop + side * stepsPerTurn / 4;
    return { ...neighbors[index], index, side, stop, tread, altitude: height(tread, stop) };
  });
}

export class Lift {
  constructor(level = 0, sound = () => {}) {
    this.level = level;
    this.building = buildings[level];
    this.doors = landings(this.building);
    this.sound = sound;
    this.position = this.speed = this.home = this.falls = this.jolt = 0;
    this.dwell = this.elapsed = this.time = 0;
    this.phase = 'turn';
    this.braking = false;
  }

  get next() { return this.doors[this.home]; }
  get target() { return this.next?.stop ?? this.building.roof; }
  get aligned() { return !!this.next && Math.abs(this.position - this.target) <= this.building.margin; }
  get coast() { return this.position + this.speed * Math.abs(this.speed) / (2 * this.building.drag); }
  get strain() { return Math.abs(this.speed) / this.building.speed; }
  get danger() { return this.strain >= .68; }

  enter(phase) {
    this.phase = phase;
    this.elapsed = this.speed = this.dwell = 0;
    this.braking = false;
  }

  advance(seconds, direction, brake) {
    // Bound integration error at both low and high refresh rates.
    while (seconds > 0 && this.phase !== 'won') {
      const dt = Math.min(seconds, 1 / 120);
      this.tick(dt, direction, brake);
      seconds -= dt;
    }
  }

  tick(dt, direction, brake) {
    this.elapsed += dt;
    this.time += dt;
    this.jolt = Math.max(0, this.jolt - dt * 1.4);
    if (this.phase === 'fall') {
      this.position = this.from - this.drop * clamp((this.elapsed - .14) / .35) ** 2;
      if (this.elapsed >= .49 && this.elapsed - dt < .49) this.sound('thud');
      if (this.elapsed >= fallTime) this.enter('turn');
      return;
    }
    if (this.phase === 'entry') {
      if (this.elapsed >= entryTime) this.enter('turn');
      return;
    }
    if (this.phase === 'pop') {
      if (this.elapsed >= popTime) this.enter('won');
      return;
    }

    const { speed, drag, drive, margin, roof } = this.building;
    const reverse = direction * this.speed < 0;
    const before = this.speed;
    if (brake || reverse) {
      if (!this.braking && before) this.sound('groan');
      this.jolt = Math.max(this.jolt, this.strain / .68);
      if (this.danger) {
        this.from = this.position;
        this.drop = Math.min(this.position + 3, 5 + this.level);
        this.falls++;
        this.enter('fall');
        return;
      }
    }
    this.braking = brake || reverse;
    if (brake || !direction) {
      const decel = brake ? 19 : drag;
      this.speed = Math.sign(before) * Math.max(0, Math.abs(before) - dt * decel);
    } else {
      this.speed = clamp(before + direction * dt * (reverse ? 14 : drive), -speed, speed);
    }
    const bottom = Math.min(0, this.position);
    this.position += (before + this.speed) * .5 * dt;
    if (Math.abs(before) < speed * .68 && this.danger) this.sound('strain');

    // The next tenant's latch catches the screw past the landing. Back up
    // to that same tread; a later revolution cannot skip an occupied floor.
    const limit = this.next ? this.target + margin + 3 : roof;
    if (this.position >= limit) {
      this.speed = 0;
      this.position = limit;
      if (!this.next) {
        this.enter('pop');
        this.sound('pop');
        return;
      }
    }
    if (this.position <= bottom && this.speed < 0) {
      this.position = bottom;
      this.speed = 0;
    }
    if (this.aligned && !this.speed && (!direction || brake)) {
      this.position += (this.target - this.position) * Math.min(1, dt * 8);
      this.dwell += dt;
      if (this.dwell >= dwellTime) {
        this.position = this.target;
        this.home++;
        this.enter('entry');
        this.sound('bell');
      }
    } else {
      this.dwell = 0;
    }
  }
}
