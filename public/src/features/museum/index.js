import { galleries, pigments, Tour, wallY } from './tour.js';
import { GalleryView, loadArt } from './gallery.js';
import { soundscape } from './sound.js';

const directions = {
  arrowleft: [-1, 0], a: [-1, 0], q: [-1, 0],
  arrowright: [1, 0], d: [1, 0],
  arrowup: [0, -1], w: [0, -1], z: [0, -1],
  arrowdown: [0, 1], s: [0, 1],
};
const format = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');

function goal(game) {
  const { room, prints, colors, worn } = game;
  if (game.complete) return { x: room.exit, y: 570, name: 'Exit' };
  if (worn && !prints.includes(worn)) {
    const wall = room.walls.find(w => w.color === worn);
    return { x: wall.x, y: wallY, name: (worn === 'red' ? 'Red' : pigments[worn].name) + ' wall' };
  }
  const frame = room.paintings.find(f => colors.length ? f.color === worn : !prints.includes(f.color));
  return { ...frame, name: 'The ' + pigments[frame.color].animal };
}

function advice(game, target) {
  const { phase, worn, colors, frame } = game;
  if (phase === 'cleared') return 'Every pigment is home. You’re green again.';
  if (phase === 'caught') return 'Undo your last move or retry this gallery.';
  if (phase === 'sunrise') return game.index ? 'Try carrying several colors to save a trip.' : 'Undo your last move or retry the hall.';
  if (game.exposure > .12) return 'In the light! Dodge or blend into matching silk.';
  if (game.complete) return 'All colors home. Slip out through the lit exit.';
  if (game.atExit && !game.destination) {
    if (worn && game.prints.includes(worn)) return 'Still wearing ' + pigments[worn].name.toLowerCase() + '. Return it to the ' + pigments[worn].animal + '.';
    return 'Exit locked. Blend on every wall before leaving.';
  }
  if (game.hidden && game.inLight) return 'Invisible in the beam. Wait for it to pass.';
  if (worn && !game.prints.includes(worn)) return 'Climb the ' + target.name.toLowerCase() + ' to blend. Stay a moment.';
  if (game.hidden && frame && !colors.includes(frame.color)) return 'Blended! Borrow here or return to the ' + pigments[worn].animal + '.';
  if (game.hidden) return 'Blended! Go back to the ' + pigments[worn].animal + ' to return its color.';
  if (frame && colors.includes(frame.color)) return 'Give the ' + pigments[frame.color].animal + ' its color back.';
  if (colors.length) return 'Return to the ' + pigments[worn].animal + ' or borrow another color.';
  if (!game.index) return 'Borrow the ibis’s red. Hide on the red wall.';
  if (frame && !game.prints.includes(frame.color)) return 'Borrow ' + pigments[frame.color].name.toLowerCase() + '. Find the matching wall.';
  return target.name + ' is next. Tap the painting to approach.';
}

