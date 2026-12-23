import { days } from './timetable.js';

const keys = {
  arrowleft: -1, a: -1, arrowright: 1, d: 1, arrowup: 'hop', w: 'hop', ' ': 'hop',
  arrowdown: 'target', s: 'target', e: 'pull', z: 'undo', u: 'undo', r: 'retry',
  p: 'pause', escape: 'pause', m: 'sound', '?': 'help',
};

export const physicalKey = event => event.code || event.key.toLowerCase();
export function actionFor(event) {
  if (event.metaKey || event.altKey || event.ctrlKey) return;
  const key = event.key.toLowerCase();
  if (Object.hasOwn(keys, key)) return keys[key];
  if (/^[1-6]$/.test(key)) return 'pin' + key;
}

export function controls(root, dispatch, suspend) {
  const canvas = root.querySelector('#xp-scene');
  const menu = root.querySelector('.games-button');
  const history = document.querySelector('#history-trigger');
  const slip = root.querySelector('dialog');
  const held = new Map();
  const directions = root.querySelectorAll('[data-dir]');
  const modal = () => document.querySelector('dialog[open]');
  let pointerFocus, target = -1;

  function updateHeld() {
    const values = new Set(held.values());
    for (const button of directions) button.toggleAttribute('data-held', values.has(+button.dataset.dir));
  }

  function clear() {
    held.clear();
    updateHeld();
    target = -1;
  }

  function stop() {
    clear();
    suspend();
  }

  const pins = days.slice(0, 6).map((name, day) => {
    const pin = document.createElement('button');
    pin.type = 'button';
    pin.dataset.day = day;
    pin.setAttribute('aria-keyshortcuts', day + 1);
    pin.addEventListener('pointerenter', () => { target = day; });
    pin.addEventListener('pointerleave', () => { if (target === day) target = -1; });
    pin.addEventListener('focus', () => { target = day; });
    pin.addEventListener('blur', () => { if (target === day) target = -1; });
    pin.addEventListener('click', event => {
      const box = pin.getBoundingClientRect();
      const x = event.detail ? event.clientX : pin.tapX;
      dispatch('pin' + (day + 1), x > box.left + box.width / 2 ? 1 : -1);
      pin.tapX = null;
    });
    root.querySelector('#xp-hooks').append(pin);
    return pin;
  });

  function position(cards) {
    pins.forEach((pin, day) => {
      const { x, y, w, h, pin: size } = cards[day];
      Object.assign(pin.style, {
        left: (x - w / 2) + 'px', top: (y - size * .66) + 'px', width: w + 'px', height: (h + size * .66) + 'px',
      });
    });
  }

  function refresh(game) {
    pins.forEach((pin, day) => {
      const count = game.sheets[day].pins;
      const hidden = !count || game.phase !== 'play';
      if (hidden && pin === document.activeElement) canvas.focus({ preventScroll: true });
      if (pin.hidden !== hidden) pin.hidden = hidden;
      if (hidden && target === day) target = -1;
      const state = game.blocked(day) ? ', locked' : game.risk(day) ? ', unsafe' : '';
      const label = 'Pull ' + days[day] + ' pin' + (count === 2 ? ', two pins' : '') + state;
      if (pin.getAttribute('aria-label') !== label) pin.setAttribute('aria-label', label);
    });
  }

  for (const button of directions) {
    button.addEventListener('pointerdown', event => {
      if (event.button || modal()) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      held.set(event.pointerId, +button.dataset.dir);
      updateHeld();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => {
        if (held.delete(event.pointerId)) updateHeld();
      });
    }
    button.addEventListener('click', event => {
      if (!event.detail) dispatch('step', +button.dataset.dir);
    });
  }
  for (const button of root.querySelectorAll('[data-xp]')) {
    button.addEventListener('click', () => dispatch(button.dataset.xp));
  }
  for (const trigger of [history, menu]) trigger.addEventListener('click', stop, true);
  for (const dialog of document.querySelectorAll('#games-menu, #history-dialog, #xp-slip')) {
    dialog.addEventListener('close', stop);
  }
  for (const type of ['blur', 'visibilitychange']) {
    const source = type === 'blur' ? window : document;
    source.addEventListener(type, () => {
      if (type === 'visibilitychange' && !document.hidden) return;
      stop();
      if (!modal()) dispatch('away');
    });
  }

  // On close, History restores its trigger. Only keyboard-opened controls keep Space.
  document.addEventListener('click', event => {
    if (!modal()) pointerFocus = event.detail ? event.target.closest('button') : null;
  }, true);
  window.addEventListener('keydown', event => {
    if (event.key === 'Tab') pointerFocus = null;
    const action = actionFor(event);
    if (!action || event.isComposing) return;
    if (modal() && !(slip.open && event.key.toLowerCase() === 'p')) return;
    const focus = document.activeElement?.closest('button, a, input');
    if (event.key === ' ' && focus && focus !== pointerFocus) return;
    event.preventDefault();
    const id = physicalKey(event);
    if (event.repeat || held.has(id)) return;
    held.set(id, action);
    if (typeof action === 'number') {
      canvas.focus({ preventScroll: true });
      updateHeld();
    } else if (action === 'target') {
      for (let i = 1; i <= pins.length; i++) {
        const next = (target + i) % pins.length;
        if (!pins[next].hidden) { target = next; break; }
      }
    } else if (action === 'pull') {
      const selected = target < 0 ? pins.findIndex(pin => !pin.hidden) : target;
      if (selected >= 0) dispatch('pin' + (selected + 1));
    } else dispatch(action);
  });
  window.addEventListener('keyup', event => {
    if (held.delete(physicalKey(event))) updateHeld();
  });

  // A second finger on Hop or a pin doesn't reliably generate a click during a hold.
  for (const button of [...root.querySelectorAll('button:not([data-dir])'), history, document.querySelector('#history-close')]) {
    let tapped = false;
    button.addEventListener('pointerdown', () => { tapped = false; });
    button.addEventListener('click', event => {
      if (tapped && event.detail) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    button.addEventListener('touchend', event => {
      const point = event.changedTouches[0];
      if (!button.contains(document.elementFromPoint(point.clientX, point.clientY))) return;
      if (event.cancelable) event.preventDefault();
      const outside = !modal();
      tapped = true;
      if (button.dataset.day !== undefined) button.tapX = point.clientX;
      button.click();
      if (outside) pointerFocus = button;
    }, { passive: false });
  }

  return {
    clear, position, refresh,
    get focus() { return target; },
    get axis() {
      const values = new Set(held.values());
      return Number(values.has(1)) - Number(values.has(-1));
    },
  };
}
