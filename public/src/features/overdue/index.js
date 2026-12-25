import {
  advance, canLatch, closest, distance, fineRate, finished, flankPoint, heading, openShift, reframe,
  seek, steer, toggle, updateRecord,
} from './orrery.js';
import { bindChart, guiding, hitBook } from './view.js';
import { direction, physical, shortcut, touchClick } from './controls.js';
import { ObservatoryAudio } from './audio.js';

const memory = new Map();
function read(key) {
  if (!memory.has(key)) {
    try { memory.set(key, JSON.parse(localStorage.getItem('overdue-moons:' + key))); } catch { return null; }
  }
  return memory.get(key);
}

function save(key, value) {
  memory.set(key, value);
  try { localStorage.setItem('overdue-moons:' + key, JSON.stringify(value)); } catch { /* Session only. */ }
}

const focus = element => element.focus({ preventScroll: true });
const label = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};
const clockText = time => '0:' + String(Math.max(0, Math.ceil(time))).padStart(2, '0');
const displayLight = value => Math.ceil(value);

function guidance(s) {
  if (s.phase === 'won') return 'All Volumes Shelved!';
  if (s.phase === 'lost') return 'Starlight Confiscated — Overdue Fine!';
  if (s.tow) return 'Tow ' + s.tow.number + ' to the matching shelf. Tap the slot to steer.';
  if (s.order?.book) return 'Closing in on ' + s.order.book.number + '…';
  if (s.time < s.until) return s.notice;
  if (guiding(s)) return 'Swing around to the violet star, then latch the hidden book.';
  if (s.books[3].hiding && s.books[3].exposed) return canLatch(s, s.books[3])
    ? 'Caught peeking! Tap the purple book or press Latch.' : 'Caught peeking! Tap the purple book to chase it.';
  if (s.phase === 'playing') {
    const b = closest(s, s.tug, s.map.range, book => canLatch(s, book));
    if (b) return 'In reach: ' + b.title + ' · Press Latch or tap the book.';
  }
  return s.night ? 'Night shift · Tow each book to its moving shelf.' :
    'Tap a book, then its matching shelf to tow it home.';
}

function bearings(s) {
  const where = p => {
    const i = (Math.round(heading(s.tug, p) * 4 / Math.PI) + 8) % 8;
    const compass = ['right', 'down right', 'down', 'down left', 'left', 'up left', 'up', 'up right'];
    return Math.round(distance(s.tug, p)) + ' ' + compass[i];
  };
  const goals = s.tow ? 'Shelf ' + s.tow.number + ': ' + where(s.tow.slot) :
    s.books.filter(b => !b.shelved).map(b => {
      if (b.hiding && !b.exposed) return 'Shadow flank: ' + where(flankPoint(s));
      return b.number + ': ' + (canLatch(s, b) ? 'in reach' : where(b));
    }).join('. ');
  return goals + '. ' + s.count + ' shelved. ' + displayLight(s.light) + ' starlight.';
}

