const keys = new Map([
  [' ', 'slice'], ['enter', 'slice'], ['r', 'retry'], ['p', 'pause'],
  ['m', 'sound'], ['h', 'help'], ['i', 'hint'], ['1', 0], ['2', 1], ['3', 2],
]);

export function binding(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const code = event.code === 'Space' ? ' ' : event.code?.replace(/^(Key|Digit|Numpad)/, '');
  return keys.get(event.key.toLowerCase()) ?? keys.get(code?.toLowerCase());
}

// Chromium can omit the compatibility click when another finger stays down
// on the board. Only do this for stationary controls, never scrolling dialogs.
function touch(button) {
  let tapped = -Infinity;
  button.addEventListener('touchend', event => {
    const { clientX, clientY } = event.changedTouches[0];
    if (!event.cancelable || !button.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    tapped = event.timeStamp;
    button.focus({ preventScroll: true });
    button.click();
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && event.timeStamp - tapped < 600) event.stopImmediatePropagation();
  }, true);
}

export function controls(root, paused, act) {
  const held = new Set();
  const sheet = root.querySelector('dialog');
  const canvas = root.querySelector('canvas');
  let keyboard = false;
  for (const target of [canvas, root.querySelector('#sl-cut')]) {
    target.addEventListener('pointerdown', event => {
      if (event.button !== 0 || paused()) return;
      event.preventDefault();
      canvas.focus({ preventScroll: true });
      act('slice');
    });
    target.addEventListener('click', event => {
      if (!event.detail && !paused()) act('slice');
    });
    target.addEventListener('contextmenu', event => event.preventDefault());
  }
  for (const button of [document.querySelector('#history-trigger'),
    ...root.querySelectorAll('.sl-mast button, .sl-course button, .sl-actions button')]) touch(button);

  // Opening History with Tab must preserve native activation after focus
  // returns. A pointer opening should let Space keep slicing after close.
  document.addEventListener('pointerdown', () => {
    if (!paused()) keyboard = false;
  }, true);

  const id = event => event.code || event.key.toLowerCase();
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented) return;
    if (event.key === 'Tab' && !paused()) keyboard = true;
    const action = binding(event);
    if (action === undefined) return;
    if (event.repeat || held.has(id(event))) {
      event.preventDefault();
      return;
    }
    held.add(id(event));
    if (paused()) {
      if (sheet.open && sheet.dataset.opener === String(action)) {
        event.preventDefault();
        sheet.close();
      } else if (sheet.open && typeof action === 'number') {
        event.preventDefault();
        act(action);
      }
      return;
    }
    if (keyboard && action === 'slice' && event.target.closest?.('button, a')) return;
    event.preventDefault();
    act(action);
  });
  document.addEventListener('keyup', event => held.delete(id(event)));
  window.addEventListener('blur', () => held.clear());
}
