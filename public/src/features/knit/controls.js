import { clamp } from './drive.js';

const bindings = new Map([
  ['arrowup', 'gas'], ['w', 'gas'], ['arrowdown', 'brake'], ['s', 'brake'],
  ['arrowleft', 'left'], ['a', 'left'], ['arrowright', 'right'], ['d', 'right'],
  ['h', 'honk'], [' ', 'honk'], ['p', 'pause'], ['escape', 'pause'],
  ['?', 'help'], ['z', 'undo'], ['r', 'retry'],
]);

export class Held {
  sources = new Map();

  press(event, button) {
    const key = event.key.toLowerCase();
    const action = button || bindings.get(key);
    if (['gas', 'brake', 'left', 'right'].includes(action)) {
      this.sources.set(event.code || key, action);
    }
    return action;
  }

  release(event) {
    this.sources.delete(event.code || event.key.toLowerCase());
  }

  read(drag = 0) {
    const actions = [...this.sources.values()];
    const steer = Number(actions.includes('right')) - Number(actions.includes('left'));
    return { gas: actions.includes('gas'), brake: actions.includes('brake'), steer: steer || drag };
  }
}

export function controls(root, play, blocked) {
  const keys = new Held();
  const pedals = [...root.querySelectorAll('[data-hold]')];
  const horn = root.querySelector('#kr-honk');
  let grip;
  let drag = 0;
  let tabbing = false;
  let keyboardDialog = false;
  const update = () => {
    const down = new Set(keys.sources.values());
    for (const button of pedals) button.classList.toggle('kr-pressed', down.has(button.dataset.hold));
  };
  const release = event => {
    if (grip?.pointerId === event.pointerId) {
      grip = null;
      drag = 0;
    }
    if (keys.sources.delete(event.pointerId)) update();
  };
  function clear() {
    keys.sources.clear();
    grip = null;
    drag = 0;
    update();
  }
  for (const button of pedals) {
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || blocked()) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      keys.sources.set(event.pointerId, button.dataset.hold);
      if (button.dataset.hold === 'gas') grip = event;
      update();
      play(button.dataset.hold);
    });
    button.addEventListener('pointermove', event => {
      if (grip?.pointerId !== event.pointerId) return;
      const x = event.clientX - grip.clientX;
      drag = Math.sign(x) * clamp((Math.abs(x) - 8) / (button.clientWidth * .57), 0, 1);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, release);
    }
  }
  root.addEventListener('contextmenu', event => {
    if (event.target.closest('#kr-controls')) event.preventDefault();
  });
  horn.addEventListener('pointerdown', event => {
    if (event.button === 0 && !blocked()) play('honk');
  });
  horn.addEventListener('click', event => {
    if (!event.detail && !blocked()) play('honk');
  });

  // A pointer-opened History restores focus to its trigger too. Only a
  // keyboard visit should let that restored focus consume the next Space.
  document.addEventListener('pointerdown', () => { tabbing = false; }, true);
  // A second finger tapping a tool while Gas is held may not generate a click.
  root.addEventListener('touchend', event => {
    const button = event.target.closest('button');
    if (!button || !event.cancelable || button.closest('#kr-controls')) return;
    const touch = event.changedTouches[0];
    if (button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) {
      event.preventDefault();
      button.click();
    }
  }, { passive: false });
  for (const button of document.querySelectorAll('#history-trigger, #knit [aria-haspopup]')) {
    button.addEventListener('click', event => {
      keyboardDialog = !event.detail && tabbing;
      clear();
    }, true);
  }
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') tabbing = true;
    if (event.metaKey || event.altKey || event.ctrlKey || event.isComposing || event.defaultPrevented || blocked()) return;
    const focused = event.target.closest('button,a');
    const activate = event.key === ' ' || event.key === 'Enter';
    let button;
    if (activate && focused && (tabbing || (keyboardDialog && focused.hasAttribute('aria-haspopup')))) {
      button = focused.dataset.hold;
      if (!button) return;
    }
    if (!button && !bindings.has(event.key.toLowerCase())) return;
    event.preventDefault();
    if (event.repeat) return;
    if (!button) tabbing = keyboardDialog = false;
    const action = keys.press(event, button);
    update();
    play(action);
  });
  document.addEventListener('keyup', event => {
    keys.release(event);
    update();
  });
  window.addEventListener('blur', clear);
  return { clear, read: () => keys.read(drag) };
}
