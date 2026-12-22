import { Race, heats, travel, clamp } from './race.js';
import { Course, loadArt } from './course.js';
import { printResults } from './print.js';
import { Sound } from './sound.js';

const number = i => '0' + (i + 1);
const signed = ms => (ms > 0 ? '+' : ms < 0 ? '−' : '') + Math.abs(ms);
const recordKey = index => 'dead-heat:best:' + index;

function storedBest(index) {
  try {
    const value = localStorage.getItem(recordKey(index));
    if (value !== null && /^\d{1,4}$/.test(value)) return Number(value);
  } catch { /* Private storage can be unavailable. */ }
  return null;
}

function write(element, value) {
  if (element.textContent === value) return;
  // Keep the countdown and split text nodes stable. Replacing them every
  // frame invalidates ancestor :has() selectors across the entire arcade.
  if (element.firstChild) element.firstChild.data = value;
  else element.textContent = value;
}

function makeLane(container, i) {
  const row = document.createElement('div');
  row.className = 'dh-lane';
  row.innerHTML = `
    <div class="dh-grip" role="slider" tabindex="0" aria-label="Lane ${i + 1} tape"
         aria-valuemin="-${travel}" aria-valuemax="${travel}" aria-valuenow="0">
      <svg viewBox="0 0 50 25" aria-hidden="true">
        <path d="m4 12.5 9-7v14zm42 0-9-7v14z"/>
        <path fill="none" stroke="currentColor" opacity=".8" stroke-width="2.2" d="M21 6v13M25 6v13M29 6v13"/>
      </svg>
    </div>
    <div class="dh-gap"><b>${number(i)}</b><strong></strong><small>ms</small></div>`;
  container.append(row);
  return { row, grip: row.querySelector('.dh-grip'), split: row.querySelector('strong') };
}

