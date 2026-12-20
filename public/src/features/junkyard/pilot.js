import { EXIT, HEIGHT, WIDTH, NOSE, RADIUS, clamp, distance } from './yard.js';

// The renderer and all input methods share one reversible transform.
export function viewBox(w, h, top, bottom) {
  const portrait = w < h * .9;
  const room = h - top - bottom;
  const scale = portrait ? Math.min(w / HEIGHT, room / WIDTH) : Math.min(w / WIDTH, room / HEIGHT);
  const cx = w / 2, cy = top + room / 2;
  function direction(x, y) {
    return portrait ? { x: -y, y: x } : { x, y };
  }
  function world(x, y) {
    const delta = direction((x - cx) / scale, (y - cy) / scale);
    return { x: WIDTH / 2 + delta.x, y: HEIGHT / 2 + delta.y };
  }
  return { cx, cy, portrait, scale, world, direction };
}

export function destination(flight, point) {
  const part = flight.obstacle?.slots.find(s => distance(s, point) <= RADIUS + .6);
  if (part) return { x: part.home, y: part.y, slot: part.id };
  if (distance(point, EXIT) <= 8) return EXIT;
  return { x: clamp(point.x, NOSE, WIDTH - NOSE), y: clamp(point.y, NOSE, HEIGHT - NOSE) };
}

export function steer(ship, target) {
  if (!target) return { x: 0, y: 0 };
  // Aim the nose at the contact surface, not through the centre: a pilot
  // right beside a stack can still tap the neighbouring wreck.
  if (target.slot != null && ship.slot >= 0 && ship.slot !== target.slot) return { x: -1, y: 0 };
  const y = target.y - ship.y;
  const x = target.slot == null ? target.x - ship.x :
    Math.max(Math.abs(y) < 3 ? 1 : 0, target.x - RADIUS - NOSE - ship.x);
  const d = Math.max(Math.hypot(x, y), 3);
  return { x: x / d, y: y / d };
}

const axes = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
};

export class Pilot {
  constructor(canvas, view, getFlight) {
    this.keys = new Set();
    this.view = view;
    const point = event => {
      const flight = getFlight();
      if (!flight) return;
      const rect = canvas.getBoundingClientRect();
      this.target = destination(flight, view().world(event.clientX - rect.left, event.clientY - rect.top));
    };
    canvas.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || !getFlight()) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      this.pointer = event.pointerId;
      point(event);
    });
    canvas.addEventListener('pointermove', event => {
      if (this.pointer === event.pointerId) point(event);
    });
    canvas.addEventListener('lostpointercapture', () => { this.pointer = null; });
    canvas.addEventListener('pointercancel', () => this.clear());
    window.addEventListener('keyup', event => this.keys.delete(event.code));
  }

  key(code) {
    if (!Object.hasOwn(axes, code)) return false;
    this.target = null;
    this.keys.add(code);
    return true;
  }

  clear() {
    this.pointer = this.target = null;
    this.keys.clear();
  }

  input(ship) {
    if (this.keys.size) {
      let x = 0, y = 0;
      for (const key of this.keys) {
        x += axes[key][0];
        y += axes[key][1];
      }
      const d = Math.max(1, Math.hypot(x, y));
      return this.view().direction(x / d, y / d);
    }
    if (this.target && (distance(ship, this.target) < .5 ||
        (ship.slot >= 0 && (this.target.slot === ship.slot ||
          (this.target.slot == null && this.target.x >= ship.x - 3))))) this.target = null;
    return steer(ship, this.target);
  }
}
