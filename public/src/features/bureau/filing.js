export const LIMIT = 20;
export const STAMPS = 3;
export const WAIVERS = 2;
export const LEAP = .94;
export const WARNING = .94;
export const TAPE_LENGTH = .16;
export const TAPE_HEIGHT = .056;
export const STAMP_SIZE = .112;
const TAPE_OFFSET = .065;

const drops = [.27, .74, .39, .83, .16, .6, .32, .78, .49, .2];
const express = [.79, .3, .84, .18, .64, .37, .76, .15, .54, .86];
const attacks = [2.34, 5.26, 8.12, 10.93, 13.5, 16.01, 18.37];
const rushAttacks = [1.59, 3.74, 5.92, 8, 9.85, 11.72, 13.58, 15.48, 17.31, 19.04];
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

// X spans the running lane; heights are fractions of the distance to the ceiling.
export function stage(width, floor) {
  const height = Math.min(floor * .185, width * .157);
  const stamp = Math.min(STAMP_SIZE * floor, width * .114);
  const margin = Math.max(width * .057, height * .61);
  const span = width - 2 * margin;
  return {
    width, floor, margin, span, height, stamp,
    reach: (height * .44 + stamp * .46) / span,
    hitbox: height * .28 / span,
  };
}

export class Filing {
  constructor(layout, rush = false) {
    this.layout = layout;
    this.rush = rush;
    this.tapeSpeed = rush ? 1.07 : .8;
    this.phase = 'ready';
    this.time = 0;
    this.x = .5;
    this.y = 0;
    this.speed = 0;
    this.facing = -1;
    this.jumpedAt = null;
    this.landedAt = -1;
    this.stunnedUntil = 0;
    this.stamps = 0;
    this.waivers = [];
    this.hits = 0;
    this.events = [];
    this.drops = (rush ? express : drops).map((x, i) => ({
      x, start: i * 1.91, end: i * 1.91 + (rush ? 1.63 : 1.93),
      y: .69, done: false,
    }));
    this.beams = (rush ? rushAttacks : attacks).map((start, i) => ({
      start, direction: (i % 2 === 0) !== rush ? -1 : 1, x: null,
    }));
  }

  get complete() {
    return this.stamps === STAMPS && this.waivers.length === WAIVERS;
  }

  get airborne() { return this.jumpedAt !== null; }

  emit(type, detail) {
    this.events.push({ type, time: this.time, x: this.x, y: this.y, ...detail });
  }

  start() {
    if (this.phase === 'ready') this.phase = 'playing';
  }

  jump() {
    this.start();
    if (this.phase !== 'playing' || this.airborne || this.time < this.stunnedUntil) return;
    this.jumpedAt = this.time;
    this.signedThisJump = false;
    this.emit('jump');
  }

  penDown(x, y) {
    if (this.phase !== 'playing' || !this.airborne || this.signedThisJump ||
        this.waivers.length === WAIVERS || this.stroke) return false;
    this.stroke = [[x, y]];
    this.distance = 0;
    return true;
  }

  penMove(x, y) {
    if (!this.stroke || this.y <= 0 || this.phase !== 'playing') return;
    const [px, py] = this.stroke.at(-1);
    const distance = Math.hypot(x - px, y - py);
    if (distance < 1) return;
    this.distance += distance;
    this.stroke.push([x, y]);
    const [x0, y0] = this.stroke[0];
    if (!this.signedThisJump && this.distance >= 30 && Math.hypot(x - x0, y - y0) >= 17) {
      this.signedThisJump = true;
      this.waivers.push(this.stroke);
      this.emit('signed');
    }
  }

  penUp() {
    this.stroke = null;
  }

  submit() {
    if (this.phase !== 'playing' || !this.complete || this.time >= LIMIT) return false;
    this.penUp();
    this.phase = 'filed';
    this.emit('filed');
    return true;
  }

  advance(dt, direction = 0, target = null) {
    if (this.phase !== 'playing') return;
    // Never discard wall time: even a slow frame must process sweeps and the deadline.
    const end = Math.min(LIMIT, this.time + dt);
    while (this.time < end) {
      const delta = Math.min(1 / 120, end - this.time);
      this.time += delta;
      this.move(delta, direction, target);
      this.collect();
      this.sweep();
    }
    if (this.time >= LIMIT) {
      this.phase = 'closed';
      this.penUp();
      this.emit('closed');
    }
  }

  move(dt, direction, target) {
    if (this.time >= this.stunnedUntil) {
      const move = direction || (target === null ? 0 : clamp((target - this.x) * 20, -1, 1));
      const desired = move * .66;
      this.speed += clamp(desired - this.speed, -dt * 7, dt * 7);
      if (move) this.facing = Math.sign(move);
    }
    this.x = clamp(this.x + this.speed * dt, 0, 1);
    if (this.x === 0 || this.x === 1) this.speed = 0;
    if (!this.airborne) return;
    const t = (this.time - this.jumpedAt) / LEAP;
    this.y = Math.max(0, 1.04 * t * (1 - t));
    if (t >= 1) {
      this.jumpedAt = null;
      this.landedAt = this.time;
      this.penUp();
      this.emit('land');
    }
  }

  collect() {
    const { height, floor, reach, stamp } = this.layout;
    for (const drop of this.drops) {
      if (drop.done || this.time < drop.start) continue;
      const t = (this.time - drop.start) / (drop.end - drop.start);
      const bounce = this.time - drop.end;
      const bottom = stamp * .5 / floor;
      drop.y = bounce < 0 ? bottom + (.69 - bottom) * (1 - t ** 1.55) :
        bottom + Math.max(0, bounce * (.32 - bounce) * 1.6);
      if (bounce > .46) {
        drop.done = true;
      } else if (this.stamps < STAMPS && this.time >= this.stunnedUntil &&
          Math.abs(drop.x - this.x) <= reach &&
          (drop.y - this.y) * floor <= height + stamp * .5 &&
          (this.y - drop.y) * floor <= stamp * .5) {
        drop.done = true;
        this.stamps++;
        this.emit('catch', { x: drop.x, y: drop.y });
      }
    }
  }

  shouldJump(beam) {
    if (!beam.warned || beam.hit || beam.done) return false;
    const distance = (beam.direction === 1 ? this.x : 1 - this.x) + TAPE_OFFSET;
    const untilHit = beam.start - this.time + (distance - this.layout.hitbox) / this.tapeSpeed;
    return untilHit > 0 && untilHit < .36;
  }

  sweep() {
    const { hitbox } = this.layout;
    for (const beam of this.beams) {
      const t = this.time - beam.start;
      if (t < -WARNING || beam.done) continue;
      if (!beam.warned) {
        beam.warned = true;
        this.emit('warn', { direction: beam.direction });
      }
      if (t < 0) continue;
      if (beam.x === null) this.emit('fire', { direction: beam.direction });
      const distance = t * this.tapeSpeed - TAPE_OFFSET;
      beam.x = beam.direction === 1 ? distance : 1 - distance;
      if (distance > 1.08 + TAPE_LENGTH) {
        beam.done = true;
        continue;
      }
      const past = (beam.x - this.x) * beam.direction;
      if (!beam.hit && past >= -hitbox && past <= TAPE_LENGTH + hitbox &&
          this.y < TAPE_HEIGHT + .014) {
        beam.hit = true;
        this.hits++;
        const voided = this.stamps > 0;
        if (voided) this.stamps--;
        this.speed = .32 * beam.direction;
        this.stunnedUntil = this.time + .26;
        this.penUp();
        this.emit('hit', { voided });
      }
    }
  }
}
