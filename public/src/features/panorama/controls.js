import { dash } from './scan.js';

// Touch browsers can drop the click after a drag or second-finger tap.
// Route an in-bounds release through the same click path exactly once.
export function taps(button, action) {
  let touch = false;
  let ended = -Infinity;
  button.addEventListener('touchend', event => {
    event.preventDefault();
    ended = performance.now();
    const box = button.getBoundingClientRect();
    if ([...event.changedTouches].some(t => t.clientX >= box.left && t.clientX < box.right &&
      t.clientY >= box.top && t.clientY < box.bottom)) {
      touch = true;
      button.click();
      touch = false;
    }
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && event.sourceCapabilities?.firesTouchEvents !== false &&
        performance.now() - ended < 600) {
      event.stopImmediatePropagation();
      event.preventDefault();
      return;
    }
    action(touch || event.detail !== 0);
  }, true);
}

const speeds = { arrowright: 1, d: 1, ' ': 1, shift: dash, arrowup: dash, arrowleft: 0, a: 0, arrowdown: 0 };
const commands = { enter: 'start', r: 'retry', h: 'help', p: 'pause', escape: 'pause', m: 'sound', g: 'guide' };

export function controls(get, actions) {
  const finder = get('finder');
  const trot = get('trot');
  const sprint = get('dash');
  const held = new Map();
  const focus = () => finder.focus({ preventScroll: true });
  const keyId = event => event.code || event.key.toLowerCase();
  function update() {
    const values = [...held.values()];
    const speed = values.includes(0) ? 0 : Math.max(0, ...values);
    trot.classList.toggle('pd-down', speed === 1);
    sprint.classList.toggle('pd-down', speed === dash);
    actions.change(speed);
  }
  function hold(id, speed) {
    if (held.get(id) === speed) return;
    held.set(id, speed);
    update();
  }
  function release(id) {
    if (held.delete(id)) update();
  }
  function clear() {
    held.clear();
    update();
  }

  window.addEventListener('keyup', event => release(keyId(event)));
  window.addEventListener('keydown', event => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    const fire = key === ' ' || key === 'enter';
    if (fire && event.repeat) {
      event.preventDefault();
      return;
    }
    if (actions.external()) return;
    if (fire && event.target.closest?.('button,a,summary,input,video,[contenteditable]')) {
      if (event.target === trot || event.target === sprint) {
        event.preventDefault();
        hold(keyId(event), event.target === trot ? 1 : dash);
      }
      return;
    }
    if (key === 'escape' && get('dialog').open) return;
    if (Object.hasOwn(commands, key) || (key === ' ' && !actions.running())) {
      event.preventDefault();
      if (!event.repeat) actions.run(commands[key] || 'start', false);
    } else if (actions.running() && !get('dialog').open && Object.hasOwn(speeds, key)) {
      event.preventDefault();
      if (event.repeat) return;
      if (key !== 'shift') focus();
      hold(keyId(event), speeds[key]);
    }
  }, true);

  for (const control of [finder, trot, sprint]) {
    control.addEventListener('pointerdown', event => {
      if (!actions.running() || actions.external() || event.button ||
          event.target.closest('#pd-place,a')) return;
      event.preventDefault();
      focus();
      control.setPointerCapture(event.pointerId);
      hold(event.pointerId, control === sprint ? dash : 1);
    });
    control.addEventListener('pointermove', event => {
      if (!held.has(event.pointerId)) return;
      const over = document.elementFromPoint(event.clientX, event.clientY)?.closest('button');
      if (over === sprint || over === trot) hold(event.pointerId, over === sprint ? dash : 1);
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      control.addEventListener(name, event => release(event.pointerId));
    }
    control.addEventListener('contextmenu', event => event.preventDefault());
  }
  return { clear, focus };
}
