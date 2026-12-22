import { Crossing, clamp, voyages } from './crossing.js';
import { Meadow, loadArt } from './scene.js';
import { MeadowAudio } from './audio.js';

const directions = new Map([
  ['a', 'left'], ['d', 'right'], ['w', 'up'], ['s', 'down'],
  ['arrowleft', 'left'], ['arrowright', 'right'], ['arrowup', 'up'], ['arrowdown', 'down'],
]);

function hint(game, vertical, touch) {
  if (!game.active && !game.index) return 'Sail to the daisy before the dew slips off.';
  if (game.result) return game.result === 'won' ? 'You reached the daisy!' : 'The dew slipped away!';
  const gate = game.channel;
  const target = gate ? gate.side : Math.sign(game.course.flower - game.across);
  const dir = vertical ? (target > 0 ? 'right' : 'left') : (target > 0 ? 'down' : 'up');
  if (game.time - game.hit < 1.15) return 'Dew spilled! Tilt ' + dir + ' to pass.';
  if (!gate) {
    return Math.abs(game.across - game.course.flower) > .44
      ? 'Tilt ' + dir + ' to line up with the daisy.' : 'Catch a gust to the daisy!';
  }
  if (game.time - game.cleared < .82) return game.index ? 'Clear! Scout your next gap.' : 'Through the gap! Tilt ' + dir + ' now.';
  if (game.passed >= game.seen) return 'Find gold in the drop. Tilt the other way.';
  if (game.across * gate.side < game.opening(gate)) return 'Tilt ' + dir + ' toward the golden gap.';
  if (!game.gusts) return touch ? 'Tap Gust to sail uphill.' : 'Tap Gust or press Space to sail uphill.';
  if (game.onBeat) return 'Gust now for a stronger push!';
  return 'Ride the breeze through the gap.';
}

