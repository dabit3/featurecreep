const bindings = new Map([
  ['a', 'left'], ['q', 'left'], ['arrowleft', 'left'], ['d', 'right'], ['arrowright', 'right'],
  ['w', 'up'], ['z', 'up'], ['arrowup', 'up'], ['s', 'down'], ['arrowdown', 'down'],
  [' ', 'action'], ['r', 'retry'], ['p', 'pause'], ['m', 'sound'], ['?', 'help'], ['h', 'hint'],
]);

function physical(event) {
  return event.code && event.code !== 'Unidentified' ? event.code : '';
}

export class Keys {
  down = new Map();

  press(event) {
    const key = event.key.toLowerCase();
    const action = bindings.get(key);
    if (!action) return;
    const id = physical(event) || key;
    if (event.repeat || this.down.has(id)) return null;
    this.down.set(id, { key, action });
    return action;
  }

  release(event) {
    const code = physical(event);
    if (code && this.down.delete(code)) return;
    const key = event.key.toLowerCase();
    for (const [id, held] of this.down) {
      if (held.key === key && (!code || id === key)) this.down.delete(id);
    }
  }

  clear() { this.down.clear(); }

  axis() {
    const held = new Set(Array.from(this.down.values(), entry => entry.action));
    return { x: held.has('right') - held.has('left'), y: held.has('down') - held.has('up') };
  }
}
