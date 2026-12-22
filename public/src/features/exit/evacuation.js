export const ladder = .35;
export const stand = ladder - .09;
export const door = .9;
export const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));

// Tile 0 is at the ladder. Only the lit landing (0 back to 1 - width)
// can see the signal when the bottom step turns.
export const floors = [
  {
    name: 'Mezzanine Gallery', width: 2, pitch: .113, people: [1, 2, 3], par: 2,
    signs: [{ x: .18, steps: 1 }, { x: .52, steps: 1 }, { x: .72, steps: 1 }],
  },
  {
    name: 'Split Atrium', width: 1, pitch: .07, people: [1, 3, 4, 6], par: 4,
    signs: [{ x: .106, steps: 2 }, { x: .233, steps: 2 }, { x: .51, steps: 1 },
      { x: .715, steps: 1 }],
  },
  {
    name: 'Emergency Wing', width: 2, pitch: .054, people: [1, 3, 4, 7, 8], par: 3,
    signs: [{ x: .102, steps: 3 }, { x: .23, steps: 1 }, { x: .475, steps: 2 },
      { x: .613, steps: 1 }, { x: .752, steps: 1 }],
  },
];

export const waiting = p => p.leaveAt == null;
export const impact = { take: .19, place: .29, push: .19, exit: .34 };

export class Evacuation {
  constructor(index = 0, play = () => {}) {
    this.index = index;
    this.floor = floors[index];
    this.play = play;
    this.past = [];
    this.x = door;
    this.facing = -1;
    this.stride = 0;
    this.walking = false;
    this.time = 0;
    this.people = this.floor.people.map((tile, kind) => ({ tile, kind }));
    this.visitor = { kind: 'stranded' };
    this.held = null;
    this.rungs = [];
    this.pushes = 0;
    this.right = false;
    this.embarked = false;
  }

  get total() { return this.people.length + 1; }
  get safe() { return this.people.filter(p => p.safe).length + Number(!!this.visitor.safe); }
  get complete() { return this.rungs.length === this.floor.signs.length; }
  get directed() { return !waiting(this.visitor) && !this.people.some(waiting); }
  get onStrip() { return this.people.filter(p => waiting(p) && p.tile <= 0); }
  get canPush() { return !!this.rungs.length && !this.right && (this.complete || this.onStrip.length > 0); }
  get canUndo() { return !!this.past.length || !!this.job; }

  available(id) {
    return id !== this.held && !this.rungs.includes(id);
  }

  nearest() {
    if (this.held !== null) return 'ladder';
    if (this.directed) return 'door';
    let target = 'ladder';
    let distance = this.canPush ? Math.abs(this.x - clamp(this.x, stand, ladder)) : Infinity;
    this.floor.signs.forEach(({ x }, id) => {
      if (this.available(id) && Math.abs(x - this.x) < distance) {
        distance = Math.abs(x - this.x);
        target = id;
      }
    });
    return target;
  }

  hint(text) {
    this.note = text;
    this.noteUntil = this.time + 1.8;
    this.play('locked');
  }

  // A tap on the ladder during a long approach shouldn't get lost. A
  // different wall tap, on the other hand, changes which sign we run to.
  activate(target = this.nearest()) {
    if (this.result) return;
    if (target === this.job?.target && !this.job.done) return;
    if (this.job && (this.job.start != null ||
        (this.job.type === 'take' && target === 'ladder') ||
        (this.job.type === 'place' && Number.isInteger(target)))) {
      if (target !== this.job.target || (target === 'ladder' && this.job.done)) {
        this.next = target;
      }
      return;
    }
    let type, x;
    if (target === 'door') {
      if (!this.directed) return this.hint('Everyone else has to leave first.');
      type = 'exit';
      x = door;
    } else if (target === 'ladder') {
      if (this.held !== null) type = 'place';
      else if (this.canPush) type = 'push';
      else return this.hint(this.directed ? 'Head to the exit.' : this.rungs.length
        ? 'Take another arrow to bring people onto green.' : 'Take a wall arrow first.');
      x = stand;
    } else {
      if (!this.floor.signs[target] || !this.available(target)) return;
      if (this.held !== null) return this.hint('Fit the arrow you’re carrying first.');
      type = 'take';
      x = this.floor.signs[target].x;
    }
    this.note = null;
    this.next = null;
    this.destination = null;
    this.job = { target, type, x, from: this.x, facing: this.facing, wasOut: this.embarked };
    this.embarked = true;
  }

