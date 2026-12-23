const bindings = {
  ' ': 'act', enter: 'act', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'add', q: 'add', arrowdown: 'remove', e: 'remove',
  c: 'clap', r: 'retry', p: 'pause', escape: 'pause', m: 'sound',
  u: 'undo', z: 'undo', '?': 'help', h: 'help',
};

function legend(event) {
  const key = event.key?.toLowerCase();
  if (key && key !== 'unidentified') {
    // The numeric row on French keyboards also works without Shift.
    const digit = '&é"\'(-'.indexOf(key);
    return digit !== -1 ? String(digit + 1) : key;
  }
  return event.code === 'Space' ? ' ' : event.code?.replace(/^(Key|Digit|Numpad)/, '').toLowerCase();
}

function physical(event) {
  return event.code && event.code !== 'Unidentified' ? event.code : null;
}

export function keyBindings() {
  const held = new Map();
  return {
    press(event) {
      const key = legend(event);
      const action = /^[1-6]$/.test(key) ? Number(key) - 1
        : Object.hasOwn(bindings, key) ? bindings[key] : null;
      if (action === null) return null;
      const id = physical(event) || key;
      if (event.repeat || held.has(id)) return 'repeat';
      if (action === 'act' && [...held.values()].some(value => value.action === 'act')) return 'repeat';
      held.set(id, { key, action });
      return action;
    },
    release(event) {
      const code = physical(event);
      const key = legend(event);
      // keyup may say "&" after Shift+1, or have no code on a soft keyboard.
      for (const [id, value] of held) {
        if (id === code || ((!code || id === value.key) && key === value.key)) {
          held.delete(id);
          return value.action;
        }
      }
      return null;
    },
    clear() { held.clear(); },
  };
}
