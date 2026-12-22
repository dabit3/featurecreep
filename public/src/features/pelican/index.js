import { Pouch, clamp, days, items } from './pouch.js';
import { Boardwalk, loadArt } from './scene.js';
import { PierSounds } from './sound.js';

const actions = new Map([
  ['a', 'left'], ['arrowleft', 'left'], ['d', 'right'], ['arrowright', 'right'],
  ['w', 'up'], ['arrowup', 'up'], ['s', 'down'], ['arrowdown', 'down'],
  [' ', 'feel'], ['q', 'previous'], ['e', 'next'], ['p', 'pause'], ['escape', 'pause'],
  ['r', 'retry'], ['?', 'help'], ['m', 'sound'],
]);

function advice(game, keyboard) {
  const { held, warning, returned, time, ended, day } = game;
  if (ended === 'won') return ['All three returned!', day === days.length - 1 ? 'Nine happy beachgoers. The pier is closing.' : 'Another day at the beach awaits.'];
  if (ended === 'laugh') return ['Ha ha ha! Overboard!', 'Next time, let go as soon as he quivers.'];
  if (warning) return held
    ? ['Bill quiver! Let go!', 'Wait for the tickle meter to cool.']
    : ['Give him a breather…', 'Your item will stay where you left it.'];
  if (held) {
    const item = items[held.id];
    if (held.press < .16) return ['Easy does it…', 'Hold still for a clue.'];
    if (held.detail < 1) return [item.clue + ' ' + item.feel, 'Keep holding to see the shape.'];
    if (!game.match) return [item.name + ' · No photo', 'Let go and try another lump.'];
    if (game.hot) return ['Ticklish spot!', 'Keep moving. Let go if he quivers!'];
    return [item.note + ' · A match!', keyboard ? 'Keep Space down and steer right. Release if he quivers!' : 'Slide to the arrow. Let go if he quivers!'];
  }
  if (returned && time - returned.time < 1.8) return [items[returned.id].note + ' returned!', 'Look for the next photo match.'];
  if (game.near?.known && game.photos.includes(game.near.id)) {
    return [items[game.near.id].note + ' · A match!', 'Hold again and slide right to the arrow.'];
  }
  if (keyboard) return ['Hold Space to feel a lump', 'Q / E to hop. Steer right with arrows or WASD.'];
  return ['Hold a lump to feel it', day ? 'Match the photos. The red freckles tickle!' : 'Slide photo matches to the arrow. Let go if he quivers!'];
}

