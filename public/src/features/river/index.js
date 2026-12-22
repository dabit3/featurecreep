import { charts, Voyage, signatureTrack, distance, at } from './voyage.js';
import { writeName } from './lettering.js';
import { Chart, loadArt } from './chart.js';
import { legend } from './legend.js';
import { InkSounds } from './sound.js';

const directions = new Map([
  ['arrowright', [1, 0]], ['arrowleft', [-1, 0]], ['arrowup', [0, -1]], ['arrowdown', [0, 1]],
  ['d', [1, 0]], ['a', [-1, 0]], ['w', [0, -1]], ['s', [0, 1]],
]);

export async function mountRiver(root) {
  const { el, name, book, action, panel, update } = legend(root, reset);
  const canvas = el('chart');
  const chart = new Chart(canvas, await loadArt());
  const sound = new InkSounds();
  const dialogs = [book, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const blocked = () => document.hidden || dialogs.some(d => d.open);
  const focus = () => canvas.focus({ preventScroll: true });
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Map();
  const state = { time: 0, still: motion.matches };
  let game, pointer, pressedIn;

  const steady = () => game.phase === 'sail' && (pointer?.phase === 'sail' || [...keys.values()].includes(' '));
  const lead = () => chart.vertical ? 165 : 94;

  function paint() {
    state.steady = steady();
    if (game.ended) {
      const project = game.bend ? chart.letter : chart.project;
      const position = project(at(game.track.points, game.track.boat));
      el('seal').toggleAttribute('data-low', position.y < chart.h * .46 && (chart.vertical || !game.landed));
      el('seal').toggleAttribute('data-left', !chart.vertical && game.landed);
    }
    update(game, state);
    chart.paint(game, state);
  }

  function release() {
    keys.clear();
    pointer = null;
    pressedIn = null;
  }

  function clear() {
    name.value = '';
    state.draft = [];
    state.preview = null;
  }

  function reset(index) {
    release();
    clear();
    state.burst = null;
    game = new Voyage(index, lead());
    paint();
  }

  function act(keyboard) {
    if (action.disabled || blocked() || game.phase === 'sail') return;
    release();
    if (game.ended) {
      reset(game.phase === 'wet' ? game.index : (game.index + 1) % charts.length);
    } else if (game.phase === 'write') {
      game.launch(state.preview);
      sound.refill();
      clear();
    } else {
      game.sign();
      state.burst = null;
    }
    paint();
    if (keyboard && game.phase === 'write') name.focus();
    else focus();
  }

  function cancel() {
    game.cancel();
    release();
    clear();
    paint();
    focus();
  }

  function draw(point) {
    const initial = game.ink;
    game.draw(point.x, point.y);
    if (game.ink !== initial) sound.draw();
  }

  function insideChart({ clientX, clientY }) {
    const box = canvas.getBoundingClientRect();
    return clientX >= box.left && clientX <= box.right && clientY >= box.top && clientY <= box.bottom;
  }

  function steer(dt) {
    let dx = 0, dy = 0;
    for (const key of keys.values()) {
      const dir = directions.get(key);
      if (!dir) continue;
      dx += dir[0];
      dy += dir[1];
    }
    if (!dx && !dy) return;
    if (chart.vertical) [dx, dy] = [-dy, dx];
    const step = dt * 165 / Math.hypot(dx, dy);
    draw({ x: game.nib.x + dx * step, y: game.nib.y + dy * step });
  }

  function startPointer(event) {
    if (pointer || !event.isPrimary || event.button !== 0 || blocked() || game.ended) return;
    const phase = game.phase;
    const target = event.currentTarget;
    if (target === canvas && !insideChart(event)) return;
    if (target === action && phase !== 'sail') return;
    if (!game.canDraw && phase !== 'write' && phase !== 'sail') return;
    event.preventDefault();
    focus();
    target.setPointerCapture(event.pointerId);
    pointer = { id: event.pointerId, phase };
    if (phase === 'write') {
      if (name.value) clear();
      state.preview = null;
      state.draft.push([chart.coords(event, game)]);
    } else if (game.canDraw) {
      const point = chart.coords(event, game);
      const boat = at(game.map.points, game.map.boat);
      // Keep the nib under the same part of the finger for the whole drag.
      if (distance(point, game.nib) < 32) {
        pointer.offset = { x: game.nib.x - point.x, y: game.nib.y - point.y };
      } else if (distance(point, boat) < 88) {
        pointer.fromBoat = true;
      } else draw(point);
    }
    paint();
  }

  function move(event) {
    if (event.pointerId !== pointer?.id || blocked()) return;
    if (pointer.phase === 'write') {
      const point = chart.coords(event, game);
      const stroke = state.draft.at(-1);
      if (distance(stroke.at(-1), point) < 2) return;
      stroke.push(point);
      sound.draw();
    } else if (game.canDraw) {
      const point = chart.coords(event, game);
      if (pointer.fromBoat && point.x < game.nib.x && distance(point, game.nib) < lead() + 68) return;
      pointer.fromBoat = false;
      const { offset } = pointer;
      draw(offset ? { x: point.x + offset.x, y: point.y + offset.y } : point);
    }
  }

  function lift(event) {
    if (event.pointerId !== pointer?.id) return;
    if (pointer.phase === 'write') state.preview = signatureTrack(state.draft);
    pointer = null;
    paint();
  }

  canvas.addEventListener('pointerdown', startPointer);
  // Touch hit testing can retarget a swipe on the paper margin to the
  // canvas. Let it scroll the page; only claim strokes inside the chart.
  canvas.addEventListener('touchstart', e => {
    if (e.cancelable && insideChart(e.changedTouches[0])) e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  action.addEventListener('pointerdown', e => {
    pressedIn = game.phase;
    startPointer(e);
  });
  for (const target of [canvas, action]) {
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) target.addEventListener(type, lift);
  }
  action.onclick = e => { if (!e.detail || pressedIn === game.phase) act(!e.detail); };
  // A tap immediately after a drag can lose its synthesized click in Chrome.
  action.addEventListener('touchend', e => {
    if (!e.cancelable || e.touches.length || e.changedTouches.length !== 1) return;
    e.preventDefault();
    const { clientX, clientY } = e.changedTouches[0];
    if (pressedIn === game.phase && action.contains(document.elementFromPoint(clientX, clientY))) act(false);
  }, { passive: false });
  name.oninput = () => {
    release();
    state.draft = writeName(name.value);
    state.preview = signatureTrack(state.draft);
    sound.draw();
    paint();
  };
  el('clear').onclick = () => { release(); clear(); paint(); };
  el('cancel').onclick = cancel;
  el('sound').onclick = () => {
    sound.toggle();
    el('sound').setAttribute('aria-pressed', String(sound.enabled));
  };
  el('reset').onclick = () => reset(game.index);
  el('pause').onclick = () => panel('pause', game);
  el('help').onclick = () => panel('help', game);
  el('choose').onclick = () => panel('choose', game);
  el('resume').onclick = () => book.close();
  el('still').checked = state.still;
  el('still').onchange = () => {
    state.still = el('still').checked;
    root.toggleAttribute('data-still', state.still);
    paint();
  };
  motion.addEventListener('change', () => {
    el('still').checked = motion.matches;
    el('still').onchange();
  });

  function restorePlay(e) {
    if (!e.detail || !e.target.closest('button') || book.contains(e.target)) return;
    const dialog = dialogs.find(d => d.open);
    if (dialog) dialog.addEventListener('close', focus, { once: true });
    else focus();
  }
  root.addEventListener('click', restorePlay);
  document.querySelector('#history-trigger').addEventListener('click', restorePlay);
  root.addEventListener('pointerdown', () => root.removeAttribute('data-tab'), true);
  for (const dialog of dialogs) {
    new MutationObserver(() => { if (dialog.open) release(); })
      .observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  function suspend() {
    release();
    if (!dialogs.some(d => d.open) && ['sail', 'draw'].includes(game.phase)) panel('pause', game);
  }
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  window.addEventListener('keyup', e => keys.delete(e.code || e.key.toLowerCase()));
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
    const key = e.key.toLowerCase();
    if (key === 'tab') root.toggleAttribute('data-tab', true);
    if (book.open && key === 'p' && !e.repeat) {
      book.close();
      return;
    }
    if (blocked()) return;
    if (e.target === name) {
      if (key === 'escape') cancel();
      else if (key === 'enter' && !e.repeat) act(true);
      else if (key !== ' ' || !e.repeat) return;
      e.preventDefault();
      return;
    }
    const activation = key === ' ' || key === 'enter';
    if (activation && e.target.closest?.('button, a, input') && !(e.target === action && game.phase === 'sail')) {
      if (e.repeat) e.preventDefault();
      return;
    }
    if (!activation && !directions.has(key) && !['p', 'escape', 'r', 'm', '?'].includes(key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (key === 'escape' && game.phase === 'write') cancel();
    else if (key === 'escape' || key === 'p') panel('pause', game);
    else if (key === '?') panel('help', game);
    else if (key === 'r') reset(game.index);
    else if (key === 'm') el('sound').click();
    else if ((game.phase === 'sail' && key === ' ') || (directions.has(key) && game.canDraw)) {
      keys.set(e.code || key, key);
      focus();
      if (directions.has(key)) steer(1 / 36);
    } else if (activation) act(true);
  });

  let last;
  function frame(now) {
    const dt = Math.min(.07, (now - (last ?? now)) / 1000);
    last = now;
    requestAnimationFrame(frame);
    if (blocked()) return;
    if (state.still && !pointer && (game.phase === 'ready' || game.ended || game.phase === 'write' || game.stalled && !game.bend)) return;
    state.time += dt;
    const { phase, track } = game;
    const gold = game.gold.size;
    if (game.canDraw && !pointer) steer(dt);
    if ((phase === 'draw' && track.boat < game.nib.s) || phase === 'sail') sound.ripple();
    game.step(dt, steady());
    if (phase === 'sail' && game.phase !== 'sail') release();
    if ((phase !== game.phase && game.ended) || gold !== game.gold.size) {
      const project = game.bend ? chart.letter : chart.project;
      state.burst = {
        time: state.time, p: project(at(track.points, track.boat)),
        color: game.phase === 'wet' ? '#0554a3' : '#f3ad24',
      };
      if (game.phase === 'wet') sound.splash();
      else if (game.phase === 'home') sound.arrive();
      else sound.tone(710, 1240, .42, .14);
    }
    paint();
  }
  root.toggleAttribute('data-still', state.still);
  reset(0);
  new ResizeObserver(() => {
    chart.resize();
    if (game.phase === 'ready') game.map.boat = game.nib.s - lead();
    paint();
  }).observe(canvas);
  requestAnimationFrame(frame);
}
