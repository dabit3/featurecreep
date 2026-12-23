import { band } from './band.js';
import { controls } from './controls.js';
import { clearance, finished, players, preview, routes, start, step, turnAt, turns, undo } from './march.js';
import { score } from './score.js';
import { street } from './street.js';

const numerals = ['I', 'II', 'III'];
const cm = n => Math.max(1, Math.round(n * 100)) + ' cm';
const direction = swing => swing > 0 ? 'right' : 'left';
const glass = (route, side) => route.shops[side < 0 ? 0 : 1] + ' window';

function shortHint(s, next) {
  if (finished(s)) return s.status === 'clear' || s.status === 'won' ? 'Route clear!' : 'Undo or retry';
  if (s.air.filter(air => air === 1).length > 1) return 'Undo for more air';
  if (next.out >= 0) return 'Rest the ' + players[next.out];
  if (next.side) return 'Steer ' + direction(-next.side) + '!';
  if (!s.beat) return 'Slide the rest, then Step';
  return 'Next: ' + players[s.selected] + ' · ' + Math.abs(turns[s.selected]) + '° ' + direction(turns[s.selected]);
}

function hint(s, next, marching) {
  if (s.status === 'won') return 'All three routes clear. Take a bow!';
  if (s.status === 'clear') return s.route.name + ' clear. The next route is faster.';
  if (finished(s)) return 'Undo a beat or retry the route.';
  if (s.air.filter(air => air === 1).length > 1) return 'Several players need air. Undo and share the rest sooner.';
  if (next.out >= 0) return players[next.out] + ' needs the rest now. One breath left!';
  if (next.side) return 'Watch the ' + glass(s.route, next.side) + '! Steer ' + direction(-next.side) + '.';
  if (!s.beat && !marching) return 'Slide the rest to share a breath. Step once or March at tempo.';
  const player = players[s.selected];
  const swing = turns[s.selected];
  const low = s.air.findIndex((air, i) => air <= 2 && i !== s.selected);
  if (low !== -1) return players[low] + ' has ' + s.air[low] + ' breaths left. Pass the rest soon.';
  return 'Next: ' + player + ' breathes and skips a step. Turn ' + Math.abs(swing) + '° ' + direction(swing) + '.';
}

function result(s) {
  switch (s.status) {
    case 'glass':
      return ['Mind the glass!', (s.side < 0 ? 'The tuba bell' : 'The clarinet') + ' hit the ' +
        glass(s.route, s.side) + '. Rest a player on the ' + direction(-s.side) + ' instead.', 'Undo beat'];
    case 'air':
      return ['Out of air!', players[s.out] + ' ran out of breath. Give them the rest a little earlier.', 'Undo beat'];
    case 'clear':
      return ['Corner cleared!', 'Closest call: ' + cm(s.closest) + '. Next up: ' + routes[s.stage + 1].name + '.', 'Next route'];
    case 'won':
      return ['Standing ovation!', 'Three routes, 72 beats and not a single broken window.', 'Play again'];
  }
}

