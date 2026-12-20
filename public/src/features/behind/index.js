import { CAT, DELAY, HEIGHT, HZ, WIDTH, distance, newRun, step } from './chase.js';
import { loadArt, makeCourt } from './court.js';
import { bells } from './bells.js';

const recordKey = 'featurecreep.five-seconds-behind.best';
const directions = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's']);

function leaves(container) {
  for (let i = 0; i < 14; i++) {
    const leaf = document.createElement('i');
    leaf.style.setProperty('--left', (Math.random() * 130) + '%');
    leaf.style.setProperty('--size', (8 + Math.random() * 15) + 'px');
    leaf.style.setProperty('--length', (6 + Math.random() * 8) + 's');
    leaf.style.setProperty('--delay', (-Math.random() * 14) + 's');
    container.append(leaf);
  }
}

export async function mountBehind(section) {
  const get = name => section.querySelector('#fs-' + name);
  const canvas = get('floor');
  const sheet = get('sheet');
  const start = get('start');
  const clock = get('clock');
  const play = bells(get('sound'));
  leaves(section.querySelector('.fs-weather'));
  const held = new Set();
  let run, court, target, pointer, frame, ending;
  let best = 0;
  let previous = 0;
  let remainder = 0;
  let idleTime = 0;
  let started = false;
  let personalBest = false;

  function clearInput() {
    held.clear();
    pointer = null;
    target = null;
  }

  function schedule() {
    previous = performance.now();
    frame = requestAnimationFrame(advance);
  }

  function closeSheet() {
    if (sheet.open) sheet.close();
    if (run) {
      canvas.focus({ preventScroll: true });
      schedule();
    }
  }

  function openSheet(page) {
    cancelAnimationFrame(frame);
    clearInput();
    const end = page === 'end';
    sheet.dataset.page = page;
    get('heading').textContent = { help: 'How to play', pause: 'Paws up', end: 'Caught!' }[page];
    get('primary').textContent = { help: run ? 'Back' : 'Got it', pause: 'Resume', end: 'Try again' }[page];
    if (run) {
      get('reason').textContent = end
        ? (run.lost === 'crossed' ? 'You ran into your shadow.' : 'Your shadow caught up.')
        : 'Your shadow is waiting, too.';
      get('total').textContent = run.score;
      get('record').textContent = end && personalBest ? 'New best!' : 'Best ' + best;
    }
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
    get('primary').focus({ preventScroll: true });
  }

  function dismiss() {
    if (run && sheet.dataset.page === 'help') openSheet('pause');
    else closeSheet();
  }

  function cover() {
    clearTimeout(ending);
    cancelAnimationFrame(frame);
    run = null;
    clearInput();
    sheet.close();
    section.dataset.scene = 'cover';
    get('arena').hidden = get('pause').hidden = true;
    get('cover').hidden = false;
    start.focus({ preventScroll: true });
  }

  function score() {
    // Another tab can set a record between pickups.
    try {
      const saved = Number(localStorage.getItem(recordKey));
      if (Number.isSafeInteger(saved)) best = Math.max(best, saved);
    } catch { /* Storage is optional. */ }
    personalBest = run.score > best;
    if (personalBest) {
      best = run.score;
      try { localStorage.setItem(recordKey, String(best)); } catch { /* Keep the in-memory record. */ }
    }
    get('count').textContent = run.score;
    get('best').textContent = best;
  }

  function showTime() {
    const left = Math.ceil((DELAY - run.tick) * 10 / HZ) / 10;
    const label = run.shadow ? 'Chasing' : left.toFixed(1) + 's';
    if (clock.textContent !== label) {
      clock.textContent = label;
      get('time').dataset.awake = String(!!run.shadow);
    }
  }

  function reset() {
    cancelAnimationFrame(frame);
    clearTimeout(ending);
    clearInput();
    started = false;
    idleTime = remainder = 0;
    run = newRun();
    score();
    showTime();
    section.dataset.scene = 'play';
    get('cover').hidden = true;
    get('instruction').hidden = get('arena').hidden = get('pause').hidden = false;
    court.reset();
    closeSheet();
  }

  function pause() {
    if (run && !run.lost && !sheet.open) openSheet('pause');
  }

  function emit(kind, point) {
    play(kind);
    court.show(kind, point, run.tick);
    if (kind === 'coin') score();
  }

  function direction() {
    if (target) return { to: target };
    const key = (a, b) => Number(held.has(a) || held.has(b));
    return court.keys(key('arrowright', 'd') - key('arrowleft', 'a'),
      key('arrowdown', 's') - key('arrowup', 'w'));
  }

  function advance(now) {
    const delta = Math.max(0, now - previous);
    previous = now;
    if (started) {
      // Pause rather than letting a long stall kill the player.
      if (delta > 500) return pause();
      remainder += delta * HZ / 1000;
      const input = direction();
      while (remainder >= 1 && !run.lost) {
        step(run, input, emit);
        remainder--;
      }
      if (target && !run.cat.moving && distance(run.cat, target) < 0.01) target = null;
      showTime();
    } else idleTime += delta / 1000;
    court.draw(run, target, idleTime);
    if (run.lost) {
      get('pause').hidden = true;
      ending = setTimeout(() => openSheet('end'), 390);
      return;
    }
    frame = requestAnimationFrame(advance);
  }

  function move() {
    if (!started) {
      get('instruction').hidden = true;
      started = true;
      previous = performance.now();
    }
  }

  function aim(event) {
    const box = canvas.getBoundingClientRect();
    const p = court.target(event.clientX - box.left, event.clientY - box.top);
    p.x = Math.min(WIDTH - CAT, Math.max(CAT, p.x));
    p.y = Math.min(HEIGHT - CAT, Math.max(CAT, p.y));
    held.clear();
    target = p;
    if (distance(run.cat, p) > 0.01) move();
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || run.lost) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    aim(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer === event.pointerId && !run.lost) aim(event);
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (pointer === event.pointerId) pointer = null;
  });

  get('help').addEventListener('click', () => openSheet('help'));
  get('tips').addEventListener('click', () => openSheet('help'));
  get('pause').addEventListener('click', pause);
  get('again').addEventListener('click', reset);
  get('home').addEventListener('click', cover);
  get('close').addEventListener('click', dismiss);
  get('primary').addEventListener('click', () => run?.lost ? reset() : dismiss());
  sheet.addEventListener('cancel', event => {
    event.preventDefault();
    if (run?.lost) cover();
    else dismiss();
  });
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
    const key = event.key.toLowerCase();
    if (document.querySelector('dialog[open]:not(#fs-sheet)')) return;
    if (run && key === 'r' && !event.repeat) return reset();
    if (key === 'm' && !event.repeat && !get('sound').hidden) return get('sound').click();
    if (sheet.open) return;
    if (!run) {
      if (!event.repeat && ['enter', ' '].includes(key) && event.target === document.body) {
        event.preventDefault();
        start.click();
      }
      return;
    }
    if (run.lost) return;
    if (key === 'escape' || key === 'p') {
      event.preventDefault();
      if (!event.repeat) pause();
    } else if (directions.has(key)) {
      event.preventDefault();
      if (event.repeat) return;
      target = null;
      held.add(key);
      move();
    }
  });
  window.addEventListener('keyup', event => held.delete(event.key.toLowerCase()));

  court = makeCourt(canvas, await loadArt());
  new ResizeObserver(() => {
    if (!run) return;
    court.resize();
    court.draw(run, target, idleTime);
  }).observe(canvas);
  start.addEventListener('click', reset);
  start.textContent = 'Play';
  start.disabled = false;
}
