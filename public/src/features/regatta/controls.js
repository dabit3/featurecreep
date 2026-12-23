export function shortcut(event) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
  const key = event.key.toLowerCase();
  if ([' ', 'enter', 'b'].includes(key)) return 'bail';
  if (/^[1-5]$/.test(key)) return Number(key);
  if (['0', 'u', 'x'].includes(key)) return 'lift';
  return { r: 'retry', p: 'pause', h: 'help', i: 'hint', m: 'sound' }[key];
}

export function keyId(event) {
  return event.code || event.key.toLowerCase();
}

// Two-finger play can suppress compatibility clicks. Keep dialogs native so a scroll never selects a race.
export function touchClick(button) {
  let last = -Infinity;
  button.addEventListener('touchend', event => {
    if (button.disabled || !event.cancelable) return;
    const { clientX, clientY } = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    last = event.timeStamp;
    if (button.hasAttribute('aria-haspopup')) button.focus({ preventScroll: true });
    button.click();
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && event.timeStamp - last < 600) event.stopImmediatePropagation();
  }, true);
}

export function controls(root, isPaused, act) {
  const pointers = new Set();
  const keys = new Set();
  const bail = root.querySelector('#rg-bail');
  const hull = root.querySelector('#rg-hull');
  const held = () => pointers.size > 0 || keys.size > 0;
  const update = () => bail.toggleAttribute('data-held', held());
  let tabFocus = false;

  function release() {
    pointers.clear();
    keys.clear();
    update();
  }

  for (const button of [hull, bail]) {
    button.addEventListener('pointerdown', event => {
      if (isPaused() || event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      pointers.add(event.pointerId);
      update();
      act('bail');
    });
    const end = event => {
      pointers.delete(event.pointerId);
      update();
    };
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(name, end);
    button.addEventListener('click', event => {
      if (!event.detail && !isPaused()) act('bail');
    });
    button.addEventListener('contextmenu', event => event.preventDefault());
  }

  for (const button of [...root.querySelectorAll('button:not(dialog button)'), document.querySelector('#history-trigger')]) {
    if (button !== bail && button !== hull) touchClick(button);
  }

  // Preserve the opener's input mode across Game History focus restoration.
  document.addEventListener('pointerdown', () => {
    if (!isPaused()) tabFocus = false;
  }, true);
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented) return;
    if (event.key === 'Tab' && !isPaused()) tabFocus = true;
    const action = shortcut(event);
    if (!action) return;
    if (event.repeat) {
      if (event.key === 'Enter' || !isPaused()) event.preventDefault();
      return;
    }
    if (isPaused()) {
      const dialog = root.querySelector('dialog[open]');
      if (dialog && dialog.id === 'rg-' + action) dialog.close();
      return;
    }
    if (action === 'bail' && event.key.toLowerCase() !== 'b' && tabFocus &&
        event.target.closest?.('button, a') && event.target !== bail && event.target !== hull) return;
    event.preventDefault();
    if (action === 'bail') {
      keys.add(keyId(event));
      update();
    }
    if (action === 'bail' || action === 'lift' || typeof action === 'number') tabFocus = false;
    act(action);
  });
  document.addEventListener('keyup', event => {
    if (keys.delete(keyId(event))) update();
  });
  window.addEventListener('blur', release);
  return { held, release };
}