export async function mountHeat(root) {
  const el = name => document.getElementById('dh-' + name);
  const canvas = el('view'), start = el('start'), course = el('course');
  const modal = el('modal'), slip = el('print');
  const history = document.getElementById('history-dialog');
  const games = document.getElementById('games-menu');
  const dialogs = [history, games, modal];
  const blocked = () => document.hidden || dialogs.some(d => d.open);
  const focus = () => canvas.focus({ preventScroll: true });
  const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = new Sound();
  const art = await loadArt();
  const scene = new Course(canvas, course, art);
  const lanes = [0, 1, 2, 3].map(i => makeLane(el('lanes'), i));
  const label = start.querySelector('span');
  const best = heats.map((_, i) => storedBest(i));

  let race = new Race();
  let frame = 0, last = null, clock = 0;
  let drag = null, held = null, recorded = false;
  let still = prefersStill.matches;

  function release() {
    if (drag && course.hasPointerCapture(drag.id)) course.releasePointerCapture(drag.id);
    held = drag = null;
    race.release();
  }

  function record() {
    if (race.result === 'snapped') return;
    const { index, spread } = race;
    const saved = storedBest(index);
    best[index] = Math.min(best[index] ?? Infinity, saved ?? Infinity, spread);
    if (saved === null || best[index] < saved) {
      try { localStorage.setItem(recordKey(index), best[index]); } catch { /* Keep the session best. */ }
    }
  }

  function report() {
    const tie = race.result === 'tie', torn = race.result === 'snapped';
    const [leader, , , lastLane] = race.order;
    const late = race.gap(lastLane) >= -race.gap(leader);
    const correction = late ? number(lastLane) + ' left' : number(leader) + ' right';
    const next = race.index + 1 < heats.length;
    const target = 'target ≤\u00a0' + race.heat.limit + '\u00a0ms';
    write(el('event'), 'Heat ' + number(race.index) + ' / ' + race.heat.name);
    write(el('record'), torn ? 'No time' : 'Best ' + best[race.index] + ' ms');
    write(el('verdict'), torn ? 'Tape snapped' : tie ? 'Four-way tie!' : 'One left out');
    write(el('report'), torn ? 'Let go as soon as the threads turn red. The tape stays put while it cools.' :
      race.spread + '\u00a0ms spread · ' + target + '. ' +
      (tie ? 'All four share first place.' : number(lastLane) + ' missed the stand. Pull ' + correction + '.'));
    write(el('again'), tie ? next ? 'Next heat' : 'Race again' : 'Retry heat');
    el('replay').hidden = torn;
    write(el('replay'), tie ? 'Retry heat' : 'Clear tape');
    slip.hidden = false;
    printResults(el('photo'), el('stand'), race, art);
    if (root.contains(document.activeElement) || document.activeElement === document.body) {
      el('again').focus({ preventScroll: true });
    }
  }

  function display() {
    const { zero, scale, lane } = scene.layout;
    const danger = race.load >= 1;
    const ready = race.spread <= race.heat.limit;
    const active = race.running;
    root.toggleAttribute('data-running', active);
    if (race.result && !root.dataset.result) root.dataset.result = race.result;
    lanes.forEach(({ row, grip, split }, i) => {
      const gap = race.gap(i);
      const selected = race.lane === i;
      const x = zero + race.pull[i] * scale;
      if (Math.abs(parseFloat(grip.style.left) - x) > .005 || !grip.style.left) grip.style.left = x + 'px';
      if (grip.getAttribute('aria-valuenow') !== String(race.pull[i])) {
        grip.setAttribute('aria-valuenow', race.pull[i]);
      }
      if (split.textContent !== signed(gap)) {
        write(split, signed(gap));
        grip.setAttribute('aria-valuetext', signed(gap) + ' ms gap');
      }
      row.toggleAttribute('data-selected', selected);
      row.toggleAttribute('data-pulling', selected && !!race.grip);
      if (selected && race.grip) row.style.setProperty('--load', Math.min(race.load, 1).toFixed(2));
      row.toggleAttribute('data-danger', selected && danger);
      row.toggleAttribute('data-crossed', race.crossing[i] !== null);
      row.toggleAttribute('data-set', !gap || ready);
    });
    const warning = el('warning');
    warning.toggleAttribute('hidden', !danger);
    if (danger) {
      warning.style.left = zero + race.pull[race.lane] * scale + 'px';
      warning.style.top = (race.lane + .5) * lane + 'px';
    }
    el('meter').toggleAttribute('data-aligned', ready);
    el('coach').toggleAttribute('data-warning', !!danger);
    write(el('spread'), String(race.spread));
    write(el('best'), best[race.index] === null ? '' : 'Best ' + best[race.index]);
    const show = race.result && (still || race.after >= 820);
    if (show && slip.hidden) report();
    el('pause').toggleAttribute('disabled', !active);
    start.toggleAttribute('disabled', !!race.result && !show);
    write(label, active ? (race.remaining < 0 ? '+' : '') + Math.ceil(Math.abs(race.remaining)) + ' ms' :
      race.result ? el('again').textContent : 'Start heat');
    const action = active ? 'Pause heat' : label.textContent;
    if (start.getAttribute('aria-label') !== action) start.setAttribute('aria-label', action);

    const tip = danger ? 'Release now!' : race.result ? race.result === 'snapped' ? 'Tape snapped' : 'Photo finish' :
      ready ? active ? 'In the tie window!' : 'Lined up. Start the heat!' :
      active ? 'Close the gaps to 0 ms' : 'Drag the grips to 0 ms';
    write(el('tip'), tip);
    write(el('note'), danger ? 'Let go or the tape will snap.' :
      race.result ? race.result === 'snapped' ? 'Try shorter pulls.' : 'First to last: ' + race.spread + ' ms' :
      ready && race.index ? race.heat.tip : 'Pull left for +, right for −. Release on red.');
  }

  function request() {
    if (!frame && !blocked()) frame = requestAnimationFrame(tick);
  }

  function advance() {
    const now = performance.now();
    const dt = last === null ? 0 : Math.max(0, now - last);
    last = now;
    clock += dt;
    race.advance(dt);
    if (!race.grip && (drag || held)) release();
    if (!recorded && race.result) {
      recorded = true;
      record();
      sound.finish(race.result);
    }
  }

  function tick() {
    frame = 0;
    if (blocked()) return;
    advance();
    scene.draw(race, clock, still);
    display();
    sound.update(race);
    if (race.result ? !still && race.after < 1350 :
      !still || race.running || race.grip || race.tension >= .3 || race.fatigue) request();
  }

  function reset(index = race.index, keep = false) {
    release();
    modal.close();
    slip.hidden = true;
    delete root.dataset.result;
    const previous = race;
    race = new Race(index);
    recorded = false;
    if (keep) race.pull = previous.pull.slice();
    write(el('round'), 'Heat ' + number(index) + ' / 03');
    write(el('name'), race.heat.name);
    write(el('limit'), '≤ ' + race.heat.limit + ' ms');
    last = null;
    request();
  }

  function again() {
    if (race.result === 'tie') reset((race.index + 1) % heats.length);
    else reset(race.index, race.result === 'miss');
    focus();
  }

  function panel(view) {
    if (history.open || games.open || race.result && slip.hidden) return;
    const list = view === 'heats', help = view === 'help';
    write(el('heading'), list ? 'Select heat' : help ? 'How to play' : 'Heat paused');
    el('guide').hidden = el('controls').hidden = !help;
    el('options').hidden = list;
    el('heats').hidden = !list;
    write(el('continue'), race.running ? 'Resume' : 'Back to track');
    if (list) {
      el('heats').replaceChildren(...heats.map((heat, i) => {
        const button = document.createElement('button');
        button.innerHTML = `<b>${number(i)} / ${heat.name}</b><span>≤ ${heat.limit} ms</span>
          <small>${heat.tip}</small>`;
        if (race.index === i) button.setAttribute('aria-current', 'true');
        button.onclick = () => { reset(i); focus(); };
        return button;
      }));
    }
    modal.showModal();
    modal.scrollTop = 0;
  }

  function go() {
    if (race.result) {
      if (!slip.hidden) again();
    } else if (race.running) panel('pause');
    else {
      advance();
      race.launch();
      request();
    }
  }

  function motion(value) {
    still = value;
    root.toggleAttribute('data-still', still);
    el('motion').setAttribute('aria-pressed', still);
    request();
  }

  function volume() {
    el('sound').setAttribute('aria-pressed', sound.toggle());
  }

  start.onclick = go;
  el('pause').onclick = () => panel('pause');
  el('sound').disabled = !window.AudioContext;
  el('sound').onclick = volume;
  el('reset').onclick = el('restart').onclick = () => { reset(); focus(); };
  el('again').onclick = again;
  el('replay').onclick = () => { reset(race.index, race.result === 'tie'); focus(); };
  el('help').onclick = () => panel('help');
  el('motion').onclick = () => motion(!still);
  el('heat').onclick = () => panel('heats');
  el('close').onclick = el('continue').onclick = () => modal.close();
  modal.addEventListener('click', event => {
    if (event.target !== modal) return;
    const r = modal.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right ||
        event.clientY < r.top || event.clientY > r.bottom) modal.close();
  });

  // Preserve native Space activation for keyboard-opened dialogs. The
  // history drawer explicitly restores its trigger even on Escape.
  function returnToTrack(event) {
    if (!event.detail || !event.target.closest('button') || modal.contains(event.target)) return;
    const open = dialogs.find(d => d.open);
    if (open) open.addEventListener('close', focus, { once: true });
    else focus();
  }
  root.addEventListener('click', returnToTrack);
  document.getElementById('history-trigger').addEventListener('click', returnToTrack);

  function pull(event) {
    if (blocked() || drag?.id !== event.pointerId) return;
    advance();
    if (!drag) return;
    const { scale } = scene.layout;
    const distance = event.clientX - drag.x;
    if (distance || drag.moved) {
      drag.moved = true;
      race.move(drag.start + distance / scale, clamp(5 / scale, 8, 48));
    }
    request();
  }

  course.addEventListener('pointerdown', event => {
    if (blocked() || race.result || event.button !== 0 || !event.isPrimary) return;
    advance();
    const y = event.clientY - course.getBoundingClientRect().top;
    const handle = lanes.findIndex(({ grip }) => grip.contains(event.target));
    const i = handle >= 0 ? handle : clamp(Math.floor(y / scene.layout.lane), 0, 3);
    if (!race.grab(i)) return;
    event.preventDefault();
    focus();
    drag = { id: event.pointerId, start: race.pull[i], x: event.clientX };
    course.setPointerCapture(event.pointerId);
    request();
  });
  course.addEventListener('pointermove', pull);
  course.addEventListener('pointerup', event => {
    pull(event);
    if (drag?.id === event.pointerId) release();
  });
  for (const name of ['pointercancel', 'lostpointercapture']) {
    course.addEventListener(name, event => {
      if (drag?.id === event.pointerId) release();
    });
  }
  lanes.forEach(({ grip }, i) => grip.addEventListener('focus', () => {
    race.select(i);
    request();
  }));

  const actions = new Set(['arrowleft', 'arrowright', 'a', 'd', 'arrowup', 'arrowdown',
    '1', '2', '3', '4', ' ', 'enter', 'p', 'escape', 'r', 'm', '?']);
  root.addEventListener('pointerdown', () => root.removeAttribute('data-tab'), true);
  window.addEventListener('keydown', event => {
    root.toggleAttribute('data-tab', event.key === 'Tab');
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey ||
        document.hidden || history.open || games.open) return;
    const key = event.key.toLowerCase();
    if (!actions.has(key)) return;
    if (modal.open) {
      if (!event.repeat && (key === 'p' || key === '?')) modal.close();
      if (!event.repeat && key === 'r') { reset(); focus(); }
      return;
    }
    const confirm = key === ' ' || key === 'enter';
    if (confirm && event.target.closest?.('button,a')) {
      if (event.repeat) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (event.repeat) return;
    advance();
    if (confirm) go();
    else if (key === 'm' && !el('sound').disabled) volume();
    else if (key === 'r') { reset(); focus(); }
    else if (key === '?') panel('help');
    else if (key === 'p' || key === 'escape') {
      if (race.running) panel('pause');
    } else if (!race.result && !race.grip) {
      const slider = lanes.findIndex(({ grip }) => grip === event.target);
      if (slider !== -1) race.select(slider);
      else focus();
      const up = key === 'arrowup', down = key === 'arrowdown';
      if (up || down) race.cycle(down ? 1 : -1);
      else if (Number(key)) race.select(Number(key) - 1);
      else if (race.grab(race.lane, key === 'arrowleft' || key === 'a' ? -1 : 1)) {
        held = event.code || key;
      }
      if (slider !== -1 && race.lane !== slider) lanes[race.lane].grip.focus({ preventScroll: true });
    }
    request();
  });

  window.addEventListener('keyup', event => {
    if ((event.code || event.key.toLowerCase()) === held) {
      advance();
      release();
      request();
    }
  });

  function suspend() {
    release();
    last = null;
    sound.silence(blocked());
    if (blocked()) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else request();
  }

  for (const dialog of dialogs) {
    new MutationObserver(suspend).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  document.addEventListener('visibilitychange', suspend);
  window.addEventListener('blur', () => {
    release();
    if (race.running && !blocked()) panel('pause');
  });

  function resize() {
    scene.resize();
    const { zero, scale } = scene.layout;
    const width = scale * travel + 20;
    el('warp').style.left = zero - width + 'px';
    el('warp').style.width = width * 2 + 'px';
    if (!slip.hidden) printResults(el('photo'), el('stand'), race, art);
    request();
  }
  prefersStill.addEventListener('change', () => motion(prefersStill.matches));
  motion(still);
  reset();
  resize();
  new ResizeObserver(resize).observe(course);
  document.fonts.ready.then(resize);
}
