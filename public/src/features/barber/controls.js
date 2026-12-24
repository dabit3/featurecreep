import { distance, mix } from './garden.js';

// Mobile Chromium can skip the compatibility click after a drag or
// while a second finger is steering. Never accept a release off button.
export function activate(button, action) {
  let lastTap = -Infinity;
  button.addEventListener('touchend', e => {
    const rect = button.getBoundingClientRect();
    const hit = [...e.changedTouches].some(t => t.clientX >= rect.left && t.clientX < rect.right &&
      t.clientY >= rect.top && t.clientY < rect.bottom);
    e.preventDefault();
    if (hit && !button.disabled) {
      lastTap = performance.now();
      action(true);
    }
  }, { passive: false });
  button.addEventListener('click', e => {
    if (e.detail && performance.now() - lastTap < 600) return;
    action(e.detail !== 0);
  });
}

const directions = {
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
};

export class Steering {
  held = new Map();

  press(event) {
    const key = event.key.toLowerCase();
    if (!Object.hasOwn(directions, key)) return false;
    this.held.set(event.code || key, directions[key]);
    return true;
  }

  release(event) { this.held.delete(event.code || event.key.toLowerCase()); }
  clear() { this.held.clear(); }

  get vector() {
    let dx = 0, dy = 0;
    for (const [x, y] of this.held.values()) { dx += x; dy += y; }
    return [Math.sign(dx), Math.sign(dy)];
  }
}

export function wireControls(field, game, court, actions) {
  const steering = new Steering();
  let drag = null;
  let hover = null;

  function reset() {
    steering.clear();
    drag = null;
    hover = null;
    field.classList.remove('sb-dragging');
  }

  const focusPlay = () => field.focus({ preventScroll: true });
  window.addEventListener('keyup', e => steering.release(e));
  window.addEventListener('blur', reset);
  window.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    const enter = key === ' ' || key === 'enter';
    if (enter && e.repeat) {
      e.preventDefault();
      return;
    }
    if (actions.external()) return;
    if (enter && e.target.closest?.('button, a, summary, video, input, [contenteditable]')) return;
    const menu = actions.menu();
    const shortcut = {
      ' ': 'snip', enter: 'snip', p: 'pause', h: 'help', r: 'restart', m: 'sound',
      z: 'undo', backspace: 'undo', escape: 'pause',
    };
    if (key === 'escape' && menu) return;
    if (Object.hasOwn(shortcut, key)) {
      e.preventDefault();
      if (!e.repeat) actions.run(shortcut[key], true);
    } else if (!menu && game.active && Object.hasOwn(directions, key)) {
      e.preventDefault();
      if (e.repeat) return;
      focusPlay();
      steering.press(e);
      drag = null;
    }
  }, true);

  function pointer(e) {
    const rect = field.getBoundingClientRect();
    const p = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const point = court.ground(p);
    const bud = court.nearest(game, p, e.pointerType !== 'mouse');
    return { point, bud, p };
  }

  field.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary || !game.active || actions.blocked()) return;
    e.preventDefault();
    focusPlay();
    steering.clear();
    field.setPointerCapture(e.pointerId);
    const { point, bud, p } = pointer(e);
    if (!bud && point.y < 0) {
      actions.note('Cut the shadow on the stone, not the hedge.');
      return;
    }
    drag = { id: e.pointerId, last: p, cutting: Boolean(bud), moved: false };
    if (bud) game.aim(bud);
    else if (game.shade.contains(point)) game.walk(point);
    else drag.sun = true;
  });

  function move(e) {
    if (!game.active || actions.blocked()) return;
    const { point, bud, p } = pointer(e);
    if (e.pointerType === 'mouse') hover = bud;
    if (e.pointerId !== drag?.id) return;
    const span = distance(drag.last, p);
    if (!span || (!drag.moved && span < 6)) return;
    drag.moved = true;
    if (e.pointerType === 'touch') {
      hover = bud;
      field.classList.add('sb-dragging');
    }
    // Coalesced pointer events can cross a whole branch in one frame.
    const steps = Math.ceil(span / 6);
    for (let i = 1; i <= steps; i++) {
      const hit = i === steps ? bud : court.nearest(game, mix(drag.last, p, i / steps), e.pointerType !== 'mouse');
      if (!hit) continue;
      drag.cutting = true;
      game.aim(hit, true);
    }
    drag.last = p;
    drag.sun = !drag.cutting && point.y >= 0 && !game.shade.contains(point);
    if (!drag.cutting && game.shade.contains(point)) game.walk(point);
  }
  field.addEventListener('pointermove', move);
  field.addEventListener('pointerleave', () => { hover = null; });
  field.addEventListener('pointerup', e => {
    if (e.pointerId !== drag?.id) return;
    move(e);
    const sun = drag.sun;
    reset();
    if (sun && !actions.blocked()) game.burn();
  });
  field.addEventListener('pointercancel', reset);
  field.addEventListener('contextmenu', e => e.preventDefault());
  return { reset, steering, get hover() { return hover; } };
}
