import { Flight, nights, STEP } from './flight.js';
import { Sky, bearing, loadArt } from './scene.js';
import { Lullaby } from './sound.js';

const saveKey = 'featurecreep.moon.nights';

export function mergeScores(current, saved) {
  if (!Array.isArray(saved) || saved.length > nights.length ||
      !saved.every(n => Number.isInteger(n) && n >= 0 && n <= 3)) return current;
  return Array.from({ length: Math.max(current.length, saved.length) },
    (_, i) => Math.max(current[i] ?? 0, saved[i] ?? 0));
}

function scores(current = []) {
  try {
    return mergeScores(current, JSON.parse(localStorage.getItem(saveKey)));
  } catch { /* Storage is optional. */ }
  return current;
}

const stars = count => '★'.repeat(count) + '☆'.repeat(3 - count);
const set = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};

function guidance(flight, forecast) {
  const { phase, ship, thrust, result } = flight;
  if (phase === 'ready') {
    if (forecast.result !== 'gate') return ['aim', 'Aim for the stars. Line up the dots with the wormhole.'];
    return ['ready', 'Hold to thrust. Let go on blue.'];
  }
  if (phase === 'wake') return ['alarm', result === 'noise' ? 'Too loud! You woke the Moon.' : 'You bumped the Moon!'];
  if (phase === 'miss') return ['alarm', 'Adrift in the stars…'];
  if (phase === 'warp') return ['safe', 'Through the wormhole!'];
  if (forecast.result === 'gate') {
    return thrust ? ['cut', 'Release now!'] : ['safe', 'Coasting silently…'];
  }
  if (thrust && ship.noise > 0.54) return ['alarm', 'Too loud! Cut your engines.'];
  if (thrust) return ['burn', 'Building speed…'];
  return ['coast', ship.time < 1.6 ? 'A little more thrust…' : 'Off course! Adjust aim and thrust.'];
}

