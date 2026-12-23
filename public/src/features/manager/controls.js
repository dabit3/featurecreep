import { keyBindings } from './keys.js';

export function controls(root, desk, current, act) {
  const keys = keyBindings();
  const office = root.querySelector('.lm-office');
  const menu = root.querySelector('#lm-menu');
  const trigger = document.querySelector('#history-trigger');
  const picker = root.querySelector('.games-button');
  const busy = () => document.hidden || document.querySelector('dialog[open]');
  const approval = button => ['act', 'station'].includes(button?.dataset.lm);
  let pointer, pointerButton, holdingKey = false;

  function release(commit) {
    if (!pointer) return;
    const { id, target, ring, ghost } = pointer;
    pointer = null;
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    ghost?.remove();
    if (ring) {
      if (commit) act('ring', ring);
    } else act(commit ? 'release' : 'cancel');
  }

  function clear() {
    release(false);
    holdingKey = false;
    keys.clear();
    current().cancelHold();
  }

  office.addEventListener('pointerdown', event => {
    if (event.button || busy() || pointer || current().over) return;
    const button = event.target.closest('button[data-lm]');
    const ring = button?.dataset.ring ||
      (event.target === desk.canvas && desk.ringAt(event));
    if (!ring && !approval(button)) return;
    if (!ring && holdingKey) return;
    event.preventDefault();
    office.focus({ preventScroll: true });
    const target = button || desk.canvas;
    target.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, target, ring, x: event.clientX, y: event.clientY };
    if (ring) pointer.worn = current().rings.includes(ring);
    else act('act', button.dataset.index);
  });

  office.addEventListener('pointermove', event => {
    if (!pointer) {
      if (event.target === desk.canvas) desk.canvas.style.cursor = desk.ringAt(event) ? 'grab' : '';
      return;
    }
    if (event.pointerId !== pointer.id || !pointer.ring) return;
    if (!pointer.ghost && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 6) {
      const ghost = pointer.ghost = document.createElement('img');
      ghost.src = desk.images[pointer.ring].src;
      ghost.alt = '';
      ghost.className = 'lm-drag';
      root.append(ghost);
    }
    if (pointer.ghost) {
      pointer.ghost.style.left = event.clientX + 'px';
      pointer.ghost.style.top = event.clientY + 'px';
    }
  });

  office.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer?.id) return;
    const drop = !pointer.ghost || desk.onBoss(event) !== pointer.worn;
    release(!busy() && drop && (!pointer.ring || current().rings.includes(pointer.ring) === pointer.worn));
  });
  for (const type of ['lostpointercapture', 'pointercancel']) {
    office.addEventListener(type, event => {
      if (event.pointerId === pointer?.id) release(false);
    });
  }

  function activate(button) {
    if (!button || button.disabled) return;
    const { lm, index, ring } = button.dataset;
    if (approval(button)) {
      act('act', index);
      act('release');
    } else if (lm) act(lm, ring ?? index);
  }

  const captured = b => approval(b) || b?.dataset.lm === 'ring';
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-lm]');
    if (event.detail && captured(button)) return;
    activate(button);
  });
  // A captured drag or another finger on the slip can suppress a touch's click.
  root.addEventListener('touchend', event => {
    const button = event.target.closest('button[data-lm]');
    if (!button || !event.cancelable) return;
    event.preventDefault();
    const touch = event.changedTouches[0];
    if (!captured(button) && button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) {
      activate(button);
    }
  }, { passive: false });

  document.addEventListener('pointerdown', event => {
    if (!busy()) pointerButton = event.target.closest('button');
  }, true);
  // A dialog returns focus to its trigger. Keep native Space for Tab-opened buttons.
  for (const button of [trigger, picker]) {
    button.addEventListener('click', event => { pointerButton = event.detail ? button : null; });
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') pointerButton = null;
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (busy()) {
      if (menu.open && !event.repeat && event.key.toLowerCase() === 'p') menu.close();
      return;
    }
    const button = event.target.closest?.('a,button');
    if ((event.key === ' ' || event.key === 'Enter') && button &&
        button !== pointerButton && !approval(button)) return;
    const action = keys.press(event);
    if (action === null) return;
    event.preventDefault();
    if (action === 'repeat') return;
    if (action === 'act') {
      if (holdingKey || (pointer && !pointer.ring)) return;
      holdingKey = true;
      act(action, approval(button) ? button.dataset.index : undefined);
    } else if (typeof action === 'number') act('select', action);
    else act(action);
    if (!busy() && !office.hidden) office.focus({ preventScroll: true });
  });
  document.addEventListener('keyup', event => {
    if (keys.release(event) === 'act' && holdingKey) {
      holdingKey = false;
      if (!busy()) act('release');
    }
  });
  window.addEventListener('blur', clear);
  return clear;
}
