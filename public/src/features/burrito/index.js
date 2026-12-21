import { Flight, WORLDS, CHAR, START, TARGET, clamp } from './flight.js';
import { draw, loadArt } from './scene.js';
import { Kitchen } from './audio.js';

const keys = {
  ArrowUp: 'climb', KeyW: 'climb', ArrowDown: 'dive', KeyS: 'dive',
  ArrowRight: 'boost', KeyD: 'boost', ArrowLeft: 'brake', KeyA: 'brake',
};

function readout(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function thermometer(node, limit) {
  const value = node.querySelector('b'), bar = node.querySelector('i');
  return degrees => {
    readout(value, Math.floor(degrees) + '°C');
    bar.style.transform = 'scaleX(' + clamp((degrees - START) / (limit - START)) + ')';
  };
}

export async function mountBurrito(section) {
  const get = name => section.querySelector('#rb-' + name);
  const canvas = get('sky'), ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  const audio = new Kitchen();
  const guide = get('guide'), controls = get('flight'), result = get('result');
  const start = get('start'), again = get('again'), sound = get('sound');
  const pilot = [...section.querySelectorAll('[data-steer]')];
  const route = get('route'), cue = get('cue'), speed = get('speed'), height = get('height');
  const crust = thermometer(get('crust'), CHAR), core = thermometer(get('core'), TARGET);
  const slice = get('slice'), progress = route.querySelector('i');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const inputs = new Map();
  const modal = () => !!document.querySelector('dialog[open]');
  let width, heightPx, art, run, queued = false;
  let previous = performance.now(), time = 0;
  let thrust = 0, lift = 0;

  function steer() {
    const held = new Set(inputs.values());
    thrust = Number(held.has('boost')) - Number(held.has('brake'));
    lift = Number(held.has('climb')) - Number(held.has('dive'));
    for (const key of pilot) key.classList.toggle('held', held.has(key.dataset.steer));
  }

  function release() {
    inputs.clear();
    steer();
    audio.throttle(null);
    previous = performance.now();
  }

  function paint() {
    if (art) draw(ctx, art, width, heightPx, time, run, thrust, reduced.matches);
  }

  function resize() {
    width = canvas.clientWidth;
    heightPx = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / (width * heightPx)));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(heightPx * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint();
  }

  function screen(view) {
    release();
    section.dataset.view = view;
    get('title').hidden = view !== 'title';
    controls.hidden = get('pause').hidden = view !== 'flight';
    result.hidden = view !== 'result';
    if (view === 'title') {
      run = null;
      start.focus({ preventScroll: true });
    }
    paint();
  }

  function gauges() {
    crust(run.crust);
    core(run.core);
    slice.firstElementChild.style.clipPath = 'circle(' + (50 * clamp((24 - run.core) / 42)) + '%)';
    slice.lastElementChild.style.opacity = clamp((run.crust - 197) / 33);
    readout(speed, run.speed.toFixed(1));
    readout(height, Math.round(run.altitude).toString());
    readout(route.lastElementChild, Math.max(0, Math.ceil(run.remaining)) + ' km left');
    progress.style.setProperty('--progress', 100 * clamp(run.distance / run.world.length) + '%');
    readout(cue, run.cue);
    controls.classList.toggle('hot', run.crust > 201 || run.heat > 1.4);
    controls.classList.toggle('steady', run.inBand);
  }

  function launch(level = 0) {
    if (!audio.enabled && sound.getAttribute('aria-pressed') === 'true') audio.toggle();
    if (!art) {
      queued = true;
      start.querySelector('span').textContent = 'Fueling…';
      return;
    }
    run = new Flight(level);
    screen('flight');
    route.firstElementChild.textContent = (level + 1) + '/3 · ' + run.world.name;
    gauges();
    audio.note(120, .45, .17, 0, 650, 'triangle');
  }

  function finish() {
    const { phase, level, accuracy } = run;
    const next = WORLDS[level + 1];
    const won = phase === 'served';
    const [headline, hint] = {
      served: ['DING!', next ? 'Golden outside. Molten cheese inside.' : 'Three perfect lunches. You’ve conquered the solar system.'],
      burnt: ['Charred!', 'That’s a heat shield now. Brake or climb before the crust hits 230°C.'],
      cold: [run.core <= 0 ? 'Still frozen!' : 'Cold core!', run.stall > 0
        ? 'You braked out of orbit. Keep your speed above 4.7 km/s.'
        : 'Out of atmosphere. Dive deeper or boost in short bursts to stay in the gold band.'],
      pale: ['Soggy!', 'Hot filling, raw tortilla. Toast it in the gold band for longer.'],
    }[phase];
    result.dataset.meal = phase;
    result.querySelector('h2').textContent = headline;
    result.querySelector('p').textContent = hint;
    get('ticket').textContent = 'Core ' + Math.floor(run.core) + '°C · Crust ' + Math.floor(run.crust) + '°C' +
      (won ? ' · ' + accuracy + '% in gold' : '');
    again.textContent = won ? (next ? 'Next: ' + next.name : 'New mission') : 'Retry';
    get('replay').hidden = !won;
    screen('result');
    audio.result(phase);
  }

  function openGuide() {
    if (modal()) return;
    const playing = !controls.hidden;
    get('heading').textContent = playing ? 'Flight paused' : 'How to play';
    guide.querySelector('.rb-fire').textContent = playing ? 'Resume' : 'Got it';
    get('exit').hidden = get('reset').hidden = !playing;
    guide.showModal();
  }

  function changeOrbit() {
    launch(run.phase === 'served' ? (run.level + 1) % WORLDS.length : run.level);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || modal()) return;
    const playing = !controls.hidden;
    if ((!playing || run.phase === 'ready') && (reduced.matches || now - previous < 32) && !inputs.size) return;
    const dt = clamp((now - previous) / 1000, 0, .15);
    previous = now;
    time += dt;
    if (playing) {
      const entered = run.inBand, warning = run.crust > 205;
      for (let left = dt; left > 0; left -= 1 / 120) run.step(Math.min(1 / 120, left), thrust, lift);
      if (run.phase !== 'flying' && run.phase !== 'ready') return finish();
      if (!entered && run.inBand) audio.note(559, .14, .09, 0, 735);
      if (!warning && run.crust > 205) audio.note(512, .35, .18, 0, 302, 'triangle');
      audio.throttle(run, thrust);
      gauges();
    }
    paint();
  }

  start.onclick = () => launch();
  again.onclick = changeOrbit;
  get('replay').onclick = () => launch(run.level);
  get('home').onclick = () => screen('title');
  get('help').onclick = get('pause').onclick = openGuide;
  get('reset').onclick = () => { guide.close(); launch(run.level); };
  get('exit').onclick = () => { guide.close(); screen('title'); };
  sound.onclick = () => {
    const enable = sound.getAttribute('aria-pressed') !== 'true';
    if (audio.enabled !== enable) audio.toggle();
    sound.setAttribute('aria-pressed', String(audio.enabled));
  };

  for (const key of pilot) {
    key.addEventListener('pointerdown', event => {
      if (event.button !== 0 || modal() || controls.hidden) return;
      event.preventDefault();
      key.setPointerCapture(event.pointerId);
      inputs.set(event.pointerId, key.dataset.steer);
      steer();
      audio.note(195, .07, .14, 0, 85, 'triangle');
    });
    const up = event => {
      if (inputs.delete(event.pointerId)) steer();
    };
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) key.addEventListener(name, up);
    key.oncontextmenu = event => event.preventDefault();
  }
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || modal()) return;
    const code = event.code;
    const selected = event.target.closest?.('[data-steer]');
    const action = keys[code] || (['Space', 'Enter'].includes(code) && selected?.dataset.steer);
    if (!controls.hidden && action) {
      event.preventDefault();
      if (!event.repeat) {
        inputs.set(code, action);
        steer();
      }
      return;
    }
    if (event.repeat) return;
    if (code === 'KeyM') sound.click();
    if (code === 'KeyR' && run) launch(run.level);
    if (event.key === '?' || (code === 'Escape' && !controls.hidden)) {
      event.preventDefault();
      openGuide();
    }
    if (['Space', 'Enter'].includes(code) && event.target === document.body) {
      event.preventDefault();
      if (!run) launch();
      else if (!result.hidden) changeOrbit();
    }
  });
  window.addEventListener('keyup', event => {
    if (inputs.delete(event.code)) steer();
  });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => {
    release();
    if (document.hidden && !controls.hidden) openGuide();
  });
  const pause = new MutationObserver(release);
  for (const dialog of [guide, document.querySelector('#games-menu'), document.querySelector('#history-dialog')]) {
    pause.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  start.disabled = false;
  try {
    art = await loadArt();
  } catch (error) {
    start.hidden = true;
    throw error;
  }
  resize();
  window.addEventListener('resize', resize);
  reduced.addEventListener('change', paint);
  if (queued) launch();
  requestAnimationFrame(frame);
}
