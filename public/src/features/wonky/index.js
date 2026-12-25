import { groceries } from './floor.js';
import { Run, records } from './run.js';
import { inputFor, PushKeys } from './controls.js';
import { MarketSound } from './audio.js';
import { groceryTarget } from './market.js';
import { loadArt, MarketView } from './view.js';

function read(key) {
  try { return JSON.parse(localStorage.getItem('wonky-cart:' + key)); } catch { return null; }
}

function save(key, value) {
  try { localStorage.setItem('wonky-cart:' + key, JSON.stringify(value)); } catch { /* session only */ }
}

function bind(button, action) {
  let lastTouch = -Infinity;
  button.addEventListener('touchend', event => {
    const { clientX, clientY } = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    lastTouch = performance.now();
    action();
  }, { passive: false });
  button.addEventListener('click', event => {
    if (!event.detail || performance.now() - lastTouch > 550) action();
  });
}

const bestTime = score => score?.best > 0 && Number.isFinite(score.best) ? score.best.toFixed(2) + 's' : '–:––';

export async function mountMarket(root) {
  const get = id => root.querySelector('#wc-' + id);
  const canvas = get('aisles');
  const dialog = get('dialog');
  const clock = get('left');
  const hint = get('hint');
  const instructions = Array.from(hint.childNodes);
  const external = [document.getElementById('history-dialog'), document.getElementById('games-menu')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-aspect-ratio: 9/10)');
  const sound = new MarketSound(read('muted') !== false);
  const held = new PushKeys();
  const art = await loadArt();
  const view = new MarketView(canvas, art);
  const list = new Map(groceries.map(item => {
    const row = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = item.name;
    row.append(art[item.id].cloneNode(), name);
    get('list').append(row);
    return [item.id, row];
  }));
  let run = new Run(narrow.matches);
  const scores = { standard: read('standard'), express: read('express') };
  let pointer = null, lastFrame = 0, lastPaint = 0, lastSecond = -1, tipUntil = 0;
  let returnTo, keyboard = false;
  const ended = () => ['won', 'closed'].includes(run.phase);
  const blocked = () => document.hidden || dialog.open || external.some(d => d.open);
  const focus = element => element?.focus({ preventScroll: true });
  const speak = message => { get('status').textContent = message; };
  const scoreKey = () => run.express ? 'express' : 'standard';

  function updateClock() {
    const seconds = Math.ceil(run.remaining);
    if (seconds === lastSecond) return;
    lastSecond = seconds;
    clock.textContent = '0:' + String(seconds).padStart(2, '0');
    const timer = clock.closest('.wc-timer');
    timer.style.setProperty('--hand', (run.limit - seconds) * 360 / run.limit + 'deg');
    timer.toggleAttribute('data-last', seconds <= 10);
    if (seconds === 10 || seconds === 5) speak(seconds + ' seconds until closing.');
  }

  function basket() {
    get('count').textContent = run.load.length + '/5';
    run.floor.items.forEach(item => {
      const row = list.get(item.id);
      row.toggleAttribute('data-packed', !!item.collected);
      row.setAttribute('aria-label', item.name + (item.collected ? ' in cart' : ' needed'));
    });
    get('bias').textContent = run.load.length ?
      'Left ' + Math.round(run.stats.pull * 180 / Math.PI) + '°' : 'Pulls left!';
    get('soup').textContent = run.cans.length + ' cans';
    root.dataset.packed = run.load.length;
    root.dataset.cans = run.cans.length;
  }

  function displayRecords() {
    const score = scores[scoreKey()];
    get('best').textContent = bestTime(score);
    get('clean').textContent = score?.clean || 0;
    const [best, clean] = get('record').querySelectorAll('b');
    best.textContent = get('best').textContent;
    clean.textContent = get('clean').textContent;
  }

  function directions() {
    tipUntil = 0;
    if (run.full) hint.textContent = 'Checkout is open! Head up.';
    else if (run.phase === 'ready' && !run.express) hint.replaceChildren(...instructions);
    else hint.textContent = (run.express ? 'Express · ' : '') + 'Grab ' + (5 - run.load.length) + ' more, then checkout';
  }

  function tip(message) {
    hint.textContent = message;
    speak(message);
    tipUntil = run.time + 1.6;
  }

  function locate() {
    const { width, height, items } = run.floor;
    const location = point => Math.round(point.x / width * 100) + '% across, ' +
      Math.round(point.y / height * 100) + '% down';
    speak(Math.ceil(run.remaining) + ' seconds left. Cart: ' + location(run.cart) + '. ' +
      items.filter(i => !i.collected).map(i => i.name + ': ' + location(i)).join('. ') +
      '. Checkout at top center.');
  }

  function cancelAim() {
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null;
    run.destination = null;
  }

  function release() {
    held.clear();
    cancelAim();
  }

  function suspend() {
    release();
    lastFrame = 0;
    const silent = document.hidden || (blocked() && !ended());
    if (sound.paused !== silent) sound.mix(silent);
    root.dataset.phase = !ended() && blocked() ? 'paused' : run.phase;
  }

  function show(kind) {
    if (blocked()) return;
    returnTo = keyboard && document.activeElement !== document.body ? document.activeElement : canvas;
    dialog.dataset.kind = kind;
    get('guide').hidden = kind !== 'help';
    get('parked').hidden = kind !== 'pause';
    get('receipt').hidden = get('mode').hidden = !ended();
    get('heading').textContent = {
      pause: 'Cart parked', help: 'How to play', won: 'Checked Out!', closed: 'Store Closed!',
    }[kind];
    get('continue').textContent = kind === 'help' ? 'Got it' : kind === 'pause' ? 'Resume' : 'Retry';
    get('mode').textContent = run.express ? 'Standard run · 45s' : 'Express · Shuffled aisles · 22s';
    dialog.showModal();
    dialog.scrollTop = 0;
    suspend();
  }

  function finish() {
    const key = scoreKey();
    const pb = !scores[key]?.best || run.time < scores[key].best;
    const won = run.phase === 'won';
    if (won) {
      scores[key] = records(scores[key] || {}, run);
      save(key, scores[key]);
      displayRecords();
    }
    get('elapsed').textContent = run.time.toFixed(2) + 's';
    get('total').textContent = run.load.length + ' / 5';
    get('spilled').textContent = run.cans.length;
    get('verdict').textContent = won ?
      (pb ? 'New best! ' : '') + (run.cans.length ? 'Cleanup on every aisle.' : 'Clean run. Not a single dent.') :
      run.full ? 'So close! Get to checkout before the bell.' : 'The night crew will put these back.';
    show(run.phase);
  }

  function retry(express = run.express) {
    returnTo = canvas;
    if (dialog.open) dialog.close();
    release();
    run = new Run(narrow.matches, express);
    suspend();
    sound.mix(false);
    directions();
    updateClock();
    displayRecords();
    basket();
    view.reset();
    paint();
    focus(canvas);
    speak((express ? 'Express. ' : '') + run.limit + ' seconds. Steer to start.');
  }

  function dismiss() {
    if (ended()) retry();
    else dialog.close();
  }

  function soundState() {
    get('sound').setAttribute('aria-pressed', String(sound.muted));
    get('sound').title = sound.muted ? 'Unmute (M)' : 'Mute (M)';
  }

  function toggleSound() {
    sound.muted = !sound.muted;
    sound.unlock();
    sound.mix();
    soundState();
    save('muted', sound.muted);
    sound.play('metal', .28, 1.26);
  }

  bind(get('continue'), dismiss);
  bind(get('mode'), () => retry(!run.express));
  bind(get('retry'), () => retry());
  bind(get('help'), () => show('help'));
  bind(get('pause'), () => show('pause'));
  bind(get('sound'), toggleSound);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    suspend();
    focus(returnTo);
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog && !ended()) dismiss();
  });
  const triggers = [document.getElementById('history-trigger'), root.querySelector('.games-button')];
  for (const [i, popup] of external.entries()) {
    let restoreTrigger = false;
    triggers[i].addEventListener('click', event => { restoreTrigger = !event.detail; }, true);
    new MutationObserver(suspend).observe(popup, { attributes: true, attributeFilter: ['open'] });
    popup.addEventListener('close', () => {
      if (!blocked()) focus(restoreTrigger ? triggers[i] : canvas);
    });
  }

  function start() {
    if (run.phase === 'ready') {
      run.start();
      lastFrame = performance.now();
      root.dataset.phase = run.phase;
      directions();
    }
    focus(canvas);
    sound.unlock();
    soundState();
  }

  function point(event) {
    const box = canvas.getBoundingClientRect();
    const { width, height } = run.floor;
    run.aim(groceryTarget(view.ctx, run.floor.items, view.labelSize, {
      x: (event.clientX - box.left) / box.width * width,
      y: (event.clientY - box.top) / box.height * height,
    }));
  }

  document.addEventListener('pointerdown', () => { keyboard = false; }, true);
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointer !== null || blocked() || ended()) return;
    event.preventDefault();
    held.clear();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    start();
    point(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId === pointer) point(event);
  });
  canvas.addEventListener('pointercancel', event => {
    if (event.pointerId === pointer) release();
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (event.pointerId === pointer) pointer = null;
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key === 'Enter' || event.key === ' ') keyboard = true;
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing || external.some(d => d.open)) return;
    const { action, physical } = inputFor(event);
    if (event.repeat && (event.key === 'Enter' || action === 'brake')) {
      event.preventDefault();
      return;
    }
    if (!action || (action === 'brake' && event.target.closest?.('button,a'))) return;
    if (dialog.open && event.key === 'Escape') return;
    event.preventDefault();
    if (event.repeat) return;
    if (action === 'retry') return retry();
    if (action === 'sound') return toggleSound();
    if (dialog.open) {
      if (dialog.dataset.kind === action) dismiss();
      return;
    }
    if (action === 'help' || action === 'pause') return show(action);
    if (action === 'locate') return locate();
    if (action === 'brake') {
      cancelAim();
      held.press(physical, action, performance.now());
      run.cart.vx = run.cart.vy = 0;
      return;
    }
    if (blocked() || ended()) return;
    run.destination = null;
    start();
    held.press(physical, action, performance.now());
  });
  document.addEventListener('keyup', event => {
    if (held.release(inputFor(event).physical)) event.preventDefault();
  });
  function loseFocus() {
    release();
    if (run.phase === 'playing' && !dialog.open && !external.some(d => d.open)) {
      if (document.hidden) {
        suspend();
      } else show('pause');
    }
  }
  window.addEventListener('blur', loseFocus);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      loseFocus();
      suspend();
    }
    else if (run.phase === 'playing' && !blocked()) show('pause');
    else suspend();
  });

  function paint() {
    view.draw(run, reduced.matches, lastPaint / 1000);
  }

  function resize() {
    run.resize(narrow.matches);
    view.resize(run.floor);
    paint();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (blocked() || ended()) return;
    if (run.phase === 'ready') {
      if (reduced.matches || now - lastPaint < 50) return;
    } else {
      const dt = lastFrame ? Math.max(0, now - lastFrame) / 1000 : 0;
      lastFrame = now;
      run.tick(dt, held.read(now));
      sound.roll(run);
      updateClock();
      if (tipUntil && run.time >= tipUntil) directions();
      for (const event of run.events) {
        view.effect(event, run);
        if (event.type === 'drop') {
          basket();
          tip(run.full ? 'All five! Go to checkout ↑' :
            event.item.name + ' in! ' + run.stats.mass.toFixed(1) + ' kg on board');
        } else if (event.type === 'spill') {
          basket();
          tip('200 cans! Keep moving!');
        } else if (event.type === 'short') {
          tip('Missing ' + (5 - run.load.length) + '! Check the list.');
        }
        sound.effect(event, run.load.length);
      }
      run.events.length = 0;
    }
    lastPaint = now;
    paint();
    if (ended()) finish();
  }

  soundState();
  basket();
  displayRecords();
  updateClock();
  resize();
  new ResizeObserver(resize).observe(canvas);
  reduced.addEventListener('change', paint);
  document.fonts.ready.then(paint);
  root.setAttribute('aria-busy', 'false');
  requestAnimationFrame(frame);
}
