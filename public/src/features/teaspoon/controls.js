import { width, height, contact, along, clamp } from './table.js';

const directions = {
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
};
const shortcuts = {
  ' ': 'step', z: 'undo', u: 'undo', r: 'retry', p: 'pause', escape: 'pause', m: 'sound', '?': 'help',
};

export const keyId = event => event.code || event.key.toLowerCase();
const snapDistance = .27;

export function actionFor(event) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
  const key = event.key.toLowerCase();
  if (/^[1-6]$/.test(key)) return Number(key) - 1;
  if (Object.hasOwn(directions, key)) return directions[key];
  if (Object.hasOwn(shortcuts, key)) return shortcuts[key];
}

export function hitTest(pieces, x, y, reach) {
  let best = Infinity;
  let index = -1;
  for (const p of pieces) {
    const [u, v] = contact(p, x, y);
    const distance = Math.min(Math.hypot(u - x, v - y) - 10, Math.hypot(x - p.x, y - p.y) - p.head);
    if (distance < reach && distance < best) {
      index = p.index;
      best = distance;
    }
  }
  return index;
}

export function controls(root, getGame, dispatch, suspend) {
  const canvas = root.querySelector('#nt-table');
  const menu = root.querySelector('dialog');
  const games = root.querySelector('.games-button');
  const history = document.querySelector('#history-trigger');
  const modal = () => document.querySelector('dialog[open]');
  const held = new Set();
  let drag, pointerFocus, selected = 0, hover = -1;

  function settle() {
    if (!drag?.moved) return;
    const game = getGame();
    const p = game.pieces[drag.index];
    const target = Math.abs(p.target - drag.start) >= snapDistance ? 1 - drag.start : drag.start;
    game.move(p.index, target, drag);
  }

  function clear() {
    held.clear();
    settle();
    drag = null;
    hover = -1;
    canvas.style.cursor = '';
  }

  function stop() {
    clear();
    suspend();
  }

  const choices = getGame().pieces.map(({ index }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-keyshortcuts', index + 1);
    button.addEventListener('focus', () => { selected = index; });
    button.addEventListener('click', () => getGame().toggle(index));
    root.querySelector('#nt-utensils').append(button);
    return button;
  });

  function refresh(game) {
    for (const p of game.pieces) {
      const button = choices[p.index];
      const [x, y] = along(p, p.head ? p.head + 33 : 0);
      button.style.left = (x / width * 100 - 3) + '%';
      button.style.top = (y / height * 100 - 4) + '%';
      button.disabled = game.phase !== 'play';
      const direction = p.target > .5 ? -1 : 1;
      const side = p.dx ? p.dx * direction > 0 ? 'right' : 'left' : p.dy * direction > 0 ? 'down' : 'up';
      const active = p.index === game.lock ? ', nearest to compass' : '';
      button.setAttribute('aria-label', (p.index + 1) + '. Slide ' + p.kind + ' ' + side + active);
    }
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = width / rect.width;
    const x = (event.clientX - rect.left) * scale;
    const y = (event.clientY - rect.top) * height / rect.height;
    const reach = event.pointerType === 'mouse' ? 20 : clamp(19 * scale, 25, 66);
    return { x, y, index: hitTest(getGame().pieces, x, y, reach) };
  }

  canvas.addEventListener('pointerdown', event => {
    if (drag || modal() || event.button || getGame().phase !== 'play') return;
    const { x, y, index } = point(event);
    if (index < 0) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({ preventScroll: true });
    selected = index;
    const p = getGame().pieces[index];
    drag = { id: event.pointerId, x, y, index, start: p.target, moved: false };
    canvas.style.cursor = 'grabbing';
  });

  function slide(event) {
    const { x, y } = point(event);
    const p = getGame().pieces[drag.index];
    const delta = ((x - drag.x) * p.dx + (y - drag.y) * p.dy) / (p.dx ** 2 + p.dy ** 2);
    if (!drag.moved && Math.abs(delta) < snapDistance) return;
    drag.moved = true;
    getGame().move(drag.index, drag.start + delta, drag);
  }

  canvas.addEventListener('pointermove', event => {
    if (drag) {
      if (drag.id === event.pointerId) slide(event);
    } else if (event.pointerType === 'mouse') {
      hover = getGame().phase === 'play' ? point(event).index : -1;
      canvas.style.cursor = hover < 0 ? '' : 'grab';
    }
  });
  canvas.addEventListener('pointerleave', () => { hover = -1; });

  function finish(event) {
    if (event.pointerId !== drag?.id) return;
    const game = getGame();
    if (event.type === 'pointerup') slide(event);
    if (drag.moved) settle();
    else if (event.type === 'pointerup' && point(event).index === drag.index) {
      game.toggle(drag.index);
    }
    drag = null;
    canvas.style.cursor = '';
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, finish);

  for (const button of root.querySelectorAll('[data-nt]')) {
    button.addEventListener('click', () => dispatch(button.dataset.nt));
  }

  for (const trigger of [history, games]) trigger.addEventListener('click', stop, true);
  for (const dialog of [menu, document.querySelector('#history-dialog'), document.querySelector('#games-menu')]) {
    dialog.addEventListener('close', stop);
  }
  function leave() {
    stop();
    if (!modal()) dispatch('away');
  }
  window.addEventListener('blur', leave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

  // History refocuses its trigger. Space belongs to a keyboard-opened trigger only.
  document.addEventListener('click', event => {
    if (!modal()) pointerFocus = event.detail ? event.target.closest('button') : null;
  }, true);

  window.addEventListener('keydown', event => {
    if (event.key === 'Tab') {
      pointerFocus = null;
      hover = -1;
      if (document.activeElement === document.body && !event.shiftKey && !modal() && !choices[0].disabled) {
        event.preventDefault();
        choices[0].focus({ preventScroll: true });
      }
      return;
    }
    const action = actionFor(event);
    if (action === undefined) return;
    if (modal()) {
      if (menu.open && event.key.toLowerCase() === 'p' && !event.repeat) dispatch('pause');
      return;
    }
    const focus = document.activeElement;
    if (action === 'step' && focus.matches('button,a,input') && focus !== pointerFocus && !choices.includes(focus)) return;
    event.preventDefault();
    const id = keyId(event);
    if (event.repeat || held.has(id)) return;
    held.add(id);
    const game = getGame();
    if (typeof action === 'number' || Array.isArray(action) || action === 'step') {
      if (game.phase === 'won' && action === 'step') return dispatch('next');
      if (drag || game.phase !== 'play') return;
      if (typeof action === 'number') selected = action;
      hover = -1;
      choices[selected].focus({ preventScroll: true });
      if (action === 'step') game.toggle(selected);
      if (Array.isArray(action)) {
        const p = game.pieces[selected];
        const projection = p.dx * action[0] + p.dy * action[1];
        if (projection) game.move(selected, projection > 0 ? 1 : 0);
      }
    } else dispatch(action);
  });
  window.addEventListener('keyup', event => held.delete(keyId(event)));

  // Touchend still arrives when a second finger or a recent drag suppresses click.
  for (const button of [...root.querySelectorAll('[data-nt]'), games, history, document.querySelector('#history-close')]) {
    let tapped = false;
    button.addEventListener('pointerdown', () => { tapped = false; });
    button.addEventListener('click', event => {
      if (tapped && event.detail) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    button.addEventListener('touchend', event => {
      const { clientX, clientY } = event.changedTouches[0];
      if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
      if (event.cancelable) event.preventDefault();
      const outside = !modal();
      tapped = true;
      button.click();
      if (outside) pointerFocus = button;
    }, { passive: false });
  }

  return {
    clear, refresh,
    reset() { clear(); selected = 0; },
    get dragging() { return drag?.index; },
    get highlight() { return drag?.index ?? (hover < 0 ? choices.indexOf(document.activeElement) : hover); },
  };
}
