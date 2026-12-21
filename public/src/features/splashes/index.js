import { clamp, Crossing, fields, harvest, losses } from './crossing.js';
import { landscape, loadArt } from './landscape.js';
import { soundscape } from './sound.js';

const names = ['I', 'II', 'III'];
const fresh = () => harvest(crypto.getRandomValues(new Uint32Array(1))[0]);
const left = ['ArrowLeft', 'KeyA'];
const right = ['ArrowRight', 'KeyD'];
const blowing = ['Space', 'ArrowUp', 'KeyW'];

export async function mountSplashes(root) {
  const get = id => root.querySelector('#ts-' + id);
  const canvas = get('field');
  const sheet = get('sheet');
  const start = get('start');
  const rotor = get('tower').firstElementChild;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = soundscape();
  const keys = new Set();
  let index = 0, scene, c, panel, drag, spin, last, request, time = 0;
  let label = '', message = '', until = 0, progress = -1;

  function select(n) {
    index = (n + fields.length + 1) % (fields.length + 1);
    get('field-name').textContent = fields[index] ? names[index] + ' · ' + fields[index].name : 'Fresh harvest';
  }
  select(0);

  if (!motion.matches) {
    for (let i = 0; i < 38; i++) {
      const seed = document.createElement('i');
      seed.style.top = Math.random() * 65 + 36 + '%';
      seed.style.animationDuration = 7 + Math.random() * 14 + 's';
      seed.style.animationDelay = -20 * Math.random() + 's';
      get('drift').append(seed);
    }
  }

  function clearWind() {
    keys.clear();
    drag = spin = null;
  }

  function freeze() {
    clearWind();
    cancelAnimationFrame(request);
    audio.quiet();
  }

  function resume() {
    if (!c || panel) return;
    last = performance.now();
    audio.wake();
    cancelAnimationFrame(request);
    request = requestAnimationFrame(tick);
  }

  function close() {
    panel = null;
    sheet.close();
    root.dataset.phase = c?.phase ?? 'home';
  }

  function enter(field) {
    if (!scene) return;
    freeze();
    close();
    c = new Crossing(field ?? fields[index] ?? fresh());
    label = message = '';
    until = 0;
    progress = -1;
    root.dataset.phase = 'ready';
    root.dataset.splashes = '0';
    get('home').hidden = true;
    get('hud').hidden = get('pause').hidden = canvas.hidden = false;
    get('place').textContent = c.field.name;
    get('hint').textContent = '';
    scene.resize();
    resume();
  }

  function home() {
    freeze();
    close();
    c = null;
    root.dataset.phase = 'home';
    get('home').hidden = false;
    get('hud').hidden = get('pause').hidden = canvas.hidden = true;
    start.focus({ preventScroll: true });
  }

  function show(name) {
    if (panel) return;
    if (name === 'won' || name === 'lost') {
      clearWind();
      audio.update({ ...c, power: 0, boost: 0 });
    } else freeze();
    panel = name;
    root.dataset.phase = name;
    const [heading, copy, action] = {
      guide: ['How to play', '', c ? 'Resume' : 'Got it'],
      pause: ['A lull in the wind', 'The field will wait for you.', 'Resume'],
      won: ['Two splashes!', 'Mother and calf are at sea together.', index < fields.length - 1 ? 'Next field' : 'Fresh harvest'],
      lost: [...(losses[c?.reason] ?? []), 'Try again'],
    }[name];
    get('kicker').textContent = name === 'guide' ? 'Field notes' : c.field.name;
    get('heading').textContent = heading;
    get('copy').hidden = !copy;
    get('copy').textContent = copy;
    get('action').textContent = action;
    get('notes').hidden = name !== 'guide';
    get('links').hidden = name === 'guide';
    get('retry').hidden = name === 'lost';
    sheet.showModal();
    sheet.scrollTop = 0;
  }

  function act() {
    if (panel === 'lost') return enter(c.field);
    if (panel === 'won') {
      select(Math.min(fields.length, index + 1));
      return enter();
    }
    close();
    resume();
  }

  function pause() {
    if (c && !panel) show('pause');
  }

  function notify(text, duration) {
    message = text;
    until = c.time + duration;
  }

  function advice() {
    if (c.phase === 'ready') return '';
    if (c.splashes === 2) return 'Splash 2 · Together!';
    if (c.splashes === 1) return 'Splash 1 · Mother';
    if (c.safety < .85 && !c.boost && c.leaps[1] === null) return 'Hurry the calf · Tailwind';
    if (c.leaps[0] !== null) return 'Wait for two splashes…';
    if (c.threat && !c.bend) return 'Curve past the ' + c.threat.kind;
    if (c.time < until) return message;
    if (c.safety < 1.35 && !c.boost) return 'Hurry the calf · Tailwind';
    if (c.power < .62) return 'Hold to keep blowing';
    if (!c.ahead && c.tip < c.field.length - 8) return 'Aim between the red flags';
    return '';
  }

  function paint() {
    const hint = advice();
    if (hint !== label) {
      get('hint').textContent = label = hint;
    }
    get('begin').hidden = c.phase !== 'ready' || c.power > 0;
    const distance = Math.ceil(c.remaining);
    if (distance !== progress) {
      get('distance').textContent = distance ? distance + ' m to sea' : 'At sea';
      progress = distance;
    }
    const safety = c.leaps[1] === null ? clamp(c.safety / (c.field.recovery - 1.5), 0, 1) : 1;
    const percent = Math.round(safety * 100);
    const gauge = get('life');
    if (Number(gauge.getAttribute('aria-valuenow')) !== percent) {
      gauge.setAttribute('aria-valuenow', percent);
      gauge.firstElementChild.style.transform = 'scaleX(' + safety + ')';
    }
    const warning = c.safety < 1.35 && c.leaps[1] === null;
    get('health').classList.toggle('urgent', warning);
    get('boost').classList.toggle('urgent', warning && !c.boost);
    get('boost').classList.toggle('active', !!c.boost);
    get('bend').classList.toggle('active', !!c.bend);
    get('bend').classList.toggle('urgent', !!c.threat && !c.bend);
    rotor.style.transform = 'rotate(' + (c.angle + .68 + (motion.matches ? 0 : time * .16)) + 'rad)';
    scene.draw(c, motion.matches ? 0 : time);
  }

  function tick(now) {
    if (!c || panel) return;
    const dt = clamp((now - last) / 1000, 0, .2);
    time += dt;
    last = now;
    const shift = Number(right.some(k => keys.has(k))) - Number(left.some(k => keys.has(k)));
    c.aim = clamp(c.aim + shift * dt * 33, -51, 51);
    const phase = c.phase, hits = c.splashes, margin = c.safety;
    c.step(dt, !!drag || blowing.some(k => keys.has(k)));
    if (c.phase !== phase) {
      root.dataset.phase = c.phase;
      if (phase === 'ready') audio.cue('run');
    }
    if (margin > 1.35 && c.safety <= 1.35) audio.cue('calf');
    if (hits !== c.splashes) {
      root.dataset.splashes = String(c.splashes);
      audio.cue(hits === 0 ? 'motherIn' : 'calfIn');
    }
    audio.update(c);
    paint();
    if (c.phase === 'won' || c.phase === 'lost') {
      if (c.phase === 'lost') audio.cue('lost');
      show(c.phase);
    } else request = requestAnimationFrame(tick);
  }

  function turn(direction) {
    if (panel || !c) return;
    if (c.phase === 'ready') {
      if (!motion.matches) get('begin').animate?.([{ opacity: .4 }, { opacity: 1 }], 350);
      return;
    }
    if (!c.turn(direction)) return;
    audio.cue(direction > 0 ? 'bend' : 'boost');
    notify(direction > 0 ? 'Bending the wind' : 'Tailwind for the calf', 1.25);
  }

  function toggleSound() {
    audio.mute();
    if (audio.enabled) {
      audio.wake();
      audio.cue('run');
    }
    get('sound').setAttribute('aria-pressed', audio.enabled);
  }

  get('sound').onclick = toggleSound;
  get('pause').onclick = pause;
  get('help').onclick = () => show('guide');
  get('boost').onclick = () => turn(-1);
  get('bend').onclick = () => turn(1);
  get('prev').onclick = () => select(index - 1);
  get('next').onclick = () => select(index + 1);
  start.onclick = () => enter();
  get('retry').onclick = () => enter(c.field);
  get('back').onclick = home;
  get('action').onclick = act;
  // A finger still holding the wind can lift over a newly opened button.
  // Require the press to start on that button; keyboard clicks have no detail.
  let pressed;
  sheet.onpointerdown = event => { pressed = event.target.closest('button'); };
  sheet.addEventListener('click', event => {
    if (event.detail && pressed !== event.target.closest('button')) event.stopPropagation();
    pressed = null;
  }, true);
  sheet.onclose = () => { pressed = null; };
  sheet.oncancel = event => {
    event.preventDefault();
    if (panel === 'pause' || panel === 'guide') act();
    else home();
  };

  canvas.onpointerdown = event => {
    if (panel || drag || event.button !== 0) return;
    event.preventDefault();
    audio.wake();
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX };
  };
  canvas.onpointermove = event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    const width = Math.min(canvas.clientWidth, canvas.clientHeight * 1.55);
    c.aim = clamp(c.aim + dx * 106 / width, -51, 51);
    drag.x = event.clientX;
  };
  canvas.onlostpointercapture = () => { drag = null; };
  const mill = get('tower');
  function bearing(event) {
    const box = rotor.getBoundingClientRect();
    return Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2);
  }
  mill.onpointerdown = event => {
    if (spin || event.button !== 0 || panel) return;
    mill.setPointerCapture(event.pointerId);
    spin = { id: event.pointerId, start: bearing(event) };
  };
  mill.onpointermove = event => {
    if (spin?.id !== event.pointerId) return;
    const delta = bearing(event) - spin.start;
    const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (Math.abs(angle) > .42) {
      turn(Math.sign(angle));
      spin = null;
    }
  };
  mill.onlostpointercapture = () => { spin = null; };

  document.addEventListener('keydown', event => {
    const key = event.code;
    if (event.altKey || event.metaKey || event.ctrlKey ||
        document.querySelector('dialog[open]:not(#ts-sheet)')) return;
    if (panel) {
      if (key === 'Space' && event.repeat) event.preventDefault();
      if (key === 'KeyR' && c && !event.repeat) enter(c.field);
      else if (key === 'KeyP' && panel === 'pause' && !event.repeat) act();
      return;
    }
    if (key === 'KeyM' && !event.repeat) toggleSound();
    if (key === 'Slash' && !event.repeat) show('guide');
    if (!c) {
      if (event.repeat) return;
      if (key === 'ArrowLeft') select(index - 1);
      if (key === 'ArrowRight') select(index + 1);
      if (['Space', 'Enter'].includes(key) && event.target === document.body) {
        event.preventDefault();
        enter();
      }
      return;
    }
    if ([...left, ...right, ...blowing].includes(key)) {
      event.preventDefault();
      if (!event.repeat) keys.add(key);
    }
    if (event.repeat) return;
    if (key === 'Escape' || key === 'KeyP') {
      event.preventDefault();
      pause();
    }
    if (key === 'KeyQ') turn(-1);
    if (key === 'KeyE') turn(1);
    if (key === 'KeyR') enter(c.field);
  });
  document.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pause();
      audio.quiet();
    }
  });
  window.addEventListener('resize', () => {
    if (c) {
      scene.resize();
      paint();
    }
  });

  scene = landscape(canvas, await loadArt());
  start.querySelector('span').textContent = 'Play';
  start.disabled = false;
}
