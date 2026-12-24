const shortcuts = new Map([
  ['arrowup', 1], ['w', 1], ['arrowleft', 3], ['a', 3],
  ['arrowright', 4], ['d', 4], ['arrowdown', 6], ['s', 6],
  ['z', 'undo'], ['backspace', 'undo'], ['r', 'reset'], ['i', 'hint'],
  ['h', 'help'], ['?', 'help'], ['p', 'pause'], ['m', 'sound'],
]);

function shortcut(key) {
  if (/^[1-8]$/.test(key)) return Number(key) - 1;
  return shortcuts.get(key?.toLowerCase());
}

export function binding(event) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
  return shortcut(event.key) ?? shortcut(event.code?.replace(/^(Key|Digit|Numpad)/, ''));
}
