const directions = {
  w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1],
  a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
};
const shortcuts = {
  e: 'spoon', z: 'undo', u: 'undo', r: 'retry', h: 'hint', p: 'pause',
  m: 'audio', '?': 'help', escape: 'back', ' ': 'confirm', enter: 'confirm',
  '[': 'left', ']': 'right', t: 'tilt',
};

const physical = e => e.code && e.code !== 'Unidentified' ? e.code : '';
function legend(e) {
  if (e.key && e.key !== 'Unidentified') return e.key.toLowerCase();
  return physical(e) === 'Space' ? ' ' : physical(e).replace(/^Key/, '').toLowerCase();
}

// Bind the printed character, but release the physical switch even if the
// layout or modifiers changed while held. Virtual keyboards may omit code.
export function keyBindings() {
  const held = new Map();
  return {
    press(e) {
      const key = legend(e), id = physical(e) || key;
      if (!Object.hasOwn(directions, key) && !Object.hasOwn(shortcuts, key)) return null;
      if (e.repeat || held.has(id)) return { repeat: true };
      held.set(id, key);
      return Object.hasOwn(directions, key)
        ? { action: 'aim', args: directions[key] }
        : { action: shortcuts[key], args: [] };
    },
    release(e) {
      const id = physical(e);
      if (id && held.delete(id)) return;
      const key = legend(e);
      for (const [code, name] of held) {
        if (name === key && (!id || code === key)) held.delete(code);
      }
    },
    clear() { held.clear(); },
  };
}

export function bindControls(root, actions) {
  const canvas = root.querySelector('canvas');
  const menu = root.querySelector('dialog');
  const focus = () => canvas.focus({ preventScroll: true });
  const keys = keyBindings();
  const blocked = () => document.hidden || document.querySelector('dialog[open]');
  let pointer = null;
  function clear() {
    keys.clear();
    pointer = null;
    actions.hover(null);
  }
  function suspend() {
    clear();
    actions.suspend(!!blocked());
  }
  for (const [button, panel] of [
    [document.querySelector('#history-trigger'), document.querySelector('#history-dialog')],
    [root.querySelector('.games-button'), document.querySelector('#games-menu')],
  ]) {
    let fromPointer = false;
    button.addEventListener('click', e => { fromPointer = e.detail > 0; }, true);
    panel.addEventListener('close', () => {
      if (fromPointer && !blocked()) focus();
      fromPointer = false;
    });
    new MutationObserver(suspend).observe(panel, { attributes: true, attributeFilter: ['open'] });
  }
  new MutationObserver(suspend).observe(menu, { attributes: true, attributeFilter: ['open'] });
  menu.addEventListener('close', () => { if (!blocked()) focus(); });
  document.addEventListener('visibilitychange', suspend);
  window.addEventListener('blur', clear);
  window.addEventListener('keyup', e => keys.release(e));
  window.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    if (blocked()) {
      if (menu.open && !e.repeat && legend(e) === 'p') menu.close();
      return;
    }
    if ([' ', 'enter'].includes(legend(e)) && document.activeElement.matches('a, button, input')) return;
    const input = keys.press(e);
    if (!input) return;
    e.preventDefault();
    if (input.repeat) return;
    focus();
    actions[input.action](...input.args);
  });
  const pos = e => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  canvas.addEventListener('pointerdown', e => {
    if (pointer || e.button !== 0 || blocked()) return;
    e.preventDefault();
    focus();
    pointer = { id: e.pointerId, ...pos(e), dragged: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (blocked()) return;
    const { x, y } = pos(e);
    if (!pointer) {
      if (e.pointerType === 'mouse') actions.hover({ x, y });
      return;
    }
    if (e.pointerId !== pointer.id) return;
    const dx = x - pointer.x, dy = y - pointer.y;
    if (!pointer.dragged && Math.hypot(dx, dy) < 7) return;
    actions.drag(dx, dy);
    Object.assign(pointer, { x, y, dragged: true });
  });
  canvas.addEventListener('pointerleave', () => actions.hover(null));
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId !== pointer?.id) return;
    const tap = !pointer.dragged;
    pointer = null;
    if (tap && !blocked()) actions.tap(pos(e));
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (pointer?.id === e.pointerId) pointer = null;
  });
  for (const button of root.querySelectorAll('button[data-act]')) {
    let touched = -Infinity;
    function activate(refocus) {
      if (button.disabled || (blocked() && !menu.contains(button))) return;
      pointer = null;
      actions[button.dataset.act](button.dataset.town);
      if (refocus && !blocked()) focus();
    }
    // A drag or a second finger can suppress the touch compatibility click.
    button.addEventListener('touchend', e => {
      const { clientX, clientY } = e.changedTouches[0];
      if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
      if (e.cancelable) e.preventDefault();
      touched = performance.now();
      activate(true);
    }, { passive: false });
    button.addEventListener('click', e => {
      if (e.detail && performance.now() - touched < 600 &&
          (e.pointerType === 'touch' || e.sourceCapabilities?.firesTouchEvents)) return;
      activate(e.detail > 0 || button.dataset.act === 'hint');
    });
  }
  suspend();
}
