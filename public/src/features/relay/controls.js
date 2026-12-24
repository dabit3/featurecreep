// Handle the release even if Chromium drops the click after a drag or
// a second-finger tap. Keyboard activation (detail 0) is independent.
export function activate(button, action) {
  let touched = -Infinity;
  button.addEventListener('touchend', event => {
    event.preventDefault();
    touched = performance.now();
    const box = button.getBoundingClientRect();
    if (!button.disabled && [...event.changedTouches].some(t =>
      t.clientX >= box.left && t.clientX < box.right && t.clientY >= box.top && t.clientY < box.bottom)) {
      action(true);
    }
  }, { passive: false });
  button.addEventListener('click', event => {
    if (button.disabled || (event.detail && performance.now() - touched < 600)) return;
    action(event.detail !== 0);
  });
}

const moves = {
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  arrowup: [0, 1], w: [0, 1], arrowdown: [0, -1], s: [0, -1],
};
const commands = {
  ' ': 'launch', enter: 'launch', backspace: 'undo', z: 'undo',
  r: 'retry', i: 'hint', h: 'help', escape: 'pause', p: 'pause', m: 'sound',
};

export function controls(canvas, actions) {
  const held = new Map();
  let pointer = null;
  function clear() {
    pointer = null;
    held.clear();
  }
  const focus = () => canvas.focus({ preventScroll: true });
  window.addEventListener('blur', clear);
  window.addEventListener('pointerdown', () => canvas.toggleAttribute('data-pointer', true), true);
  window.addEventListener('keyup', event => held.delete(event.code || event.key.toLowerCase()));
  window.addEventListener('keydown', event => {
    canvas.removeAttribute('data-pointer');
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    const fire = key === ' ' || key === 'enter';
    if (fire && event.repeat) {
      event.preventDefault();
      return;
    }
    if (actions.external()) return;
    if (fire && event.target.closest?.('button,a,summary,input,video,[contenteditable]')) return;
    if (key === 'escape' && actions.panel()) return;
    if (Object.hasOwn(commands, key)) {
      event.preventDefault();
      if (!event.repeat) actions.run(commands[key], true);
    } else if (!actions.panel() && Object.hasOwn(moves, key)) {
      event.preventDefault();
      if (event.repeat) return;
      pointer = null;
      focus();
      const [phase, altitude] = moves[key];
      actions.adjust(phase * 2, altitude);
      held.set(event.code || key, { phase, altitude, delay: .22 });
    }
  }, true);

  function move(event) {
    if (pointer === event.pointerId && !actions.panel() && !actions.external()) actions.aim(event);
  }
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button || actions.external() || actions.panel()) return;
    event.preventDefault();
    clear();
    focus();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    move(event);
  });
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer) return;
    move(event);
    pointer = null;
  });
  canvas.addEventListener('pointercancel', clear);
  canvas.addEventListener('contextmenu', event => event.preventDefault());

  function update(dt) {
    for (const move of held.values()) {
      move.delay -= dt;
      if (move.delay <= 0) {
        actions.adjust(move.phase * 2, move.altitude);
        move.delay = Math.max(0, move.delay + (move.phase ? .025 : .2));
      }
    }
  }
  return { focus, clear, update };
}
