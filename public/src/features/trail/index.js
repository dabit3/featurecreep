import { Hike, STEPS } from './hike.js';
import { dailyTrail, dayNumber } from './trails.js';
import { Diorama } from './display.js';
import { ForestSound } from './sound.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pointer = event => ({ x: event.clientX, y: event.clientY });
const actions = {
  lay: ['Step', 'Tap a gold bootprint to drop a crumb.'],
  dive: ['Pinch', 'Pinch the crumbs together before the pigeon dives!'],
  escape: ['', 'There goes the biggest crumb!'],
  stolen: ['Try again', 'Too slow! Pinch the two crumbs as soon as the pigeon dives.'],
  change: ['', 'A crumb with wings!'],
  walk: ['', 'He follows the closest crumb.'],
  arrive: ['', 'Almost home…'],
  bell: ['Ring', 'Pull the brass bell to let him in.'],
  ring: ['', 'Ding-dong!'],
  lost: ['Retry flight', 'The pigeon ate it! Aim at the hiker for two flaps.'],
};

function label(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function dateLabel(day) {
  return new Date(day * 86400000).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function record(run) {
  const key = 'breadcrumb-trail:' + run.trail.day;
  let best = run.score;
  try {
    best = Math.max(best, Number(localStorage.getItem(key)) || 0);
    localStorage.setItem(key, best);
  } catch { /* Storage isn't required to play. */ }
  return best;
}

export function mountTrail(section, requested) {
  const $ = id => section.querySelector('#bt-' + id);
  const view = new Diorama(section);
  const canvas = view.canvas;
  const audio = new ForestSound();
  const begin = $('begin');
  const action = $('act');
  const actionText = action.querySelector('span');
  const mic = $('mic');
  const micText = mic.querySelector('span');
  const guide = $('guide');
  const rest = $('rest');
  const gentle = $('gentle');
  const feathers = Array.from($('feathers').children);
  const loaves = Array.from({ length: STEPS }, () => $('loaves').appendChild(document.createElement('i')));
  const touches = new Map();
  const menus = [guide, rest, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const paused = () => document.hidden || menus.some(menu => menu.open);
  let run;
  let lastPhase;
  let lastDisplay;
  let lastFrame = performance.now();
  let starting = false;
  let micPending = false;
  let pinchSpan = 0;
  let trail = dailyTrail();

  function scene(name) {
    section.dataset.scene = name;
    $('cover').hidden = name !== 'cover';
    $('brand').hidden = name === 'play';
    $('end').hidden = name !== 'won';
    for (const id of ['book', 'pause', 'pack', 'walk']) $(id).hidden = name !== 'play';
    if (name !== 'play') {
      (name === 'won' ? $('replay') : begin).focus({ preventScroll: true });
    } else canvas.focus({ preventScroll: true });
    canvas.style.cursor = 'default';
  }

  function resetTouch() {
    touches.clear();
    view.holds.clear();
    view.selected = null;
    view.pull = 0;
    pinchSpan = 0;
  }

  function stopListening() {
    audio.stopMic();
    micPending = false;
    mic.setAttribute('aria-pressed', 'false');
    label(micText, 'Use mic for claps');
  }

  function finish() {
    scene('won');
    const best = record(run);
    label($('end-route'), trail.name + ' · ' + dateLabel(trail.day));
    label($('grade'), '6 crumbs · ' + run.score + ' of 6 flaps on target');
    label($('best'), (run.score === 6 ? 'Perfect flight!' : 'Best: ' + best + '/6') +
      (run.retries ? ' · Retries: ' + run.retries : ' · No retries'));
  }

  function changePhase() {
    if (lastPhase === run.phase) return;
    lastPhase = section.dataset.phase = run.phase;
    resetTouch();
    if (run.phase !== 'fly') stopListening();
    if (run.phase === 'won') {
      finish();
      return;
    }
    const flying = ['fly', 'eat', 'lost'].includes(run.phase);
    $('wind').hidden = !flying;
    mic.hidden = run.phase !== 'fly' || !navigator.mediaDevices?.getUserMedia || !window.AudioContext;
    canvas.style.cursor = run.phase === 'bell' ? 'pointer' : 'default';
  }

  function hud() {
    changePhase();
    if (run.phase === 'won') return;
    const count = run.flaps.length;
    if (run.phase === 'fly') feathers[count].style.setProperty('--fill', run.beat);
    const display = [run.phase, run.dropped, count, run.heading, run.started].join(':');
    if (lastDisplay === display) return;
    lastDisplay = display;
    let [name, hint] = actions[run.phase] || ['', ''];
    if (run.phase === 'lay' && run.crumbs.length) hint = run.leg === 1
      ? 'One more step across the clearing.' : 'One more step. Get ready to pinch!';
    if (!$('wind').hidden) {
      const onTarget = run.heading === run.homeSide;
      if (run.phase === 'fly') {
        name = 'Clap';
        hint = !run.started ? 'Clap to turn toward the hiker.' :
          onTarget ? 'Hold steady. Watch the wind!' : 'Clap now! Turn away from the pigeon.';
      } else if (run.phase === 'eat') hint = run.goodFlaps >= 2 ? 'A bite for the hiker!' : 'A bite for the pigeon!';
      label($('beat'), count < 3 ? 'Flap ' + (count + 1) + ' of 3 · Land two' : run.goodFlaps + ' of 3 on target');
      feathers.forEach((feather, i) => {
        feather.style.setProperty('--fill', i < count ? 1 : i === count ? run.beat : 0);
        feather.classList.toggle('bt-miss', run.flaps[i] === false || (i === count && !onTarget));
      });
    }
    label($('count'), run.dropped + ' / 6');
    loaves.forEach((loaf, i) => loaf.classList.toggle('bt-filled', i < run.dropped));
    label($('hint'), hint);
    action.hidden = !name;
    label(actionText, name);
    if (action.dataset.action !== name.toLowerCase()) action.dataset.action = name.toLowerCase();
  }

  function cue(name, detail) {
    if (name !== 'clap' || !audio.stream) audio.cue(name, detail);
    view.cue(name, detail);
    if (!view.reduced && ['pinch', 'flap', 'bell'].includes(name)) navigator.vibrate?.(name === 'bell' ? [24, 72, 20] : 12);
  }

  async function start(day) {
    if (starting) return;
    starting = true;
    $('error').hidden = true;
    begin.setAttribute('aria-busy', 'true');
    label(begin.querySelector('span'), 'Packing…');
    try {
      trail = dailyTrail(day);
      await view.prepare(trail);
      view.load('supper', 'supper-tall').catch(() => {});
      stopListening();
      resetTouch();
      run = new Hike(trail, cue);
      run.gentle = gentle.checked;
      lastPhase = lastDisplay = null;
      label($('route'), trail.name);
      for (const node of section.querySelectorAll('.bt-date')) label(node, trail.name + ' · ' + dateLabel(day));
      scene('play');
      view.draw(run, 0);
      hud();
    } catch (error) {
      $('error').hidden = false;
      console.error(error);
    } finally {
      starting = false;
      begin.removeAttribute('aria-busy');
      label(begin.querySelector('span'), 'Start hike');
    }
  }

  function act() {
    if (starting || paused()) return;
    if (!run) return start(dayNumber());
    if (document.activeElement !== canvas) canvas.focus({ preventScroll: true });
    switch (run.phase) {
      case 'lay': run.step(); break;
      case 'dive': run.pinch(...run.crumbs); break;
      case 'fly': run.clap(); break;
      case 'stolen':
      case 'lost': run.retry(); break;
      case 'bell': run.ring(); break;
      case 'won': return start(trail.day);
    }
    hud();
  }

  begin.onclick = () => start(dayNumber());
  action.onclick = act;
  $('replay').onclick = () => start(trail.day);
  $('another').onclick = () => start(trail.day - 1);
  $('pause').onclick = () => rest.showModal();
  $('restart').onclick = () => {
    rest.close();
    start(trail.day);
  };
  $('leave').onclick = () => {
    rest.close();
    run = null;
    delete section.dataset.phase;
    scene('cover');
    view.draw(null, 0);
  };
  $('how').onclick = $('book').onclick = () => {
    const today = run?.trail ?? dailyTrail();
    label(guide.querySelector('.bt-date'), today.name + ' · ' + dateLabel(today.day));
    guide.showModal();
    guide.scrollTop = 0;
  };
  gentle.onchange = () => {
    if (run) {
      if (run.phase === 'dive' && run.gentle) run.age = Math.min(run.age, run.attackTime * .64);
      run.gentle = gentle.checked;
    }
  };
  $('sound').onclick = async () => $('sound').setAttribute('aria-pressed', String(await audio.toggle()));
  mic.onclick = async () => {
    if (audio.stream || micPending) return stopListening();
    micPending = true;
    label(micText, 'Cancel mic');
    try {
      await audio.start();
      if (micPending && await audio.listen()) {
        mic.setAttribute('aria-pressed', 'true');
        label(micText, 'Mic on · Turn off');
      }
    } catch {
      if (micPending) {
        stopListening();
        label(micText, 'Mic unavailable · Retry');
      }
    }
  };

  function down(e) {
    if (!run || paused() || e.button !== 0) return;
    if (run.phase === 'lay') {
      const step = view.hit(e, run.prints);
      if (step) run.step(step);
    } else if (run.phase === 'dive') {
      const crumb = view.hit(e, run.crumbs);
      if (!crumb || view.holds.has(crumb)) return;
      if (view.selected && view.selected !== crumb) return act();
      canvas.setPointerCapture(e.pointerId);
      const p = pointer(e);
      touches.set(e.pointerId, { crumb, p });
      view.holds.set(crumb, p);
      if (touches.size === 2) pinchSpan = distance(...view.holds.values());
    } else if (run.phase === 'bell') {
      const { x, y, scale } = view.hook;
      if (Math.abs(e.clientX - x) < 335 * scale && e.clientY > y - 70 * scale && e.clientY < y + 1140 * scale) {
        canvas.setPointerCapture(e.pointerId);
        touches.set(e.pointerId, { p: pointer(e) });
      }
    }
    hud();
  }

  function move(e) {
    if (!run || paused()) return;
    const touch = touches.get(e.pointerId);
    if (touch && run.phase === 'bell') {
      view.pull = Math.max(0, Math.min(1, (e.clientY - touch.p.y) / (view.hook.scale * 80)));
      if (view.pull === 1) act();
    } else if (touch?.crumb) {
      view.holds.set(touch.crumb, pointer(e));
      if (pinchSpan && distance(...view.holds.values()) < pinchSpan * .67) act();
    } else if (run.phase === 'lay') canvas.style.cursor = view.hit(e, run.prints) ? 'pointer' : 'default';
    else if (run.phase === 'dive') canvas.style.cursor = view.hit(e, run.crumbs) ? 'grab' : 'default';
  }

  function up(e) {
    const touch = touches.get(e.pointerId);
    if (!touch || paused()) return;
    if (run.phase === 'bell') return act();
    if (run.phase !== 'dive') return;
    const hit = view.hit(e, run.crumbs);
    if (hit && hit !== touch.crumb) return act();
    if (distance(pointer(e), touch.p) < 15 && !pinchSpan) view.selected = touch.crumb;
    view.holds.delete(touch.crumb);
    touches.delete(e.pointerId);
    pinchSpan = 0;
  }

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', resetTouch);
  canvas.addEventListener('contextmenu', event => event.preventDefault());

  window.addEventListener('keydown', event => {
    if (paused() || event.altKey || event.ctrlKey || event.metaKey) return;
    const code = event.code;
    if (code === 'Escape' && run && run.phase !== 'won') {
      event.preventDefault();
      if (!event.repeat) rest.showModal();
    } else if (code === 'KeyM' && !event.repeat) $('sound').click();
    else if (event.key === '?') $('book').click();
    else if (code === 'Space' || code === 'Enter') {
      if (event.target.closest('button,a') && event.target.matches(':focus-visible') &&
          event.target !== action && event.target !== begin) return;
      event.preventDefault();
      if (!event.repeat) act();
    }
  });

  function pauseInput() {
    resetTouch();
    stopListening();
  }
  const observer = new MutationObserver(() => { if (paused()) pauseInput(); });
  for (const menu of menus) observer.observe(menu, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseInput();
    lastFrame = performance.now();
  });
  window.addEventListener('pagehide', pauseInput);
  new ResizeObserver(() => {
    resetTouch();
    view.resize();
    view.draw(run, 0);
  }).observe(canvas);

  function frame(now) {
    const dt = Math.max(0, Math.min(.08, (now - lastFrame) / 1000));
    lastFrame = now;
    if (!paused()) {
      if (run && run.phase !== 'won') {
        if (run.phase === 'fly' && audio.heardClap(run.clock)) run.clap();
        run.advance(dt);
        hud();
      }
      view.draw(run, dt);
    }
    requestAnimationFrame(frame);
  }
  view.draw(null, 0);
  requestAnimationFrame(frame);
  if (requested) start(dayNumber());
  else view.prepare(trail).catch(() => {});
}
