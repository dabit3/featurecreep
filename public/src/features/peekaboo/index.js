import { Flight, limit, sites } from './flight.js';
import { loadArt, Optics } from './optics.js';
import { Cabin } from './sound.js';

const keys = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'brake', ArrowUp: 'brake', KeyW: 'brake',
};

function guidance(f, touch) {
  if (f.hidden) {
    const apology = f.hidden === 'planet' ? '“Pardon me!”' : '“Excuse me,” said the pad.';
    return [apology, touch ? 'Look away. Tap a mirror.' : 'Look away. Move to a mirror or press Q / E.', 'burn'];
  }
  if (f.phase === 'orbit') {
    const steer = touch ? 'Hold an arrow' : 'Hold A / D or ← / →';
    return ['Center the ring', steer + ' to steer. Watch the right mirror.'];
  }
  if (f.fuel <= 0) return ['Out of fuel', 'Keep the ring centered.', 'burn'];
  if (f.brakeNow) {
    const brake = touch ? 'Hold Brake' : 'Hold Space to brake';
    const steady = f.sink <= limit.sink && f.aligned && f.steady;
    return [steady && f.burning ? 'Easy does it' : brake,
      f.aligned ? 'Keep braking to land at 3 m/s or less.' : 'Steer over the ring while braking.',
      steady ? 'good' : 'burn'];
  }
  if (f.burning) return ['Save fuel', 'Release the brake until final approach.', 'burn'];
  if (!f.aligned) return ['Line up', 'Move the ring to the center of the right mirror.'];
  if (!f.steady) return ['Slow your drift', 'Release the arrows to steady the lander.'];
  const note = ['Coast until the brake signal.', 'Watch the crosswind. Correct your drift.',
    'Follow the moving pad.'][f.level];
  return ['On target', note, 'good'];
}

function verdict(f) {
  switch (f.phase) {
    case 'vanished':
      return ['Fell through!', 'The ' + (f.hidden === 'pad' ? 'pad' : 'planet') +
        ' saw you looking. Stay in the mirrors until touchdown.'];
    case 'missed':
      return ['Off the mark', 'You missed by ' + Math.abs(f.offset).toFixed(1) +
        ' m. Center the ring in the right mirror.'];
    case 'crashed':
      return ['Hard landing', f.sink > limit.sink ?
        'Brake to 3 m/s or less. Save your fuel for the last few meters.' :
        'Too much sideways drift. Let go of the arrows before landing.'];
    case 'landed':
      return f.level + 1 === sites.length ?
        ['Three for three!', 'All sites landed. The planet sends its regards.'] :
        ['Touchdown!', f.level ? 'One last stop. This pad never sits still.' :
          'A soft landing. Expect a crosswind on your next approach.'];
  }
}

