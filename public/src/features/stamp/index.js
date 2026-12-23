import { Delivery, postcards, cornerName } from './delivery.js';
import { center, cellAt, onWater } from './postcard.js';
import { loadArt, Scene } from './scene.js';
import { directions, shortcut } from './keys.js';
import { Rain } from './audio.js';

const cardName = i => ['I. ', 'II. ', 'III. '][i] + postcards[i].name;
const duration = { rotate: .18, stick: .22, cross: 1.26, peel: .78, win: .36 };

function guidance(game) {
  const { phase, ids, parked, selected, step } = game.state;
  if (game.blocked) return game.blocked + ' Undo the peel.';
  if (phase === 'won') return 'Delivered! Four crossings, no stamp left.';
  if (phase === 'peel') {
    const { cells } = game.piece;
    const name = cornerName(cells.find(c => c.id === selected));
    return 'Lose the ' + name + ' corner. Tap another to change.';
  }
  if (phase === 'cross') return ids.length > 1 ? 'The bridge is dry. Send the snail across!' :
    'One last glide to the postmark!';
  if (game.path) return 'Both pins connected. Stick the stamp down.';
  if (parked) {
    if (!step && game.card === postcards[0]) return 'Drag the stamp or tap the dotted squares.';
    if (game.gap.rows.some(row => row.includes('*'))) return 'Match the gold star and join the pins.';
    if (step === 1) return 'Fit the L around the ×. Join both pins.';
    if (step === 2) return 'Bridge the two pins with your strip.';
    return 'Place the last scrap between the pins.';
  }
  if (game.gap.rows.some(row => row.includes('*')) &&
      !game.cells.some(c => c.id === 0 && game.gap.rows[c.y]?.[c.x] === '*')) {
    return 'Line up the star on the stamp with the star in the water.';
  }
  if (game.cells.some(c => game.gap.rows[c.y]?.[c.x] === '#')) return 'Rotate to leave the × uncovered.';
  if (game.piece.width !== game.gap.rows[0].length) return 'Rotate the strip to fit the gap.';
  return 'Slide the paper to touch both brass pins.';
}

