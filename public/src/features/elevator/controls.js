const shortcuts = {
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  q: 'first', e: 'use', enter: 'confirm', ' ': 'confirm',
  z: 'undo', u: 'undo', r: 'retry', p: 'pause', escape: 'pause',
  m: 'sound', '?': 'help', h: 'hint',
};

export function shortcut(event) {
  if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
  const key = event.key.toLowerCase();
  if (/^[1-6]$/.test(key)) return { type: 'select', floor: Number(key) };
  if (Object.hasOwn(shortcuts, key)) return { type: shortcuts[key] };
}

export const keyId = event => event.code || event.key.toLowerCase();

export function controls(root, dispatch, suspend) {
  const held = new Set();
  const dialog = root.querySelector('dialog');
  const tower = root.querySelector('#lb-tower');
  const blocked = () => document.hidden || document.querySelector('dialog[open]');
  function freeze() {
    held.clear();
    suspend(Boolean(blocked()));
  }

  function activate(button) {
    if (!button || button.disabled) return;
    const { lb, slot, stop } = button.dataset;
    dispatch({ type: lb, slot: Number(slot), floor: Number(stop) });
  }

  // A second finger may never produce a click. Handle taps at release and
  // suppress the synthetic mouse click, without eating keyboard activation.
  let tapTime = -Infinity;
  root.addEventListener('touchend', event => {
    const button = event.target.closest('button[data-lb]');
    if (!button || button.disabled) return;
    const touch = event.changedTouches[0];
    const hit = document.elementFromPoint(touch.clientX, touch.clientY);
    if (!button.contains(hit)) return;
    event.preventDefault();
    tapTime = performance.now();
    activate(button);
  }, { passive: false });
  root.addEventListener('click', event => {
    if (event.detail && performance.now() - tapTime < 600 &&
        (event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents)) return;
    activate(event.target.closest('button[data-lb]'));
  });

  for (const [trigger, panel] of [
    [document.querySelector('#history-trigger'), document.querySelector('#history-dialog')],
    [root.querySelector('.games-button'), document.querySelector('#games-menu')],
  ]) {
    // History restores focus to its opener. A mouse-opened drawer must
    // return Space to the lift; a Tab-opened drawer must keep native focus.
    let fromPointer = false;
    trigger.addEventListener('click', event => { fromPointer = event.detail > 0; }, true);
    panel.addEventListener('close', () => {
      if (fromPointer && !blocked()) tower.focus({ preventScroll: true });
      fromPointer = false;
    });
    new MutationObserver(freeze).observe(panel, { attributes: true, attributeFilter: ['open'] });
  }
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dispatch({ type: 'resume' });
  });
  window.addEventListener('keydown', event => {
    const action = shortcut(event);
    if (!action) return;
    if (blocked()) {
      if (dialog.open && !event.repeat && event.key.toLowerCase() === 'p') dispatch({ type: 'resume' });
      return;
    }
    if (action.type === 'confirm' && document.activeElement.matches('a, button, input')) return;
    event.preventDefault();
    const id = keyId(event);
    if (held.has(id) || event.repeat) return;
    held.add(id);
    dispatch(action);
  });
  window.addEventListener('keyup', event => held.delete(keyId(event)));
  window.addEventListener('blur', () => {
    if (!document.querySelector('dialog[open]')) dispatch({ type: 'away' });
    freeze();
  });
  document.addEventListener('visibilitychange', freeze);
}