export async function mountDewdrop(root) {
  const el = id => root.querySelector('#dew-' + id);
  const canvas = el('field');
  const scene = new Meadow(canvas, await loadArt());
  const sound = new MeadowAudio();
  const panel = el('panel');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const keys = new Map();
  const holds = new Map();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const still = el('still');
  const meter = root.querySelector('.dew-stream i');
  const remaining = el('left').firstChild;
  const message = el('hint').firstChild;
  const gust = el('gust');
  const focus = () => canvas.focus({ preventScroll: true });
  const blocked = () => document.hidden || games.open || history.open || panel.open;
  let game, drag, nudge, previous, panelMode;
  let elapsed = 0, finishTime = 0;
  let lastGust, lastHit, lastClear, lastNote;

  function release() {
    drag = null;
    nudge = null;
    keys.clear();
    holds.clear();
    el('minus').classList.remove('dew-held');
    el('plus').classList.remove('dew-held');
    sound.quiet();
    previous = performance.now();
  }

  function paint() {
    scene.draw(game, elapsed, still.checked, still.checked && game.result ? 1 : finishTime);
    const percent = Math.ceil(game.dew * 100) + '%';
    if (remaining.data !== percent) {
      remaining.data = percent;
      meter.style.width = percent;
    }
    root.classList.toggle('dew-low', game.dew < .25);
    const title = hint(game, scene.vertical, touch.matches);
    if (message.data !== title) message.data = title;
    const rest = (1 - game.charge).toFixed(3);
    if (gust.style.getPropertyValue('--rest') !== rest) gust.style.setProperty('--rest', rest);
    gust.classList.toggle('dew-beat', game.onBeat);
    const progress = game.result === 'won' ? 100 : clamp(Math.round(game.distance * 100), 0, 99);
    const label = 'Ladybug’s sailing leaf, ' + progress + '% to the daisy, ' + percent + ' dew left';
    if (canvas.getAttribute('aria-label') !== label) canvas.setAttribute('aria-label', label);
  }

  function start(index) {
    release();
    if (panel.open) panel.close();
    game = new Crossing(index);
    finishTime = 0;
    lastGust = game.lastGust;
    lastHit = game.hit;
    lastClear = game.cleared;
    lastNote = game.rang;
    root.dataset.voyage = index;
    el('number').textContent = '0' + (index + 1);
    el('course').textContent = game.course.name;
    paint();
  }

  function show(mode) {
    release();
    panelMode = mode;
    const end = mode === 'won' || mode === 'lost';
    const last = game.index === voyages.length - 1;
    const card = {
      help: ['How to sail', '', game.active ? 'Resume' : 'Set sail'],
      pause: ['Voyage paused', 'Your boat and the dewdrop are still.', 'Resume'],
      lost: ['Dew overboard!', 'The drop slipped off the tip. Use shorter tilts and catch the gold flash on Gust.', 'Retry'],
      won: [last ? 'All three daisies!' : 'Daisy reached!',
        Math.ceil(100 * game.dew) + '% dew saved · ' + game.gusts + ' gusts' +
        (last ? ' · The meadow is yours.' : '. Next: ' + voyages[game.index + 1].name + '.'),
        last ? 'Sail again' : 'Next voyage'],
    }[mode];
    el('caption').textContent = 'Voyage 0' + (game.index + 1) + ' · ' + game.course.name;
    el('heading').textContent = card[0];
    el('message').textContent = card[1];
    el('message').hidden = !card[1];
    el('guide').hidden = mode !== 'help';
    el('motion').hidden = end;
    el('reset').hidden = end && (!game.index || (last && mode === 'won'));
    el('resume').textContent = card[2];
    panel.showModal();
    panel.scrollTop = 0;
    if (end) sound.play(mode);
  }

  function activate() {
    if (panelMode === 'won') start((game.index + 1) % voyages.length);
    else if (panelMode === 'lost') start(game.index);
    else panel.close();
  }

  function toggleSound() {
    sound.toggle();
    el('sound').setAttribute('aria-pressed', sound.enabled);
    el('sound').title = 'Turn sound ' + (sound.enabled ? 'off' : 'on') + ' (M)';
  }

  function tilt(dt) {
    const held = [...keys.values()];
    let x = Number(held.includes('right')) - Number(held.includes('left'));
    let y = Number(held.includes('down')) - Number(held.includes('up'));
    if (drag?.moving) {
      x += drag.x;
      y += drag.y;
    }
    let cross = scene.vertical ? x : y;
    for (const hold of holds.values()) cross += hold.dir;
    if (nudge) {
      cross += nudge.dir;
      nudge.left -= dt;
      if (nudge.left <= 0) nudge = null;
    }
    el('minus').classList.toggle('dew-held', cross < 0);
    el('plus').classList.toggle('dew-held', cross > 0);
    game.advance(dt, cross, scene.vertical ? -y : x);
  }

  function animate(now) {
    const dt = clamp((now - previous) / 1000, 0, .25);
    previous = now;
    if (!blocked()) {
      elapsed += dt;
      if (game.result) {
        finishTime += dt;
        if (finishTime > (still.checked ? .16 : .75)) show(game.result);
      } else {
        tilt(dt);
        if (game.result) release();
        if (game.lastGust !== lastGust) sound.play('gust');
        if (game.hit !== lastHit) sound.play('hit');
        if (game.cleared !== lastClear) sound.play('clear');
        if (game.rang !== lastNote) sound.play('lens');
        lastGust = game.lastGust;
        lastHit = game.hit;
        lastClear = game.cleared;
        lastNote = game.rang;
        sound.glide(Math.min(1, Math.abs(game.speed) * 2 + game.tilt * .65));
      }
      if (!still.checked || game.active) paint();
    }
    requestAnimationFrame(animate);
  }

  function resize() {
    scene.resize();
    root.classList.toggle('dew-vertical', scene.vertical);
    el('method').textContent = touch.matches ? 'Drag or hold' : 'Drag or WASD';
    el('minus').setAttribute('aria-label', scene.vertical ? 'Tilt left' : 'Tilt up');
    el('plus').setAttribute('aria-label', scene.vertical ? 'Tilt right' : 'Tilt down');
    paint();
  }

  still.checked = motion.matches;
  motion.addEventListener('change', () => { still.checked = motion.matches; paint(); });
  still.addEventListener('change', paint);
  el('sound').addEventListener('click', event => {
    toggleSound();
    if (event.detail) focus();
  });
  el('retry').addEventListener('click', () => { start(game.index); focus(); });
  el('help').addEventListener('click', () => show('help'));
  el('pause').addEventListener('click', () => show('pause'));
  el('resume').addEventListener('click', activate);
  el('reset').addEventListener('click', () => start(0));
  panel.addEventListener('cancel', event => {
    if (game.result) event.preventDefault();
  });
  panel.addEventListener('close', () => {
    previous = performance.now();
    focus();
  });

  // A pointer-opened picker should return Space to the sail. A Tab-opened
  // picker must keep its native button focus, including after Escape.
  for (const [dialog, button] of [
    [games, root.querySelector('.games-button')], [history, document.querySelector('#history-trigger')],
  ]) {
    let pointerOpened = false;
    button.addEventListener('click', event => {
      pointerOpened = event.detail > 0;
      release();
    });
    dialog.addEventListener('close', () => {
      previous = performance.now();
      if (pointerOpened) focus();
    });
  }
  document.addEventListener('visibilitychange', release);
  window.addEventListener('blur', release);
  document.addEventListener('pointerdown', () => canvas.classList.remove('dew-tab'), true);
  touch.addEventListener('change', resize);

  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing || history.open || games.open) return;
    const key = event.key.toLowerCase();
    canvas.classList.toggle('dew-tab', key === 'tab');
    if (key === 'r' && !event.repeat) {
      event.preventDefault();
      start(game.index);
      focus();
      return;
    }
    if (panel.open) {
      if (key === 'p' && !event.repeat && panelMode === 'pause') panel.close();
      return;
    }
    if (game.result || (key === ' ' && event.target.closest?.('button, a, input'))) return;
    if (directions.has(key)) {
      if (!event.repeat) {
        focus();
        keys.set(event.code || key, directions.get(key));
      }
    } else if ([' ', 'p', 'escape', '?', 'm'].includes(key)) {
      if (!event.repeat) {
        if (key === ' ') game.gust();
        else if (key === 'm') toggleSound();
        else show(key === '?' ? 'help' : 'pause');
      }
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', event => keys.delete(event.code || event.key.toLowerCase()));

  canvas.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || game.result) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, moving: false };
    focus();
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 6) drag.moving = true;
    const reach = clamp(scene.breadth * .2, 36, 86);
    drag.x = clamp(dx / reach, -1, 1);
    drag.y = clamp(dy / reach, -1, 1);
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moving) game.gust();
    drag = null;
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = null;
  });

  for (const [button, dir] of [[el('minus'), -1], [el('plus'), 1]]) {
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || game.result) return;
      button.setPointerCapture(event.pointerId);
      holds.set(event.pointerId, { dir, start: performance.now() });
      nudge = null;
    });
    button.addEventListener('pointerup', event => {
      const hold = holds.get(event.pointerId);
      if (!hold) return;
      const left = .24 - (performance.now() - hold.start) / 1000;
      if (left > 0) nudge = { dir, left };
      holds.delete(event.pointerId);
      focus();
    });
    button.addEventListener('lostpointercapture', event => holds.delete(event.pointerId));
    button.addEventListener('click', event => {
      if (!event.detail) nudge = { dir, left: .24 };
    });
  }
  gust.addEventListener('click', () => { game.gust(); focus(); });

  start(0);
  resize();
  new ResizeObserver(resize).observe(canvas);
  canvas.setAttribute('aria-busy', 'false');
  requestAnimationFrame(animate);
}
