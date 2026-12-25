const keys = new Map([
  ['w', 'up'], ['arrowup', 'up'], ['s', 'down'], ['arrowdown', 'down'],
  ['a', 'left'], ['arrowleft', 'left'], ['d', 'right'], ['arrowright', 'right'],
  [' ', 'line'], ['spacebar', 'line'], ['space', 'line'], ['e', 'line'],
  ['p', 'pause'], ['escape', 'pause'], ['h', 'help'], ['m', 'sound'],
  ['l', 'read'], ['r', 'retry'],
]);

export const shortcut = ({ key = '', code = '' }) =>
  keys.get(key.toLowerCase()) ?? keys.get(code.replace(/^Key/, '').toLowerCase());

export const physical = ({ key = '', code }) =>
  code && code !== 'Unidentified' ? code : key.toLowerCase();

export function direction(held) {
  const down = new Set(held.values());
  return [Number(down.has('right')) - Number(down.has('left')),
    Number(down.has('down')) - Number(down.has('up'))];
}

// Some touchscreens omit the click while a second finger steers the tug.
export function touchClick(button) {
  let last = -Infinity;
  button.addEventListener('touchend', event => {
    const { clientX, clientY } = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    last = performance.now();
    button.click();
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && performance.now() - last < 500) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
}
