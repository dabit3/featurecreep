import { nearestThread, SIZE } from './motifs.js';

const actions = new Map([
  ['arrowleft', 'left'], ['a', 'left'], ['arrowright', 'right'], ['d', 'right'],
  ['arrowup', 'up'], ['w', 'up'], ['arrowdown', 'down'], ['s', 'down'],
  [' ', 'pour'], ['space', 'pour'], ['enter', 'pour'], ['numpadenter', 'pour'],
  ['g', 'guide'], ['m', 'sound'], ['p', 'pause'], ['escape', 'pause'],
  ['h', 'help'], ['?', 'help'], ['r', 'retry'], ['z', 'undo'],
  ['c', 'motif'], ['l', 'read'],
]);

export function shortcut(event) {
  return actions.get(event.key?.toLowerCase()) ??
    actions.get(event.code?.replace(/^Key/, '').toLowerCase());
}

export function physical(event) {
  return event.code && event.code !== 'Unidentified' ? event.code : event.key.toLowerCase();
}

const clip = n => Math.max(0, Math.min(SIZE - .01, n));

export function coordinates(event, rect) {
  return {
    x: clip((event.clientX - rect.left) * SIZE / rect.width),
    y: clip((event.clientY - rect.top) * SIZE / rect.height),
  };
}

// Only extend a dab on release. A drag can start on the same red mark.
export function patch(cloth, stroke) {
  const point = stroke[0];
  if (stroke.some(p => Math.hypot(p.x - point.x, p.y - point.y) > 3)) return;
  for (const [i, { crack, coverage }] of cloth.preview.entries()) {
    if (!crack || coverage < .86 || Math.hypot(crack.x - point.x, crack.y - point.y) > 13) continue;
    const loop = cloth.active[i], points = loop.points;
    const center = points.indexOf(nearestThread([loop], crack, 12));
    if (center < 0) continue;
    return Array.from({ length: 9 }, (_, j) => points[(center + points.length + 4 * (j - 4)) % points.length]);
  }
}

export class Cursor {
  constructor(cloth) {
    this.cloth = cloth;
    this.point = cloth.active[0].points[0];
    this.held = new Map();
  }

  get pouring() { return this.has('pour'); }
  has(action) { return [...this.held.values()].includes(action); }

  guide() {
    const { active, preview } = this.cloth;
    for (let i = 0; i < active.length; i++) {
      const index = (active.indexOf(this.loop) + 1 + i) % active.length;
      if (preview[index]?.sealed) continue;
      this.loop = active[index];
      this.distance = 0;
      this.point = this.loop.points[0];
      return;
    }
    this.loop = null;
  }

  step(ms) {
    const x = this.has('right') - this.has('left');
    const y = this.has('down') - this.has('up');
    if (!x && !y) return;
    if (y) this.loop = null;
    if (this.loop) {
      const { points } = this.loop;
      this.distance = (points.length + this.distance + x * .23 * ms) % points.length;
      this.point = points[Math.floor(this.distance)];
    } else {
      const speed = (this.pouring ? .127 : .21) * ms / Math.hypot(x, y);
      this.point = { x: clip(this.point.x + x * speed), y: clip(this.point.y + y * speed) };
    }
    return this.point;
  }
}

// A second finger lifting over a toolbar button during a drag doesn't reliably
// get a compatibility click. Suppress that click and activate the button once.
export function touchButton(button) {
  button.addEventListener('touchend', event => {
    const touch = event.changedTouches[0];
    if (!event.cancelable || !touch || !button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
    event.preventDefault();
    button.click();
  }, { passive: false });
}
