const bindings = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowdown: 'duck', s: 'duck', arrowup: 'jump', w: 'jump',
  ' ': 'pour', x: 'pour', e: 'pour', z: 'undo', r: 'retry',
  '?': 'help', m: 'sound', p: 'pause', escape: 'pause',
};

export const keyId = event => event.code || event.key.toLowerCase();
export const actionFor = event => {
  const key = event.key.toLowerCase();
  if (!event.ctrlKey && !event.altKey && !event.metaKey && Object.hasOwn(bindings, key))
    return bindings[key];
};

export function bindControls(root, paused, tick, dispatch) {
  const held = new Map();
  const buttons = [...root.querySelectorAll('[data-act]')];
  const page = root.querySelector('#ce-page');
  let pointerFocus;

  function highlight() {
    const active = new Set(held.values());
    for (const button of buttons)
      button.classList.toggle('ce-held', active.has(button.dataset.act));
  }

  function press(id, action) {
    tick();
    if (paused()) return;
    held.set(id, action);
    highlight();
    dispatch(action);
  }

  function release(id) {
    if (!held.has(id)) return;
    tick();
    held.delete(id);
    highlight();
  }

  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      if (event.button || paused()) return;
      button.setPointerCapture(event.pointerId);
      press(event.pointerId, button.dataset.act);
    });
    button.addEventListener('click', event => {
      if (event.detail || paused()) return;
      // Keyboard and assistive technology clicks have no pointer lifetime.
      const id = Symbol();
      press(id, button.dataset.act);
      setTimeout(() => release(id), 160);
    });
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    window.addEventListener(type, event => release(event.pointerId));

  // Remember how a dialog was opened: History restores focus even for mouse
  // users, and its close event can arrive after the next Space keydown.
  document.addEventListener('click', event => {
    if (!paused()) pointerFocus = event.detail ? event.target.closest('button') : null;
  }, true);
  window.addEventListener('keydown', event => {
    if (event.key === 'Tab' && !paused()) pointerFocus = null;
    const action = actionFor(event);
    if (!action) return;
    if (paused()) {
      if (page.open && event.key.toLowerCase() === 'p' && !event.repeat) page.close();
      return;
    }
    const focused = document.activeElement?.closest('button, a');
    if (event.key === ' ' && focused && pointerFocus !== focused) return;
    event.preventDefault();
    if (!event.repeat) press(keyId(event), action);
  });
  window.addEventListener('keyup', event => release(keyId(event)));

  // A second finger may not generate a click while the first holds a direction.
  const history = document.querySelector('#history-trigger');
  const close = document.querySelector('#history-close');
  for (const button of [...root.querySelectorAll('button:not([data-act])'), history, close]) {
    let handled = false;
    button.addEventListener('pointerdown', () => { handled = false; });
    button.addEventListener('click', event => {
      if (handled && event.detail) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    button.addEventListener('touchend', event => {
      if (!event.cancelable && !event.touches.length) return;
      const touch = event.changedTouches[0];
      if (!button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
      if (event.cancelable) event.preventDefault();
      handled = true;
      const fromGame = !paused();
      button.click();
      if (fromGame) pointerFocus = button;
    }, { passive: false });
  }

  return {
    clear() { held.clear(); highlight(); },
    get direction() {
      const active = [...held.values()];
      return Number(active.includes('right')) - Number(active.includes('left'));
    },
    get duck() { return [...held.values()].includes('duck'); },
  };
}