export async function mountStamp(root) {
  const find = selector => root.querySelector(selector);
  const button = name => find('[data-stamp="' + name + '"]');
  const canvas = find('#stamp-board');
  const sound = new Rain();
  const still = find('#stamp-still');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  still.checked = preference.matches;
  const [art] = await Promise.all([loadArt(), document.fonts.load('700 21px "Stamp Slab"').catch(() => {})]);
  const scene = new Scene(find('#stamp-paper'), canvas, art);
  const delivered = new Set();
  let card = 0, game = new Delivery();
  let hint, motion, drag, frame, last;
  let time = 0;
  let nativeConfirm = false;

  const cards = postcards.map((item, i) => {
    const choice = document.createElement('button');
    choice.dataset.card = i;
    choice.append(document.createElement('span'), document.createElement('small'));
    choice.lastChild.textContent = item.rule;
    choice.addEventListener('click', () => {
      find('#stamp-cards').close();
      if (i !== card || game.state.phase === 'won') start(i);
    });
    find('.stamp-destinations').append(choice);
    return choice;
  });

  function update() {
    const { ids, phase, step, parked } = game.state;
    const busy = motion && !['rotate', 'win'].includes(motion.kind);
    root.toggleAttribute('data-busy', !!busy);
    root.toggleAttribute('data-hint', !!hint || !!game.blocked);
    const state = busy ? motion.from : game.state;
    root.dataset.phase = state.phase;
    const n = state.ids.length;
    find('.stamp-tally strong').textContent = !n ? 'Delivered' : 'Crossing ' + (state.step + 1) + ' / 4';
    find('.stamp-tally span').textContent = n + (n === 1 ? ' corner left' : ' corners left');
    find('#stamp-text').textContent = busy ? {
      stick: 'Pressing the paper flat…', cross: 'Gliding across…', peel: 'One corner stays behind…',
    }[motion.kind] : hint?.text || guidance(game);
    canvas.setAttribute('aria-label', game.card.name + ', crossing ' + (step + 1) +
      ', ' + ids.length + ' corners, ' + phase);
    button('undo').disabled = !game.canUndo;
    button('hint').disabled = !!busy || phase === 'won';
    button('rotate').disabled = !!busy || !!game.blocked || phase === 'cross' || phase === 'won';
    button('rotate').querySelector('span').textContent = state.phase === 'peel' ? 'Corner' : 'Rotate';
    button('rotate').title = state.phase === 'peel' ? 'Choose another corner (Q or E)' : 'Rotate (Q or E)';
    button('go').disabled = !!busy || (!game.blocked && phase === 'place' && !parked && !game.path);
    const progress = { stick: 'Sticking…', cross: 'Crossing…', peel: 'Peeling…' };
    button('go').querySelector('span').textContent = busy ? progress[motion.kind] : game.blocked ? 'Undo peel' : {
      place: parked ? 'Place' : 'Stick', cross: 'Cross', peel: 'Peel',
      won: card === postcards.length - 1 ? 'Cards' : 'Next',
    }[phase];
    draw();
  }

  function draw() {
    scene.draw(game, time, still.checked, motion, drag, hint);
  }

  function resize() {
    drag = null;
    scene.resize(game.card, motion?.from?.step ?? game.state.step);
    draw();
  }

  function start(index) {
    card = index;
    game = new Delivery(postcards[card]);
    hint = motion = drag = null;
    button('cards').querySelector('span').textContent = cardName(card);
    resize();
    update();
  }

  function animate(kind, from, path, dir) {
    sound.play(kind);
    if (still.checked) return;
    motion = { kind, from, path, dir, start: time, duration: duration[kind] };
  }

  function finish() {
    const kind = motion.kind;
    motion = null;
    if (kind === 'peel' && scene.board.close) resize();
    if (kind === 'cross' && game.state.phase === 'won') animate('win');
    update();
  }

  function tick(now) {
    if (last != null) time += Math.min((now - last) / 1000, .1);
    last = now;
    if (motion && time - motion.start >= motion.duration) finish();
    else draw();
    frame = requestAnimationFrame(tick);
  }

  const dialogs = [document.querySelector('#history-dialog'), document.querySelector('#games-menu'),
    ...root.querySelectorAll('dialog')];
  const paused = () => document.hidden || dialogs.some(d => d.open);
  function sync() {
    cancelAnimationFrame(frame);
    last = null;
    const stopped = paused();
    sound.sync(stopped);
    if (stopped) drag = null;
    else if (still.checked) {
      if (motion) finish();
      draw();
    } else frame = requestAnimationFrame(tick);
  }
  const observer = new MutationObserver(sync);
  for (const dialog of dialogs) observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', sync);
  preference.addEventListener('change', () => {
    still.checked = preference.matches;
    sync();
  });
  still.addEventListener('change', sync);
  for (const dialog of root.querySelectorAll('dialog')) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right ||
          event.clientY < r.top || event.clientY > r.bottom) dialog.close();
    });
    dialog.querySelector('[data-stamp="close"]').addEventListener('click', () => dialog.close());
  }

  function open(name) {
    if (name === 'cards') {
      cards.forEach((choice, i) => {
        choice.firstChild.textContent = cardName(i) + (delivered.has(i) ? ' ✓' : '');
        if (card === i) choice.setAttribute('aria-current', 'true');
        else choice.removeAttribute('aria-current');
      });
    }
    find('#stamp-' + name).showModal();
  }

  function undo() {
    if (!game.canUndo) return;
    hint = motion = drag = null;
    game.undo();
    resize();
    update();
  }

  function advance() {
    const s = game.state;
    if (game.blocked) return undo();
    if (s.phase === 'won') {
      if (card === postcards.length - 1) open('cards');
      else start(card + 1);
      return;
    }
    if (s.parked) {
      game.position(0, 0);
      sound.play('rotate');
      return;
    }
    const path = game.path;
    if (!game.advance()) {
      hint = game.hint();
      return;
    }
    animate(s.phase === 'place' ? 'stick' : s.phase, s, path);
    if (game.state.phase === 'won') {
      delivered.add(card);
      if (still.checked) sound.play('win');
    }
    if (still.checked && s.phase === 'peel' && scene.board.close) resize();
  }

  function act(action) {
    if (paused()) return;
    if (action === 'audio') {
      const b = button(action);
      try {
        const enabled = sound.toggle();
        b.setAttribute('aria-pressed', String(enabled));
        b.title = enabled ? 'Mute' : 'Unmute';
      } catch {
        b.title = 'Audio unavailable';
        b.disabled = true;
      }
      b.setAttribute('aria-label', b.title);
      return;
    }
    if (['help', 'cards', 'pause'].includes(action)) return open(action);
    if (action === 'retry') return start(card);
    if (action === 'undo') return undo();
    if (motion && !['rotate', 'win'].includes(motion.kind)) return;
    motion = drag = null;
    const s = game.state;
    if (action === 'hint') {
      hint = game.hint();
      if (hint.id != null) game.select(hint.id);
    } else {
      hint = null;
      if (action === 'go') advance();
      else if (!game.blocked && Object.hasOwn(directions, action)) game.move(...directions[action]);
      else if (!game.blocked && (action === 'rotate' || action === 'back')) {
        const dir = action === 'rotate' ? 1 : -1;
        if (s.phase === 'peel') game.choose(dir);
        if (s.phase === 'place') {
          game.rotate(dir);
          animate('rotate', null, null, dir);
        }
      }
    }
    update();
  }

  // A second finger can suppress the synthetic click during a drag. Dialogs scroll natively.
  const history = document.querySelector('#history-trigger');
  for (const b of [...root.querySelectorAll('.stamp-head button, .stamp-actions button'), history]) {
    const shared = !b.dataset.stamp;
    let touchTime = -Infinity;
    b.addEventListener('touchend', event => {
      if (!event.cancelable || b.disabled) return;
      const touch = event.changedTouches[0];
      if (!b.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
      event.preventDefault();
      touchTime = event.timeStamp;
      if (shared) {
        b.focus({ preventScroll: true });
        b.click();
        nativeConfirm = false;
      } else act(b.dataset.stamp);
    }, { passive: false });
    b.addEventListener('click', event => {
      if (event.detail && event.timeStamp - touchTime < 600) {
        event.stopImmediatePropagation();
        return;
      }
      if (shared) nativeConfirm = event.detail === 0;
      else act(b.dataset.stamp);
    }, true);
  }

  // Keep the opener's input mode when History restores focus, however it was closed.
  document.addEventListener('pointerdown', () => {
    if (!paused()) nativeConfirm = false;
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' && !paused()) nativeConfirm = true;
    const action = shortcut(event);
    if (!action || event.defaultPrevented) return;
    if (paused()) {
      if (action === 'pause' && find('#stamp-pause').open) find('#stamp-pause').close();
      else if (action === 'help' && find('#stamp-help').open) find('#stamp-help').close();
      return;
    }
    const control = event.target.closest?.('button, a');
    if (action === 'go' && control && (nativeConfirm || (event.key === 'Enter' && !control.dataset.stamp))) return;
    event.preventDefault();
    if (action !== 'help' && action !== 'pause') {
      nativeConfirm = false;
      canvas.focus({ preventScroll: true });
    }
    act(action);
  });

  function drop(point) {
    const g = scene.board.gaps[game.state.step];
    const { width, height } = game.piece;
    game.position(point[0] - g.x - width / 2, point[1] - g.y - height / 2);
    hint = null;
    sound.play('rotate');
  }

  canvas.addEventListener('pointerdown', event => {
    if (paused() || drag || game.blocked || event.button !== 0 || !event.isPrimary) return;
    if (motion && motion.kind !== 'rotate') return;
    motion = null;
    const point = scene.point(event);
    const s = game.state;
    const g = scene.board.gaps[s.step];
    if (s.phase === 'peel') {
      const cell = cellAt(point, g, s);
      if (cell) {
        hint = null;
        game.select(cell.id);
        update();
      }
      return;
    }
    if (s.phase !== 'place') return;
    const [x, y] = s.parked ? scene.board.rests[s.step] : center(g, s, game.piece);
    const onStamp = Math.abs(x - point[0]) <= game.piece.width / 2 + .25 &&
      Math.abs(y - point[1]) <= game.piece.height / 2 + .25;
    if (!onStamp && !onWater(point, g)) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, start: point, point: onStamp ? [x, y] : point, moved: false };
    draw();
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const point = scene.point(event);
    if (Math.hypot(point[0] - drag.start[0], point[1] - drag.start[1]) > .16) drag.moved = true;
    if (drag.moved) {
      drag.point = point;
      draw();
    }
  });
  canvas.addEventListener('pointerup', event => {
    if (event.pointerId !== drag?.id) return;
    const point = scene.point(event);
    const g = scene.board.gaps[game.state.step];
    if (onWater(point, g)) drop(point);
    else if (!drag.moved && game.state.parked) drop([g.cx, g.cy]);
    drag = null;
    update();
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    draw();
  });

  start(0);
  new ResizeObserver(resize).observe(canvas);
  sync();
}
