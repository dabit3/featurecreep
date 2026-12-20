import { Flight, clamp, orbits } from './flight.js';
import { smooth } from './light.js';
import { draw, loadArt, project } from './scene.js';
import { soundtrack } from './audio.js';

export async function mountSunrise(root) {
  const find = id => root.querySelector('#sun-' + id);
  const canvas = find('world');
  const ctx = canvas.getContext('2d', { alpha: false });
  const card = find('card');
  const launch = find('launch');
  const lift = find('lift');
  const thrust = find('thrust');
  const aim = find('aim');
  const coach = find('coach').querySelector('span');
  const time = find('time');
  const timer = find('clock');
  const percent = find('percent');
  const bar = find('bar').firstElementChild;
  const target = find('rail').querySelector('i');
  const spot = find('rail').querySelector('b');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = soundtrack();
  const art = await loadArt();
  const keys = new Set();
  let game = new Flight();
  let pointer = null;
  let keyboard = false;
  let assistedLift = false;
  let paused = false;
  let end = 0;
  let cover = 1;
  let clock = 0;
  let last = 0;
  let w, h;
  let pixelBudget = 2400000;
  let slowFrames = 0;

  function view(name) {
    root.dataset.view = name;
    find('cover').hidden = name !== 'cover';
    find('flight').hidden = find('instruments').hidden = find('pause').hidden = name !== 'fly';
    find('result').hidden = name !== 'result';
  }

  function clearControls() {
    keys.clear();
    pointer = null;
    assistedLift = false;
    game.steering = 0;
    audio.idle();
  }

  function begin(index) {
    clearControls();
    if (card.open) card.close();
    game = new Flight(index);
    paused = false;
    end = 0;
    last = 0;
    slowFrames = 0;
    if (reduced.matches) cover = 0;
    find('orbit').textContent = 'Orbit ' + (index + 1) + ' · ' + game.orbit.name;
    target.style.width = (200 * game.orbit.tolerance) + '%';
    view('fly');
    if (canvas.width * canvas.height > pixelBudget + 2000) setResolution(pixelBudget);
    updateHUD();
    audio.chord([164.81, 246.94, 329.63]);
    canvas.focus({ preventScroll: true });
  }

  function title() {
    clearControls();
    if (card.open) card.close();
    game = new Flight();
    end = 0;
    cover = 1;
    paused = false;
    view('cover');
    launch.focus({ preventScroll: true });
    resize();
  }

  function guide(pause) {
    if (card.open) return;
    clearControls();
    paused = pause;
    find('heading').textContent = pause ? 'Flight paused' : 'How to play';
    find('go').textContent = pause ? 'Resume' : 'Launch';
    find('quit').hidden = find('restart').hidden = !pause;
    card.showModal();
  }

  function resume() {
    card.close();
    paused = false;
    last = 0;
    if (root.dataset.view === 'fly') canvas.focus({ preventScroll: true });
  }

  function pauseFlight() {
    clearControls();
    if (root.dataset.view !== 'fly' || game.finished) return;
    paused = true;
    if (!document.querySelector('dialog[open]')) guide(true);
  }

  function sound() {
    const button = find('sound');
    if (button.getAttribute('aria-pressed') === 'true') {
      audio.stop();
      button.setAttribute('aria-pressed', 'false');
    } else if (audio.start()) {
      button.setAttribute('aria-pressed', 'true');
      audio.chord([329.63, 493.88]);
    }
  }

  function results() {
    const won = game.phase === 'dawn';
    const next = find('next');
    const final = game.index === orbits.length - 1;
    find('summary').querySelector('h2').textContent = won ? 'The city wakes' : 'Sunset';
    find('summary').querySelector('p').textContent = won
      ? (final ? 'All three orbits complete' : game.orbit.name + ' complete') + ' · Best lock ' + game.longest.toFixed(1) + 's'
      : Math.floor(100 * game.progress) + '% lit · Keep the beam inside the brackets';
    next.textContent = won ? (final ? 'Fly again' : 'Next orbit') : 'Try again';
    find('replay').hidden = !won;
    view('result');
    resize();
    if (!document.querySelector('dialog[open]')) next.focus({ preventScroll: true });
  }

  function updateHUD() {
    const lifting = game.phase === 'lift';
    if (lift.hidden === lifting) lift.hidden = !lifting;
    if (aim.hidden !== lifting) aim.hidden = lifting;
    if (lifting) {
      thrust.style.setProperty('--lift', clamp(game.load.lift.position));
    } else {
      const message = game.locked ? 'Beam locked · Follow the city'
        : keyboard ? 'Steer the beam onto the city' : 'Drag the beam onto the city';
      if (coach.textContent !== message) coach.textContent = message;
      aim.classList.toggle('locked', game.locked);
      target.style.left = game.city.x * 100 + '%';
      spot.style.left = game.beam.x * 100 + '%';
    }
    const seconds = game.remaining.toFixed(1) + 's';
    const amount = Math.floor(game.progress * 100) + '%';
    if (time.textContent !== seconds) time.textContent = seconds;
    if (percent.textContent !== amount) percent.textContent = amount;
    timer.classList.toggle('urgent', game.remaining < 5);
    bar.style.transform = 'scaleX(' + game.progress + ')';
  }

  function steer(event) {
    if (canvas.clientWidth !== w) return;
    game.aim = clamp(event.clientX / w, .1, .9);
  }

  const playing = () => root.dataset.view === 'fly' && !paused && !game.finished;
  for (const control of [canvas, thrust]) {
    control.addEventListener('pointerdown', event => {
      if (!playing() || pointer !== null || event.button !== 0) return;
      event.preventDefault();
      keyboard = false;
      pointer = event.pointerId;
      canvas.setPointerCapture(pointer);
      if (game.phase === 'track') steer(event);
      canvas.focus({ preventScroll: true });
    });
  }
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId === pointer && playing() && game.phase === 'track') steer(event);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, e => {
      if (e.pointerId === pointer) pointer = null;
    });
  }
  // Phones can rotate input coordinates before the viewport is resized.
  window.addEventListener('orientationchange', () => { pointer = null; });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  // An assistive click without a physical press has no corresponding hold.
  thrust.addEventListener('click', e => { if (!e.detail) assistedLift = true; });
  launch.addEventListener('click', () => begin(0));
  find('help').addEventListener('click', () => guide(false));
  find('pause').addEventListener('click', pauseFlight);
  find('sound').addEventListener('click', sound);
  find('close').addEventListener('click', resume);
  card.addEventListener('cancel', event => { event.preventDefault(); resume(); });
  find('go').addEventListener('click', () => paused ? resume() : begin(0));
  find('quit').addEventListener('click', title);
  find('home').addEventListener('click', title);
  find('next').addEventListener('click', () => begin(game.phase === 'dawn' ? (game.index + 1) % orbits.length : game.index));
  for (const id of ['restart', 'replay']) find(id).addEventListener('click', () => begin(game.index));

  window.addEventListener('keydown', event => {
    if (event.metaKey || event.altKey || event.ctrlKey) return;
    const code = event.code;
    if (card.open) {
      if (paused && !event.repeat && code === 'KeyP') resume();
      if (paused && !event.repeat && code === 'KeyR') begin(game.index);
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (code === 'KeyM' && !event.repeat) sound();
    if (code === 'KeyR' && !event.repeat && root.dataset.view !== 'cover') begin(game.index);
    if (code === 'Space' && event.target.closest('button,a') && event.target !== thrust) return;
    if (code === 'Space' && root.dataset.view === 'cover' && !event.repeat) begin(0);
    if (!playing()) return;
    if ((code === 'Escape' || code === 'KeyP') && !event.repeat) {
      event.preventDefault();
      pauseFlight();
    }
    if (['Space', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'KeyW'].includes(code)) {
      event.preventDefault();
      keyboard = true;
      keys.add(code);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', pauseFlight);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseFlight(); });
  const history = document.querySelector('#history-dialog');
  document.querySelector('#history-trigger').addEventListener('click', pauseFlight);
  history.addEventListener('close', () => { if (paused) guide(true); });

  function advance(dt) {
    cover = Math.max(0, cover - dt * 1.85);
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    const hold = pointer !== null || assistedLift || keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW');
    const { phase, locked, progress } = game;
    game.advance(dt, Number(right) - Number(left), hold);
    updateHUD();
    if (game.finished) {
      clearControls();
      find('flight').hidden = find('instruments').hidden = find('pause').hidden = true;
      if (game.phase === 'dawn') {
        audio.chord([164.81, 246.94, 329.63, 493.88, 659.26, 830.61, 987.77], 2.5, .15);
      } else audio.chord([246.94, 185, 164.81], 1.3, .22);
    } else {
      audio.update(game, hold && game.phase === 'lift');
      if (phase !== game.phase) audio.chord([329.63, 493.88, 659.26]);
      if (game.locked && !locked) audio.chord([493.88, 659.26]);
      if (Math.floor(game.progress * 3) > Math.floor(progress * 3)) audio.chord([659.26, 830.61, 987.77], 1);
    }
  }

  function render() {
    const t = reduced.matches ? 0 : clock;
    const scene = project(w, h, game, smooth(cover), t);
    draw(ctx, art, game, scene, t, end, reduced.matches);
  }

  function setResolution(budget) {
    const ratio = Math.min(devicePixelRatio, 2.5, Math.sqrt(budget / (w * h)));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  }

  function resize() {
    // A held pointer can reappear at the same pixel in the new orientation.
    // Keep the normalized bearing until the player touches down again.
    if (w !== canvas.clientWidth) pointer = null;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    setResolution(root.dataset.view === 'fly' ? pixelBudget : 2400000);
    render();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (paused || document.hidden || document.querySelector('dialog[open]')) {
      last = 0;
      return;
    }
    const idle = root.dataset.view !== 'fly';
    if (idle && (reduced.matches || now - last < 1000 / 25)) return;
    const dt = last ? clamp((now - last) / 1000, 0, .5) : 0;
    last = now;
    clock += dt;
    if (playing()) {
      // Only trade resolution for responsiveness on slow renderers. The HUD
      // and the fixed-step flight clock stay independent of the backing size.
      slowFrames = dt > .038 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      const pixels = canvas.width * canvas.height;
      if (slowFrames >= 5 && pixels > 540000) {
        pixelBudget = Math.max(520000, pixels * clamp(.027 / dt, .27, .72));
        setResolution(pixelBudget);
        slowFrames = 0;
      }
      advance(dt);
    } else if (!idle) {
      end += dt;
      if (end > (game.phase === 'dawn' && !reduced.matches ? 2.6 : .6)) return results();
    }
    render();
  }

  resize();
  new ResizeObserver(resize).observe(canvas);
  requestAnimationFrame(frame);
  launch.querySelector('span').textContent = 'Launch';
  launch.disabled = false;
}
