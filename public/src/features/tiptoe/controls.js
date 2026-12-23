const shortcuts = {
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  arrowup: 'longer', w: 'longer', arrowdown: 'shorter', s: 'shorter',
  ' ': 'roll', enter: 'roll', z: 'undo', u: 'undo', r: 'retry',
  p: 'pause', escape: 'pause', m: 'sound', '?': 'help', h: 'hint',
};

function physical(event) {
  return event.code && event.code !== 'Unidentified' ? event.code : '';
}

function legend(event) {
  if (event.key && event.key !== 'Unidentified') return event.key.toLowerCase();
  const code = physical(event);
  return code === 'Space' ? ' ' : code.replace(/^(Key|Digit|Numpad)/, '').toLowerCase();
}

export function keyBindings() {
  const held = new Map();
  return {
    press(event) {
      const key = legend(event);
      const id = physical(event) || key;
      if (!Object.hasOwn(shortcuts, key) && !/^[1-6]$/.test(key)) return null;
      if (event.repeat || held.has(id)) return 'repeat';
      held.set(id, key);
      return shortcuts[key] ?? Number(key) - 1;
    },
    release(event) {
      const code = physical(event);
      if (code && held.delete(code)) return;
      const key = legend(event);
      for (const [id, name] of held) {
        if (name === key && (!code || id === key)) held.delete(id);
      }
    },
    clear() { held.clear(); },
  };
}

export function controls(root, scene, current, act, refresh) {
  const { canvas } = scene;
  const rack = root.querySelector('#pom-rack');
  const menu = root.querySelector('#pom-menu');
  const keys = keyBindings();
  const blocked = () => document.hidden || !!document.querySelector('dialog[open]');
  let drag = null;
  let pointerButton = null;

  function handle(event) {
    if (current().phase === 'rolling' || current().phase === 'won') return null;
    const slider = event.target.closest('[role="slider"]');
    if (slider) {
      const step = (slider.querySelector('i').offsetHeight - slider.querySelector('b').offsetHeight) / 2;
      return { i: Number(slider.dataset.index), ux: 0, uy: -1, step };
    }
    const bounds = canvas.getBoundingClientRect();
    return scene.handle(event.clientX - bounds.left, event.clientY - bounds.top, current().pins);
  }

  function start(event) {
    if (blocked() || drag || event.button !== 0) return;
    const control = handle(event);
    if (!control) return;
    event.preventDefault();
    const game = current();
    if (game.phase === 'caught') game.stop();
    game.selected = control.i;
    drag = {
      ...control, x: event.clientX, y: event.clientY, pins: game.pins,
      id: event.pointerId, target: event.currentTarget, moved: false,
    };
    drag.target.setPointerCapture(drag.id);
    canvas.focus({ preventScroll: true });
    refresh();
  }

  function move(event) {
    if (!drag) {
      if (event.currentTarget === canvas) canvas.style.cursor = handle(event) ? 'grab' : '';
      return;
    }
    if (drag.id !== event.pointerId) return;
    const { x, y, ux, uy, step, pins, i } = drag;
    const delta = (event.clientX - x) * ux + (event.clientY - y) * uy;
    const value = Math.max(0, Math.min(2, pins[i] + Math.round(delta / step)));
    if (Math.abs(delta) > step * .48) drag.moved = true;
    const game = current();
    if (value === game.pins[i]) return;
    game.pins = [...pins];
    game.pins[i] = value;
    game.guide = null;
    refresh();
  }

  function end(commit) {
    if (!drag) return;
    const { id, target, pins, moved, i } = drag;
    drag = null;
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    const game = current();
    const value = moved ? game.pins[i] : (pins[i] + 1) % 3;
    game.pins = pins;
    if (commit) act('adjust', i, value);
    else refresh();
  }

  for (const element of [canvas, rack]) {
    element.addEventListener('pointerdown', start);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', event => {
      if (event.pointerId !== drag?.id) return;
      move(event);
      end(true);
    });
    element.addEventListener('lostpointercapture', event => {
      if (event.pointerId === drag?.id) end(false);
    });
  }

  function activate(button) {
    if (!button || button.disabled) return;
    end(false);
    const i = Number(button.dataset.index);
    if (button.getAttribute('role') === 'slider') {
      act('adjust', i, (current().pins[i] + 1) % 3);
    } else if (button.dataset.ot) act(button.dataset.ot, i);
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || (button.getAttribute('role') === 'slider' && event.detail)) return;
    activate(button);
  });
  // Some touch browsers omit the compatibility click just after a captured drag.
  root.addEventListener('touchend', event => {
    const button = event.target.closest('button[data-ot]');
    if (!button || !event.cancelable) return;
    const touch = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
    event.preventDefault();
    activate(button);
  }, { passive: false });

  rack.addEventListener('focusin', event => {
    if (event.target.matches('[role="slider"]')) act('select', Number(event.target.dataset.index));
  });
  document.addEventListener('pointerdown', event => {
    root.toggleAttribute('data-pointer', true);
    if (!blocked()) pointerButton = event.target.closest('button');
  }, true);
  // History restores focus to its trigger. Only keyboard-opened buttons keep Space and Enter.
  for (const trigger of [document.querySelector('#history-trigger'), root.querySelector('.games-button')]) {
    trigger.addEventListener('click', event => {
      pointerButton = event.detail ? trigger : null;
    });
  }
  document.addEventListener('keydown', event => {
    root.removeAttribute('data-pointer');
    if (event.key === 'Tab') pointerButton = null;
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (blocked()) {
      if (menu.open && !event.repeat && legend(event) === 'p') act('close');
      return;
    }
    const key = legend(event);
    if ((key === ' ' || key === 'enter') && event.target.closest?.('a, button:not([role="slider"])')
      && pointerButton !== event.target) return;
    const action = keys.press(event);
    if (action === null) return;
    event.preventDefault();
    if (action === 'repeat') return;
    end(false);
    if (typeof action === 'number') act('select', action);
    else act(action);
    if (!blocked()) {
      const slider = rack.children[current().selected];
      const target = rack.contains(event.target) && !slider.disabled ? slider : canvas;
      target.focus({ preventScroll: true });
    }
  });
  document.addEventListener('keyup', event => keys.release(event));
  return () => {
    end(false);
    keys.clear();
  };
}
