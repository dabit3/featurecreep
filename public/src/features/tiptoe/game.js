import { courses, firstHit, pose, suggestion } from './physics.js';

export const secondsPerStep = 0.54;

export class Pomander {
  constructor(index, effect = () => {}) {
    this.course = courses[index];
    this.pins = [...this.course.start];
    this.selected = 0;
    this.history = [];
    this.rolls = 0;
    this.effect = effect;
    this.stop();
  }

  stop() {
    this.beat = 0;
    this.age = 0;
    this.phase = 'ready';
    this.hit = null;
    this.guide = null;
  }

  replace(pins, index) {
    this.stop();
    if (this.pins.some((value, i) => pins[i] !== value)) {
      this.history.push({ pins: this.pins, index });
      this.pins = pins;
      this.effect('adjust');
    }
    this.selected = index;
  }

  adjust(index, value) {
    const pins = [...this.pins];
    pins[index] = Math.max(0, Math.min(2, value));
    this.replace(pins, index);
  }

  reset() {
    this.replace([...this.course.start], 0);
  }

  undo() {
    const last = this.history.pop();
    if (!last) return;
    this.stop();
    this.pins = last.pins;
    this.selected = last.index;
    this.effect('adjust');
  }

  hint() {
    this.stop();
    this.guide = suggestion(this.course, this.pins);
    if (this.guide) this.selected = this.guide.index;
    return this.guide;
  }

  roll() {
    this.stop();
    this.phase = 'rolling';
    this.hit = firstHit(this.course, this.pins);
    this.rolls++;
    this.effect('roll');
  }

  advance(dt) {
    this.age += dt;
    if (this.phase === 'caught' && this.age >= 1.05) {
      this.phase = 'ready';
      this.beat = 0;
      this.age = 0;
    }
    if (this.phase !== 'rolling') return;
    const end = this.hit?.beat ?? this.course.finish;
    const next = Math.min(end, this.age / secondsPerStep);
    const before = pose(this.pins, this.beat).pivot;
    const after = pose(this.pins, next).pivot;
    this.beat = next;
    for (let step = before + 1; step <= after; step++) this.effect('step', step);
    if (next < end) return;
    this.age = 0;
    if (this.hit) {
      this.phase = 'caught';
      this.guide = suggestion(this.course, this.pins, this.hit);
      this.selected = this.guide.index;
      this.effect(this.hit.obstacle.kind);
    } else {
      this.phase = 'won';
      this.effect('saucer');
    }
  }
}