export async function mountOrrery(root) {
  const get = id => root.querySelector('#od-' + id);
  const sky = get('sky');
  const log = get('log');
  const line = get('line');
  const action = line.querySelector('span');
  const meter = root.querySelector('.od-glass i');
  const reader = get('read');
  const external = [document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  const triggers = [document.querySelector('#history-trigger'), root.querySelector('.games-button')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = new ObservatoryAudio();
  const view = await bindChart(sky);
  const held = new Map();
  let s = openShift(view.measure());
  let clock = 0, last = 0, painted = 0, endTime = 0;
  let restore = sky, keyboard = false, drag = null;
  sound.on = read('sound') === true;

  const away = () => document.hidden || external.some(d => d.open);
  const blocked = () => away() || log.open;
  const recordKey = () => s.night ? 'night' : 'day';
  const paint = () => view.paint(s, clock, reduced.matches, finished(s) ? clock - endTime : 0);
  const record = () => {
    const best = read(recordKey());
    return Number.isFinite(best?.time) && Number.isFinite(best?.light) ? best : null;
  };

  function soundLabel() {
    get('sound').setAttribute('aria-pressed', String(sound.on));
    get('sound').title = sound.on ? 'Mute sound (M)' : 'Turn sound on (M)';
  }

  function toggleSound() {
    sound.on = !sound.on;
    if (!sound.on) sound.silence();
    else if (!blocked()) {
      sound.unlock();
      sound.play('on');
    }
    save('sound', sound.on);
    soundLabel();
    if (!keyboard && !blocked()) focus(sky);
  }

  function update() {
    const phase = blocked() && !finished(s) ? 'paused' : s.phase;
    if (root.dataset.phase !== phase) root.dataset.phase = phase;
    const rate = fineRate(s);
    root.toggleAttribute('data-fined', rate > 0);
    root.toggleAttribute('data-low', s.light < 30);
    label(get('time'), rate ? '−' + rate + '/s' : clockText(s.grace - s.time));
    label(get('bell'), rate ? 'Fine' : s.night ? 'Night bell' : 'Due bell');
    label(get('balance'), String(displayLight(s.light)));
    label(get('count'), String(s.count));
    label(get('tip'), guidance(s));
    label(action, s.tow ? 'Release' : 'Latch');
    if (rate || s.phase === 'ready') meter.style.transform = 'scaleX(' + (s.light / 100).toFixed(4) + ')';
  }

  function release() {
    held.clear();
    drag = null;
  }

  function suspend() {
    release();
    last = 0;
    if (blocked()) sound.silence();
    update();
  }

  function restart(night = s.night) {
    restore = sky;
    if (log.open) log.close();
    sound.silence();
    s = openShift(view.measure(), night);
    endTime = 0;
    suspend();
    paint();
    focus(sky);
    label(reader, (s.night ? 'Night' : 'Day') + ' shift ready. ' + guidance(s));
  }

  function ledger(help = false) {
    if (blocked()) return;
    const done = finished(s);
    const best = record();
    restore = keyboard && !done && document.activeElement !== document.body ? document.activeElement : sky;
    label(get('shift'), s.night ? 'Night shift' : 'Day shift');
    label(get('heading'), done ? (s.phase === 'won' ? 'All Volumes Shelved!' :
      'Starlight Confiscated — Overdue Fine!') : help ? 'Flight manual' : 'Shift paused');
    label(get('terms'), 'After ' + s.grace + ' seconds the owl fines you ' +
      s.fee + ' starlight per second for each overdue book. Save what you can!');
    label(get('best'), best ? 'Best time ' + best.time.toFixed(2) + 's · Most saved ' +
      displayLight(best.light) + ' starlight' : 'Shelve all four books to set a record.');
    label(get('receipt'), s.count + '/4 shelved · ' + s.time.toFixed(2) + 's · ' +
      displayLight(s.light) + ' starlight saved');
    get('manual').hidden = !help;
    get('receipt').hidden = help;
    get('close').hidden = done;
    get('retry').hidden = done;
    label(get('resume'), done ? 'Retry' : help ? 'Got it' : 'Resume');
    label(get('mode'), s.night ? 'Day shift' : 'Night shift');
    label(get('rules'), s.night ? 'Day shift: fixed shelves and a 24-second grace period.' :
      'Night shift: moving shelves, double fines, just 10 seconds of grace.');
    release();
    if (!done) sound.silence();
    else sound.thrust(0, false);
    last = 0;
    log.showModal();
    log.scrollTop = 0;
    update();
  }

  function signals() {
    for (const cue of s.events) {
      sound.play(cue);
      if (cue === 'won') save(recordKey(), updateRecord(s, record()));
      if (cue === 'bell') label(reader, 'Due bell! Fines have started.');
      if (['latch', 'miss', 'stamp', 'release', 'rustle'].includes(cue)) label(reader, guidance(s));
    }
    s.events.length = 0;
  }

  function step(now) {
    const dt = last ? Math.max(0, (now - last) / 1000) : 0;
    last = now;
    clock += dt;
    if (s.phase === 'playing') {
      advance(s, dt, ...direction(held));
      signals();
      if (finished(s)) {
        endTime = clock;
        sound.thrust(0, false);
      } else sound.thrust(Math.hypot(s.tug.vx, s.tug.vy) / 490, Boolean(s.tow));
    }
  }

  function fly(command) {
    if (blocked() || finished(s)) return;
    step(performance.now());
    if (finished(s)) return;
    sound.unlock();
    if (!keyboard || document.activeElement !== line) focus(sky);
    command();
    signals();
    update();
    paint();
  }

  function button(id, click) {
    const el = get(id);
    touchClick(el);
    el.addEventListener('click', click);
  }

  button('sound', toggleSound);
  button('line', () => fly(() => toggle(s)));
  button('help', () => ledger(true));
  button('pause', () => ledger());
  button('close', () => log.close());
  button('resume', () => finished(s) ? restart() : log.close());
  button('retry', () => restart());
  button('mode', () => restart(!s.night));
  log.addEventListener('cancel', event => {
    if (finished(s)) {
      event.preventDefault();
      restart();
    }
  });
  log.addEventListener('close', () => {
    if (log.open) return;
    suspend();
    if (!blocked()) focus(restore);
  });

  external.forEach((dialog, i) => {
    let fromKeyboard = false;
    triggers[i].addEventListener('click', e => { fromKeyboard = !e.detail; }, true);
    new MutationObserver(suspend).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', () => {
      if (!blocked()) focus(fromKeyboard ? triggers[i] : sky);
    });
  });

  sky.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag || blocked() || finished(s)) return;
    e.preventDefault();
    sky.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, start: view.point(e, s.map) };
    fly(() => {
      const point = drag.start;
      const b = hitBook(s, point);
      const target = s.order?.book;
      if (guiding(s) && distance(point, flankPoint(s)) < 45 * s.map.size) steer(s, flankPoint(s));
      else if (target && distance(point, target.slot) < 64 * s.map.size) steer(s, point, true);
      else if (b && !s.tow) seek(s, b);
      else steer(s, point);
    });
  });
  function move(e) {
    if (e.pointerId !== drag?.id || finished(s) || blocked()) return;
    const p = view.point(e, s.map);
    if (distance(p, drag.start) > 6 / s.map.scale) drag.moving = true;
    if (drag.moving) steer(s, p, true);
  }
  sky.addEventListener('pointermove', move);
  sky.addEventListener('pointerup', move);
  sky.addEventListener('lostpointercapture', e => {
    if (e.pointerId === drag?.id) drag = null;
  });

  document.addEventListener('pointerdown', () => { keyboard = false; }, true);
  document.addEventListener('keydown', e => {
    keyboard = true;
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || away()) return;
    const key = shortcut(e);
    const id = physical(e);
    if (!key && e.key !== 'Enter') return;
    if (e.repeat || held.has(id)) {
      e.preventDefault();
      return;
    }
    if (!key || (key === 'line' && (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar')
      && e.target.closest?.('a, button'))) return;
    if (e.key === 'Escape' && log.open) return;
    e.preventDefault();
    if (key === 'retry') restart();
    else if (key === 'sound') toggleSound();
    else if (finished(s)) return;
    else if (key === 'pause' || key === 'help') {
      if (log.open) log.close();
      else ledger(key === 'help');
    } else if (!blocked()) {
      if (key === 'read') label(reader, bearings(s));
      else fly(() => {
        held.set(id, key);
        if (key === 'line') toggle(s);
        else {
          s.order = null;
          s.phase = 'playing';
        }
      });
    }
  });
  document.addEventListener('keyup', e => {
    const id = physical(e);
    if (held.has(id) && !blocked()) step(performance.now());
    held.delete(id);
  });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', suspend);
  reduced.addEventListener('change', paint);

  function resize() {
    reframe(s, view.measure());
    view.resize(s);
    paint();
  }
  new ResizeObserver(resize).observe(sky);
  resize();
  soundLabel();
  update();
  root.setAttribute('aria-busy', 'false');
  function frame() {
    requestAnimationFrame(frame);
    if (blocked()) return;
    const now = performance.now();
    if (s.phase === 'ready' && (reduced.matches || now - painted < 1000 / 30)) return;
    painted = now;
    step(now);
    update();
    paint();
    if (finished(s) && (reduced.matches || clock - endTime > .52)) ledger();
  }
  requestAnimationFrame(frame);
}
