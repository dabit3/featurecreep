import { keyId, shortcut } from './keys.js';

const directions = ['back', 'forward', 'less', 'more'];

function tap(button, action) {
  let lastTouch = -Infinity;
  button.addEventListener('touchend', event => {
    if (button.disabled) return;
    const { left, right, top, bottom } = button.getBoundingClientRect();
    const { clientX: x, clientY: y } = event.changedTouches[0];
    if (x < left || x > right || y < top || y > bottom) return;
    if (event.cancelable) event.preventDefault();
    lastTouch = performance.now();
    action();
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && performance.now() - lastTouch < 450) return;
    action();
  });
}

export function controls(get, track, state, actions) {
  const scene = get('scene');
  const dialog = get('dialog');
  const history = document.getElementById('history-dialog');
  const games = document.getElementById('games-menu');
  const held = new Map();
  const external = () => games.open || history.open || document.hidden;
  let drag, pointerFocus;

  function stop() {
    drag = null;
    for (const timer of held.values()) clearTimeout(timer);
    held.clear();
  }

  function blocked() {
    stop();
    actions.freeze(external() || dialog.open);
  }

  const watch = new MutationObserver(blocked);
  for (const modal of [history, games, dialog]) watch.observe(modal, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', blocked);
  window.addEventListener('blur', stop);
  blocked();

  function adjust(dir, amount = 1) {
    if (state.mode !== 'plan') return;
    if (dir === 'less' || dir === 'more') {
      actions.change(state.plan.start, state.plan.effort + (dir === 'less' ? -1 : 1));
    } else {
      actions.change(state.plan.start + (dir === 'back' ? amount : -amount), state.plan.effort);
    }
  }

  for (const dir of directions) tap(get(dir), () => adjust(dir));
  for (const key of ['hint', 'run', 'retry', 'help', 'sound', 'pause', 'undo', 'reset']) tap(get(key), actions[key]);
  for (const key of ['close', 'resume']) tap(get(key), () => dialog.close());
  get('effort').addEventListener('input', event => actions.change(state.plan.start, event.target.valueAsNumber));
  scene.addEventListener('pointerdown', event => {
    if (state.mode !== 'plan' || event.button !== 0 || drag || event.target.closest('button')) return;
    const box = scene.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    if (!get('start').contains(event.target) && !track.hit(x, y)) return;
    event.preventDefault();
    drag = { id: event.pointerId, x: event.clientX, start: state.plan.start };
    scene.setPointerCapture(drag.id);
    scene.dataset.dragging = 'true';
  });
  scene.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const start = drag.start - track.delta(event.clientX - drag.x);
    actions.change(start, state.plan.effort);
  });
  scene.addEventListener('lostpointercapture', event => {
    if (event.pointerId === drag?.id) drag = null;
    delete scene.dataset.dragging;
  });

  // A mouse-opened History dialog restores focus to its trigger too.
  // Preserve native Enter/Space for Tab users without stealing the next jump.
  document.addEventListener('pointerdown', event => {
    if (!dialog.open && !games.open && !history.open) pointerFocus = event.target.closest('button,a');
  }, true);
  document.addEventListener('keyup', event => {
    const id = keyId(event);
    clearTimeout(held.get(id));
    held.delete(id);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') pointerFocus = null;
    const key = shortcut(event);
    if (!key) return;
    if (key === 'run' && event.repeat && !event.target.matches('video')) {
      event.preventDefault();
      return;
    }
    if (external()) return;
    if (dialog.open && !['pause', 'help', 'sound'].includes(key)) return;
    if (key === 'run' && event.target.matches('button,a') && event.target !== pointerFocus) return;
    event.preventDefault();
    if (event.repeat) return;
    if (!directions.includes(key)) {
      actions[key]();
      return;
    }
    if (state.mode !== 'plan') return;
    const id = keyId(event);
    let ticks = 0;
    function repeat() {
      adjust(key, ticks < 3 ? 1 : ticks < 12 ? 3 : 6);
      ticks++;
      held.set(id, setTimeout(repeat, ticks === 1 ? 280 : 42));
    }
    if (!held.has(id)) repeat();
  });

  return stop;
}
