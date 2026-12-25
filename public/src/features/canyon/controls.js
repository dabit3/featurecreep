const actions = new Map([
  ['arrowleft', 'left'], ['a', 'left'], ['arrowright', 'right'], ['d', 'right'],
  ['arrowup', 'jump'], ['w', 'jump'], [' ', 'jump'], ['space', 'jump'], ['spacebar', 'jump'],
  ['s', 'dive'], ['arrowdown', 'dive'],
  ['escape', 'pause'], ['p', 'pause'], ['h', 'help'], ['m', 'sound'], ['r', 'retry'], ['l', 'read'],
]);

export function binding({ key = '', code = '' }) {
  const typed = key.toLowerCase();
  return {
    action: actions.get(typed) ?? actions.get(code.replace(/^Key/, '').toLowerCase()),
    id: code && code !== 'Unidentified' ? code : typed,
  };
}

// Browsers can skip the compatibility click when another finger is still down.
export function touchButton(button) {
  let lastTap = -Infinity;
  button.addEventListener('touchend', event => {
    const { clientX, clientY } = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    lastTap = performance.now();
    button.click();
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && performance.now() - lastTap < 500) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
}

export function bindControls({ get, view, away, blocked, play, command, hint }) {
  const canvas = view.canvas;
  const root = canvas.parentElement;
  const held = new Map();
  const controls = ['left', 'right', 'jump'];
  let pointer = null;

  function sync(game) {
    const down = new Set(held.values());
    for (const name of controls) get(name).toggleAttribute('data-held', down.has(name));
    if (!game) return;
    game.move(Number(down.has('right')) - Number(down.has('left')));
    if (!down.has('jump')) game.release();
  }

  function press(id, action, focus) {
    if (held.has(id)) return;
    play(game => {
      held.set(id, action);
      sync(game);
      if (action === 'jump') game.jump();
    }, focus);
  }

  function lift(id) {
    if (held.delete(id)) play(sync, false);
  }

  for (const action of controls) {
    const button = get(action);
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || blocked()) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      press(event.pointerId, action, true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => lift(event.pointerId));
    }
    button.addEventListener('click', event => {
      if (event.detail) return;
      // Click-only input needs a short step or a full boost without a keyup.
      const id = Symbol(action);
      press(id, action, false);
      setTimeout(() => lift(id), action === 'jump' ? 200 : 70);
    });
  }

  document.addEventListener('pointerdown', () => root.toggleAttribute('data-pointer', true), true);
  document.addEventListener('keydown', event => {
    root.removeAttribute('data-pointer');
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing || away()) return;
    const { action, id } = binding(event);
    const activate = [' ', 'Enter', 'Spacebar'].includes(event.key) || event.code === 'Space';
    if (!action && !activate) return;
    if (event.repeat || held.has(id)) {
      event.preventDefault();
      return;
    }
    if (activate && event.target.closest?.('button,a')) {
      const button = controls.find(name => get(name) === event.target);
      if (!button) return;
      event.preventDefault();
      press(id, button, false);
      return;
    }
    if (!action || (event.key === 'Escape' && blocked())) return;
    if (action === 'dive') {
      if (blocked()) return;
      event.preventDefault();
      play(game => game.dive(), true);
    } else if (controls.includes(action)) {
      if (blocked()) return;
      event.preventDefault();
      press(id, action, true);
    } else {
      event.preventDefault();
      command(action, true);
    }
  });
  document.addEventListener('keyup', event => lift(binding(event).id));

  function aim(event) {
    view.hover = view.hit(event.clientX, event.clientY);
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointer !== null || blocked()) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    aim(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer === event.pointerId || (pointer === null && event.pointerType === 'mouse')) aim(event);
  });
  canvas.addEventListener('pointerleave', () => { view.hover = null; });
  canvas.addEventListener('pointerup', event => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    const target = view.hit(event.clientX, event.clientY);
    view.hover = null;
    if (!target) return;
    play(game => {
      if (game.canReach(target)) game.jump(target);
      else if (game.ground && game.ground !== target) {
        hint(game.erased.has(target.id) ? 'That letter is gone. Aim for a solid one.' :
          'Out of range. Choose a closer letter or dot.');
      }
    }, true);
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (event.pointerId === pointer) {
      pointer = null;
      view.hover = null;
    }
  });

  return () => {
    held.clear();
    sync();
    pointer = null;
    view.hover = null;
  };
}
