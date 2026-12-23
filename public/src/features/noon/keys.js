const bindings = {
  ' ': 'jump', arrowup: 'jump', w: 'jump',
  shift: 'slow', arrowdown: 'slow', s: 'slow', b: 'slow',
  r: 'retry', p: 'pause', h: 'hint', m: 'sound', '?': 'help',
};

export function actionFor(key) {
  const name = key.toLowerCase();
  return Object.hasOwn(bindings, name) ? bindings[name] : null;
}

export class Brakes {
  keys = new Set();
  pointers = new Set();

  get active() { return this.keys.size + this.pointers.size > 0; }

  press(event) {
    if (actionFor(event.key) === 'slow') this.keys.add(event.code || event.key.toLowerCase());
  }

  release(event) {
    this.keys.delete(event.code || event.key.toLowerCase());
  }

  clear() {
    this.keys.clear();
    this.pointers.clear();
  }
}
