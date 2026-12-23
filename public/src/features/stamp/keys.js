const keys = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  q: 'back', e: 'rotate', ' ': 'go', enter: 'go', u: 'undo', z: 'undo',
  r: 'retry', p: 'pause', h: 'hint', '?': 'help',
};

export const directions = { left: [-1, 0], up: [0, -1], right: [1, 0], down: [0, 1] };

export function shortcut(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const key = event.key.toLowerCase();
  if (!Object.hasOwn(keys, key)) return;
  const action = keys[key];
  if (!event.repeat || Object.hasOwn(directions, action)) return action;
  // A focused button would otherwise click again on every repeated keydown.
  if (key === 'enter') event.preventDefault();
}
