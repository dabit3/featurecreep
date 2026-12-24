import { clamp } from './town.js';

const keys = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'shake', w: 'shake', ' ': 'shake', space: 'shake', spacebar: 'shake',
  arrowdown: 'brush', s: 'brush', p: 'pause', escape: 'pause',
  m: 'sound', h: 'help', '?': 'help', l: 'read', r: 'retry', enter: 'enter',
};

export function shortcut(event) {
  const key = event.key?.toLowerCase();
  const code = event.code?.toLowerCase().replace(/^key/, '');
  if (Object.hasOwn(keys, key)) return keys[key];
  return Object.hasOwn(keys, code) ? keys[code] : null;
}

export function physical(event) {
  return event.code && event.code !== 'Unidentified' ? event.code : event.key?.toLowerCase();
}

export function lane(x) {
  return x < 0.365 ? 0 : x > 0.635 ? 2 : 1;
}

// Coordinates and travel are in globe diameters, independent of touch density.
// Friction absorbs timid movements. Fast reversals put extra strain on the town.
export class Stroke {
  constructor(x, y, time) {
    this.x = x;
    this.y = y;
    this.start = this.last = time;
    this.distance = this.charge = this.vx = this.vy = 0;
  }

  move(x, y, time, pulse) {
    const seconds = Math.max((time - this.last) / 1000, 1 / 240);
    const dx = x - this.x;
    const dy = y - this.y;
    this.distance += Math.hypot(dx, dy);
    const vx = clamp(dx / seconds, -4, 4);
    const vy = clamp(dy / seconds, -4, 4);
    const reversal = Math.max(0, -(this.vx * vx + this.vy * vy));
    const force = clamp((Math.hypot(vx, vy) - 0.65) / 3.5 + reversal * 0.04);
    // Sideways drags steer the globe without shaking snow onto roofs en route.
    const travel = Math.abs(dy) >= Math.abs(dx) ? Math.abs(dy) : 0;
    const energy = clamp(travel - 0.08 * seconds, 0, 0.32);
    const step = 0.105;
    for (let next = step - this.charge; next <= energy; next += step) {
      pulse(lane(this.x + dx * next / energy), force, Math.sign(dx || dy));
    }
    this.charge = (this.charge + energy) % step;
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.last = time;
  }

  isTap(time) {
    return this.distance < 0.028 && time - this.start < 450;
  }
}