export async function mountPelican(root) {
  const el = id => root.querySelector('#pl-' + id);
  const art = await loadArt();
  const view = new Boardwalk(root, art);
  const sounds = new PierSounds();
  const canvas = view.canvas, slip = el('slip');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const still = el('still');
  still.checked = motion.matches;
  motion.addEventListener('change', () => { still.checked = motion.matches; });

  const keys = new Map();
  let game, pointer = null, keyboard = false, previous = performance.now();
  const focus = () => canvas.focus({ preventScroll: true });
  const blocked = () => document.hidden || history.open || games.open || slip.open;
  const cards = new Map();
  const hint = el('hint'), tube = root.querySelector('.pl-tube');
  const needle = el('needle'), label = el('gauge-label'), count = el('count');
  const set = (target, value) => {
    if (target.textContent !== value) target.textContent = value;
  };

  function paint() {
    view.draw(game, still.checked);
    const heat = Math.round(game.heat * 100);
    if (tube.getAttribute('aria-valuenow') !== String(heat)) {
      tube.setAttribute('aria-valuenow', heat);
      needle.style.transform = 'translateX(' + heat + '%)';
    }
    root.classList.toggle('pl-alert', game.warning);
    set(label, game.ended === 'laugh' ? 'Too much!' : game.warning ? (game.held ? 'Let go!' : 'Cooling') : 'Tickle meter');
    const [headline, detail] = advice(game, keyboard);
    set(hint.firstElementChild, headline);
    set(hint.lastElementChild, detail);
    set(count, game.found.length + '/3 found');
    for (const [id, card] of cards) {
      card.classList.toggle('pl-match', !!game.match && game.held.id === id);
      card.classList.toggle('pl-found', game.found.includes(id));
    }
  }

  function stop() {
    keys.clear();
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null;
    game.release();
    sounds.silence();
  }

  function start(day, shuffle = false) {
    if (game) stop();
    game = new Pouch(day, cue => sounds.play(cue), shuffle);
    view.showGlove = true;
    el('day').textContent = day + 1;
    cards.clear();
    for (const id of game.photos) {
      const card = document.createElement('figure');
      const mat = document.createElement('div');
      mat.className = 'pl-photo';
      const image = art[id].cloneNode();
      image.alt = items[id].name;
      mat.append(image);
      const note = document.createElement('figcaption');
      note.textContent = items[id].note;
      card.append(mat, note);
      cards.set(id, card);
    }
    el('photos').replaceChildren(...cards.values());
    previous = performance.now();
    paint();
  }

  const retry = () => {
    start(game.day, true);
    focus();
  };
  const sound = el('sound');
  function toggleSound() {
    sounds.toggle();
    sound.setAttribute('aria-pressed', String(sounds.enabled));
    sound.title = sounds.enabled ? 'Mute sound (M)' : 'Turn sound on (M)';
    focus();
  }

  function show(kind) {
    stop();
    const last = game.day === days.length - 1;
    const [heading, message, button] = {
      help: ['How to play', '', 'Back to the pier'],
      pause: ['On a break', 'Your finds are safe. The pelican is catching his breath.', 'Resume'],
      laugh: ['Overboard!', 'He laughed everything back into the sea. Let go when his bill quivers, then finish the nudge after he settles.', 'Retry day ' + (game.day + 1)],
      won: last
        ? ['All accounted for!', 'You returned all nine items in three days. One very grateful pelican can finally take a nap.', 'Play again']
        : ['All three found!', 'The next shift brings more decoys. Watch out for the red freckles: they tickle twice as much.', 'Start day ' + (game.day + 2)],
    }[kind];
    set(el('heading'), heading);
    set(el('kicker'), 'Lost & Found · Day ' + (game.day + 1) + ' of ' + days.length);
    set(el('message'), message);
    el('message').hidden = !message;
    el('guide').hidden = kind !== 'help';
    el('motion').hidden = !!game.ended;
    el('reset').hidden = last && kind === 'won';
    set(el('continue'), button);
    slip.showModal();
    slip.scrollTop = 0;
  }

  function resume(reset) {
    slip.close();
    if (reset) start(0);
    else if (game.ended === 'laugh') start(game.day, true);
    else if (game.ended === 'won') start((game.day + 1) % days.length);
    previous = performance.now();
    focus();
  }

  el('help').onclick = () => show(game.ended || 'help');
  el('pause').onclick = () => show(game.ended || 'pause');
  el('continue').onclick = () => resume(false);
  el('reset').onclick = () => resume(true);
  sound.onclick = toggleSound;
  el('retry').onclick = retry;
  slip.addEventListener('cancel', e => {
    e.preventDefault();
    if (!game.ended) resume(false);
  });

  // History restores its own trigger on close. Leave it there for Tab users only.
  for (const [dialog, button] of [[history, document.querySelector('#history-trigger')], [games, root.querySelector('.games-button')]]) {
    let fromPointer = false;
    button.addEventListener('click', e => {
      fromPointer = e.detail > 0;
      stop();
    });
    dialog.addEventListener('close', () => {
      previous = performance.now();
      if (fromPointer && !blocked()) focus();
    });
  }
  window.addEventListener('blur', stop);
  canvas.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', () => {
    stop();
    previous = performance.now();
  });

  function tick() {
    const now = performance.now();
    const dt = (now - previous) / 1000;
    previous = now;
    if (blocked()) return;
    // Suspend held directions on a settling match; re-grabbing resumes them.
    if (keys.size && !game.ended && !game.resting) {
      const directions = new Set(keys.values());
      const dx = directions.has('right') - directions.has('left');
      const dy = directions.has('down') - directions.has('up');
      const step = dt * (game.held ? 445 : 328);
      if (dx || dy) game.move(clamp(game.aim.x + dx * step, 542, 1130), clamp(game.aim.y + dy * step, 183, 565));
    }
    game.advance(dt);
  }

  const aim = e => {
    const { x, y } = view.unproject(e);
    const over = x > 484 && x < 1200 && y > 117 && y < 615;
    view.showGlove = over || game.down;
    canvas.classList.toggle('pl-over', view.showGlove);
    if (view.showGlove || pointer !== null) game.move(x, y);
  };
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || game.ended || blocked() || pointer !== null) return;
    e.preventDefault();
    canvas.classList.add('pl-pointer');
    focus();
    tick();
    keys.clear();
    game.release();
    keyboard = false;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    game.hitRadius = e.pointerType === 'mouse' ? 62 : Math.max(62, 23 / view.frame.scale);
    aim(e);
    game.press();
  });
  canvas.addEventListener('pointermove', e => {
    if (!e.isPrimary || blocked() || game.ended || keys.size || (pointer !== null && pointer !== e.pointerId)) return;
    keyboard = false;
    aim(e);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, e => {
      if (pointer !== e.pointerId) return;
      tick();
      pointer = null;
      game.release();
    });
  }

  window.addEventListener('keydown', e => {
    canvas.classList.remove('pl-pointer');
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const key = e.key.toLowerCase(), action = actions.get(key);
    if (!action) return;
    if (slip.open && key === 'r' && game.ended === 'laugh' && !e.repeat) return resume(false);
    if (slip.open && key === 'p' && !game.ended && !e.repeat) return resume(false);
    if (blocked() || (e.target !== canvas && e.target !== document.body)) return;
    e.preventDefault();
    if (e.repeat) return;
    tick();
    if (action === 'retry') return retry();
    if (action === 'sound') return toggleSound();
    if (game.ended) return;
    if (action === 'pause' || action === 'help') return show(action);
    if (pointer !== null) return;
    keyboard = true;
    if (!view.showGlove && !game.near && action === 'feel') game.hop(1);
    view.showGlove = true;
    focus();
    if (action === 'next' || action === 'previous') return game.hop(action === 'next' ? 1 : -1);
    keys.set(e.code || key, action);
    if (action === 'feel') game.press();
    else game.resting = null;
  });
  window.addEventListener('keyup', e => {
    // Match physical releases even if Shift or a layout modifier changed the key.
    const id = e.code || e.key.toLowerCase();
    const action = keys.get(id);
    if (!action) return;
    tick();
    keys.delete(id);
    if (action === 'feel') game.release();
  });

  start(0);
  canvas.setAttribute('aria-busy', 'false');
  new ResizeObserver(() => {
    view.resize();
    paint();
  }).observe(canvas);
  function frame() {
    if (!blocked()) {
      tick();
      paint();
      if (game.ended && game.time - game.endTime >= (still.checked ? .75 : 1.8)) show(game.ended);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