export async function mountPeekaboo(root) {
  const get = name => root.querySelector('#pp-' + name);
  const canvas = get('sky');
  const start = get('begin');
  const manual = get('manual');
  const hold = get('hold');
  const signal = get('signal');
  const controls = get('controls');
  const brake = controls.querySelector('[data-push=brake]');
  const mirrors = [get('left'), get('right')];
  const buttons = [...controls.querySelectorAll('[data-push]')];
  const dialogs = [hold, manual, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const art = await loadArt();
  const optics = new Optics(canvas, art, motion.matches);
  const cabin = new Cabin();
  const inputs = new Map();
  let flight;
  let previous;
  let frozen = false;
  let lastCue = '';
  let dirty = true;
  let ended = false;

  const pressed = action => [...inputs.values()].includes(action);
  function press(key, action) {
    if (action) {
      if (!pressed(action)) cabin.chirp(195, 73, .065);
      inputs.set(key, action);
    } else if (!inputs.delete(key)) return;
    for (const button of buttons) button.classList.toggle('pressed', pressed(button.dataset.push));
  }

  function release() {
    inputs.clear();
    for (const button of buttons) button.classList.remove('pressed');
    cabin.burn(false);
  }

  function modal() {
    return dialogs.some(dialog => dialog.open);
  }

  function pause() {
    if (flight?.active && !modal()) hold.showModal();
    release();
  }

  function syncPause() {
    frozen = modal() || document.hidden;
    previous = undefined;
    if (frozen) release();
    else if (flight?.active) canvas.focus({ preventScroll: true });
    dirty = true;
  }

  const observer = new MutationObserver(syncPause);
  for (const dialog of dialogs) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    syncPause();
  });
  window.addEventListener('blur', pause);
  motion.addEventListener('change', () => {
    optics.reduced = motion.matches;
    dirty = true;
  });

  function size() {
    const { clientWidth: w, clientHeight: h } = root;
    if (!w || !h) return;
    optics.resize(w, h, !flight);
    optics.boxes.forEach(({ x, y, width, angle }, i) => {
      Object.assign(mirrors[i].style, {
        left: x + 'px', top: y + 'px', width: width + 'px', height: width * .63 + 'px',
        transform: 'translate(-50%, -50%) rotate(' + angle + 'rad)',
      });
    });
    if (flight?.eye.mirror) lookIn(flight.eye.mirror);
    dirty = true;
  }

  function scene(level) {
    if (hold.open) hold.close();
    release();
    previous = undefined;
    lastCue = '';
    ended = false;
    const home = level === undefined;
    flight = home ? null : new Flight(level);
    optics.reset();
    root.dataset.scene = home ? 'title' : 'flight';
    get('intro').hidden = start.hidden = !home;
    get('result').hidden = true;
    get('pause').hidden = signal.hidden = controls.hidden = home;
    for (const button of [...mirrors, ...buttons]) {
      button.hidden = home;
      button.disabled = false;
    }
    size();
    if (home) {
      start.focus({ preventScroll: true });
      return;
    }
    get('site').textContent = '0' + (level + 1) + ' / 03  ·  ' + flight.site.name;
    flight.gaze(optics.w * .5, optics.h * (optics.w / optics.h < .86 ? .328 : .37), optics.w, optics.h);
    cabin.chirp(550, 194, .4);
    canvas.focus({ preventScroll: true });
    instruments();
  }

  function finish() {
    ended = true;
    root.dataset.scene = 'result';
    const win = flight.phase === 'landed';
    const final = flight.level + 1 === sites.length;
    get('report').textContent = flight.site.name + '  ·  ' + flight.sink.toFixed(1) + ' m/s';
    [get('verdict').textContent, get('reason').textContent] = verdict(flight);
    get('retry').hidden = win;
    get('next').hidden = !win;
    get('next').textContent = final ? 'Fly again' : 'Next landing';
    get('result').hidden = false;
    (win ? get('next') : get('retry')).focus({ preventScroll: true });
  }

  function instruments() {
    if (flight.active) {
      const [headline, tip, tone] = guidance(flight, touch.matches);
      if (tip !== lastCue || headline !== get('cue').textContent) {
        if (tone === 'good' && signal.dataset.tone !== 'good') cabin.chirp(550, 820);
        if (flight.brakeNow && !flight.burning && !flight.hidden) cabin.chirp(884, 884, .2);
        signal.dataset.tone = tone || '';
        get('cue').textContent = headline;
        get('instruction').textContent = tip;
        lastCue = tip;
      }
    }
    const rate = get('rate');
    brake.classList.toggle('ready', flight.active && flight.brakeNow && flight.fuel > 0);
    get('height').textContent = String(Math.ceil(flight.altitude));
    rate.textContent = flight.sink.toFixed(1);
    rate.classList.toggle('fast', flight.sink > limit.sink);
    get('fuel').style.transform = 'scaleX(' + flight.fuel / flight.site.fuel + ')';
  }

  function lookIn(side) {
    if (!flight?.active) return;
    const { x, y } = optics.boxes[side < 0 ? 0 : 1];
    flight.gaze(x, y, optics.w, optics.h, side);
    dirty = true;
  }

  function look(event) {
    if (frozen || modal()) return;
    const { clientX: x, clientY: y } = event;
    const { w, h } = optics;
    if (!flight) {
      if (motion.matches) return;
      optics.mx = x / w - .5;
      optics.my = y / h - .5;
      get('intro').style.setProperty('--look-x', optics.mx * 22 + 'px');
      get('intro').style.setProperty('--look-y', optics.my * 19 + 'px');
      return;
    }
    if (!flight.active || event.target.closest('a, #pp-nav, #pp-deck, dialog')) return;
    const mirror = optics.boxes.find(box => Math.abs(box.x - x) < box.width * .5 &&
      Math.abs(box.y - y) < box.width * .315);
    if (mirror) lookIn(mirror.side);
    else flight.gaze(x, y, w, h);
    dirty = true;
  }

  root.addEventListener('pointermove', look);
  root.addEventListener('pointerdown', look);
  mirrors.forEach((button, i) => button.addEventListener('click', event => {
    if (!event.detail) lookIn(i ? 1 : -1);
    canvas.focus({ preventScroll: true });
  }));

  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      if (!flight?.active || modal() || event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      press(event.pointerId, button.dataset.push);
    });
    for (const type of ['lostpointercapture', 'pointerup', 'pointercancel']) {
      button.addEventListener(type, event => press(event.pointerId));
    }
    button.addEventListener('click', event => {
      if (event.detail || !flight?.active || modal()) return;
      // Click-only activation has no corresponding release event.
      const pulse = Symbol();
      press(pulse, button.dataset.push);
      setTimeout(() => press(pulse), 250);
    });
    button.addEventListener('contextmenu', event => event.preventDefault());
  }

  start.addEventListener('click', () => scene(0));
  get('help').addEventListener('click', () => manual.showModal());
  manual.querySelector('.pp-close').addEventListener('click', () => manual.close());
  manual.addEventListener('click', event => {
    if (event.target === manual) manual.close();
  });
  get('sound').addEventListener('click', event => {
    get('sound').setAttribute('aria-pressed', String(cabin.toggle()));
    if (event.detail && flight?.active) canvas.focus({ preventScroll: true });
  });
  get('pause').addEventListener('click', pause);
  get('resume').addEventListener('click', () => hold.close());
  get('reset').addEventListener('click', () => scene(flight.level));
  get('retry').addEventListener('click', () => scene(flight.level));
  get('next').addEventListener('click', () => scene((flight.level + 1) % sites.length));
  for (const button of root.querySelectorAll('.pp-home')) button.addEventListener('click', () => scene());

  window.addEventListener('keydown', event => {
    const code = /^[a-z]$/i.test(event.key) ? 'Key' + event.key.toUpperCase() : event.code;
    if (event.ctrlKey || event.altKey || event.metaKey || modal() || event.defaultPrevented) return;
    if (code === 'KeyM' && !event.repeat) get('sound').click();
    if (event.key === '?' && !event.repeat) manual.showModal();
    if (!flight) {
      if (event.target === document.body && (code === 'Enter' || code === 'Space')) {
        event.preventDefault();
        if (!event.repeat) scene(0);
      }
      return;
    }
    if (code === 'KeyR' && !event.repeat) return scene(flight.level);
    if (!flight.active) return;
    if (code === 'Escape' || code === 'KeyP') {
      event.preventDefault();
      if (!event.repeat) pause();
    }
    if (code === 'KeyQ' || code === 'KeyE') lookIn(code === 'KeyQ' ? -1 : 1);
    if (code === 'KeyS' || code === 'ArrowDown') {
      flight.gaze(.5 * optics.w, .45 * optics.h, optics.w, optics.h);
      dirty = true;
    }
    const activate = code === 'Space' || code === 'Enter' || code === 'NumpadEnter';
    const key = (activate && event.target.dataset.push) || keys[code];
    if (!key) return;
    if (code === 'Space' && event.target.matches('button:focus-visible:not([data-push]), a:focus-visible')) return;
    event.preventDefault();
    if (!event.repeat) press(event.code, key);
  });
  window.addEventListener('keyup', event => press(event.code));

  function frame(now) {
    requestAnimationFrame(frame);
    if (frozen) return;
    const elapsed = previous == null ? 0 : (now - previous) / 1000;
    if (!dirty && elapsed < (flight?.phase === 'flight' ? 1 / 65 : 1 / 32)) return;
    previous = now;
    const dt = Math.min(.1, elapsed);
    if (flight?.active) {
      flight.advance(dt, Number(pressed('right')) - Number(pressed('left')), pressed('brake'), optics.w, optics.h);
      if (flight.hidden !== optics.hidden) cabin.chirp(flight.hidden ? 980 : 420, flight.hidden ? 306 : 812, .2);
      cabin.burn(flight.burning);
      instruments();
      if (!flight.active) {
        release();
        cabin.end(flight.phase === 'landed');
        for (const button of [...buttons, ...mirrors]) button.disabled = true;
        signal.hidden = get('pause').hidden = true;
      }
    }
    if (motion.matches && !dirty && (!flight || ended)) return;
    optics.render(dt, flight);
    if (flight && !flight.active && !ended && optics.sinceEnd >= (motion.matches ? 0 : .85)) finish();
    dirty = false;
  }

  const pending = start.hasAttribute('aria-busy');
  start.removeAttribute('aria-busy');
  start.querySelector('span').textContent = 'Begin descent';
  new ResizeObserver(size).observe(root);
  if (pending) scene(0);
  else size();
  requestAnimationFrame(frame);
}
