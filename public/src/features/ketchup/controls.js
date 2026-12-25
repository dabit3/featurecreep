const bindings = new Map([
  [' ', 'light'], ['spacebar', 'light'], ['space', 'light'], ['enter', 'light'],
  ['numpadenter', 'light'], ['z', 'light'], ['x', 'hard'], ['p', 'pause'],
  ['escape', 'pause'], ['m', 'sound'], ['r', 'restart'], ['h', 'help'],
]);

export function shortcut({ key = '', code = '' }) {
  return bindings.get(key.toLowerCase()) ?? bindings.get(code.replace(/^Key/, '').toLowerCase());
}

export function physicalKey({ code, key }) {
  return code && code !== 'Unidentified' ? code : key.toLowerCase();
}

export function bindSmack(element, smack) {
  element.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    smack();
  });
  element.addEventListener('click', event => {
    if (!event.detail) smack();
  });
}

// A second finger on a control may not generate a compatibility click.
export function bindButton(button, action) {
  let touched = -Infinity;
  button.addEventListener('touchend', event => {
    const { clientX, clientY } = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
    touched = performance.now();
    event.preventDefault();
    action();
  }, { passive: false });
  button.addEventListener('click', event => {
    if (!event.detail || performance.now() - touched > 550) action();
  });
}
