import { basins, Crossing, waterBounds, flickInput } from './lake.js';
import { artUrl, loadArt, makeLakeView } from './water.js';
import { lakeSound } from './sound.js';

const arrows = {
  a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1],
  arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1],
};
const clock = n => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
const coords = point => Math.round(100 * point.x) + ' across, ' + Math.round(100 * point.y) + ' down';
const bestKey = basin => 'mist-mirror-lake:best:' + basin.art;

function bestTime(basin, seconds) {
  try {
    const best = Number(localStorage.getItem(bestKey(basin))) || Infinity;
    if (seconds && seconds < best) {
      localStorage.setItem(bestKey(basin), String(seconds));
      return seconds;
    }
    return best === Infinity ? null : best;
  } catch { return null; }
}

export async function mountLake(section) {
  const get = name => section.querySelector('#mml-' + name);
  const canvas = get('water'), dialog = get('panel');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const historyTrigger = document.querySelector('#history-trigger');
  historyTrigger.setAttribute('aria-label', 'Game History');
  const sound = lakeSound();
  const art = await loadArt();
  const view = makeLakeView(canvas, section.querySelector('.mml-lake'), section.querySelector('.mml-light'), art);
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const held = new Map();
  const goal = get('goal').cloneNode(true);
  const field = () => waterBounds(canvas.clientWidth, canvas.clientHeight);
  let game, mode, pointer, pending, pointerHistory, bump, caught, lastSecond;
  let tap = matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
  let paused = false, reduced = media.matches, keyboard = false, dirty = true;
  let previous = performance.now();
  const stars = Array.from({ length: 5 }, () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.innerHTML = '<path d="M12 1Q13 11 22 12 13 13 12 23 11 13 2 12 11 11 12 1Z"/>';
    get('stars').append(svg);
    return svg;
  });

  function release() {
    held.clear();
    if (game) game.destination = null;
    if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
    pointer = pending = null;
  }

  function describe() {
    const left = game.stars.filter(s => !s.caught).map(coords);
    const message = 'Strider: ' + coords(game.skater) + '. ' + Math.ceil(game.remaining) + ' seconds. ' +
      (left.length ? 'Stars: ' + left.join('; ') : 'Dock: ' + coords(game.field.dock)) + '.';
    get('map').textContent = 'Water coordinates run from 0 to 100, left to right and top to bottom. ' + message;
    return message;
  }

  function progress() {
    get('count').firstChild.data = game.count + ' / 5';
    stars.forEach((star, i) => star.classList.toggle('mml-lit', i < game.count));
    describe();
  }

  function updateHud() {
    const remaining = Math.ceil(game.remaining);
    if (remaining !== lastSecond) {
      lastSecond = remaining;
      get('clock').firstChild.data = clock(remaining);
      section.toggleAttribute('data-urgent', remaining <= 10 && game.phase === 'playing');
      sound.dawn(game.elapsed / game.basin.seconds);
    }
    const rough = game.churn > .26;
    get('guide').toggleAttribute('data-rough', rough);
    const celebrating = game.elapsed < caught + 1.4 && !rough && !game.near;
    const surface = game.count === 5 ? 'Five stars' : celebrating ? 'Star caught!' :
      game.near ? 'Settling' : rough ? 'Rippling' : 'Still water';
    let hint;
    if (game.count === 5) hint = keyboard ? 'Skate to the lantern dock.' : tap + ' the dock or lantern to finish.';
    else if (game.near) hint = keyboard && held.size ? 'Release the keys to catch the star.' : 'Let the ripples settle…';
    else if (game.elapsed < bump + 1.25) hint = 'Steer around the obstacle.';
    else if (game.destination && game.stars.includes(game.destination)) hint = 'Gliding to the star…';
    else if (keyboard) hint = 'Arrows or WASD to skate · Space to brake';
    else if (pointer) hint = 'Steer to a gold star, then let go.';
    else hint = tap + (game.count ? ' another gold star.' : ' a gold star to skate to it.');
    if (get('surface').firstChild.data !== surface) get('surface').firstChild.data = surface;
    if (get('hint').firstChild.data !== hint) get('hint').firstChild.data = hint;
  }

  function reset(index) {
    release();
    game = new Crossing(index, field());
    view.resize(game);
    lastSecond = null;
    bump = caught = -Infinity;
    section.dataset.phase = 'ready';
    get('pause').hidden = get('guide').hidden = get('hud').hidden = true;
    get('again').hidden = get('result').hidden = true;
    get('entry').hidden = false;
    get('name').textContent = 'Basin ' + game.basin.numeral + ' · ' + game.basin.name;
    get('action').textContent = 'Begin crossing';
    get('goal').replaceChildren(...goal.cloneNode(true).childNodes);
    get('live').textContent = '';
    progress();
    updateHud();
    previous = performance.now();
    dirty = true;
  }

  function start(index = game.index) {
    if (game.phase !== 'ready' || game.index !== index) reset(index);
    game.phase = section.dataset.phase = 'playing';
    get('entry').hidden = true;
    get('pause').hidden = get('guide').hidden = get('hud').hidden = false;
    canvas.focus({ preventScroll: true });
    previous = performance.now();
    dirty = true;
  }

  function finish() {
    release();
    const won = game.phase === 'won';
    section.dataset.phase = game.phase;
    section.removeAttribute('data-urgent');
    get('pause').hidden = get('guide').hidden = true;
    get('entry').hidden = get('result').hidden = false;
    get('again').hidden = !won;
    const best = won && bestTime(game.basin, game.elapsed);
    const again = game.index === basins.length - 1;
    const title = won ? 'Shore reached' : 'Dawn broke';
    const score = won ? 'Five stars in ' + game.elapsed.toFixed(1) + 's' + (best ? ' · Best ' + best.toFixed(1) + 's' : '') :
      game.count === 5 ? 'Five stars found. The dock was just ahead.' : game.count + ' of 5 stars caught before sunrise.';
    get('result').textContent = title;
    get('goal').textContent = score;
    get('action').textContent = won ? (again ? 'First basin' : 'Next basin') : 'Try again';
    get('live').textContent = title + '. ' + score;
    get('begin').focus({ preventScroll: true });
  }

  function event(name, star) {
    sound.play(name, game.count);
    view.event(game, name, star);
    if (name === 'bump') bump = game.elapsed;
    if (name === 'star') {
      caught = game.elapsed;
      progress();
      get('live').textContent = game.count === 5 ? 'All five stars. Reach the lantern dock.' : game.count + ' of five stars.';
    }
    if (name === 'won' || name === 'lost') {
      game.stroke = game.churn = 0;
      game.skater.vx = game.skater.vy = 0;
      finish();
    }
  }

  function syncPause() {
    const freeze = document.hidden || history.open || games.open || dialog.open;
    if (paused === freeze) return;
    paused = freeze;
    previous = performance.now();
    release();
    section.toggleAttribute('data-paused', paused);
    sound.pause(paused);
    dirty = true;
  }

  function openPanel(name) {
    if (name === 'pause' && game.phase !== 'playing') return;
    mode = name;
    get('heading').textContent = { pause: 'Paused', help: 'How to play', basin: 'Choose a basin' }[mode];
    get('instructions').hidden = mode !== 'help';
    get('choice').hidden = mode !== 'basin';
    get('break').hidden = mode !== 'pause';
    get('pause-details').textContent = game.basin.name + ' · ' + game.count + ' of 5 stars · ' + clock(Math.ceil(game.remaining));
    if (mode === 'basin') {
      basins.forEach((basin, i) => {
        const button = get('choice').children[i];
        const best = bestTime(basin);
        button.setAttribute('aria-current', game.index === i);
        button.querySelector('small').textContent = clock(basin.seconds) + ' · ' + basin.condition +
          (best ? ' · Best ' + best.toFixed(1) + 's' : '');
      });
    }
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    (mode === 'pause' ? get('resume') : get('close')).focus({ preventScroll: true });
    syncPause();
  }

  for (const popup of [history, games, dialog]) {
    new MutationObserver(syncPause).observe(popup, { attributes: true, attributeFilter: ['open'] });
  }
  document.addEventListener('visibilitychange', syncPause);
  window.addEventListener('blur', release);
  historyTrigger.addEventListener('click', e => { pointerHistory = e.detail !== 0; });
  get('resume').onclick = get('close').onclick = () => dialog.close();
  get('retry').onclick = () => { dialog.close(); start(); };
  get('switch').onclick = () => openPanel('basin');
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const b = dialog.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) dialog.close();
  });
  get('reduce').checked = reduced;
  get('reduce').onchange = () => { reduced = get('reduce').checked; dirty = true; };
  media.addEventListener('change', () => {
    reduced = get('reduce').checked = media.matches;
    dirty = true;
  });
  basins.forEach((basin, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.style.backgroundImage = 'linear-gradient(90deg, #04112beb, #0a143630), url("' + artUrl(basin.art + '-view') + '")';
    button.append(basin.numeral + ' · ' + basin.name, document.createElement('small'));
    button.onclick = () => {
      dialog.close();
      reset(i);
      get('begin').focus({ preventScroll: true });
    };
    get('choice').append(button);
  });

  const actions = {
    begin: () => start(game.phase === 'won' ? (game.index + 1) % basins.length : game.index),
    again: () => start(),
    basin: () => openPanel('basin'),
    help: () => openPanel('help'),
    pause: () => openPanel('pause'),
    sound: () => get('sound').setAttribute('aria-pressed', sound.toggle()),
  };
  // A second finger on the toolbar during a skate may not dispatch a click.
  // Leave scrolling dialogs to the browser.
  for (const [name, action] of Object.entries(actions)) {
    const button = get(name);
    let touched = -Infinity;
    button.addEventListener('touchend', e => {
      const touch = e.changedTouches[0];
      if (button.disabled || !button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
      e.preventDefault();
      touched = performance.now();
      action();
    }, { passive: false });
    button.addEventListener('click', e => {
      if (e.detail && performance.now() - touched < 500) return;
      action();
      if (e.detail && document.activeElement === button) button.blur();
    });
  }

  function position(e) {
    const rect = canvas.getBoundingClientRect();
    return game.targetAt(e.clientX - rect.left, e.clientY - rect.top);
  }

  function controls() {
    let x = 0, y = 0, space = false;
    for (const key of held.values()) {
      if (key === ' ') space = true;
      else { x += arrows[key][0]; y += arrows[key][1]; }
    }
    const target = pointer?.target;
    return { x, y, target, brake: space && !x && !y && !target };
  }

  function ready() { return !paused && (game.phase === 'ready' || game.phase === 'playing'); }

  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || pointer || !ready()) return;
    e.preventDefault();
    if (game.phase === 'ready') start();
    keyboard = false;
    tap = e.pointerType === 'mouse' ? 'Click' : 'Tap';
    game.destination = null;
    bump = -Infinity;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    pointer = { id: e.pointerId, target: position(e), x: e.clientX, y: e.clientY, at: e.timeStamp };
    pending = { ...controls(), press: true };
  });
  canvas.addEventListener('pointermove', e => {
    if (pointer?.id !== e.pointerId) return;
    pointer.target = position(e);
    if (pending) pending.target = pointer.target;
  });
  function lift(e) {
    if (pointer?.id !== e.pointerId) return;
    if (e.type === 'pointerup') {
      const dx = e.clientX - pointer.x, dy = e.clientY - pointer.y, duration = e.timeStamp - pointer.at;
      if (duration < 350 && Math.hypot(dx, dy) <= 36) {
        game.glideTo(position(e));
        if (pending) pending = { press: true };
      } else pending = flickInput(dx, dy, duration) ?? pending;
    } else pending = null;
    pointer = null;
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, lift);
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  const shortcuts = { p: 'pause', h: 'help', b: 'basin', m: 'sound', r: 'again' };
  const identity = e => e.code || e.key.toLowerCase();
  window.addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
    const key = e.key.toLowerCase();
    if (key === 'tab') pointerHistory = false;
    if (e.repeat && (key === ' ' || key === 'enter')) { e.preventDefault(); return; }
    if (history.open || games.open) return;
    if (dialog.open) {
      if (!e.repeat && shortcuts[key] === mode) { e.preventDefault(); dialog.close(); }
      return;
    }
    if (Object.hasOwn(shortcuts, key)) {
      e.preventDefault();
      if (!e.repeat) actions[shortcuts[key]]();
      return;
    }
    if (key === 'l') {
      if (!e.repeat) get('live').textContent = describe();
      return;
    }
    if ((key === ' ' || key === 'enter') && e.target.closest?.('button, a, input') &&
        !(e.target === historyTrigger && pointerHistory)) return;
    if (key === 'enter' && game.phase !== 'playing') {
      e.preventDefault();
      actions.begin();
      return;
    }
    if (!ready() || (key !== ' ' && !Object.hasOwn(arrows, key))) return;
    e.preventDefault();
    if (e.repeat || held.has(identity(e))) return;
    if (game.phase === 'ready') start();
    canvas.focus({ preventScroll: true });
    keyboard = true;
    held.set(identity(e), key);
    pending = { ...controls(), press: true, dash: key === ' ' };
  });
  window.addEventListener('keyup', e => held.delete(identity(e)));

  function frame(now) {
    if (!paused && (dirty || game.phase === 'playing' || (!reduced && now - previous >= 30))) {
      const dt = Math.max(0, (now - previous) / 1000);
      previous = now;
      if (game.phase === 'playing') {
        game.advance(dt, pending || controls(), event);
        pending = null;
        updateHud();
      }
      view.draw(game, dt, reduced, pointer?.target ?? game.destination);
      dirty = false;
    }
    requestAnimationFrame(frame);
  }

  reset(0);
  syncPause();
  new ResizeObserver(() => {
    game.field = field();
    view.resize(game);
    dirty = true;
  }).observe(canvas);
  get('begin').disabled = false;
  requestAnimationFrame(frame);
}
