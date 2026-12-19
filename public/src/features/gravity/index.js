import { ceiling, clamp, clock, dawn, drop, lift, localMinute, planets, Round } from './round.js';
import { createView, loadArt } from './view.js';

const $ = selector => document.querySelector(selector);
const el = id => document.getElementById('gravity-' + id);
const format = n => n.toLocaleString('en-US');
const names = { cow: 'cow', truck: 'pickup', tractor: 'tractor', lake: 'lake' };

function write(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function instructions(round, touch) {
  const { t, phase, hit } = round;
  if (t < lift) return 'Gravity clocks out in ' + Math.ceil(lift - t) + '…';
  if (t < lift + 2) return '5 PM · Liftoff!';
  if (t < 11) return touch ? 'Drag to fly or tap a gem' : 'Fly with WASD or the arrow keys';
  if (t < 17) return 'Pulse pulls in nearby gems';
  if (t < 24) return 'Climb for blue gems · 4× value';
  if (t > dawn - 6 && t < dawn) return 'Sunrise · Start looking for a clear landing';
  if (phase === 'dawn') {
    const seconds = Math.ceil(drop - t) + 's';
    if (round.hazard) return 'Dodge the ' + names[round.hazard.kind] + '! · ' + seconds;
    if (t < dawn + 4) return 'Pink gems under cows · 150 each';
    return (round.y < 0.15 ? 'Clear landing' : 'Land outside red for +250') + ' · ' + seconds;
  }
  if (phase === 'fall') {
    if (hit) return 'Flattened by a ' + names[hit] + ' · Half your loot spilled';
    return round.landed ? 'Safe landing · +250' : 'Gravity is back!';
  }
  return '';
}

function soundboard(button) {
  let context;
  function tone(hz, duration, delay = 0, volume = 0.06) {
    if (!context || context.state !== 'running') return;
    const start = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(context.destination);
    osc.start(start);
    osc.stop(start + duration);
  }
  button.hidden = !window.AudioContext;
  button.addEventListener('click', async () => {
    context ??= new AudioContext();
    const on = button.getAttribute('aria-pressed') !== 'true';
    if (on) await context.resume();
    else await context.suspend();
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? 'Mute sound' : 'Enable sound');
    if (on) tone(659, 0.3);
  });
  return e => {
    if (e.type === 'night') [330, 494, 659].forEach((hz, i) => tone(hz, 1, i * 0.13));
    if (e.type === 'pulse') tone(147, 0.4);
    if (e.type === 'catch') tone(e.value >= 40 ? 1318 : 880, 0.23, 0, 0.034);
    if (e.type === 'dawn') [784, 659, 494].forEach((hz, i) => tone(hz, 0.9, i * 0.25));
    if (e.type === 'fall') { tone(220, 1.6); tone(329, 1.6); }
    if (e.type === 'impact') tone(70, 0.42, 0, 0.017);
  };
}