export async function mountParade(root) {
  const part = name => root.querySelector('#omr-' + name);
  const art = {};
  await Promise.all([
    'bend', 'market', 'clocktower', 'bakery', 'florist', 'china', 'clocks', 'stone',
    'tuba', 'trombone', 'trumpet', 'clarinet', 'bass', 'treble',
  ].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  const town = street(part('town'), art);
  const sheet = score(root, art);
  const audio = band();
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const lights = [...part('pulse').children];
  const gap = part('gap');
  const clock = part('march');
  const label = clock.querySelector('span');
  const token = part('rest');
  const motion = part('reduce');
  const verdict = part('verdict');
  const dialogs = [...document.querySelectorAll('dialog')];
  let s = start();
  let marching = false;
  let due = 0;
  let last = -Infinity;
  let lastFrame = 0;
  let dirty = true;
  let scrolling = false;
  let next;
  const period = () => 60000 / s.route.bpm;

  function update() {
    const over = finished(s);
    next = over ? s : preview(s);
    const gapWidth = over ? Math.min(...clearance(s.route, s)) : next.closest;
    const beat = over ? s.beat - 1 : s.beat;
    const turn = turnAt(s, beat);
    const nextTurn = turnAt(s, beat + 4);
    part('stage').textContent = numerals[s.stage];
    part('route').textContent = s.route.name;
    part('count').textContent = (beat + 1) + ' / ' + s.length;
    part('bpm').textContent = s.route.bpm + ' BPM';
    part('road').textContent = turn ? (turn > 0 ? 'Right bend' : 'Left bend') : 'Straight';
    part('arrow').setAttribute('d', turn ? 'M6 23V12q0-5 5-5h11m-5-5 5 5-5 5' : 'M13 23V3M6 10l7-7 7 7');
    part('arrow').style.transform = turn < 0 ? 'scaleX(-1)' : '';
    const upcoming = beat + 4 >= s.length ? 'Finish' : nextTurn ? (nextTurn > 0 ? 'Right' : 'Left') : 'Straight';
    part('ahead').textContent = over ? (s.side || s.out >= 0 ? 'Stopped' : 'Finished')
      : upcoming + ' in ' + (4 - beat % 4);
    lights.forEach((el, i) => el.classList.toggle('omr-lit', i === beat % 4));
    gap.querySelector('b').textContent = next.side ? 'Crash!' : cm(gapWidth);
    gap.classList.toggle('omr-danger', gapWidth < .15 || !!next.side);
    part('hint').textContent = hint(s, next, marching);
    part('hint').dataset.short = shortHint(s, next);
    part('hint').classList.toggle('omr-danger', !!next.side || next.out >= 0);
    part('undo').disabled = !s.history.length;
    part('step').disabled = over || marching;
    clock.disabled = over;
    clock.setAttribute('aria-pressed', String(marching));
    label.textContent = marching ? 'Pause' : 'March';
    if (over) {
      const [title, reason, action] = result(s);
      part('chapter').textContent = 'Route ' + numerals[s.stage] + ' · ' + s.route.name;
      part('result').textContent = title;
      part('why').textContent = reason;
      part('next').textContent = action;
    } else {
      verdict.hidden = true;
    }
    sheet.update(s);
    dirty = true;
  }

  function pause() {
    audio.hush();
    marching = false;
    update();
  }

  function playBeat(now) {
    audio.play(s);
    step(s);
    last = now;
    scrolling = !motion.checked;
    if (finished(s)) {
      marching = false;
      release();
      audio.result(s);
    }
    update();
  }

  function dispatch(action) {
    if (action === 'sound') {
      part('sound').setAttribute('aria-pressed', String(audio.toggle()));
      return;
    }
    if (action === 'help') return part('book').showModal();
    if (action === 'pause') return pause();
    if (action === 'space') {
      if (marching) return pause();
      action = finished(s) ? 'next' : 'step';
    }
    if (action === 'next') {
      if (!finished(s)) return;
      action = s.status === 'clear' ? 'advance' : s.status === 'won' ? 'reset' : 'undo';
    }
    if (['retry', 'repeat', 'reset', 'advance', 'undo'].includes(action)) {
      release();
      if (action === 'reset') part('book').close();
      if (action === 'undo') undo(s);
      else s = start(action === 'advance' ? s.stage + 1 : action === 'reset' ? 0 : s.stage);
      last = -Infinity;
      scrolling = false;
      return pause();
    }
    if (finished(s)) return;
    if (action === 'march') {
      if (marching) return pause();
      marching = true;
      due = performance.now() + period();
    } else if (action === 'step') {
      if (!marching) playBeat(performance.now());
      return;
    } else {
      const index = typeof action === 'number' ? action : s.selected + (action === 'up' ? -1 : 1);
      if (index === s.selected || index < 0 || index > 3) return;
      s.selected = index;
    }
    update();
  }

  const release = controls(root, dispatch, town.hit, pause);
  function adjustMotion(reduced) {
    motion.checked = reduced;
    root.classList.toggle('omr-still', reduced);
    dirty = true;
  }
  adjustMotion(preference.matches);
  preference.addEventListener('change', () => adjustMotion(preference.matches));
  motion.addEventListener('change', () => adjustMotion(motion.checked));

  function resize() {
    town.resize();
    sheet.resize();
    update();
    // Resizing clears the canvas even when a dialog has paused the frame loop.
    paint(lastFrame);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(part('town'));
  observer.observe(part('music'));
  resize();

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || dialogs.some(dialog => dialog.open)) return;
    if (marching && now >= due) {
      playBeat(now);
      due = Math.max(due + period(), now + period() * .85);
    }
    paint(now);
  }

  function paint(now) {
    const age = Math.max(0, now - last);
    const progress = motion.checked ? 1 : Math.min(1, age / (period() * .6));
    if (finished(s) && verdict.hidden && (motion.checked || age > 540)) verdict.hidden = false;
    if (scrolling) {
      const scroll = motion.checked ? 0 : Math.max(0, 1 - age / 205) ** 3;
      sheet.paint(s, scroll);
      scrolling = scroll > 0;
    }
    if (!dirty && !marching && progress === 1 && (motion.checked || now - lastFrame < 50)) return;
    lastFrame = now;
    dirty = false;
    const tick = marching ? Math.max(0, 1 - (due - now) / period()) : 0;
    token.style.filter = marching && !motion.checked ? 'brightness(' + (1 + .4 * tick ** 4) + ')' : '';
    town.draw(s, next, progress, motion.checked ? 0 : now / 1000, tick);
  }
  requestAnimationFrame(frame);
}
