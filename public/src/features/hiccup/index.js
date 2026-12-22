import { advance, aim, budget, canAim, delay, feed, galleries, newTour, opening, passages, trace, undo } from './tour.js';
import { loadArt, createScene } from './scene.js';
import { createAudio } from './audio.js';

const turns = {
  arrowleft: -1, arrowdown: -1, a: -1, s: -1, q: -1,
  arrowright: 1, arrowup: 1, d: 1, w: 1, e: 1,
};

function guidance(state) {
  if (state.phase === 'ready') {
    return [state.used ? 'Aim to resume your tour' : 'Tap or drag to the open window to begin', ''];
  }
  const gate = opening(state);
  const hit = state.shot || trace(state);
  if (state.shot) {
    const feedback = {
      window: state.room === passages.length - 1 ? 'Fresh air!' : 'Through the window!',
      vase: 'One priceless vase, in pieces.',
      wall: 'Solid stone! Aim between the shutters.',
      short: 'Too short! Feed leaves for double reach.',
    };
    return [state.shot.age < state.shot.impact ? 'Here comes the hiccup…' : feedback[hit.kind], hit.kind];
  }
  if (gate.depth > 1 && !state.charged) return ['Far window! Feed leaves to reach it.', 'short'];
  const side = state.aim < gate.x ? 'right' : 'left';
  if (hit.kind === 'window') {
    if (state.charged) return ['2× reach · Keep the check green!', 'window'];
    return [passages[state.room].swing ? 'Track the gap · Stay green!' : 'Lined up! Hold steady.', 'window'];
  }
  if (hit.kind === 'vase') return ['Vase ahead! Turn ' + side + '.', 'vase'];
  if (hit.kind === 'short') return ['Distant vase · Turn ' + side + '.', 'short'];
  return ['Turn ' + side + ' to the open window', ''];
}

