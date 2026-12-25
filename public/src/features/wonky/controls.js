const actions = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  h: 'help', '?': 'help', p: 'pause', escape: 'pause', m: 'sound',
  r: 'retry', l: 'locate', ' ': 'brake', space: 'brake', spacebar: 'brake',
};

export function inputFor(event) {
  const key = event.key?.toLowerCase();
  const code = event.code?.toLowerCase().replace(/^key/, '');
  const action = Object.hasOwn(actions, key) ? actions[key] :
    Object.hasOwn(actions, code) ? actions[code] : undefined;
  const physical = event.code && event.code !== 'Unidentified' ? event.code : key;
  return { action, physical };
}

export function steering(held) {
  const keys = new Set(held.values());
  if (keys.has('brake')) return { x: 0, y: 0 };
  return {
    x: Number(keys.has('right')) - Number(keys.has('left')),
    y: Number(keys.has('down')) - Number(keys.has('up')),
  };
}

// A whole key tap can arrive between two animation frames. Latch only
// short presses; a held key stops driving as soon as its own code rises.
export class PushKeys {
  constructor() {
    this.keys = new Map();
  }

  press(code, action, now) {
    this.keys.set(code, { action, until: action === 'brake' ? now : now + 65, down: true });
  }

  release(code) {
    const key = this.keys.get(code);
    if (key) key.down = false;
    return !!key;
  }

  read(now) {
    const active = [];
    for (const [code, key] of this.keys) {
      if (key.down || now < key.until) active.push(key.action);
      else this.keys.delete(code);
    }
    return steering(active);
  }

  clear() { this.keys.clear(); }
}
