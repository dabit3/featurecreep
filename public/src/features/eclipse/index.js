import { Flight, LOCK, RUNS, clamp } from './flight.js';
import { Chart, loadArt } from './chart.js';
import { PilotAudio } from './audio.js';

const directions = new Set(['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space']);
const tenth = seconds => (Math.ceil(seconds * 10 - 1e-8) / 10).toFixed(1);

function setText(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

export async function mountEclipse(root) {
  const el = id => root.querySelector('#es-' + id);
  const canvas = el('chart');
  const chart = new Chart(canvas, await loadArt());
  const audio = new PilotAudio();
  const sheet = el('sheet');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const keys = new Set();
  const rail = el('rail');
  const strip = el('strip').firstElementChild;
  const radar = el('radar');
  const touch = matchMedia('(pointer: coarse)');
  const state = el('state');
  const count = el('count');
  const clock = el('time');
  const tip = el('tip');
  let level = 0;
  let flight = null;
  let playing = false;
  let last, raf, pointer, brake;
  let stopUntil = 0;

  function alignment(index) {
    level = (index + RUNS.length) % RUNS.length;
    setText(el('run'), 'Run 0' + (level + 1));
    setText(el('name'), RUNS[level].name);
  }

  function syncSound() {
    el('sound').setAttribute('aria-pressed', String(audio.enabled));
    setText(el('sound').querySelector('span'), audio.enabled ? 'Sound on' : 'Sound off');
  }

  function toggleSound() {
    audio.enabled = !audio.enabled;
    if (audio.enabled) {
      audio.start();
      audio.tone(392, 523, .22, .15);
    } else audio.quiet();
    syncSound();
  }

  function paint() {
    chart.draw(flight, flight.result && sheet.open ? 1 : 0);
    const lit = !flight.shadow;
    const left = LOCK - flight.exposed;
    const docked = flight.result === 'delivered';
    const progress = docked ? 1 : (flight.ship.x - flight.bodies[0].aim.x) /
      (flight.mars.aim.x - flight.bodies[0].aim.x);
    rail.style.setProperty('--travel', clamp(progress * 100, 0, 100) + '%');
    for (const dot of rail.children) {
      dot.classList.toggle('es-visited', flight.visited.has(dot.title));
    }
    setText(clock, tenth(flight.remaining) + 's');
    clock.parentElement.classList.toggle('es-late', flight.remaining <= 7);
    radar.dataset.lit = String(lit);
    setText(state, docked ? 'Mars dock' : lit ? 'Customs lock' : flight.shadow.name + ' shadow');
    setText(count, docked ? 'Secured' : lit ? tenth(left) + 's' : 'Safe');
    strip.style.transform = 'scaleX(' + (lit ? left / LOCK : 1) + ')';
    if (flight.result) {
      setText(tip, '');
    } else if (progress < .1 && !lit && !flight.breaks) {
      setText(tip, touch.matches ? 'Tap a blue diamond to fly' : 'WASD / Arrows to steer\nClick a diamond to fly');
    } else if (progress > .78) {
      setText(tip, 'Dock inside the gold ring');
    } else {
      const locks = flight.breaks === 1 ? ' lock broken' : ' locks broken';
      setText(tip, touch.matches ? '' : 'Cargo: Black ice\n' + flight.breaks + locks);
    }
  }

  function controls() {
    const x = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'));
    const y = Number(keys.has('ArrowDown') || keys.has('KeyS')) - Number(keys.has('ArrowUp') || keys.has('KeyW'));
    const steer = chart.view.vertical ? { x: -y, y: x } : { x, y };
    return { ...steer, brake: keys.has('Space') || brake != null || flight.time < stopUntil };
  }

  function tick(now) {
    if (!playing) return;
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    const events = flight.advance(dt, controls());
    for (const event of events) audio.play(event);
    audio.update(flight);
    paint();
    if (!flight.result) {
      raf = requestAnimationFrame(tick);
      return;
    }
    stop();
    el('pause').hidden = el('guide').hidden = el('brake').hidden = true;
    function settle(time) {
      const progress = chart.reduced ? 1 : Math.min(1, (time - now) / 800);
      chart.draw(flight, progress);
      if (progress < 1) raf = requestAnimationFrame(settle);
      else showSheet(flight.result);
    }
    raf = requestAnimationFrame(settle);
  }

  function stop() {
    playing = false;
    cancelAnimationFrame(raf);
    pointer = brake = null;
    keys.clear();
    if (!flight?.result) audio.quiet();
  }

  function resume() {
    sheet.close();
    audio.start();
    syncSound();
    canvas.focus({ preventScroll: true });
    playing = true;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function launch() {
    stop();
    flight = new Flight(level);
    chart.puffs.length = 0;
    stopUntil = 0;
    root.dataset.view = 'flight';
    el('home').hidden = true;
    el('instruments').hidden = el('pause').hidden = el('guide').hidden = el('brake').hidden = false;
    rail.replaceChildren(...flight.bodies.map((body, i) => {
      const dot = document.createElement('i');
      dot.title = body.name;
      dot.style.left = 100 * i / (flight.bodies.length - 1) + '%';
      return dot;
    }));
    paint();
    resume();
    audio.tone(120, 320, .56, .22);
  }

  function home() {
    stop();
    audio.quiet();
    flight = null;
    sheet.close();
    root.dataset.view = 'home';
    el('home').hidden = false;
    el('instruments').hidden = el('pause').hidden = true;
    el('guide').hidden = false;
    el('launch').focus({ preventScroll: true });
  }

  function dismiss() {
    if (flight?.result) home();
    else if (flight) resume();
    else sheet.close();
  }

  function showSheet(mode) {
    stop();
    const guide = mode === 'guide';
    const done = !!flight?.result;
    const win = mode === 'delivered';
    const next = win && level + 1 < RUNS.length;
    setText(el('code'), 'Run 0' + (level + 1) + ' / ' + RUNS[level].name);
    setText(el('heading'), {
      guide: 'How to play', paused: 'Flight paused', delivered: 'Cargo delivered',
      caught: 'Intercepted', missed: 'Window closed',
    }[mode]);
    el('brief').hidden = !guide;
    el('note').hidden = guide;
    if (!guide) {
      const note = {
        paused: 'Stay inside blue shadows to shake customs. Dock in the gold ring before time runs out.',
        delivered: 'Black ice unloaded at Mars in ' + flight.time.toFixed(1) + 's.\n' +
          flight.breaks + ' locks broken. Longest scan: ' + tenth(flight.worst) + 's.',
        caught: 'Five seconds in sunlight. Orbital customs seized your black ice.\nAim for a blue diamond to break the lock.',
        missed: 'The drop zone slipped out of the shadow of Mars. Your cargo is still on board.',
      };
      setText(el('note'), note[mode]);
    }
    setText(el('action'), !flight ? 'Launch run' : next ? 'Next run' : done ? 'Retry' : 'Resume');
    el('action').onclick = () => {
      if (next) alignment(level + 1);
      if (flight && !done) resume();
      else launch();
    };
    el('retry').hidden = !flight || (done && !next);
    el('homepage').hidden = !flight;
    sheet.showModal();
    sheet.scrollTop = 0;
    el('action').focus({ preventScroll: true });
  }

  const pause = () => { if (playing) showSheet('paused'); };
  const guide = () => showSheet('guide');
  el('manual').onclick = el('guide').onclick = guide;
  el('prev').onclick = () => alignment(level - 1);
  el('next').onclick = () => alignment(level + 1);
  el('pause').onclick = pause;
  el('close').onclick = dismiss;
  el('homepage').onclick = home;
  el('retry').onclick = el('launch').onclick = launch;
  el('sound').onclick = toggleSound;
  sheet.oncancel = event => { event.preventDefault(); dismiss(); };

  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || history.open || games.open) return;
    const code = event.code;
    // Flight controls take precedence over shortcuts (Colemak's physical S types R).
    if (playing && directions.has(code)) {
      if (code === 'Space' && event.target.closest('button, a')) return;
      event.preventDefault();
      if (!event.repeat) keys.add(code);
      return;
    }
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === 'm') return toggleSound();
    if (key === 'r' && flight) return launch();
    if (sheet.open && key === 'p' && flight && !flight.result) return resume();
    if (sheet.open) return;
    if ((key === '?' || key === '/') && !flight?.result) return guide();
    if (!flight) {
      if (code === 'ArrowLeft') alignment(level - 1);
      if (code === 'ArrowRight') alignment(level + 1);
      if (code === 'Enter' && event.target === document.body) launch();
    } else if (playing && (code === 'Escape' || key === 'p')) {
      event.preventDefault();
      pause();
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  document.querySelector('#history-trigger').addEventListener('click', () => {
    if (flight) stop();
  });
  history.addEventListener('close', () => {
    if (flight && !sheet.open) showSheet(flight.result || 'paused');
  });
  window.addEventListener('resize', () => { if (flight) paint(); });

  function plot(event) {
    const rect = canvas.getBoundingClientRect();
    flight.plot(chart.view.point(event.clientX - rect.left, event.clientY - rect.top));
  }
  canvas.onpointerdown = event => {
    if (!playing || pointer != null || event.button !== 0) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    stopUntil = 0;
    plot(event);
  };
  canvas.onpointermove = event => {
    if (playing && event.pointerId === pointer) plot(event);
  };
  canvas.onlostpointercapture = event => {
    if (pointer === event.pointerId) pointer = null;
  };
  el('brake').onpointerdown = event => {
    if (!playing) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    brake = event.pointerId;
    stopUntil = flight.time + .14;
    flight.target = null;
  };
  el('brake').onlostpointercapture = () => { brake = null; };
  el('brake').onclick = () => {
    if (playing) {
      stopUntil = flight.time + .14;
      canvas.focus({ preventScroll: true });
    }
  };
  syncSound();
  el('launch').disabled = false;
}