export async function mountMuseum(root) {
  const $ = selector => root.querySelector(selector);
  const canvas = $('#mb-scene');
  const view = new GalleryView(canvas, await loadArt());
  const audio = soundscape();
  const dialog = $('#mb-dialog');
  const games = document.querySelector('#games-menu');
  const history = document.querySelector('#history-dialog');
  const trigger = document.querySelector('#history-trigger');
  const action = $('#mb-action');
  const guide = $('#mb-guide');
  const sound = $('#mb-sound');
  const reduce = $('#mb-reduce');
  const result = $('#mb-result');
  const clockText = $('.mb-clock time').firstChild;
  const held = new Map();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let game, pointer, last, raf, signature, fromPointer, animation = 0;

  const blocked = () => dialog.open || history.open || games.open || document.hidden;
  sound.disabled = !window.AudioContext;
  reduce.checked = motion.matches;

  function updateHud() {
    const { phase, index, frame, colors, prints, worn, finished, room } = game;
    const seconds = Math.ceil(game.seconds);
    const time = format(seconds);
    if (clockText.data !== time) {
      clockText.data = time;
      $('.mb-arc').style.strokeDashoffset = 1 - seconds / room.duration;
      root.toggleAttribute('data-urgent', seconds <= 10);
    }
    const target = goal(game);
    const hint = advice(game, target);
    const side = target.x < view.left + 14 ? 'left' : target.x > view.left + view.view - 14 ? 'right' : '';
    const state = [index, phase, hint, colors, prints, frame?.x, game.hidden, game.inLight, side, game.history.length].join('/');
    if (signature === state) return;
    signature = state;
    const won = phase === 'cleared';
    const final = index === galleries.length - 1;
    root.dataset.phase = phase;
    root.dataset.skin = worn || 'natural';
    root.toggleAttribute('data-blended', game.hidden);
    root.toggleAttribute('data-lit', game.inLight);
    $('#mb-number').textContent = 'Gallery ' + ['I', 'II', 'III'][index] + ' of III';
    $('#mb-name').textContent = room.name;
    if ($('#mb-hint').textContent !== hint) $('#mb-hint').textContent = hint;
    $('#mb-undo').disabled = !game.history.length;
    $('#mb-skin').textContent = worn ? 'Wearing ' + pigments[worn].name : 'Natural skin';
    for (const swatch of $('#mb-colors').children) {
      const { color } = swatch.dataset;
      const has = colors.includes(color);
      swatch.disabled = !has || finished;
      swatch.toggleAttribute('data-home', !has);
      swatch.toggleAttribute('data-print', prints.includes(color));
      swatch.setAttribute('aria-pressed', String(worn === color));
      swatch.title = pigments[color].name + (has ? ' · Wear' : ' · In painting') + (prints.includes(color) ? ' · Blended' : '');
      swatch.setAttribute('aria-label', swatch.title);
    }
    const returning = frame ? colors.includes(frame.color) : worn;
    action.disabled = !finished && !frame;
    action.querySelector('span').textContent = won ? (final ? 'Play again' : 'Next wing') : finished ? 'Retry'
      : returning ? 'Return' : 'Borrow';
    action.querySelector('svg').style.display = finished ? 'none' : '';
    guide.hidden = finished || !side;
    if (!guide.hidden) {
      guide.dataset.side = side;
      guide.textContent = side === 'left' ? '← ' + target.name : target.name + ' →';
    }
    result.hidden = !finished;
    if (finished) {
      result.querySelector('small').textContent = room.name;
      result.querySelector('h2').textContent = won ? (final ? 'All colors home' : 'Gallery restored')
        : phase === 'caught' ? 'Spotted!' : 'Sunrise';
      result.querySelector('p').textContent = won ? (final ? 'Three galleries. No trace but tiny footprints.' : time + ' to spare. Not a drop missing.')
        : phase === 'caught' ? 'The night watch saw you in the beam.' : 'Daylight reached the gallery before you escaped.';
    }
  }

  function draw() {
    view.draw(game, animation, reduce.checked);
    updateHud();
  }

  function advance() {
    const now = performance.now();
    const dt = last === undefined ? 0 : Math.max(0, (now - last) / 1000);
    last = now;
    if (blocked() || game.finished) return;
    animation += dt;
    const boots = game.guards.map(g => Math.floor(g.stride / 110));
    const footsteps = Math.floor(game.player.stride / 42);
    let dx = 0, dy = 0;
    for (const [x, y] of held.values()) { dx += x; dy += y; }
    game.tick(dt, dx, dy);
    if (game.finished) {
      stopInput();
      audio.quiet();
      audio.play(game.phase);
    } else {
      if (Math.floor(game.player.stride / 42) > footsteps) audio.play('tiptoe');
      if (game.guards.some((g, i) => Math.floor(g.stride / 110) > boots[i])) audio.play('boot');
    }
    for (const event of game.events) {
      audio.play(event.type);
      if (event.frame) view.effect = { ...event, start: animation };
    }
    game.events.length = 0;
  }

  function paint() {
    cancelAnimationFrame(raf);
    if (blocked()) return;
    advance();
    draw();
    if (!game.finished && (game.phase !== 'ready' || !reduce.checked)) raf = requestAnimationFrame(paint);
  }

  function stopInput() {
    held.clear();
    pointer = null;
    last = undefined;
  }

  function pause() {
    stopInput();
    audio.quiet();
    cancelAnimationFrame(raf);
  }

  function start(index) {
    game = new Tour(index);
    pause();
    view.effect = null;
    signature = null;
    clockText.data = '';
    $('#mb-colors').replaceChildren(...game.room.paintings.map(({ color }) => {
      const button = document.createElement('button');
      button.dataset.color = color;
      button.style.setProperty('--pigment', pigments[color].hex);
      button.textContent = pigments[color].symbol;
      button.addEventListener('click', () => select(color));
      return button;
    }));
    canvas.setAttribute('aria-label', game.room.name + '. Paintings from left: ' +
      game.room.paintings.map(f => pigments[f.color].animal).join(', ') + '. Walls from left: ' +
      game.room.walls.map(w => pigments[w.color].name).join(', ') + '. Tap or use arrows to move.');
    paint();
  }

  function undo() {
    if (!game.history.length) return;
    pause();
    game.undo();
    view.effect = null;
    paint();
  }

  function use() {
    if (blocked()) return;
    if (game.finished) {
      start(game.phase === 'cleared' ? (game.index + 1) % galleries.length : game.index);
      return;
    }
    advance();
    if (!game.finished) game.act();
    paint();
  }

  function select(color) {
    advance();
    game.wear(color);
    paint();
  }

  function open(help) {
    pause();
    $('#mb-title').textContent = help ? 'How to play' : 'Tour paused';
    $('.mb-notes').hidden = !help;
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function toggleSound() {
    if (sound.disabled) return;
    const on = audio.toggle();
    sound.setAttribute('aria-pressed', String(on));
    if (on) audio.play('wear');
  }

  function go(x, y) {
    advance();
    if (game.finished) return;
    held.clear();
    game.save();
    game.steer(x, y);
    paint();
  }

  action.addEventListener('click', use);
  guide.addEventListener('click', () => {
    const { x, y } = goal(game);
    go(x, y);
  });
  $('#mb-undo').addEventListener('click', undo);
  $('#mb-retry').addEventListener('click', () => start(game.index));
  sound.addEventListener('click', toggleSound);
  $('#mb-help').addEventListener('click', () => open(true));
  $('#mb-pause').addEventListener('click', () => open(false));
  $('#mb-close').addEventListener('click', () => dialog.close());
  $('#mb-resume').addEventListener('click', () => dialog.close());
  $('#mb-restart').addEventListener('click', () => { dialog.close(); start(game.index); });
  $('#mb-reset').addEventListener('click', () => { dialog.close(); start(0); });
  motion.addEventListener('change', () => { reduce.checked = motion.matches; paint(); });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
  });

  canvas.addEventListener('pointerdown', e => {
    if (blocked() || !e.isPrimary || e.button || game.finished) return;
    canvas.setPointerCapture(e.pointerId);
    pointer = e.pointerId;
    go(...view.position(e.clientX, e.clientY));
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== pointer || game.finished) return;
    advance();
    game.steer(...view.position(e.clientX, e.clientY));
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });
  canvas.addEventListener('pointercancel', e => {
    if (e.pointerId !== pointer) return;
    game.destination = null;
    stopInput();
  });
  // A second, quick tap after dragging can lose its synthetic click in mobile Chromium.
  root.addEventListener('touchend', e => {
    const button = e.target.closest('#mb-action,#mb-guide,#mb-colors button');
    if (!button || !e.cancelable || e.touches.length || e.changedTouches.length !== 1) return;
    const { clientX, clientY } = e.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
    e.preventDefault();
    button.click();
  }, { passive: false });

  // Preserve native Space activation after tabbing, but not after a pointer-opened modal.
  function rememberOpener(e) {
    const button = e.target.closest('button');
    if (!button || button.closest('dialog')) return;
    fromPointer = e.detail > 0 ? button : null;
    if (fromPointer && !blocked()) button.blur();
  }
  root.addEventListener('click', rememberOpener, true);
  trigger.addEventListener('click', rememberOpener, true);
  trigger.addEventListener('click', pause);
  $('.games-button').addEventListener('click', pause);
  for (const modal of [dialog, games, history]) {
    modal.addEventListener('close', () => {
      if (fromPointer && document.activeElement === fromPointer) fromPointer.blur();
      fromPointer = null;
      last = undefined;
      paint();
    });
  }
  window.addEventListener('keydown', e => {
    if (e.key === 'Tab') fromPointer = null;
    const key = e.key.toLowerCase();
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    if (dialog.open && key === 'p' && !e.repeat) { dialog.close(); return; }
    if (blocked()) return;
    if (key === ' ' && e.target.closest('button, a, input, summary') && e.target !== fromPointer) return;
    const direction = Object.hasOwn(directions, key) && directions[key];
    const id = e.code || key;
    const commands = {
      ' ': use, e: use, p: () => open(false), escape: () => open(false), '?': () => open(true),
      h: () => open(true), u: undo, r: () => start(game.index), m: toggleSound, x: () => select(game.colors[0]),
    };
    if (!direction && !Object.hasOwn(commands, key)) return;
    e.preventDefault();
    if (e.repeat || held.has(id)) return;
    if (!direction) { commands[key](); return; }
    advance();
    if (game.finished) return;
    if (!held.size) game.save();
    game.destination = pointer = null;
    held.set(id, direction);
    paint();
  });
  window.addEventListener('keyup', e => {
    const id = e.code || e.key.toLowerCase();
    if (!held.has(id)) return;
    advance();
    held.delete(id);
    paint();
  });
  window.addEventListener('blur', () => {
    if (!blocked() && game.phase === 'playing') open(false);
    else stopInput();
  });
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : paint());
  new ResizeObserver(() => { view.resize(); paint(); }).observe(canvas);
  $('#mb-loading').hidden = true;
  start(0);
}