  moveTo(x) {
    if (this.result || this.job?.start != null) return;
    this.cancelApproach();
    this.destination = clamp(x, .08, .92);
    this.embarked = true;
  }

  cancelApproach() {
    this.next = this.destination = null;
    if (this.job?.start == null) this.job = null;
  }

  undo() {
    this.next = this.destination = this.note = null;
    this.walking = false;
    if (this.job && !this.job.done) {
      this.x = this.job.from;
      this.facing = this.job.facing;
      this.embarked = this.job.wasOut;
    } else if (this.past.length) {
      Object.assign(this, this.past.pop());
      this.result = null;
    }
    this.job = null;
    if (!this.embarked) this.stride = 0;
  }

  remember(job) {
    const { time, people, visitor, held, rungs, pushes, right, pickedAt, placedAt, pushedAt } = this;
    this.past.push({
      time, people: people.map(p => ({ ...p })), visitor: { ...visitor },
      held, rungs: [...rungs], pushes, right, pickedAt, placedAt, pushedAt,
      x: job.from, facing: job.facing, embarked: job.wasOut,
    });
  }

  finish(result) {
    this.result = result;
    this.finishedAt = this.time;
    this.play(result);
  }

  take(id) {
    const { steps } = this.floor.signs[id];
    this.held = id;
    this.pickedAt = this.time;
    this.right = false;
    this.play('take');
    for (const p of this.people.filter(waiting)) {
      p.from = p.tile;
      p.tile -= steps;
      p.shiftAt = this.time;
      p.shiftTime = .24 + .105 * steps;
    }
    if (this.people.some(waiting)) this.play('steps', steps);
    const lost = this.people.find(p => waiting(p) && p.tile <= -this.floor.width);
    if (lost) {
      this.reason = lost.from <= 0 ? 'Push the first step before taking another arrow.'
        : 'That arrow skipped the green strip. Try a shorter move.';
      this.finish('blocked');
    }
  }

  place() {
    this.rungs.push(this.held);
    this.held = null;
    this.placedAt = this.time;
    this.play('place', this.rungs.length);
    if (this.complete) {
      this.visitor.climbAt = this.time + .16;
      this.visitor.descentAt = this.visitor.climbAt + .55;
      this.visitor.landedAt = this.visitor.descentAt + this.rungs.length * .39;
      this.visitor.downAt = this.visitor.landedAt + .31;
    }
  }

  push() {
    this.right = true;
    this.pushedAt = this.time;
    this.pushes++;
    this.play('push');
    let start = this.time;
    for (const p of this.onStrip.reverse()) {
      p.leaveAt = start;
      p.exitAt = start + 1.95 - p.tile * .22;
      start += .2;
    }
    if (this.complete) {
      this.visitor.leaveAt = Math.max(start, this.visitor.downAt);
      this.visitor.exitAt = this.visitor.leaveAt + 1.88;
    }
  }

  step(dt, axis = 0) {
    this.time += dt;
    if (this.result) return;
    for (const p of [...this.people, this.visitor]) {
      if (!p.safe && this.time >= p.exitAt) {
        p.safe = true;
        this.play('chime', this.safe);
      }
    }
    const job = this.job;
    const target = job?.x ?? this.destination;
    const prev = this.x;
    if (target != null) {
      const delta = target - prev;
      this.x += clamp(delta, -dt * .66, dt * .66);
      if (Math.abs(this.x - target) < .0001) {
        this.x = target;
        this.destination = null;
      }
    } else if (axis) {
      this.embarked = true;
      this.x = clamp(prev + dt * axis * .39, .08, .92);
    }
    this.walking = this.x !== prev;
    if (this.walking) {
      this.facing = Math.sign(this.x - prev);
      this.stride += Math.abs(this.x - prev);
    }
    if (!job || this.x !== job.x) return;
    if (job.type === 'exit' && this.safe < this.total) return;
    if (job.type === 'place' || job.type === 'push') this.facing = 1;
    job.start ??= this.time;
    const age = this.time - job.start;
    if (age >= impact[job.type] && !job.done) {
      this.remember(job);
      job.done = true;
      if (job.type === 'take') this.take(job.target);
      if (job.type === 'place') this.place();
      if (job.type === 'push') this.push();
      if (job.type === 'exit') this.finish('clear');
    }
    if (age >= impact[job.type] + .12) {
      this.job = null;
      const next = this.next;
      this.next = null;
      if (next != null) this.activate(next);
    }
  }
}
