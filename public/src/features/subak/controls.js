const bindings = new Map([
  ['arrowup', 'up'], ['w', 'up'], ['arrowdown', 'down'], ['s', 'down'],
  ['arrowleft', 'left'], ['a', 'left'], ['arrowright', 'right'], ['d', 'right'],
  [' ', 'use'], ['spacebar', 'use'], ['space', 'use'], ['enter', 'use'], ['numpadenter', 'use'],
  ['p', 'pause'], ['escape', 'pause'], ['h', 'help'], ['?', 'help'],
  ['r', 'retry'], ['m', 'sound'], ['l', 'read'],
]);

export function binding({ key = '', code = '' }) {
  const typed = key.toLowerCase();
  return {
    action: bindings.get(typed) ?? bindings.get(code.replace(/^Key/, '').toLowerCase()),
    id: code && code !== 'Unidentified' ? code : typed,
  };
}

export function neighbor(id, direction) {
  if (direction === 'up') return (id + 8) % 10;
  if (direction === 'down') return (id + 2) % 10;
  if (direction === 'left') return id - id % 2;
  if (direction === 'right') return id - id % 2 + 1;
}

export function keyboard(target, away, command) {
  const held = new Set();
  target.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing || away()) return;
    const { id, action } = binding(event);
    if (!action) return;
    if (held.has(id) || event.repeat) {
      event.preventDefault();
      return;
    }
    held.add(id);
    if (action === 'use' && event.target.closest?.('button:not(.sk-gate), a')) return;
    if (command(action)) event.preventDefault();
  });
  target.addEventListener('keyup', event => held.delete(binding(event).id));
  return () => held.clear();
}

// Some touch browsers omit click when two gates are tapped together.
export function touch(button, action) {
  let lastTap = -Infinity;
  button.addEventListener('touchend', event => {
    const { clientX, clientY } = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    lastTap = performance.now();
    action(false);
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && performance.now() - lastTap < 500) return;
    action(event.detail === 0);
  });
}
