import { board } from './lesson.js';

const shortcuts = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  n: 'next', ' ': 'gentle', space: 'gentle', spacebar: 'gentle',
  shift: 'brisk', shiftleft: 'brisk', shiftright: 'brisk',
  m: 'sound', p: 'pause', escape: 'pause', h: 'help', '?': 'help',
  r: 'retry', l: 'read', enter: 'enter',
};

export function action(event) {
  const key = event.key?.toLowerCase();
  const code = event.code?.toLowerCase().replace(/^key/, '');
  if (Object.hasOwn(shortcuts, key)) return shortcuts[key];
  return Object.hasOwn(shortcuts, code) ? shortcuts[code] : null;
}

export function physical(event) {
  return event.code && event.code !== 'Unidentified' ? event.code : event.key?.toLowerCase();
}

export function aim(day, slot, direction) {
  const cols = day.lesson.columns;
  if (direction === 'next') {
    for (let i = 1; i <= day.slots.length; i++) {
      const index = (slot + i) % day.slots.length;
      if (day.slots[index] && !day.slots[index].done) return index;
    }
  }
  if (direction === 'left') return slot % cols ? slot - 1 : slot;
  if (direction === 'right') return (slot + 1) % cols ? slot + 1 : slot;
  if (direction === 'up') return slot >= cols ? slot - cols : slot;
  if (direction === 'down') return slot < 2 * cols ? slot + cols : slot;
  return slot;
}

export function contact(event, bounds) {
  return {
    x: (event.clientX - bounds.left) * board.width / bounds.width,
    y: (event.clientY - bounds.top) * board.height / bounds.height,
    t: event.timeStamp / 1000,
    force: event.pointerType === 'pen' ? event.pressure : 0,
  };
}

// Keyboard and stationary touch holds move the same pad as a hand-drawn stroke.
// Reverse at the edge rather than sweeping onto the next word.
export class Wipe {
  constructor(word) {
    this.word = word;
    this.reach = word.width * .42;
    this.point = { x: word.x - this.reach, y: word.y };
    this.direction = 1;
  }

  advance(seconds, fast) {
    const limit = this.word.x + this.direction * this.reach;
    const step = Math.min(Math.abs(limit - this.point.x), (fast ? 1110 : 370) * seconds);
    const from = this.point;
    this.point = { x: from.x + step * this.direction, y: from.y };
    if (Math.abs(this.point.x - limit) < .001) this.direction *= -1;
    return { from, to: this.point };
  }
}
