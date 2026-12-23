import { letters } from './tide.js';

const commands = {
  ' ': 'play', enter: 'play', z: 'undo', u: 'undo', r: 'retry',
  p: 'pause', escape: 'pause', m: 'sound', '?': 'help', i: 'hint',
};

function legend({ key, code }) {
  if (!key || key === 'Unidentified') {
    return code === 'Space' ? ' ' : code?.replace(/^(Key|Digit|Numpad)/, '').toLowerCase();
  }
  const digit = '&é"\'(-è_'.indexOf(key);
  return digit < 0 ? key.toLowerCase() : String(digit + 1);
}

const physical = event => event.code && event.code !== 'Unidentified' ? event.code : null;

export function keyboard() {
  const held = new Map();
  return {
    press(event) {
      const key = legend(event);
      if (!key) return null;
      const note = /^[1-8]$/.test(key) ? Number(key) - 1 : letters.toLowerCase().indexOf(key);
      const action = note >= 0 ? note : Object.hasOwn(commands, key) ? commands[key] : null;
      if (action === null) return null;
      const id = physical(event) ?? key;
      if (event.repeat || held.has(id)) return 'repeat';
      held.set(id, { key, action });
      return action;
    },
    release(event) {
      const code = physical(event);
      const key = legend(event);
      for (const [id, binding] of held) {
        // Shift may be released before a digit. Soft keyboards may omit code.
        if (id === code || ((!code || id === binding.key) && key === binding.key)) {
          held.delete(id);
          return binding.action;
        }
      }
      return null;
    },
    clear: () => held.clear(),
  };
}
