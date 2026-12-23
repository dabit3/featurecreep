const actions = {
  '1': 0, '2': 1, '3': 2, '4': 3, arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  ' ': 'space', p: 'march', escape: 'pause', r: 'retry', z: 'undo', m: 'sound', '?': 'help',
};

export const keyId = event => event.code || event.key.toLowerCase();
export function keyAction(event) {
  const key = event.key.toLowerCase();
  if (!event.ctrlKey && !event.altKey && !event.metaKey && Object.hasOwn(actions, key))
    return actions[key];
}

export function controls(root, dispatch, hit, suspend) {
  const lookup = name => root.querySelector('#omr-' + name);
  const sheet = lookup('score');
  const rest = lookup('rest');
  const book = lookup('book');
  const history = document.querySelector('#history-trigger');
  const close = document.querySelector('#history-close');
  const games = root.querySelector('.games-button');
  const modal = () => document.querySelector('dialog[open]');
  const held = new Set();
  let pointerFocus;
  let drag;

  function slide(event) {
    if (event.pointerId !== drag || modal()) return;
    const rect = sheet.getBoundingClientRect();
    const position = Math.max(.5, Math.min(3.5, 4 * (event.clientY - rect.top) / rect.height));
    dispatch(Math.floor(position));
    rest.style.top = position * 25 + '%';
  }
  function release() {
    if (drag === undefined) return;
    drag = undefined;
    sheet.classList.remove('omr-drag');
    const chosen = sheet.querySelector('[aria-pressed=true]');
    rest.style.top = (+chosen.dataset.part + .5) * 25 + '%';
  }
  function stop() {
    release();
    held.clear();
    suspend();
  }

  sheet.addEventListener('pointerdown', event => {
    if (event.button || drag !== undefined || modal() || sheet.querySelector(':disabled')) return;
    event.preventDefault();
    sheet.focus({ preventScroll: true });
    drag = event.pointerId;
    sheet.classList.add('omr-drag');
    sheet.setPointerCapture(drag);
    slide(event);
  });
  sheet.addEventListener('pointermove', slide);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    sheet.addEventListener(type, event => {
      if (event.pointerId === drag) release();
    });
  sheet.addEventListener('click', event => {
    const button = event.target.closest('[data-part]');
    if (button && !event.detail) dispatch(+button.dataset.part);
  });
  lookup('town').addEventListener('pointerdown', event => {
    if (event.button || modal()) return;
    const rect = event.target.getBoundingClientRect();
    const part = hit(event.clientX - rect.left, event.clientY - rect.top);
    if (part !== undefined) dispatch(part);
  });

  for (const name of ['step', 'march', 'undo', 'retry', 'help', 'sound', 'next', 'repeat', 'reset'])
    lookup(name).addEventListener('click', () => dispatch(name));
  for (const name of ['close', 'back'])
    lookup(name).addEventListener('click', () => book.close());
  for (const button of [games, history, lookup('help')])
    button.addEventListener('click', stop, true);
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  // Space follows the game after a pointer-opened dialog restores its trigger,
  // but stays native when the player tabbed to that trigger.
  document.addEventListener('click', event => {
    if (!modal()) pointerFocus = event.detail ? event.target.closest('button') : null;
  }, true);
  window.addEventListener('keydown', event => {
    if (modal()) return;
    if (event.key === 'Tab') pointerFocus = null;
    const action = keyAction(event);
    if (action === undefined) return;
    const focused = document.activeElement?.closest('button, a');
    if (action === 'space' && focused && focused !== pointerFocus) return;
    event.preventDefault();
    const id = keyId(event);
    if (event.repeat || held.has(id)) return;
    held.add(id);
    release();
    if (action === 'help') stop();
    dispatch(action);
  });
  window.addEventListener('keyup', event => held.delete(keyId(event)));

  // During a drag a second finger can finish a tap without generating click.
  for (const button of [...root.querySelectorAll('button:not([data-part])'), history, close]) {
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
      tapped = true;
      const fromGame = !modal();
      button.click();
      if (fromGame) pointerFocus = button;
    }, { passive: false });
  }
  return release;
}
