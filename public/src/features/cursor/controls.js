import { dockRadius } from './courses.js';
import { distance } from './geometry.js';

const directions = new Set(['arrowup', 'w', 'arrowdown', 's', 'arrowleft', 'a', 'arrowright', 'd']);

const physical = e => e.code || e.key.toLowerCase();

export class Steering {
  held = new Map();

  press(e) {
    const key = e.key.toLowerCase();
    if (key !== 'shift' && !directions.has(key)) return false;
    if (!e.repeat) this.held.set(physical(e), key);
    return true;
  }

  release(e) {
    this.held.delete(physical(e));
  }

  delta(dt) {
    const held = [...this.held.values()];
    const has = (key, alt) => Number(held.includes(key) || held.includes(alt));
    const x = has('arrowright', 'd') - has('arrowleft', 'a');
    const y = has('arrowdown', 's') - has('arrowup', 'w');
    if (!x && !y) return null;
    const step = (held.includes('shift') ? 78 : 314) * dt / Math.hypot(x, y);
    return { x: x * step, y: y * step };
  }
}

export function bindControls(canvas, view, actions) {
  const keys = new Steering();
  let finger, pointerControl;
  let mouse = false;
  const disengage = () => {
    keys.held.clear();
    finger = null;
    mouse = false;
    canvas.dataset.steering = 'false';
  };

  function steerMouse(e) {
    if (finger || !actions.playable()) return;
    const p = view.point(e);
    if (!mouse && distance(p, actions.tip()) > dockRadius) return;
    if (!mouse) {
      keys.held.clear();
      mouse = true;
      canvas.dataset.steering = 'true';
    }
    actions.move(p);
  }

  canvas.addEventListener('pointerdown', e => {
    if (!actions.playable() || e.button !== 0) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    if (e.pointerType === 'mouse') {
      steerMouse(e);
      actions.shed();
    } else if (finger) {
      actions.shed();
    } else {
      disengage();
      canvas.setPointerCapture(e.pointerId);
      finger = { id: e.pointerId, anchor: view.point(e), x: e.clientX, y: e.clientY };
    }
  });

  // The entire plate is a relative touch pad. A new drag never teleports
  // the tip to the finger; anchor each sample anew to allow edge reversal.
  function drag(e) {
    if (finger?.id !== e.pointerId) return;
    if (!finger.moved && Math.hypot(e.clientX - finger.x, e.clientY - finger.y) < 3) return;
    finger.moved = true;
    const p = view.point(e), tip = actions.tip();
    const target = { x: tip.x + p.x - finger.anchor.x, y: tip.y + p.y - finger.anchor.y };
    finger.anchor = p;
    actions.move(target);
  }

  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') steerMouse(e);
    else drag(e);
  });
  canvas.addEventListener('pointerup', e => {
    if (finger?.id !== e.pointerId) return;
    drag(e);
    if (finger && !finger.moved) actions.shed();
    finger = null;
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (finger?.id === e.pointerId) finger = null;
  });
  canvas.addEventListener('pointercancel', e => {
    if (finger?.id === e.pointerId) finger = null;
  });
  canvas.addEventListener('pointerleave', e => {
    if (e.pointerType === 'mouse' && mouse) disengage();
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // A touch on the toolbar while dragging may never synthesize a click.
  // Activate once on release inside, cancelling the compatibility click.
  document.querySelectorAll('#cursor button, #history-trigger').forEach(button => {
    let lastTouch = -Infinity;
    button.addEventListener('touchend', e => {
      const rect = button.getBoundingClientRect();
      const inside = Array.from(e.changedTouches).some(t =>
        t.clientX >= rect.left && t.clientX <= rect.right &&
        t.clientY >= rect.top && t.clientY <= rect.bottom);
      e.preventDefault();
      if (inside) {
        lastTouch = performance.now();
        pointerControl = button;
        button.click();
      }
    }, { passive: false });
    button.addEventListener('click', e => {
      if (e.detail && performance.now() - lastTouch < 500) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  });

  document.addEventListener('click', e => {
    if (e.detail && !document.querySelector('dialog[open]')) pointerControl = e.target.closest('button,a');
  }, true);
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();
    const activate = key === ' ' || key === 'enter';
    if (key === 'tab') pointerControl = null;
    if (activate && e.repeat) { e.preventDefault(); return; }
    if (actions.dialogKey(key, e.repeat)) {
      e.preventDefault();
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (activate && e.target.closest('button,a') && e.target !== pointerControl) return;
    if (keys.press(e)) {
      if (key === 'shift') return;
      e.preventDefault();
      if (!e.repeat && actions.playable()) {
        canvas.focus({ preventScroll: true });
        mouse = false;
        canvas.dataset.steering = 'false';
        finger = null;
        actions.start();
      }
      return;
    }
    if (!activate && !['p', 'm', 'h', 'r', 'escape'].includes(key)) return;
    e.preventDefault();
    if (!e.repeat) actions.command(key);
  });
  window.addEventListener('keyup', e => keys.release(e));

  return {
    disengage,
    delta: dt => {
      const p = keys.delta(dt);
      return p && view.orient(p);
    },
    get mouse() { return mouse; },
    get touching() { return Boolean(finger); },
    get finger() { return finger?.moved ? finger.anchor : null; },
  };
}
