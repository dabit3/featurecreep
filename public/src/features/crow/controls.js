const directions = new Map([
  ['w', [0, -1]], ['arrowup', [0, -1]],
  ['a', [-1, 0]], ['arrowleft', [-1, 0]],
  ['s', [0, 1]], ['arrowdown', [0, 1]],
  ['d', [1, 0]], ['arrowright', [1, 0]],
]);

export function keyName(event) {
  if (event.key && event.key !== 'Unidentified') return event.key.toLowerCase();
  if (event.code === 'Space') return ' ';
  return (event.code || '').replace(/^Key/, '').toLowerCase();
}

export function walkingKeys() {
  const held = new Map();
  const physical = event => event.code && event.code !== 'Unidentified' ? event.code : null;
  return {
    press(event) {
      const key = keyName(event);
      if (!directions.has(key)) return false;
      held.set(physical(event) || key, key);
      return true;
    },
    release(event) {
      // Use the legend to bind and the physical key to release, even across
      // a modifier/layout change. Some virtual keyboards don't report codes.
      const code = physical(event);
      if (code && held.delete(code)) return;
      const key = keyName(event);
      for (const [id, name] of held) {
        if (name === key && (!code || id === key)) held.delete(id);
      }
    },
    clear() { held.clear(); },
    axis() {
      let x = 0, y = 0;
      for (const key of new Set(held.values())) {
        const [dx, dy] = directions.get(key);
        x += dx;
        y += dy;
      }
      return { x: Math.sign(x), y: Math.sign(y) };
    },
  };
}

export function inside(element, point) {
  const rect = element.getBoundingClientRect();
  return point.clientX >= rect.left && point.clientX <= rect.right &&
    point.clientY >= rect.top && point.clientY <= rect.bottom;
}

export function bindControls(root, actions) {
  const canvas = root.querySelector('canvas');
  const button = root.querySelector('#cs-hat');
  const menu = root.querySelector('dialog');
  const keys = walkingKeys();
  const focus = () => canvas.focus({ preventScroll: true });
  const blocked = () => document.hidden || document.querySelector('dialog[open]');
  let walker = null, pitcher = null;
  function release() {
    keys.clear();
    walker = pitcher = null;
    actions.aim(null);
  }
  function suspend() {
    release();
    actions.suspend(!!blocked());
  }
  for (const [trigger, panel] of [
    [document.querySelector('#history-trigger'), document.querySelector('#history-dialog')],
    [root.querySelector('.games-button'), document.querySelector('#games-menu')],
  ]) {
    let pointer = false;
    trigger.addEventListener('click', e => { pointer = e.detail > 0; }, true);
    panel.addEventListener('close', () => {
      if (pointer && !blocked()) focus();
      pointer = false;
    });
    new MutationObserver(suspend).observe(panel, { attributes: true, attributeFilter: ['open'] });
  }
  new MutationObserver(suspend).observe(menu, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', suspend);
  window.addEventListener('blur', () => {
    release();
    if (!blocked()) actions.away();
  });
  window.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    const key = keyName(e);
    if (blocked()) {
      if (menu.open && !e.repeat) {
        if (key === 'p') actions.resume();
        if (key === 'r') actions.retry();
      }
      return;
    }
    if (key === ' ' && document.activeElement.matches('button, a, input')) return;
    if ([' ', 'e', 'p', 'escape', 'r', 'm', '?'].includes(key)) {
      e.preventDefault();
      if (e.repeat) return;
      focus();
      if (key === ' ' || key === 'e') actions.hat();
      else if (key === 'r') actions.retry();
      else if (key === 'm') actions.audio();
      else if (key === '?') actions.help();
      else actions.pause();
    } else if (!e.repeat && keys.press(e)) {
      e.preventDefault();
      focus();
      actions.begin();
    }
  });
  window.addEventListener('keyup', e => keys.release(e));

  canvas.addEventListener('pointerdown', e => {
    if (walker !== null || e.button !== 0 || blocked()) return;
    e.preventDefault();
    focus();
    walker = e.pointerId;
    canvas.setPointerCapture(walker);
    actions.walk(e);
  });
  canvas.addEventListener('pointermove', e => {
    if (walker === e.pointerId && !blocked()) actions.walk(e);
  });
  canvas.addEventListener('lostpointercapture', e => {
    if (walker === e.pointerId) walker = null;
  });
  button.addEventListener('pointerenter', e => {
    if (pitcher === null && e.pointerType === 'mouse' && !blocked()) actions.aim('auto');
  });
  button.addEventListener('pointerleave', () => {
    if (pitcher === null) actions.aim(null);
  });
  button.addEventListener('pointerdown', e => {
    if (pitcher !== null || e.button !== 0 || blocked()) return;
    e.preventDefault();
    pitcher = e.pointerId;
    button.setPointerCapture(pitcher);
    actions.aim('auto');
  });
  button.addEventListener('pointermove', e => {
    if (e.pointerId === pitcher) actions.aim(inside(button, e) ? 'auto' : e);
  });
  button.addEventListener('pointerup', e => {
    if (e.pointerId !== pitcher || blocked()) return;
    pitcher = null;
    actions.aim(null);
    if (!inside(canvas, e)) return;
    focus();
    actions.hat(inside(button, e) ? undefined : e);
  });
  button.addEventListener('lostpointercapture', e => {
    if (e.pointerId !== pitcher) return;
    pitcher = null;
    actions.aim(null);
  });
  button.addEventListener('click', e => {
    if (e.detail === 0 && !blocked()) actions.hat();
  });

  // Touchscreens can drop the second finger's compatibility click.
  for (const [id, action] of Object.entries(actions.buttons)) {
    const control = root.querySelector('#cs-' + id);
    let tapped = -Infinity;
    control.addEventListener('touchend', e => {
      if (!inside(control, e.changedTouches[0])) return;
      e.preventDefault();
      tapped = performance.now();
      action();
      if (!blocked()) focus();
    }, { passive: false });
    control.addEventListener('click', e => {
      if (e.detail && performance.now() - tapped < 600 &&
          (e.pointerType === 'touch' || e.sourceCapabilities?.firesTouchEvents)) return;
      action();
      if (e.detail && !blocked()) focus();
    });
  }
  return { axis: keys.axis, release, focus };
}
