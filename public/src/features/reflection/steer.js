const arrows = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 };

// Holds drive continuously. A quick tap still imparts a small, repeatable impulse.
export function steering(canvas, left, right, playable) {
  const held = new Map();
  let nudge = 0;
  let remaining = 0;

  function down(id, direction) {
    held.set(id, direction);
    nudge = direction;
    remaining = .135;
  }

  function bind(control, direction) {
    const side = event => direction || (event.clientX < canvas.clientWidth / 2 ? -1 : 1);
    control.addEventListener('pointerdown', event => {
      if (!playable() || event.button !== 0) return;
      event.preventDefault();
      control.setPointerCapture(event.pointerId);
      down(event.pointerId, side(event));
    });
    control.addEventListener('pointermove', event => {
      if (!direction && held.has(event.pointerId) && side(event) !== held.get(event.pointerId)) {
        down(event.pointerId, side(event));
      }
    });
    control.addEventListener('pointerup', event => held.delete(event.pointerId));
    control.addEventListener('lostpointercapture', event => held.delete(event.pointerId));
    control.addEventListener('pointercancel', clear);
    control.addEventListener('contextmenu', event => event.preventDefault());
    if (direction) control.addEventListener('click', event => {
      if (!event.detail && playable()) {
        nudge = direction;
        remaining = .135;
      }
    });
  }
  bind(canvas);
  bind(left, -1);
  bind(right, 1);

  window.addEventListener('keydown', event => {
    if (!playable() || !arrows[event.code] || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    if (!event.repeat) down(event.code, arrows[event.code]);
  });
  window.addEventListener('keyup', event => held.delete(event.code));

  function clear() {
    held.clear();
    remaining = 0;
    left.removeAttribute('data-held');
    right.removeAttribute('data-held');
  }

  return {
    clear,
    read(dt) {
      const direction = held.size ? [...held.values()].at(-1) : remaining > 0 ? nudge : 0;
      remaining -= dt;
      left.toggleAttribute('data-held', direction < 0);
      right.toggleAttribute('data-held', direction > 0);
      return direction;
    },
  };
}
