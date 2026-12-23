import { keyboard } from './keys.js';

export function controls(root, sheet, act, select) {
  const keys = keyboard();
  const history = document.querySelector('#history-trigger');
  const picker = root.querySelector('.games-button');
  const stage = root.querySelector('.mbx-case');
  const pointers = new Map();
  let pointerButton;
  const locked = () => !!document.querySelector('dialog[open]');
  const isNote = button => button?.dataset.mb === 'note';

  function activate(button) {
    if (!button || button.disabled || (locked() && !sheet.contains(button))) return;
    act(button.dataset.mb, Number(button.dataset.index));
  }

  root.addEventListener('pointerdown', event => {
    const button = event.target.closest('button');
    if (!isNote(button) || event.button || button.disabled || locked()) return;
    event.preventDefault();
    stage.focus({ preventScroll: true });
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, button);
    activate(button);
  });
  root.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const under = document.elementFromPoint(event.clientX, event.clientY)?.closest('button');
    if (isNote(under) && under !== pointers.get(event.pointerId)) {
      pointers.set(event.pointerId, under);
      activate(under);
    }
  });
  for (const type of ['lostpointercapture', 'pointerup', 'pointercancel']) {
    root.addEventListener(type, event => pointers.delete(event.pointerId));
  }
  for (const type of ['pointerover', 'focusin', 'pointerout', 'focusout']) {
    root.addEventListener(type, event => {
      const button = event.target.closest('button');
      if (!isNote(button) || event.pointerType === 'touch') return;
      select(type.endsWith('out') ? null : Number(button.dataset.index));
    });
  }
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-mb]');
    if (event.detail && isNote(button)) return;
    activate(button);
  });
  // A glissando or a second finger can suppress the compatibility click.
  root.addEventListener('touchend', event => {
    const button = event.target.closest('button[data-mb]');
    if (!button || !event.cancelable) return;
    event.preventDefault();
    const touch = event.changedTouches[0];
    if (!isNote(button) && button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) {
      activate(button);
    }
  }, { passive: false });

  document.addEventListener('pointerdown', event => {
    if (!locked()) pointerButton = event.target.closest('button');
  }, true);
  for (const button of [history, picker]) {
    button.addEventListener('click', event => { pointerButton = event.detail ? button : null; });
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' && !locked()) pointerButton = null;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (locked() && !sheet.open) return;
    const button = event.target.closest('a,button');
    if ((event.key === ' ' || event.key === 'Enter') && button && button !== pointerButton) return;
    if (sheet.open) {
      if (event.key === 'Escape') return;
      if (event.repeat) return;
      if (event.key.toLowerCase() === 'p' && sheet.dataset.page === 'pause') {
        act('close');
      } else if (sheet.dataset.page === 'won') {
        const action = keys.press(event);
        if (['play', 'retry', 'undo', 'sound'].includes(action)) {
          event.preventDefault();
          act(action);
        }
      }
      return;
    }
    const action = keys.press(event);
    if (action === null) return;
    event.preventDefault();
    if (action === 'repeat') return;
    if (typeof action === 'number') act('note', action);
    else act(action);
    if (!locked()) {
      pointerButton = null;
      stage.focus({ preventScroll: true });
    }
  });
  document.addEventListener('keyup', event => keys.release(event));
  function clear() {
    keys.clear();
    pointers.clear();
    select(null);
  }
  window.addEventListener('blur', clear);
  return clear;
}
