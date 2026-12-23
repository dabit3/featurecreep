const commands = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  ' ': 'throw', enter: 'throw', r: 'retry', p: 'pause', escape: 'pause',
  c: 'coast', f: 'flip', m: 'sound', z: 'undo', u: 'undo', h: 'hint', '?': 'help',
};

export function keyboard() {
  const down = new Map();
  return {
    press(event) {
      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return null;
      const key = event.key.toLowerCase();
      let command = Object.hasOwn(commands, key) ? commands[key] : null;
      if (/^[1-6]$/.test(key)) command = Number(key) - 1;
      // Unshifted French number row: & é " ' ( - or §.
      if (/^[&é"'(§-]$/.test(key) && /^Digit[1-6]$/.test(event.code)) command = Number(event.code[5]) - 1;
      if (command === null) return null;
      const id = event.code || key;
      if (event.repeat || down.has(id)) return 'repeat';
      down.set(id, { key, command });
      return command;
    },
    release(event) {
      if (event.code && down.delete(event.code)) return;
      const key = event.key.toLowerCase();
      for (const [id, entry] of down) if (entry.key === key) down.delete(id);
    },
    direction() {
      const held = [...down.values()].map(entry => entry.command);
      return Number(held.includes('right')) - Number(held.includes('left'));
    },
    clear() { down.clear(); },
  };
}
