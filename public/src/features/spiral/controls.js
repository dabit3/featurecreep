const keys = new Map([
  ['a', 'back'], ['arrowleft', 'back'], ['d', 'lift'], ['arrowright', 'lift'], [' ', 'brake'],
]);

export function controls(root, canvas, playing, shortcut) {
  const held = new Map();
  const keysOnScreen = [...root.querySelectorAll('[data-stair]')];
  let drag = null;
  let tap = null;
  let touch = null;
  let touchClick = false;
  const focus = () => canvas.focus({ preventScroll: true });
  function press(id, action) {
    tap = null;
    held.set(id, { action, time: 0 });
  }
  function release(id) {
    const key = held.get(id);
    if (key && key.time < .21) tap = key;
    held.delete(id);
  }
  function reset() {
    held.clear();
    tap = drag = null;
    keysOnScreen.forEach(button => button.removeAttribute('data-held'));
  }
  function read(dt) {
    const active = new Set();
    let direction = 0;
    function add(action) {
      active.add(action);
      if (action !== 'brake') direction = action === 'lift' ? 1 : -1;
    }
    for (const key of held.values()) {
      key.time += dt;
      add(key.action);
    }
    if (tap) {
      add(tap.action);
      tap.time += dt;
      if (tap.time >= .21) tap = null;
    }
    for (const button of keysOnScreen) {
      button.toggleAttribute('data-held', active.has(button.dataset.stair));
    }
    return { direction, brake: active.has('brake') };
  }

  for (const button of keysOnScreen) {
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !playing()) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      focus();
      press(e.pointerId, button.dataset.stair);
    });
    button.addEventListener('pointerup', e => release(e.pointerId));
    button.addEventListener('lostpointercapture', e => held.delete(e.pointerId));
    button.addEventListener('click', e => {
      if (playing() && !e.detail) tap = { action: button.dataset.stair, time: 0 };
    });
  }

  canvas.addEventListener('pointerdown', e => {
    if (!playing() || drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    focus();
    drag = { id: e.pointerId, x: e.clientX };
  });
  function steer(e) {
    if (drag?.id !== e.pointerId || !playing()) return;
    const delta = e.clientX - drag.x;
    if (Math.abs(delta) < 7) return;
    const action = delta > 0 ? 'lift' : 'back';
    if (held.get(drag.id)?.action !== action) press(drag.id, action);
    drag.x = e.clientX;
  }
  canvas.addEventListener('pointermove', steer);
  canvas.addEventListener('pointerup', e => {
    steer(e);
    release(e.pointerId);
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (drag?.id === e.pointerId) drag = null;
    held.delete(e.pointerId);
  });

  // With a finger still winding, a second touch on a toolbar button can
  // finish without a browser click. Act at touchend and eat its delayed click.
  document.addEventListener('touchend', e => {
    const button = e.target.closest('button');
    if (!button || button.disabled || button.dataset.stair ||
        !(root.contains(button) || button.matches('#history-trigger, #history-close'))) return;
    const point = e.changedTouches[0];
    if (!button.contains(document.elementFromPoint(point.clientX, point.clientY))) return;
    if (e.cancelable) e.preventDefault();
    touch = { button, x: point.clientX, y: point.clientY, time: performance.now() };
    touchClick = true;
    button.click();
    touchClick = false;
  }, { passive: false });
  document.addEventListener('click', e => {
    if (!touch || !e.detail || performance.now() - touch.time > 500) return;
    if (touch.button.contains(e.target) || Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < 12) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || document.hidden) return;
    const key = e.key.toLowerCase();
    const confirm = key === 'enter' || key === ' ';
    if (e.repeat) {
      if (confirm || keys.has(key)) e.preventDefault();
      return;
    }
    const button = e.target.closest?.('button, a, input, summary, video, [contenteditable]');
    const control = button?.dataset.stair;
    if (confirm && button && !control) return;
    const action = confirm && control ? control : keys.get(key);
    if (action && playing()) {
      e.preventDefault();
      if (!control || !confirm) focus();
      press(e.code || key, action);
    } else if (shortcut(key)) e.preventDefault();
  });
  window.addEventListener('keyup', e => release(e.code || e.key.toLowerCase()));
  return { read, reset, focus, pointer: e => touchClick || e.detail > 0 };
}
