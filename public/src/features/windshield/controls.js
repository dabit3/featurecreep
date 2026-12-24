const keys = { a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right', ' ': 'hold' };

// A second finger on a button during a drag may not produce a browser click.
export function touchButtons(root) {
  let synthetic = false;
  let lastTouch = null;
  document.addEventListener('touchend', e => {
    const button = e.target.closest('button');
    if (!button || button.disabled || (!root.contains(button) && !button.matches('#history-trigger,#history-close'))) return;
    const point = e.changedTouches[0];
    if (!button.contains(document.elementFromPoint(point.clientX, point.clientY))) return;
    e.preventDefault();
    lastTouch = { button, time: performance.now(), x: point.clientX, y: point.clientY };
    synthetic = true;
    button.click();
    synthetic = false;
  }, { passive: false });
  document.addEventListener('click', e => {
    if (e.detail && lastTouch && performance.now() - lastTouch.time < 500 &&
        (lastTouch.button.contains(e.target) || Math.hypot(lastTouch.x - e.clientX, lastTouch.y - e.clientY) < 12)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  return event => event.detail === 0 && !synthetic;
}

export function wiperControls(root, glass, playing, position, shortcut, keyboard) {
  const { canvas } = glass;
  const held = new Map();
  const buttons = [...root.querySelectorAll('[data-wf-control]')];
  let drag = null;
  let target = null;

  function press(id, action) {
    canvas.focus({ preventScroll: true });
    target = null;
    if (action !== 'hold') drag = null;
    held.set(id, action);
  }
  function release() {
    drag = target = null;
    held.clear();
    buttons.forEach(b => b.removeAttribute('data-held'));
  }
  function read() {
    const active = [...held.values()];
    for (const button of buttons) button.toggleAttribute('data-held', active.includes(button.dataset.wfControl));
    const direction = Number(active.includes('right')) - Number(active.includes('left'));
    if (!drag && target === position()) target = null;
    return { direction, target, brake: active.includes('hold') };
  }
  for (const button of buttons) {
    const action = button.dataset.wfControl;
    let down;
    function nudge() {
      if (action === 'hold') target = position();
      else target = Math.max(0, Math.min(1, position() + (action === 'left' ? -.16 : .16)));
    }
    button.addEventListener('pointerdown', e => {
      if (!playing() || e.button !== 0) return;
      e.preventDefault();
      down = performance.now();
      button.setPointerCapture(e.pointerId);
      press(e.pointerId, action);
    });
    button.addEventListener('pointerup', e => {
      if (held.delete(e.pointerId) && performance.now() - down < 110) nudge();
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, e => held.delete(e.pointerId));
    }
    button.addEventListener('click', e => {
      if (playing() && keyboard(e)) nudge();
    });
  }

  canvas.addEventListener('pointerdown', e => {
    if (!playing() || e.button !== 0 || drag) return;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    drag = { id: e.pointerId, x: e.clientX };
    target = position();
  });
  function steer(e) {
    if (e.pointerId !== drag?.id || e.clientX === drag.x) return;
    const travel = Math.max(glass.w * .25, glass.shape.pier - glass.w * .46);
    const aim = (target ?? position()) + (e.clientX - drag.x) / travel;
    target = Math.max(0, Math.min(1, aim));
    drag.x = e.clientX;
  }
  canvas.addEventListener('pointermove', steer);
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId !== drag?.id) return;
    steer(e);
    drag = null;
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (e.pointerId === drag?.id) drag = target = null;
  });

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || document.hidden) return;
    const key = e.key.toLowerCase();
    const confirm = key === 'enter' || key === ' ';
    if (confirm && e.repeat) return e.preventDefault();
    const control = confirm && e.target.closest?.('button, a, summary, video, input, [contenteditable]');
    if (control) {
      if (playing() && control.dataset.wfControl === 'hold') {
        e.preventDefault();
        held.set(e.code || key, 'hold');
      }
      return;
    }
    if (playing() && Object.hasOwn(keys, key)) {
      e.preventDefault();
      if (!e.repeat) press(e.code || key, keys[key]);
    } else if (!e.repeat && shortcut(key, confirm)) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', e => held.delete(e.code || e.key.toLowerCase()));
  return { read, release, clearTarget() { target = null; } };
}
