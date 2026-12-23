import { HEIGHT, WIDTH, SHOOTER, clamp, distance } from './physics.js';

const directions = {
  w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1],
  a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
};
const shortcuts = {
  ' ': 'play', enter: 'play', l: 'main', e: 'mode', z: 'undo', u: 'undo',
  r: 'retry', p: 'pause', h: 'hint', m: 'audio', '?': 'help', escape: 'pause',
};
const physical = e => e.code && e.code !== 'Unidentified' ? e.code : '';
function legend(e) {
  if (e.key && e.key !== 'Unidentified') return e.key.toLowerCase();
  const code = physical(e);
  return code === 'Space' ? ' ' : code.replace(/^Key/, '').toLowerCase();
}

export function keyBindings() {
  const held = new Map();
  return {
    press(e) {
      const key = legend(e), id = physical(e) || key;
      if (!Object.hasOwn(directions, key) && !Object.hasOwn(shortcuts, key)) return null;
      if (e.repeat || held.has(id)) return 'repeat';
      held.set(id, key);
      return Object.hasOwn(directions, key) ? 'steer' : shortcuts[key];
    },
    release(e) {
      const id = physical(e), key = legend(e);
      if (id && held.delete(id)) return;
      for (const [code, name] of held) {
        if (name === key && (!id || code === key)) held.delete(code);
      }
    },
    direction() {
      let x = 0, y = 0;
      for (const key of held.values()) {
        if (!Object.hasOwn(directions, key)) continue;
        x += directions[key][0];
        y += directions[key][1];
      }
      return [Math.sign(x), Math.sign(y)];
    },
    clear() { held.clear(); },
  };
}

export function controls(root, cabinet, act, suspend) {
  const { canvas } = cabinet;
  const menu = root.querySelector('dialog');
  const focus = () => canvas.focus({ preventScroll: true });
  const keys = keyBindings();
  let pointer = null, fine = false;
  const blocked = () => document.hidden || !!document.querySelector('dialog[open]');
  function cancel() {
    pointer = null;
    cabinet.pull = 0;
    cabinet.hover = null;
  }
  function clear() {
    cancel();
    keys.clear();
    fine = false;
  }
  function freeze() {
    clear();
    suspend(blocked());
  }
  for (const [trigger, panel] of [
    [document.querySelector('#history-trigger'), document.querySelector('#history-dialog')],
    [root.querySelector('.games-button'), document.querySelector('#games-menu')],
  ]) {
    let pointerOpen = false;
    trigger.addEventListener('click', e => { pointerOpen = e.detail > 0; }, true);
    panel.addEventListener('close', () => {
      if (pointerOpen && !blocked()) focus();
      pointerOpen = false;
    });
    new MutationObserver(freeze).observe(panel, { attributes: true, attributeFilter: ['open'] });
  }
  new MutationObserver(freeze).observe(menu, { attributes: true, attributeFilter: ['open'] });
  menu.addEventListener('close', () => { if (!blocked()) focus(); });
  document.addEventListener('visibilitychange', freeze);
  window.addEventListener('blur', clear);
  function steer(amount) {
    const [x, y] = keys.direction();
    if (x || y) act('steer', { x: amount * x, y: amount * y, fine });
  }
  window.addEventListener('keyup', e => {
    fine = e.shiftKey;
    keys.release(e);
  });
  window.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    if (blocked()) {
      if (menu.open && !e.repeat && legend(e) === 'p') menu.close();
      return;
    }
    fine = e.shiftKey;
    if ([' ', 'enter'].includes(legend(e)) && document.activeElement.matches('a, button, input')) return;
    const action = keys.press(e);
    if (!action) return;
    e.preventDefault();
    if (action === 'repeat') return;
    cancel();
    focus();
    if (action === 'steer') steer(fine ? 1 : 4);
    else act(action);
  });

  function position(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * WIDTH / r.width, y: (e.clientY - r.top) * HEIGHT / r.height };
  }
  canvas.addEventListener('pointerdown', e => {
    if (pointer || e.button !== 0 || blocked()) return;
    e.preventDefault();
    focus();
    const p = position(e);
    const { game } = cabinet;
    const plunger = p.x > 526 && p.x < 641 && p.y > SHOOTER.y - 48;
    pointer = { id: e.pointerId, game, phase: game.run.phase, p, plunger, aiming: game.aiming };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (blocked()) return;
    const p = position(e);
    if (!pointer) {
      if (e.pointerType === 'mouse') cabinet.hover = p;
      return;
    }
    if (e.pointerId !== pointer.id) return;
    if (pointer.plunger && pointer.phase === 'ready') cabinet.pull = clamp(p.y - pointer.p.y, 0, 32);
    else if (pointer.aiming && !pointer.plunger && distance(pointer.p, p) > 6) act('aim', p);
    else cabinet.hover = p;
  });
  canvas.addEventListener('pointerleave', () => { cabinet.hover = null; });
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId !== pointer?.id) return;
    const { plunger, game, phase, aiming, p } = pointer;
    cancel();
    if (blocked() || cabinet.game !== game || game.run.phase !== phase || game.done) return;
    const end = position(e);
    if (plunger) {
      if (game.aiming || phase === 'ready') act('main');
    } else if (end.x >= 0 && end.x <= WIDTH && end.y >= 0 && end.y <= HEIGHT) {
      if (aiming && distance(p, game.run.ball) < 36 && distance(p, end) < 8) act('main');
      else act(aiming ? 'aim' : 'peck', end);
    }
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, e => { if (pointer?.id === e.pointerId) cancel(); });
  }
  for (const button of root.querySelectorAll('button[data-wp]')) {
    let touched = -Infinity;
    function activate(refocus) {
      if (button.disabled || (blocked() && !menu.contains(button))) return;
      clear();
      act(button.dataset.wp, button.value);
      if (refocus && !blocked()) focus();
    }
    // A second finger or a prior drag can suppress Chromium's touch click.
    button.addEventListener('touchend', e => {
      const { clientX, clientY } = e.changedTouches[0];
      if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
      if (e.cancelable) e.preventDefault();
      touched = performance.now();
      activate(true);
    }, { passive: false });
    button.addEventListener('click', e => {
      if (e.detail && performance.now() - touched < 600 &&
          (e.pointerType === 'touch' || e.sourceCapabilities?.firesTouchEvents)) return;
      activate(e.detail > 0 || ['hint', 'mode'].includes(button.dataset.wp));
    });
  }
  freeze();
  return dt => steer(dt * (fine ? 63 : 237));
}