function controls(canvas, view, active) {
  const keys = new Set();
  const stick = $('.gravity-stick');
  const pulse = el('pulse');
  let drag, target, pressed = false;
  function reset() {
    keys.clear();
    drag = target = null;
    pressed = false;
    stick.hidden = true;
  }
  const directions = ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];
  window.addEventListener('keydown', event => {
    if (!active() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (directions.includes(event.code)) {
      target = null;
      keys.add(event.code);
    } else if (event.code === 'Space') {
      if (event.target.matches('button:focus-visible, a:focus-visible') && event.target !== pulse) return;
      if (!event.repeat) pressed = true;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  pulse.addEventListener('click', () => { pressed = true; });
  canvas.addEventListener('pointerdown', e => {
    if (!active() || drag || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    target = null;
    stick.style.left = e.clientX + 'px';
    stick.style.top = e.clientY + 'px';
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const length = Math.hypot(dx, dy);
    if (stick.hidden && length < 6) return;
    const scale = Math.max(32, length);
    drag.axes = { x: dx / scale, y: -dy / scale };
    stick.hidden = false;
    stick.firstElementChild.style.transform = 'translate(' + dx / scale * 32 + 'px,' + dy / scale * 32 + 'px)';
  });
  function release(e) {
    if (e.pointerId !== drag?.id) return;
    if (!drag.axes && e.type === 'pointerup') {
      target = view.target(e.clientX, e.clientY);
      target.y = clamp(target.y, 0, ceiling);
    }
    stick.hidden = true;
    drag = null;
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(event, release);
  function read(round) {
    const pulse = pressed;
    pressed = false;
    if (drag?.axes) return { ...drag.axes, pulse };
    if (target) {
      const x = target.x - round.x, y = target.y - round.y;
      if (Math.hypot(x, y) < 0.08) target = null;
      return { x: x * 0.55, y: y * 0.55, pulse };
    }
    const held = (arrow, key) => Number(keys.has(arrow) || keys.has(key));
    return {
      x: held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA'),
      y: held('ArrowUp', 'KeyW') - held('ArrowDown', 'KeyS'),
      pulse,
    };
  }
  return { reset, read };
}

export async function mountGravity() {
  const canvas = $('#pasture');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const view = createView(canvas, reduced);
  const playSound = soundboard(el('sound'));
  const map = el('map'), guide = el('guide');
  const history = $('#history-dialog'), games = $('#games-menu');
  const modal = () => guide.open || map.open || history.open || games.open;
  let round, planet, lastTime, redraw = true;
  const active = () => round && round.phase !== 'over' && !modal() && !document.hidden;
  const controlsState = controls(canvas, view, active);

  function hud() {
    const { phase, score, cooldown, chain, multiplier } = round;
    const phaseText = { day: 'Gravity in', night: 'Gravity out', dawn: 'Gravity due', fall: 'Gravity in' };
    write(el('phase'), phaseText[phase]);
    const label = clock(round.t);
    if (el('clock').textContent !== label) {
      const minute = localMinute(round.t);
      el('hour').style.transform = 'rotate(' + minute / 2 + 'deg)';
      el('minute').style.transform = 'rotate(' + minute * 6 + 'deg)';
      write(el('clock'), label);
    }
    write(el('score'), format(score));
    if (el('meter').value !== Math.min(planet.target, score)) el('meter').value = score;
    $('.gravity-earnings').classList.toggle('met', score >= planet.target);
    el('streak').hidden = chain < 2 || phase === 'fall';
    if (!el('streak').hidden) write(el('streak'), chain + ' streak · ×' + multiplier);
    const hint = el('hint');
    write(hint, instructions(round, touch.matches));
    hint.classList.toggle('warning', Boolean(phase === 'dawn' && round.hazard || round.hit));
    hint.classList.toggle('clear', phase === 'dawn' && !round.hazard && round.y < 0.15);
    el('pulse').disabled = !round.airborne || cooldown > 0;
    write($('#gravity-pulse span'), cooldown ? Math.ceil(cooldown) + 's' : 'Pulse');
  }

  function finish() {
    controlsState.reset();
    const { score, hit, adjustment, longest } = round;
    let best = score;
    try {
      const key = 'featurecreep.gravity.' + planet.id;
      best = Math.max(Number(localStorage.getItem(key)) || 0, score);
      localStorage.setItem(key, String(best));
    } catch { /* Play without storage in private browsing. */ }
    el('hud').hidden = el('pause').hidden = true;
    el('game').querySelector('.gravity-header').hidden = true;
    el('results').hidden = false;
    write(el('report'), planet.name + '  /  9:00 AM');
    write(el('verdict'), hit ? 'That left a dent.' : score >= planet.target ? 'Haul secured!' : 'Another night?');
    write(el('tally'), hit ? 'A ' + names[hit] + ' landed on you. You lost ' + format(-adjustment) + ' loot.'
      : adjustment ? 'Both boots down. Safe landing bonus +250.' : 'Clear of the drop. Land before 9 AM next time for +250.');
    write(el('total'), format(score) + ' / ' + format(planet.target));
    write(el('chain'), longest + ' gems');
    write(el('best'), format(best));
    el('replay').focus({ preventScroll: true });
  }

  function start() {
    controlsState.reset();
    view.reset();
    round = new Round(planet);
    el('game').classList.add('playing');
    el('game').querySelector('.gravity-header').hidden = false;
    el('intro').hidden = el('results').hidden = true;
    el('hud').hidden = el('pause').hidden = false;
    write(el('target'), '/ ' + format(planet.target));
    el('meter').max = planet.target;
    hud();
    lastTime = performance.now();
  }

  function home() {
    controlsState.reset();
    round = null;
    view.reset();
    el('game').classList.remove('playing');
    el('game').querySelector('.gravity-header').hidden = false;
    el('results').hidden = el('hud').hidden = el('pause').hidden = true;
    el('intro').hidden = false;
    redraw = true;
    el('start').focus({ preventScroll: true });
  }

  function help() {
    controlsState.reset();
    write($('#guide-title'), round ? 'Flight paused' : 'How to play');
    write(el('resume'), round ? 'Resume' : 'Got it');
    el('quit').hidden = !round;
    guide.showModal();
  }

  async function select(next) {
    el('start').disabled = el('world').disabled = true;
    write($('#gravity-start span'), 'Loading…');
    el('fallback').hidden = true;
    try {
      const art = await loadArt(next);
      view.setArt(art);
      planet = next;
      redraw = true;
      write($('#gravity-world span'), planet.name);
      for (const button of el('planets').children) {
        button.setAttribute('aria-pressed', String(button.dataset.planet === planet.id));
      }
    } catch (error) {
      if (!planet) throw error;
      el('fallback').hidden = false;
    }
    el('start').disabled = el('world').disabled = false;
    write($('#gravity-start span'), 'Play');
  }
  for (const option of planets) {
    const button = document.createElement('button');
    button.dataset.planet = option.id;
    button.style.setProperty('--sky', 'url("' + new URL('./art/' + option.id + '.webp', import.meta.url).href + '")');
    button.textContent = option.name;
    const description = document.createElement('small');
    description.textContent = option.climate + ' · Target ' + format(option.target);
    button.append(description);
    button.addEventListener('click', () => { map.close(); select(option); });
    el('planets').append(button);
  }
  el('world').addEventListener('click', () => map.showModal());
  el('help').addEventListener('click', help);
  el('pause').addEventListener('click', help);
  el('resume').addEventListener('click', () => guide.close());
  el('quit').addEventListener('click', () => { guide.close(); home(); });
  for (const dialog of [guide, map]) {
    dialog.querySelector('.gravity-close').addEventListener('click', () => dialog.close());
  }
  el('start').addEventListener('click', start);
  el('replay').addEventListener('click', start);
  el('home').addEventListener('click', home);
  $('#history-trigger').addEventListener('click', controlsState.reset);
  for (const dialog of [history, guide]) {
    dialog.addEventListener('close', () => {
      if (active()) canvas.focus({ preventScroll: true });
    });
  }
  window.addEventListener('keydown', event => {
    if (event.code === 'Escape' && active()) {
      event.preventDefault();
      help();
    }
  });
  window.addEventListener('blur', controlsState.reset);
  document.addEventListener('visibilitychange', () => {
    lastTime = performance.now();
    if (document.hidden && round && round.phase !== 'over' && !modal()) help();
  });
  window.addEventListener('resize', () => { view.resize(); redraw = true; });
  reduced.addEventListener('change', () => { redraw = true; });

  function frame(now) {
    const dt = clamp((now - lastTime) / 1000, 0, 0.25);
    lastTime = now;
    if (active()) {
      round.step(dt, controlsState.read(round));
      for (const event of round.events) {
        view.event(event);
        playSound(event);
      }
      round.events.length = 0;
      view.game(round, dt);
      if (round.phase === 'over') finish();
      else hud();
    } else if (redraw && round) {
      view.game(round, 0);
    } else if (!round && (redraw || !reduced.matches && !modal())) {
      view.title(planet, dt);
    }
    redraw = false;
    requestAnimationFrame(frame);
  }
  await select(planets[0]);
  lastTime = performance.now();
  requestAnimationFrame(frame);
}
