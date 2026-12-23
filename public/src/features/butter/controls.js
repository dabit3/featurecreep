import { clamp } from './skate.js';

const keys = new Map([
  ['a', 'left'], ['arrowleft', 'left'], ['d', 'right'], ['arrowright', 'right'],
  ['w', 'fast'], ['arrowup', 'fast'], ['s', 'slow'], ['arrowdown', 'slow'],
  [' ', 'action'], ['enter', 'action'], ['h', 'info'], ['p', 'break'],
  ['r', 'retry'], ['m', 'sound'], ['i', 'hint'],
]);

export function binding(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
  return keys.get(event.key.toLowerCase());
}

export function keyId(event) {
  return event.code || event.key.toLowerCase();
}

// A second finger tapping the toolbar during a carve may not produce a
// click in Chromium. Never synthesize taps in scrollable menus.
function tap(button) {
  let lastTap = -Infinity;
  button.addEventListener('touchend', event => {
    if (!event.cancelable || button.disabled) return;
    const { clientX, clientY } = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    lastTap = event.timeStamp;
    button.focus({ preventScroll: true });
    button.click();
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && event.timeStamp - lastTap < 600) event.stopImmediatePropagation();
  }, true);
}

export function controls(root, paused, middle, act) {
  const held = new Map();
  const lean = [...root.querySelectorAll('[data-lean]')];
  const canvas = root.querySelector('#be-ice');
  const jump = root.querySelector('#be-jump');
  let steer = 0, throttle = 0, keyboardFocus = false;
  function read() {
    steer = throttle = 0;
    for (const value of held.values()) {
      if (value.side) steer = value.side;
      if (value.pace) throttle = value.pace;
    }
    for (const b of lean) b.setAttribute('aria-pressed', String(Number(b.dataset.lean) === steer));
  }
  function release() {
    held.clear();
    read();
  }
  function drop(id) {
    if (held.delete(id)) read();
  }
  for (const target of [canvas, ...lean, jump]) {
    target.addEventListener('pointerdown', event => {
      if (paused() || event.button !== 0) return;
      event.preventDefault();
      target.setPointerCapture(event.pointerId);
      const mid = middle();
      const side = Number(target.dataset.lean) || (event.clientX < mid ? -1 : 1);
      if (target !== jump) {
        held.set(event.pointerId, { side, y: event.clientY, mid });
        read();
      }
      act(target === jump || target === canvas ? 'press' : 'steer');
    });
    target.addEventListener('pointermove', event => {
      const point = held.get(event.pointerId);
      if (!point) return;
      const x = event.clientX - point.mid;
      if (Math.abs(x) > 12) point.side = Math.sign(x);
      const dy = point.y - event.clientY;
      point.pace = Math.sign(dy) * clamp((Math.abs(dy) - 14) / 65);
      read();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      target.addEventListener(type, event => drop(event.pointerId));
    }
    target.addEventListener('contextmenu', event => event.preventDefault());
    target.addEventListener('click', event => {
      if (!event.detail && !paused()) act(target === jump ? 'action' : 'steer');
    });
  }

  for (const button of [document.querySelector('#history-trigger'),
    ...root.querySelectorAll('.be-bar button, #be-order, #be-next, #be-again')]) tap(button);

  // A pointer-opened History restores button focus too. Only a keyboard
  // opener should let the next Space reopen it instead of tucking.
  document.addEventListener('pointerdown', () => {
    if (!paused()) keyboardFocus = false;
  }, true);
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented) return;
    if (event.key === 'Tab' && !paused()) keyboardFocus = true;
    const action = binding(event);
    if (!action) return;
    if (event.repeat) {
      if (event.key === 'Enter' || !paused()) event.preventDefault();
      return;
    }
    if (paused()) {
      const panel = root.querySelector('dialog[open]');
      if (panel?.dataset.opener === action) panel.close();
      return;
    }
    const focused = event.target.closest?.('button, a');
    const onLean = keyboardFocus && focused?.hasAttribute('data-lean') && action === 'action';
    if (keyboardFocus && action === 'action' && focused && !onLean) return;
    event.preventDefault();
    const side = onLean ? Number(focused.dataset.lean) : Number(action === 'right') - Number(action === 'left');
    const pace = Number(action === 'fast') - Number(action === 'slow');
    if (side || pace) {
      if (keyboardFocus && focused && !onLean) canvas.focus({ preventScroll: true });
      held.set(keyId(event), { side, pace });
      read();
      if (side) act('steer');
    } else {
      act(action);
    }
  });
  document.addEventListener('keyup', event => drop(keyId(event)));
  window.addEventListener('blur', release);
  return { release, get steer() { return steer; }, get throttle() { return throttle; } };
}
