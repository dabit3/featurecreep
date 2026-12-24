const shortcuts = { r: 'retry', h: 'help', p: 'pause', m: 'sound', g: 'guide' };
const directions = { arrowleft: -1, a: -1, arrowright: 1, d: 1 };

// A second finger can tap a switch while another pointer owns the claw.
export function tap(button, run) {
  let touch = false;
  let lastTouch = -Infinity;
  button.addEventListener('touchend', event => {
    event.preventDefault();
    lastTouch = performance.now();
    const box = button.getBoundingClientRect();
    if (![...event.changedTouches].some(t => t.clientX >= box.left && t.clientX < box.right &&
        t.clientY >= box.top && t.clientY < box.bottom)) return;
    touch = true;
    button.click();
    touch = false;
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && event.sourceCapabilities?.firesTouchEvents !== false &&
        performance.now() - lastTouch < 650) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    run(touch || event.detail > 0);
  }, true);
}

export function controls(get, actions) {
  const glass = get('glass');
  const grab = get('action');
  const left = get('left');
  const right = get('right');
  const focus = () => glass.focus({ preventScroll: true });
  const keyId = event => event.code || event.key.toLowerCase();
  const held = new Map();
  const down = () => [...held.values()].some(control => control.grab);
  function update() {
    const inputs = [...held.values()];
    const l = inputs.some(i => i.push === -1);
    const r = inputs.some(i => i.push === 1);
    left.classList.toggle('lt-pressed', l);
    right.classList.toggle('lt-pressed', r);
    grab.classList.toggle('lt-pressed', down());
    actions.push(Number(r) - Number(l));
  }
  function hold(id, target, event) {
    if (held.has(id) || actions.blocked()) return;
    const paw = target === grab || target === glass;
    const first = paw && !down();
    held.set(id, { grab: paw, start: event.clientX, push: paw ? 0 : target === left ? -1 : 1 });
    update();
    if (first) actions.press(event.pointerType);
  }
  function release(id) {
    const input = held.get(id);
    if (!input) return;
    held.delete(id);
    update();
    if (input.grab && !down() && !actions.blocked()) actions.release();
  }
  function clear() {
    held.clear();
    update();
  }

  window.addEventListener('keyup', event => release(keyId(event)));
  window.addEventListener('keydown', event => {
    if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    const fire = key === ' ' || key === 'enter';
    if (fire && event.repeat) {
      event.preventDefault();
      return;
    }
    if (actions.external()) return;
    if (Object.hasOwn(shortcuts, key)) {
      event.preventDefault();
      if (!event.repeat) actions.command(shortcuts[key], false);
      return;
    }
    if (actions.blocked()) return;
    if (fire) {
      const button = event.target.closest?.('button,a,summary,input,video,[contenteditable]');
      if (button && ![left, right, grab].includes(button)) return;
      event.preventDefault();
      hold(keyId(event), button || grab, event);
    } else if (Object.hasOwn(directions, key) && actions.running()) {
      event.preventDefault();
      if (event.repeat) return;
      focus();
      hold(keyId(event), directions[key] < 0 ? left : right, event);
    } else if (key === 'escape' && actions.running() && !event.repeat) {
      event.preventDefault();
      actions.command('pause', false);
    }
  }, true);

  for (const target of [glass, grab, left, right]) {
    target.addEventListener('pointerdown', event => {
      if (event.button || actions.blocked()) return;
      event.preventDefault();
      focus();
      target.setPointerCapture(event.pointerId);
      hold(event.pointerId, target, event);
    });
    target.addEventListener('pointermove', event => {
      const input = held.get(event.pointerId);
      if (!input) return;
      if (input.grab) {
        const dx = event.clientX - input.start;
        input.push = Math.abs(dx) > 24 ? Math.sign(dx) : 0;
      } else {
        const over = document.elementFromPoint(event.clientX, event.clientY)?.closest('button');
        if (over === left || over === right) input.push = over === left ? -1 : 1;
      }
      update();
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      target.addEventListener(name, event => release(event.pointerId));
    }
    target.addEventListener('contextmenu', event => event.preventDefault());
    target.addEventListener('touchend', event => event.preventDefault(), { passive: false });
    target.addEventListener('click', event => {
      if (event.detail !== 0 || actions.blocked()) return;
      // Assistive technology can send a click without an associated pointer.
      if (held.has(target)) release(target);
      else {
        hold(target, target, event);
        if (!actions.running() || !actions.latched()) release(target);
      }
    });
  }
  return { focus, down, clear };
}
