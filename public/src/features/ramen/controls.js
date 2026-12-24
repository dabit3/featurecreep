const directions = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 },
  left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
};
const keys = new Map([
  ['arrowup', 'up'], ['w', 'up'], ['arrowdown', 'down'], ['s', 'down'],
  ['arrowleft', 'left'], ['a', 'left'], ['arrowright', 'right'], ['d', 'right'],
]);

export function controls(section, { launch, aim, shortcut, modal }) {
  const canvas = section.querySelector('#ramen-water');
  const pad = section.querySelector('#ramen-pad');
  const thumb = pad.querySelector('i');
  const held = new Map();
  let drag = null, joystick = null, pulse = null;
  const focus = () => canvas.focus({ preventScroll: true });

  function position(e, r = canvas.getBoundingClientRect()) {
    aim(1000 * (e.clientX - r.left) / r.width, 1000 * (e.clientY - r.top) / r.height);
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button || drag !== null) return;
    const before = canvas.getBoundingClientRect();
    if (!launch()) return;
    e.preventDefault();
    focus();
    drag = e.pointerId;
    canvas.setPointerCapture(drag);
    position(e, before);
  });
  canvas.addEventListener('pointermove', e => {
    if (drag === e.pointerId) position(e);
  });
  canvas.addEventListener('pointerup', e => {
    if (drag !== e.pointerId) return;
    drag = null;
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (drag === e.pointerId) {
      drag = null;
      aim(null);
    }
  });

  function steer(e) {
    const r = pad.getBoundingClientRect();
    const dx = (e.clientX - r.left) / r.width - 0.5;
    const dy = (e.clientY - r.top) / r.height - 0.5;
    const length = Math.hypot(dx, dy);
    if (length < 0.08) {
      thumb.style.transform = '';
      held.delete('pad');
      return;
    }
    const x = dx / length, y = dy / length;
    thumb.style.transform = 'translate(' + x * 60 + '%, ' + y * 60 + '%)';
    pulse = { x, y };
    held.set('pad', pulse);
  }
  pad.addEventListener('pointerdown', e => {
    if (e.button || joystick !== null || !launch()) return;
    e.preventDefault();
    focus();
    joystick = e.pointerId;
    pad.setPointerCapture(joystick);
    steer(e);
  });
  pad.addEventListener('pointermove', e => {
    if (joystick === e.pointerId) steer(e);
  });
  function release() {
    joystick = null;
    held.delete('pad');
    thumb.style.transform = '';
  }
  for (const type of ['pointerup', 'lostpointercapture']) {
    pad.addEventListener(type, e => { if (joystick === e.pointerId) release(); });
  }
  pad.addEventListener('click', e => {
    if (!e.detail && e.target.dataset.row && launch()) pulse = directions[e.target.dataset.row];
  });

  window.addEventListener('keydown', e => {
    const key = e.key.toLowerCase();
    const confirm = key === 'enter' || key === ' ';
    if (e.repeat && confirm) return e.preventDefault();
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented) return;
    if (modal()) {
      if (key === 'h' && !e.repeat && section.querySelector('#ramen-how').open) shortcut(key);
      return;
    }
    if (confirm && e.target.closest('button, a, summary, input, video')) return;
    if (keys.has(key)) {
      e.preventDefault();
      if (e.repeat || !launch()) return;
      focus();
      pulse = directions[keys.get(key)];
      held.set(e.code || key, pulse);
    } else if (confirm || ['g', 'm', 'p', 'r', 'h', 'escape'].includes(key)) {
      e.preventDefault();
      if (!e.repeat) shortcut(key);
    }
  });
  window.addEventListener('keyup', e => held.delete(e.code || e.key.toLowerCase()));

  // Touch browsers can drop a toolbar click after a drag or a second finger.
  // Leave scrolling dialogs and the bowl selector's options to native taps.
  let touchClick = false;
  document.addEventListener('touchend', e => {
    const button = e.target.closest('.ramen-bar button, #history-trigger, #history-close, #ramen-serve, #ramen-picker, #ramen-again');
    if (!button || button.disabled || !e.cancelable) return;
    const touch = e.changedTouches[0];
    if (!button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
    e.preventDefault();
    touchClick = true;
    button.click();
    touchClick = false;
  }, { passive: false });

  return {
    focus,
    pointer: e => e.detail > 0 || touchClick,
    clear() {
      drag = null;
      pulse = null;
      held.clear();
      release();
    },
    read() {
      const tap = pulse;
      pulse = null;
      if (!held.size) return tap;
      let x = 0, y = 0;
      for (const vector of held.values()) {
        x += vector.x;
        y += vector.y;
      }
      return { x, y };
    },
  };
}
