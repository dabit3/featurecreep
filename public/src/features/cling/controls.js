const bindings = {
  a: 'left', d: 'right', w: 'up', s: 'down',
  arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down',
  space: 'shake', spacebar: 'shake', ' ': 'shake', enter: 'start',
  p: 'pause', escape: 'pause', h: 'help', '?': 'help', r: 'retry', m: 'sound', l: 'read',
};

export function action(event) {
  const key = event.key?.toLowerCase();
  const code = event.code?.toLowerCase().replace(/^key/, '');
  if (Object.hasOwn(bindings, key)) return bindings[key];
  if (Object.hasOwn(bindings, code)) return bindings[code];
}

// The character can change between keydown and keyup on international keyboards.
export function physical(event) {
  return event.code && event.code !== 'Unidentified' ? event.code : event.key?.toLowerCase();
}

export function direction(held, sock) {
  const keys = [...held.values()];
  const around = Number(keys.includes('right')) - Number(keys.includes('left'));
  const vertical = Number(keys.includes('down')) - Number(keys.includes('up'));
  if (!sock.grip || around || !vertical) return around;
  return vertical * (sock.x < 0 ? -1 : 1);
}
