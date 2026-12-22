import { cakes, clamp, cut, fps, knife, nextKnife, roll, rollDuration, serving, through, whole } from './cake.js';

export const turnTime = 1.22;
export const serveStart = rollDuration + .65;
export const finish = serveStart + turnTime * 3;
export const strokeTime = .34;
export const plated = .81;

export class Party {
  constructor(index = 0) {
    this.index = index;
    this.cake = cakes[index];
    this.cuts = [];
    this.aim = { degrees: 180, power: 10 };
    this.resetGuide();
  }

  get slices() { return this.cuts.at(-1)?.slices ?? [whole]; }
  get tilting() { return this.cuts.length === 2; }
  get done() { return this.time >= finish; }
  get win() { return this.done && this.plan.turns.every(t => t.grin); }
  get running() { return this.time >= 0 && !this.done; }
  get dealing() { return this.time >= serveStart; }
  get turn() { return (this.time - serveStart) / turnTime; }
  get berries() { return this.path?.[Math.floor(Math.min(this.time, rollDuration) * fps)] ?? this.cake.berries; }

  resetGuide(line = nextKnife(this.cuts)) {
    this.guide = line;
    this.preview = this.tilting ? null : cut(this.slices, line);
    this.adjusted = false;
    this.stroke = strokeTime;
    this.time = -1;
    this.path = null;
    this.plan = serving(this.cake, this.slices, this.cake.berries);
  }

  place(line, start) {
    this.adjusted = true;
    this.guide = line;
    this.preview = cut(this.slices, line, start);
    this.plan = serving(this.cake, this.preview?.slices ?? this.slices, this.cake.berries);
  }

  aimAt(degrees, power) {
    this.aim = { degrees: (degrees + 360) % 360, power: clamp(Math.round(power), 4, 18) };
    this.path = null;
    this.adjusted = true;
  }

  move(dx, dy) {
    if (this.time >= 0) return;
    if (this.tilting) {
      this.aimAt(this.aim.degrees + dx * 5, this.aim.power - dy);
    } else {
      const { degrees, offset } = this.guide;
      // Normalize drags in either direction so Right always slides a
      // near-vertical cut to the right.
      const sign = this.guide.nx < -1e-8 ? -1 : 1;
      this.place(knife(degrees + dy * 5, clamp(offset + sign * dx * .025, -.8, .8)));
    }
  }

  point(a, b, dragged) {
    if (this.time >= 0) return;
    if (this.tilting) {
      const x = dragged ? b.x - a.x : b.x, y = dragged ? b.y - a.y : b.y;
      this.aimAt(Math.atan2(y, x) * 180 / Math.PI, Math.hypot(x, y) * 16);
    } else if (dragged) {
      this.place(through(a, b), a);
    } else {
      const { degrees, nx, ny } = this.guide;
      // A tap outside the cake only aligns the guide; it has no entry direction.
      const target = Math.hypot(a.x, a.y) <= 1 ? a : undefined;
      this.place(knife(degrees, a.x * nx + a.y * ny), target);
    }
  }

  slice() {
    if (this.time >= 0 || !this.preview) return false;
    this.cuts.push(this.preview);
    this.resetGuide();
    this.stroke = 0;
    return true;
  }

  undo() {
    if (!this.cuts.length || this.time >= 0) return;
    const last = this.cuts.pop();
    this.resetGuide(last.line);
    this.preview = last;
  }

  forecast() {
    this.path ??= roll(this.cake, this.cuts, this.aim);
    return this.path;
  }

  tilt() {
    if (!this.tilting || this.time >= 0) return;
    this.forecast();
    this.stroke = strokeTime;
    this.time = 0;
  }

  tick(seconds, still) {
    this.stroke = still ? strokeTime : Math.min(strokeTime, this.stroke + seconds);
    if (!this.running) return;
    this.time = still ? finish : Math.min(finish, this.time + seconds);
    if (this.time - seconds < rollDuration || still) {
      this.plan = serving(this.cake, this.slices, this.berries);
    }
  }
}
