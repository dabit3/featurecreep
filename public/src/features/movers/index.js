import { GOLD, HZ, paths, remaining, startMove, step, swap, turn } from './carry.js';
import { jobs } from './plans.js';
import { Scan, loadArt } from './scene.js';
import { advice, makeDesk } from './dispatch.js';
import { controls } from './controls.js';
import { createSound } from './audio.js';

function displayTime(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function mountMovers(root) {
  const el = name => root.querySelector('#im-' + name);
  const field = el('field'), canvas = el('scan'), jump = el('jump');
  const clock = el('clock'), hint = el('hint'), stats = el('stats');
  const left = el('left'), right = el('right'), brake = el('swap');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const audio = createSound();
  let scan, art, move, arcs;
  let selected = jobs[0];
  let index = 0, frameId, token = 0;
  let previous, time, accumulator, flight, release, seconds, bumps;
  const desk = makeDesk(root, { launch, home, resume });
  const pad = controls(root, {
    canPlay, pivot, sound, pause, restart: () => launch(index, true, move.plan),
    swap() {
      if (canPlay() && swap(move)) {
        audio.play('brake');
        canvas.focus({ preventScroll: true });
      }
    },
  });

  function canPlay() {
    return !!move && !desk.slip.open && (move.phase === 'ready' || move.phase === 'carry');
  }
  function pivot(direction) {
    if (canPlay() && turn(move, direction)) {
      audio.play('turn');
      canvas.focus({ preventScroll: true });
    }
  }
  function sound() {
    el('sound').setAttribute('aria-pressed', String(audio.toggle()));
    audio.play('on');
  }
  function stop() {
    cancelAnimationFrame(frameId);
    pad.clear();
    audio.roll(0);
  }
  function home() {
    token++;
    stop();
    move = null;
    desk.slip.close();
    root.classList.remove('playing');
    field.hidden = el('pause').hidden = true;
    el('cover').hidden = false;
    el('job').textContent = selected.name;
    el('start').focus({ preventScroll: true });
  }
  function resume() {
    desk.slip.close();
    canvas.focus({ preventScroll: true });
    previous = performance.now();
    frameId = requestAnimationFrame(frame);
  }
  function pause() {
    if (field.hidden || desk.slip.open) return;
    if (!move) return home();
    if (!canPlay()) return;
    stop();
    desk.pause(index, move.plan);
  }
  async function launch(next, retry = false, plan = jobs[next]) {
    const active = ++token;
    stop();
    move = null;
    audio.wake();
    desk.slip.close();
    index = next;
    selected = plan;
    field.hidden = el('pause').hidden = false;
    el('cover').hidden = true;
    root.classList.add('playing');
    jump.hidden = false;
    jump.querySelector('span').textContent = 'Connecting to Apt ' + plan.address;
    el('name').textContent = plan.name;
    try {
      const assets = await loadArt(plan);
      if (active !== token) return;
      art = assets;
      scan ??= new Scan(canvas);
      scan.resize();
    } catch {
      if (active === token) desk.error(index, plan);
      return;
    }
    move = startMove(plan);
    time = accumulator = release = bumps = 0;
    flight = retry || reduce.matches ? 2 : 0;
    seconds = plan.seconds;
    jump.hidden = true;
    clock.textContent = displayTime(seconds);
    clock.parentElement.classList.remove('late');
    stats.textContent = 'Apt ' + plan.address + ' · ' + Math.round(plan.gap * 100) + ' cm door';
    audio.play(flight ? 'brake' : 'flight');
    resume();
    if (document.hidden) pause();
  }
  function mark(button, arc) {
    const state = !arc ? '' : arc.clear ? 'clear' : 'blocked';
    button.dataset.arc = state;
    button.setAttribute('aria-description', !state ? '' : 'Turn ' + state);
  }
  function draw() {
    const next = paths(move, arcs);
    if (next !== arcs) {
      arcs = next;
      mark(left, arcs?.left);
      mark(right, arcs?.right);
    }
    const suggest = move.phase === 'ready' && index === 0 && move.pin !== GOLD ? 1 : 0;
    const direction = pad.preview() || suggest;
    const course = direction < 0 ? arcs?.left : direction > 0 ? arcs?.right : null;
    scan.draw(move, art, time, flight, release, course, reduce.matches);
    const message = flight < 1 ? 'Wormhole open. Next stop: Apt ' + move.plan.address + '.' : advice(move, touch.matches, arcs);
    if (hint.textContent !== message) hint.textContent = message;
    left.classList.toggle('pressed', move.pivot?.direction === -1);
    right.classList.toggle('pressed', move.pivot?.direction === 1);
    brake.classList.toggle('gold', move.pin === GOLD);
  }
  function frame(now) {
    const dt = Math.min(0.25, Math.max(0, (now - previous) / 1000));
    previous = now;
    time += dt;
    const input = pad.input();
    if (move.phase === 'carry' || input.x || input.y || reduce.matches) flight = 2;
    else flight = Math.min(2, flight + dt * 1.05);
    accumulator += dt;
    while (accumulator >= 1 / HZ) {
      step(move, input);
      accumulator -= 1 / HZ;
    }
    if (bumps !== move.dings) {
      bumps = move.dings;
      stats.textContent = 'Apt ' + move.plan.address + ' · ' + bumps + (bumps === 1 ? ' bump' : ' bumps');
      audio.play('bump');
    }
    const count = Math.ceil(remaining(move));
    if (seconds !== count) {
      seconds = count;
      clock.textContent = displayTime(count);
      clock.parentElement.classList.toggle('late', count <= 10);
      if (count > 0 && count <= 5) audio.play('tick');
    }
    const ended = move.phase === 'loaded' || move.phase === 'dawn';
    if (ended) {
      if (release === 0) audio.play(move.phase);
      release += dt;
    }
    audio.roll(ended ? 0 : move.pivot ? 0.8 : Math.hypot(move.vx, move.vy) / 2.7);
    draw();
    if (ended && release >= (reduce.matches || move.phase === 'dawn' ? 0.45 : 1.75)) {
      stop();
      desk.receipt(move, index);
      return;
    }
    frameId = requestAnimationFrame(frame);
  }

  el('start').addEventListener('click', () => launch(index, false, selected));
  el('address').addEventListener('click', () => desk.apartments(() => desk.slip.close()));
  el('help').addEventListener('click', () => desk.howTo(() => desk.slip.close()));
  el('sound').addEventListener('click', sound);
  el('pause').addEventListener('click', pause);
  window.addEventListener('blur', () => { if (move) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && move) pause(); });
  window.addEventListener('resize', () => {
    if (!move) return;
    scan.resize();
    draw();
  });
  loadArt(jobs[0]).catch(() => {}); // Warm up while the poster is visible; launch retries.
}