export async function mountMoon(root) {
  const el = id => root.querySelector('#luna-' + id);
  const canvas = el('sky');
  const start = el('start');
  const book = el('book');
  const burn = el('burn');
  const audio = new Lullaby();
  let best = scores();
  const turns = new Map();
  const engines = new Set();
  const menuOpen = () => !!document.querySelector('dialog[open]');
  const ready = () => flight && ['ready', 'flying'].includes(flight.phase);
  const next = () => best.length % nights.length;
  const sky = new Sky(canvas, await loadArt());
  let flight, nightIndex, forecast, drag;
  let time = 0;
  let lastFrame = 0;
  let accumulator = 0;

  function quiet() {
    engines.clear();
    turns.clear();
    drag = null;
    audio.engine(false, 0);
    burn.dataset.held = 'false';
  }

  function screen(playing) {
    quiet();
    book.close();
    root.dataset.screen = playing ? 'flight' : 'title';
    el('flight').hidden = el('map').hidden = el('pause').hidden = !playing;
    el('cover').hidden = playing;
    start.disabled = false;
    set(start, next() ? 'Continue' : 'Play');
    if (!playing) flight = null;
  }

  function launch(index, angle) {
    screen(true);
    flight = new Flight(nights[index], angle);
    forecast = null;
    nightIndex = index;
    set(el('night'), 'Night ' + (index + 1) + ' / ' + nights.length);
    set(el('name'), nights[index].name);
    lastFrame = 0;
    accumulator = 0;
    sky.sparks = [];
    sky.resize();
    update();
    audio.notes([392, 523], 0.45);
  }

  function retry() {
    launch(nightIndex, flight.launchAngle ?? flight.angle);
  }

  function panel(eyebrow, heading, story, actions, content) {
    quiet();
    set(el('eyebrow'), eyebrow);
    set(el('heading'), heading);
    set(el('story'), story);
    el('guide').hidden = content !== 'help';
    el('nights').hidden = content !== 'map';
    el('close').hidden = content === 'result';
    el('actions').replaceChildren();
    for (const [i, [name, action]] of actions.entries()) {
      const button = document.createElement('button');
      button.className = !i && content !== 'map' ? 'luna-gold' : 'luna-link';
      button.textContent = name;
      button.onclick = action;
      el('actions').append(button);
    }
    if (!book.open) book.showModal();
    book.scrollTop = 0;
    (book.querySelector('#luna-actions button') || el('close')).focus({ preventScroll: true });
  }

  const resume = () => book.close();
  const home = () => screen(false);

  function help() {
    const action = flight ? ['Resume', resume] : ['Play', () => launch(next())];
    panel('Silent flight', 'How to play', '', [flight?.phase === 'retry' ? ['Try again', retry] : action], 'help');
  }

  function pause() {
    if (!flight || menuOpen()) return;
    panel('Night ' + (nightIndex + 1), 'Flight paused', 'The Moon can wait.', [
      ['Resume', resume], ['How to play', help], ['Nights', chart], ['Title', home],
    ]);
  }

  function chart() {
    const list = el('nights');
    list.replaceChildren();
    nights.forEach((night, i) => {
      const button = document.createElement('button');
      button.textContent = (i + 1) + '. ' + night.name;
      button.disabled = i > best.length;
      const rating = document.createElement('b');
      rating.textContent = button.disabled ? 'Locked' : i === best.length ? 'Play' : stars(best[i]);
      button.append(rating);
      button.onclick = () => launch(i);
      list.append(button);
    });
    panel(best.reduce((a, b) => a + b, 0) + ' / ' + nights.length * 3 + ' stars', 'Seven nights', '',
      [['Back', resume], ['Title', home]], 'map');
  }

  function report() {
    const { result, collected } = flight;
    if (result !== 'gate') {
      const title = result === 'miss' ? 'Lost in space' : 'Back to sleep';
      const line = {
        noise: 'A little less fire next time. Let go as soon as the path turns blue.',
        bump: 'Gravity pulled you in. Aim farther out or build more speed before you coast.',
        miss: 'Aim the dotted line through the blue ring. Release when your route turns blue.',
      }[result];
      panel('Night ' + (nightIndex + 1), title, line, [['Try again', retry], ['How to play', help], ['Title', home]], 'result');
      return;
    }
    best[nightIndex] = Math.max(collected.size, best[nightIndex] || 0);
    best = scores(best);
    try { localStorage.setItem(saveKey, JSON.stringify(best)); } catch { /* Keep session progress. */ }
    const last = nightIndex === nights.length - 1;
    const total = best.reduce((a, b) => a + b, 0);
    panel(stars(collected.size), last ? 'Good morning!' : 'Not a peep.',
      last ? 'Seven quiet nights. You caught ' + total + ' of 21 stars.' :
        'Night ' + (nightIndex + 1) + ' complete. The Moon slept right through it.', [
        last ? ['All nights', chart] : ['Next night', () => launch(nightIndex + 1)],
        ['Fly again', retry], ['Title', home],
      ], 'result');
  }

  function update() {
    const { phase, ship, thrust, angle } = flight;
    if (phase === 'won' || phase === 'retry') {
      report();
      return;
    }
    if (phase !== 'ready' || forecast?.angle !== angle) {
      forecast = ready() ? { ...flight.predict(), angle } : null;
    }
    const [cue, line] = guidance(flight, forecast);
    if (root.dataset.cue !== cue) {
      root.dataset.cue = cue;
      if (cue === 'cut') audio.notes([880, 1175], 0.32);
    }
    set(el('tip'), line);
    set(el('angle'), angle + '°');
    const coast = cue === 'safe' || !ready();
    set(el('burn-label'), coast ? 'Engines off' : cue === 'cut' ? 'Release!' : thrust ? 'Thrusting' : 'Hold to thrust');
    const percent = Math.round(100 * ship.noise);
    set(el('level'), percent + '%');
    el('level-bar').style.clipPath = 'inset(0 ' + (100 - percent) + '% 0 0)';
    if (burn.dataset.held !== String(thrust)) burn.dataset.held = String(thrust);
    burn.disabled = !ready();
    audio.engine(thrust, ship.noise);
    sky.draw(flight, forecast, time);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!flight || document.hidden || menuOpen()) {
      lastFrame = 0;
      return;
    }
    const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    time += dt;
    accumulator += dt;
    const { phase, elapsed } = flight;
    const count = flight.collected.size;
    for (const turn of turns.values()) {
      turn.delay -= dt;
      while (turn.delay <= 0) {
        flight.aim(flight.angle + turn.direction);
        turn.delay += 0.035;
      }
    }
    while (accumulator >= STEP) {
      flight.step(engines.size > 0);
      accumulator -= STEP;
    }
    if (count < flight.collected.size) {
      sky.sparkle(flight.ship, time);
      audio.notes([[659, 988, 1319][count]]);
    }
    if (phase !== flight.phase) {
      if (flight.phase === 'wake') audio.notes([146, 123, 98], 1.04, 0.48);
      if (flight.phase === 'warp') audio.notes([392, 494, 587, 784, 988, 1175], 1.2);
      if (flight.phase === 'miss') audio.notes([330, 262], 0.65, 0.6);
    }
    if (phase === 'wake' && elapsed < 1.59 && flight.elapsed >= 1.59) audio.notes([260], 0.11, 0.31);
    update();
  }

  function press(key, direction) {
    if (!ready() || menuOpen()) return;
    if (!direction) engines.add(key);
    else {
      flight.aim(flight.angle + direction);
      turns.set(key, { direction, delay: 0.24 });
    }
  }

  function release(key) {
    turns.delete(key);
    engines.delete(key);
    if (drag === key) drag = null;
  }

  for (const [button, direction] of [[burn, 0], [el('left'), 1], [el('right'), -1]]) {
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      press(e.pointerId, direction);
    });
    button.addEventListener('lostpointercapture', e => release(e.pointerId));
    button.addEventListener('click', e => {
      if (e.detail || !ready()) return;
      if (direction) flight.aim(flight.angle + direction);
      else if (engines.has('toggle')) release('toggle');
      else press('toggle', 0);
    });
  }

  function point(e) {
    if (drag !== e.pointerId || !ready()) return;
    const { left, top } = canvas.getBoundingClientRect();
    flight.aim(bearing(sky.view, flight.ship, e.clientX - left, e.clientY - top));
  }

  canvas.onpointerdown = e => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e.pointerId;
    point(e);
  };
  canvas.onpointermove = point;
  canvas.onlostpointercapture = e => release(e.pointerId);

  // Pointer clicks should return Space to flight, even when a dialog restores focus.
  root.addEventListener('click', e => {
    if (flight && e.detail && !menuOpen() && e.target.closest('button')) {
      canvas.focus({ preventScroll: true });
    }
  }, { capture: true });

  const controls = { Space: 0, ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 };
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyR' && flight && (!menuOpen() || book.open)) {
      if (!e.repeat) retry();
      return;
    }
    if (menuOpen()) return;
    if (e.code === 'Space' && e.target !== burn && e.target.closest('button, a')) return;
    if (flight && Object.hasOwn(controls, e.code)) {
      e.preventDefault();
      if (!e.repeat) press(e.code, controls[e.code]);
    } else if (flight && e.code === 'Escape' && !e.repeat) {
      e.preventDefault();
      pause();
    }
  });
  window.addEventListener('keyup', e => release(e.code));
  window.addEventListener('blur', () => {
    quiet();
    if (flight?.phase === 'flying') pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && flight?.phase === 'flying') pause();
  });
  const observer = new MutationObserver(() => {
    if (menuOpen()) quiet();
  });
  for (const dialog of document.querySelectorAll('dialog')) observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  const resize = new ResizeObserver(() => {
    if (flight) {
      sky.resize();
      sky.draw(flight, forecast, time);
    }
  });
  resize.observe(canvas);
  book.oncancel = e => {
    if (el('close').hidden) e.preventDefault();
  };
  el('pause').onclick = pause;
  el('close').onclick = resume;
  el('help').onclick = help;
  el('reset').onclick = retry;
  el('map').onclick = chart;
  el('sound').onclick = () => el('sound').setAttribute('aria-pressed', String(audio.toggle()));
  start.onclick = () => launch(next());
  screen(false);
  requestAnimationFrame(frame);
}
