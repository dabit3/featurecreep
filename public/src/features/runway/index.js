import { approaches, HZ, logLanding, newFlight, step } from './flight.js';
import { instruments, report, routeList } from './instruments.js';
import { Scene } from './scene.js';
import { flightAudio } from './sound.js';

const keys = {
  Space: 'lift', KeyW: 'lift', ArrowUp: 'lift',
  ArrowDown: 'brake', KeyS: 'brake', KeyB: 'brake',
};

export function mountRunway(root) {
  const el = id => root.querySelector('#rw-' + id);
  const canvas = el('view'), launch = el('launch'), pauseMenu = el('stop');
  const routes = el('routes'), manual = el('manual'), summary = el('report');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const display = instruments(root);
  const scene = new Scene(canvas, reduced);
  const audio = flightAudio();
  const held = new Map();
  let index = 0, game, frame, previous, accumulator, outro, loading = false;
  const strips = routeList(el('list'), pick);

  function pick(i) {
    routes.close();
    index = i;
    const strip = approaches[i];
    el('conditions').textContent = '0' + (i + 1) + ' / ' + strip.conditions.split(' · ')[0];
    el('site').textContent = strip.name;
    scene.loadSky(strip).then(repaint, offline);
  }
  function offline() {
    if (summary.open) home();
    document.querySelector('#runway-fallback').hidden = false;
  }
  function home() {
    pauseMenu.close();
    summary.close();
    game = null;
    root.classList.remove('rw-flying');
    el('title').hidden = false;
    el('cockpit').hidden = el('pause').hidden = true;
    launch.focus({ preventScroll: true });
    repaint();
  }
  function stop() {
    cancelAnimationFrame(frame);
    held.clear();
    audio.quiet();
  }
  function pause() {
    if (!game || game.result || pauseMenu.open) return;
    stop();
    el('location').textContent = approaches[index].name + ' / Approach';
    pauseMenu.showModal();
  }
  function resume() {
    pauseMenu.close();
    canvas.focus({ preventScroll: true });
    previous = performance.now();
    frame = requestAnimationFrame(loop);
  }
  async function start() {
    if (loading) return;
    loading = true;
    const strip = approaches[index];
    launch.textContent = 'Loading';
    launch.disabled = el('strip').disabled = el('guide').disabled = true;
    try {
      await scene.load(strip);
    } catch {
      offline();
      return;
    } finally {
      launch.textContent = 'Start descent';
      launch.disabled = el('strip').disabled = el('guide').disabled = loading = false;
    }
    stop();
    summary.close();
    document.querySelector('#runway-fallback').hidden = true;
    game = newFlight(strip);
    accumulator = outro = 0;
    root.classList.add('rw-flying');
    el('title').hidden = true;
    el('cockpit').hidden = el('pause').hidden = false;
    display(game);
    resume();
    if (document.hidden || !document.hasFocus()) pause();
  }
  function finish() {
    stop();
    const best = strips.saved(index);
    const earned = logLanding(game).marks;
    if (earned) strips.save(index, logLanding(game, best));
    report(summary, game, best.best, earned);
    summary.showModal();
  }
  function loop(now) {
    const delta = Math.max(0, Math.min(0.1, (now - previous) / 1000));
    previous = now;
    if (game.result) {
      outro += delta;
      if (outro >= (reduced.matches ? 0.42 : 1.35)) return finish();
    } else {
      const last = { load: game.load, contact: game.contact, locked: game.locked };
      const controls = [...held.values()];
      const lift = controls.includes('lift'), brake = controls.includes('brake');
      accumulator += delta;
      while (accumulator >= 1 / HZ) {
        step(game, lift, brake);
        accumulator -= 1 / HZ;
      }
      display(game);
      audio.update(game, last);
    }
    scene.fly(game, outro);
    frame = requestAnimationFrame(loop);
  }
  function cover(now) {
    if (now - previous >= 1000 / 30 || reduced.matches) {
      scene.cover(approaches[index], now / 1000);
      previous = now;
    }
    if (!reduced.matches) frame = requestAnimationFrame(cover);
  }
  function repaint() {
    scene.resize();
    if (game) {
      scene.fly(game, outro);
    } else {
      cancelAnimationFrame(frame);
      previous = -Infinity;
      frame = requestAnimationFrame(cover);
    }
  }
  function sound() {
    el('audio').setAttribute('aria-pressed', String(audio.toggle()));
  }
  el('audio').hidden = !window.AudioContext;
  el('audio').addEventListener('click', sound);
  el('strip').addEventListener('click', () => {
    strips.show(index);
    routes.showModal();
  });
  el('guide').addEventListener('click', () => manual.showModal());
  el('ready').addEventListener('click', () => manual.close());
  el('pause').addEventListener('click', pause);
  el('resume').addEventListener('click', resume);
  el('next').addEventListener('click', () => {
    pick((index + 1) % approaches.length);
    start();
  });
  for (const button of [launch, el('retry'), el('restart')]) button.addEventListener('click', start);
  for (const button of root.querySelectorAll('.rw-home')) button.addEventListener('click', home);
  for (const dialog of [routes, manual]) {
    dialog.querySelector('.rw-x').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const { left, top, right, bottom } = dialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
        dialog.close();
      }
    });
  }
  for (const dialog of [pauseMenu, summary]) {
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (dialog === pauseMenu) resume();
      else home();
    });
  }
  for (const action of ['lift', 'brake']) {
    const button = el(action);
    button.addEventListener('contextmenu', event => event.preventDefault());
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !game || game.result || pauseMenu.open) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      held.set(event.pointerId, action);
    });
    for (const type of ['pointerup', 'lostpointercapture', 'pointercancel']) {
      button.addEventListener(type, event => held.delete(event.pointerId));
    }
  }
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || loading) return;
    const dialog = document.querySelector('dialog[open]');
    if (dialog && dialog !== pauseMenu && dialog !== summary) return;
    const code = event.code;
    if (!event.repeat && code === 'KeyM' && !el('audio').hidden) sound();
    if (!event.repeat && game && code === 'KeyR') return start();
    if (dialog) return;
    if (!game) {
      if (['Enter', 'Space'].includes(code) && event.target === document.body && !event.repeat) {
        event.preventDefault();
        start();
      }
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      event.preventDefault();
      if (!event.repeat) pause();
    } else if (Object.hasOwn(keys, code) && !game.result) {
      event.preventDefault();
      if (!event.repeat) held.set(code, keys[code]);
    }
  });
  document.addEventListener('keyup', event => held.delete(event.code));
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  window.addEventListener('resize', repaint);
  reduced.addEventListener('change', repaint);
  scene.loadCover().then(repaint, offline);
}
