export const shifts = [
  { name: 'Early Seating', speed: .76, tables: [2, 4, 6], beat: 1.95, seven: 2.65 },
  { name: 'Dinner Rush', speed: 1.06, tables: [5, 3, 1, 4, 6], beat: 1.55, seven: 1.95 },
  { name: 'Last Call', speed: 1.38, tables: [2, 5, 3, 1, 4, 6], beat: 1.35, seven: 1.55 },
];

// Distances are measured in plate pitches, not pixels. Resizing never moves
// a plate past the return slot or changes the identity of a wet plate.
export const span = 5.5;
export const hopTime = .285;
export const returnSlot = .09;
export const key = (column, lane) => 2 * column + lane;

export function serviceAt(shift, time) {
  const { tables, beat, seven } = shifts[shift];
  const round = tables.length * beat + seven;
  const t = time % round;
  const index = Math.min(tables.length, Math.floor(t / beat));
  const table = tables[index] ?? 7;
  const duration = table === 7 ? seven : beat;
  const progress = (t - index * beat) / duration;
  return { table, previous: index ? tables[index - 1] : 7, progress, duration };
}

export function hasPlate(shift, column, lane) {
  if (!shift || column < 4) return true;
  const spacing = shift === 1 ? 5 : 3;
  const offset = column - 4;
  return offset % spacing !== 0 || lane === (offset / spacing) % 2;
}

export class Service {
  constructor(shift = 0) {
    this.shift = shift;
    this.course = shifts[shift];
    this.time = 0;
    this.phase = 'ready';
    this.column = 0;
    this.lane = 1;
    this.wet = new Set([key(0, 1)]);
    this.history = [];
    this.hop = null;
    this.order = null;
    this.landedAt = -1;
  }

  get offset() { return 2.32 - this.course.speed * this.time; }
  get x() { return this.column + this.offset; }
  get shoes() { return this.order?.shoes ?? serviceAt(this.shift, this.time); }
  get active() { return this.phase === 'swim' || this.phase === 'ride'; }
  get finished() { return ['lost', 'served', 'escaped'].includes(this.phase); }

  // Plain movement commands and direct taps share the same landing rules.
  target(action) {
    if (typeof action !== 'string') return action;
    let { column, lane } = this;
    if (action === 'back') column--;
    if (action === 'hop') column++;
    if (action === 'up') lane = 0;
    if (action === 'down') lane = 1;
    if (action === 'switch') lane = 1 - lane;
    return { column, lane };
  }

  jump(action) {
    if (this.hop || (this.phase !== 'swim' && this.phase !== 'ready')) return 'busy';
    const { column, lane } = this.target(action);
    if (column === this.column && lane === this.lane) return 'here';
    if (Math.abs(column - this.column) > 1) return 'far';
    const x = column + this.offset;
    if (x < .18 || x > span - .18) return 'edge';
    if (!hasPlate(this.shift, column, lane)) return 'gap';

    const { time, phase, landedAt } = this;
    this.history.push({ column: this.column, lane: this.lane, time, phase, landedAt, wet: this.wet });
    if (this.history.length > 32) this.history.shift();
    this.hop = { column, lane, start: time };
    this.phase = 'swim';
    // The waiter commits at takeoff. A pivot mid-flight cannot turn
    // the last painted frame of a good jump into a loss (or vice versa).
    if (this.wet.has(key(column, lane))) {
      this.order = { shoes: this.shoes, start: time, elapsed: 0 };
    }
    return 'jump';
  }

  advance(dt) {
    if (!this.active) return;
    if (this.phase === 'ride') {
      this.order.elapsed += dt;
      const escape = this.shoes.table === 7;
      if (this.order.elapsed >= (escape ? 3 : 1.25)) {
        this.phase = escape ? 'escaped' : 'served';
        return this.phase;
      }
      return;
    }
    this.time += dt;
    let result;
    if (this.hop) {
      const end = this.hop.start + hopTime;
      if (this.time < end) return;
      this.column = this.hop.column;
      this.lane = this.hop.lane;
      this.hop = null;
      this.landedAt = end;
      if (this.order) {
        this.order.elapsed = this.time - end;
        this.time = end;
        if (this.x < returnSlot) {
          this.order = null;
          this.phase = 'lost';
          return 'lost';
        }
        this.phase = 'ride';
        return 'order';
      }
      // Only retain plates still reachable, plus the immutable undo snapshots.
      this.wet = new Set([...this.wet].filter(id => Math.floor(id / 2) + this.offset > 0));
      this.wet.add(key(this.column, this.lane));
      result = 'splash';
    }
    if (this.x < returnSlot) {
      this.phase = 'lost';
      return 'lost';
    }
    return result;
  }

  undo() {
    const snapshot = this.history.pop();
    if (!snapshot) return false;
    Object.assign(this, snapshot, { hop: null, order: null });
    return true;
  }
}
