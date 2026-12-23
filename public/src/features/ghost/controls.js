import { width, height } from './estate.js';

const keys = {
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  ' ': 'scare', e: 'scare', shift: 'hide', f: 'hide', q: 'hide',
  z: 'undo', r: 'retry', m: 'sound', p: 'pause', escape: 'pause', '?': 'help',
};
const movement = ['up', 'down', 'left', 'right'];
export const keyId = event => event.code || event.key.toLowerCase();
export function actionFor(event) {
  const key = event.key.toLowerCase();
  if (!event.ctrlKey && !event.altKey && !event.metaKey && Object.hasOwn(keys, key)) return keys[key];
}

export function controls(root, dispatch, suspend) {
  const canvas = root.querySelector('#gfs-house');
  const history = document.querySelector('#history-trigger');
  const menu = root.querySelector('.games-button');
  const book = root.querySelector('#gfs-book');
  const result = root.querySelector('#gfs-result');
  const held = new Map();
  const modal = () => document.querySelector('dialog[open]');
  let pointerFocus;
  let drag;

  function stop() {
    drag = null;
    held.clear();
    suspend();
  }
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width * width,
      y: (event.clientY - rect.top) / rect.height * height };
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button || drag || modal()) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId || modal()) return;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 5) drag.moved = true;
    if (drag.moved) dispatch('move', point(event));
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId || modal()) return;
    dispatch(drag.moved ? 'move' : 'tap', point(event));
    drag = null;
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (drag?.id === event.pointerId) drag = null;
    });
  }

  for (const button of root.querySelectorAll('[data-do]')) {
    button.addEventListener('click', () => {
      drag = null;
      dispatch(button.dataset.do);
    });
  }
  for (const button of [history, menu]) button.addEventListener('click', stop, true);
  for (const dialog of [book, result, document.querySelector('#history-dialog'), document.querySelector('#games-menu')]) {
    dialog.addEventListener('close', suspend);
  }
  result.addEventListener('cancel', event => event.preventDefault());
  window.addEventListener('blur', () => {
    stop();
    if (!modal()) dispatch('blur');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
      if (!modal()) dispatch('blur');
    }
  });

  // Remember how a dialog was opened. Escape can restore a pointer-opened
  // trigger with :focus-visible before the dialog's close event runs.
  document.addEventListener('click', event => {
    if (!modal()) pointerFocus = event.detail ? event.target.closest('button') : null;
  }, true);
  // Shift is also a modifier for Help and reverse Tab navigation.
  function cancelShiftTap() {
    for (const [id, action] of held) if (action === 'shiftTap') held.delete(id);
  }
  window.addEventListener('pointerdown', cancelShiftTap, true);
  window.addEventListener('keydown', event => {
    if (!event.repeat) cancelShiftTap();
    if (event.key === 'Tab') pointerFocus = null;
    const action = actionFor(event);
    if (!action) return;
    if (modal() && !(book.open && event.key.toLowerCase() === 'p') &&
        !(result.open && (action === 'retry' || action === 'undo'))) return;
    const focus = document.activeElement?.closest('button, a');
    if (event.key === ' ' && focus && focus !== pointerFocus) return;
    event.preventDefault();
    const id = keyId(event);
    if (event.repeat || held.has(id)) return;
    if (event.key === 'Shift') {
      held.set(id, 'shiftTap');
      return;
    }
    held.set(id, action);
    drag = null;
    if (movement.includes(action)) {
      canvas.focus({ preventScroll: true });
      dispatch('move');
    } else dispatch(action);
  });
  window.addEventListener('keyup', event => {
    const id = keyId(event);
    const action = held.get(id);
    held.delete(id);
    if (action === 'shiftTap' && !modal()) {
      drag = null;
      dispatch('hide');
    }
  });

  // Chromium sometimes omits click for a second finger during a canvas drag.
  for (const button of [...root.querySelectorAll('button'), history, document.querySelector('#history-close')]) {
    let tapped = false;
    button.addEventListener('pointerdown', () => { tapped = false; });
    button.addEventListener('click', event => {
      if (tapped && event.detail) {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    }, true);
    button.addEventListener('touchend', event => {
      if (!event.cancelable && !event.touches.length) return;
      const point = event.changedTouches[0];
      if (!button.contains(document.elementFromPoint(point.clientX, point.clientY))) return;
      if (event.cancelable) event.preventDefault();
      const fromGame = !modal();
      tapped = true;
      button.click();
      if (fromGame) pointerFocus = button;
    }, { passive: false });
  }
  function directions() {
    const active = new Set(held.values());
    return [active.has('right') - active.has('left'), active.has('down') - active.has('up')];
  }
  return { stop, directions };
}
