const moveKeys = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
};

export function controls(root, actions) {
  const canvas = root.querySelector('#im-scan');
  const pad = root.querySelector('#im-drive');
  const stick = pad.querySelector('span');
  const held = new Set();
  const turns = { KeyQ: -1, KeyE: 1 };
  const left = root.querySelector('#im-left'), right = root.querySelector('#im-right');
  const brake = root.querySelector('#im-swap');
  let drag, hover = 0;

  function steer(event) {
    if (drag?.id !== event.pointerId) return;
    let dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.abs(dx) < Math.abs(dy) * 0.34) dx = 0;
    if (Math.abs(dy) < Math.abs(dx) * 0.34) dy = 0;
    const length = Math.hypot(dx, dy);
    const power = Math.max(0, Math.min(1, (length - 4) / 32)) / Math.max(length, 1);
    drag.input.x = dx * power;
    drag.input.y = dy * power;
    stick.style.transform = 'translate(' + drag.input.x * 44 + '%, ' + drag.input.y * 44 + '%)';
  }
  function release() {
    drag = null;
    stick.style.transform = '';
  }
  for (const driver of [canvas, pad]) {
    driver.addEventListener('pointerdown', event => {
      if (drag || event.button !== 0 || !actions.canPlay()) return;
      canvas.focus({ preventScroll: true });
      driver.setPointerCapture(event.pointerId);
      const rect = pad.getBoundingClientRect();
      drag = {
        id: event.pointerId,
        x: driver === pad ? rect.left + rect.width / 2 : event.clientX,
        y: driver === pad ? rect.top + rect.height / 2 : event.clientY,
        input: { x: 0, y: 0 },
      };
      steer(event);
    });
    driver.addEventListener('pointermove', steer);
    for (const name of ['pointerup', 'lostpointercapture', 'pointercancel']) {
      driver.addEventListener(name, e => { if (drag?.id === e.pointerId) release(); });
    }
  }
  for (const [button, direction] of [[left, -1], [right, 1]]) {
    button.addEventListener('click', () => actions.pivot(direction));
    button.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hover = direction; });
    button.addEventListener('pointerleave', () => { hover = 0; });
  }
  brake.addEventListener('click', actions.swap);
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
    const key = event.code;
    if (key === 'KeyM' && !event.repeat) actions.sound();
    if (!root.classList.contains('playing')) return;
    if (key === 'Escape' || key === 'KeyP') {
      event.preventDefault();
      if (!event.repeat) actions.pause();
      return;
    }
    if (!(key in moveKeys || key in turns || key === 'Space' || key === 'KeyR')) return;
    if (key === 'Space' && event.target.closest('button:focus-visible')) return;
    event.preventDefault();
    if (event.repeat || !actions.canPlay()) return;
    canvas.focus({ preventScroll: true });
    if (key in moveKeys) held.add(key);
    else if (key in turns) actions.pivot(turns[key]);
    else if (key === 'Space') actions.swap();
    else actions.restart();
  });
  window.addEventListener('keyup', e => held.delete(e.code));
  return {
    clear() {
      held.clear();
      hover = 0;
      release();
    },
    input() {
      if (drag) return drag.input;
      const input = { x: 0, y: 0 };
      for (const key of held) {
        input.x += moveKeys[key][0];
        input.y += moveKeys[key][1];
      }
      return input;
    },
    preview() {
      if (left.matches(':focus-visible')) return -1;
      if (right.matches(':focus-visible')) return 1;
      return hover;
    },
  };
}