export async function mountHiccup(root) {
  const part = id => root.querySelector('#hm-' + id);
  const canvas = part('scene');
  const book = part('book');
  const motion = part('motion');
  const feedButton = part('feed');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const menu = document.querySelector('#games-menu');
  const history = document.querySelector('#history-dialog');
  const historyButton = document.querySelector('#history-trigger');
  const historyClose = document.querySelector('#history-close');
  const audio = createAudio(part('sound'));
  const scene = createScene(canvas, await loadArt());

  let state = newTour();
  let time = 0;
  let lastFrame = performance.now();
  let lastMeal = -1;
  let drag = null;
  let dirty = true;
  let pointerFocus = null;
  const held = new Map();
  const left = part('leftward');
  const right = part('rightward');
  const guide = part('guide');
  const dial = part('dial');
  const clock = root.querySelector('.hm-clock');
  const seconds = part('seconds').firstChild;
  const result = part('result');
  const arches = part('arches');
  const beads = part('beads');
  motion.checked = reduced.matches;
  const paused = () => document.hidden || book.open || history.open || menu.open;
  const finished = () => state.phase === 'won' || state.phase === 'lost';

  function label(id, value) {
    const node = part(id);
    if (node.textContent !== value) node.textContent = value;
  }

  function updateBoard() {
    const won = state.phase === 'won';
    const gallery = Math.min(2, Math.floor(state.room / 2));
    label('gallery', 'Gallery ' + ['I', 'II', 'III'][gallery] + ' of III');
    label('name', galleries[gallery]);
    label('left', String(budget - state.used));
    label('action', state.charged ? 'Charged!' : 'Feed Leaves');
    label('effect', state.charged ? '2× reach' : '+2.4s · 2× reach');
    label('next', state.charged ? 'Double' : 'Next hic');
    feedButton.setAttribute('aria-pressed', String(state.charged));
    feedButton.disabled = state.charged || !canAim(state);
    left.disabled = right.disabled = !canAim(state);
    part('undo').disabled = !state.previous.length;
    arches.setAttribute('aria-label', state.room + ' of 6 windows cleared');
    [...arches.children].forEach((arch, i) => {
      arch.classList.toggle('hm-passed', i < state.room);
      arch.classList.toggle('hm-here', i === state.room);
    });
    [...beads.children].forEach((bead, i) => bead.classList.toggle('hm-spent', i >= budget - state.used));
    result.hidden = !finished();
    if (finished()) {
      label('stamp', won ? 'The courtyard' : galleries[gallery]);
      label('verdict', won ? 'Out in ' + state.used + ' hiccups!' : 'Out of hiccups');
      const pottery = state.broken ? state.broken + (state.broken === 1 ? ' vase broken.' : ' vases broken.') : 'Not a single vase broken.';
      label('story', won ? 'Pippin is free. ' + pottery : state.room + ' of 6 windows cleared. Undo a hiccup or try the tour again.');
      label('again', won ? 'Mirror tour' : 'Undo');
      part('verdict').focus({ preventScroll: true });
    }
  }

  function paint() {
    scene.draw(state, time, motion.checked, Math.max(0, lastMeal + .94 - time));
    if (dirty) {
      updateBoard();
      dirty = false;
    }
    if (finished()) return;
    const [text, tone] = guidance(state);
    if (guide.firstChild.data !== text) {
      guide.firstChild.data = text;
      guide.dataset.tone = tone;
    }
    const display = state.shot ? 'Hic!' : (Math.ceil(state.remaining * 10) / 10).toFixed(1);
    if (seconds.data !== display) seconds.data = display;
    const duration = passages[state.room].seconds + (state.charged ? delay : 0);
    dial.style.strokeDashoffset = (100 * (1 - state.remaining / duration)).toFixed(2);
    clock.classList.toggle('hm-soon', state.remaining < 1.05);
  }

  function release() {
    held.clear();
    drag = null;
    left.classList.remove('hm-held');
    right.classList.remove('hm-held');
  }

  function tick() {
    const now = performance.now();
    const dt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (paused() || finished()) return;
    time += dt;
    const direction = [...held.values()].at(-1) || 0;
    for (const event of advance(state, dt, direction)) {
      audio.play(event, state.charged);
      if (event === 'hic') release();
      if (event !== 'tick') dirty = true;
    }
  }

  function loop() {
    if (!paused() && (dirty || (!finished() && (!motion.checked || state.phase !== 'ready')))) {
      tick();
      paint();
    }
    requestAnimationFrame(loop);
  }

  function pause(help) {
    if (paused()) return;
    tick();
    release();
    label('heading', help ? 'How to escape' : 'Tour paused');
    label('resume', help ? 'Got it' : 'Resume');
    part('instructions').hidden = !help;
    book.showModal();
    part('instructions').scrollTop = 0;
  }

  function restart(reverse = state.reverse) {
    release();
    state = newTour(reverse);
    lastMeal = -1;
    lastFrame = performance.now();
    dirty = true;
    if (book.open) book.close();
    paint();
  }

  function rewind() {
    if (!undo(state)) return;
    release();
    lastMeal = -1;
    lastFrame = performance.now();
    dirty = true;
    paint();
  }

  function chew() {
    if (paused()) return;
    tick();
    if (feed(state)) {
      lastMeal = time;
      audio.play('feed');
      dirty = true;
    }
    paint();
  }

  function turn(id, direction) {
    if (paused()) return;
    tick();
    if (canAim(state)) {
      held.set(id, direction);
      aim(state, state.aim + direction * .013);
      (direction < 0 ? left : right).classList.add('hm-held');
    }
    paint();
  }

  function lift(id) {
    if (!held.has(id)) return;
    tick();
    held.delete(id);
    const values = [...held.values()];
    left.classList.toggle('hm-held', values.includes(-1));
    right.classList.toggle('hm-held', values.includes(1));
  }

  function point(event) {
    tick();
    const bounds = canvas.getBoundingClientRect();
    aim(state, (event.clientX - bounds.left) / bounds.width);
    paint();
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button || paused() || !canAim(state) || drag !== null) return;
    canvas.setPointerCapture(event.pointerId);
    drag = event.pointerId;
    point(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag === event.pointerId) point(event);
  });
  for (const [button, direction] of [[left, -1], [right, 1]]) {
    button.addEventListener('pointerdown', event => {
      if (event.button) return;
      button.setPointerCapture(event.pointerId);
      turn(event.pointerId, direction);
    });
    button.addEventListener('click', event => {
      if (event.detail) return;
      turn('step', direction);
      lift('step');
    });
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, event => {
      if (drag === event.pointerId) drag = null;
      lift(event.pointerId);
    });
  }

  part('pause').addEventListener('click', () => pause(false));
  part('help').addEventListener('click', () => pause(true));
  part('resume').addEventListener('click', () => book.close());
  part('sound').addEventListener('click', () => audio.toggle());
  part('restart').addEventListener('click', () => restart());
  part('retry').addEventListener('click', () => restart());
  part('again').addEventListener('click', () => state.phase === 'won' ? restart(!state.reverse) : rewind());
  part('undo').addEventListener('click', rewind);
  part('reset').addEventListener('click', () => {
    motion.checked = reduced.matches;
    audio.toggle(false);
    restart(false);
  });
  feedButton.addEventListener('click', chew);
  reduced.addEventListener('change', () => { motion.checked = reduced.matches; });

  // Mobile browsers can omit the click after a drag or a second-finger tap.
  // The latter can also be noncancelable, so deduplicate any native click.
  for (const button of [...root.querySelectorAll('button'), historyButton, historyClose]) {
    if (button === left || button === right) continue;
    let handled = false;
    button.addEventListener('pointerdown', () => { handled = false; });
    button.addEventListener('click', event => {
      if (handled && event.detail) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    button.addEventListener('touchend', event => {
      const touch = event.changedTouches[0];
      if (!event.cancelable && !event.touches.length) return;
      if (!button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
      if (event.cancelable) event.preventDefault();
      handled = true;
      const fromGame = !paused();
      button.click();
      if (fromGame) pointerFocus = button;
    }, { passive: false });
  }

  // History restores focus even for mouse clicks. Space should still feed
  // after a pointer visit, but activate a keyboard-focused button natively.
  document.addEventListener('click', event => {
    if (book.open || history.open || menu.open) return;
    pointerFocus = event.detail ? event.target.closest('button') : null;
  }, true);
  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (key === 'tab' && !paused()) pointerFocus = null;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (book.open && key === 'p' && !event.repeat) {
      event.preventDefault();
      book.close();
      return;
    }
    if (paused()) return;
    const button = document.activeElement.closest('button, a');
    if (key === ' ' && button && pointerFocus !== button) return;
    if (Object.hasOwn(turns, key)) {
      event.preventDefault();
      if (!event.repeat) turn(event.code || key, turns[key]);
      return;
    }
    const action = {
      ' ': chew, f: chew, l: chew, z: rewind, r: () => restart(),
      p: () => pause(false), escape: () => pause(false), '?': () => pause(true), m: () => audio.toggle(),
    };
    if (Object.hasOwn(action, key)) {
      event.preventDefault();
      if (!event.repeat) action[key]();
    }
  });
  window.addEventListener('keyup', event => lift(event.code || event.key.toLowerCase()));

  const freeze = () => {
    release();
    lastFrame = performance.now();
  };
  const modal = new MutationObserver(freeze);
  for (const dialog of [book, history, menu]) modal.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('blur', () => {
    if (!paused() && (state.phase === 'aim' || state.phase === 'launch')) pause(false);
    freeze();
  });
  document.addEventListener('visibilitychange', freeze);

  new ResizeObserver(() => {
    scene.resize();
    paint();
  }).observe(canvas);
  document.fonts.ready.then(paint);
  paint();
  requestAnimationFrame(loop);
}
