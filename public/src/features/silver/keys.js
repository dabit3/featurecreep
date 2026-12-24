const bindings = {
  arrowleft: 'back', a: 'back', arrowright: 'forward', d: 'forward',
  arrowup: 'more', w: 'more', arrowdown: 'less', s: 'less',
  enter: 'run', ' ': 'run', r: 'retry', h: 'help', '?': 'help',
  p: 'pause', m: 'sound', i: 'hint', z: 'undo', backspace: 'undo',
};

export function shortcut(event) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
  const key = event.key.toLowerCase();
  if (event.target?.type === 'range' && key.startsWith('arrow')) return;
  if (Object.hasOwn(bindings, key)) return bindings[key];
}

export function keyId(event) {
  return event.code || event.key.toLowerCase();
}
