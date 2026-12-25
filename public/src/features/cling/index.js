import { clamp, cycles, Dryer, radius } from './dryer.js';
import { action, direction, physical } from './controls.js';
import { makePorthole } from './porthole.js';
import { makeSound } from './sound.js';

const fixedStep = 1 / 120;
const scoreText = n => String(n).padStart(4, '0');
const clockText = seconds => '0:' + String(Math.ceil(seconds)).padStart(2, '0');
const storageKey = 'static-cling:records';

function records() {
  try {
    const { score, time } = JSON.parse(localStorage.getItem(storageKey)) || {};
    return { score: Number.isFinite(score) ? score : 0, time: time > 0 && Number.isFinite(time) ? time : null };
  } catch { return { score: 0, time: null }; }
}

function dial(marks) {
  const svg = 'http://www.w3.org/2000/svg';
  for (let sec = 0; sec <= 30; sec++) {
    const angle = (sec - 15) * 7.8;
    const mark = document.createElementNS(svg, 'path');
    mark.setAttribute('d', sec % 5 ? 'M99.3 29h1.4v5h-1.4z' : 'M98.7 29h2.6v9h-2.6z');
    mark.setAttribute('transform', 'rotate(' + angle + ' 100 100)');
    marks.append(mark);
    if (sec % 5) continue;
    const text = document.createElementNS(svg, 'text');
    const radians = angle * Math.PI / 180;
    text.setAttribute('x', 100 + Math.sin(radians) * 50);
    text.setAttribute('y', 106 - Math.cos(radians) * 50);
    text.textContent = sec;
    marks.append(text);
  }
}

function position({ x, y }) {
  const hour = Math.round(Math.atan2(x, -y) * 6 / Math.PI);
  return (hour > 0 ? hour : hour + 12) + ' o’clock';
}

export async function mountCling(root) {
  const el = Object.fromEntries([...root.querySelectorAll('[id^="cl-"]')].map(node => [node.id.slice(3), node]));
  const canvas = el.window;
  const dialogs = [el.manual, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const modal = () => dialogs.some(d => d.open);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const held = new Map();
  const sound = makeSound();
  const best = records();
  const view = await makePorthole(canvas, el.drum);
  const game = new Dryer(onEvent);
  const playing = () => ['playing', 'paired'].includes(game.phase);
  const finished = () => ['won', 'lost'].includes(game.phase);
  let previous = 0, lag = 0, nextThud = 0;
  let paused = false, pointer = null, fromKeyboard = true;
  let lastWeight, lastGrip, lastSecond;
  let lastDraw = 0;

  dial(el.marks);
  function announce(message) {
    el.news.textContent = message;
  }

  function read() {
    const { sock, mate, remaining } = game;
    announce('You: ' + position(sock) + ', ' + el.grip.textContent + '. Match: ' + position(mate)
      + (mate.buried ? ', buried. ' : ', clear. ') + el.percent.textContent + ' weight. ' + Math.ceil(remaining) + ' seconds.');
  }

  function releaseInput() {
    held.clear();
    pointer = null;
  }

  function syncSound() {
    sound.sync(game, paused || modal() || document.hidden);
  }

  function updateGauges() {
    const seconds = Math.ceil(game.remaining);
    if (lastSecond !== seconds) {
      el.clock.textContent = clockText(seconds);
      root.toggleAttribute('data-urgent', seconds <= 5);
      if (seconds <= 5 && seconds > 0) sound.event('tick');
      lastSecond = seconds;
    }
    el.needle.style.transform = 'rotate(' + (game.remaining - 15) * 7.8 + 'deg)';
    if (lastWeight !== game.weight) {
      const load = Math.min(game.weight, 100);
      el.meter.style.setProperty('--fill', load + '%');
      el.meter.setAttribute('aria-valuenow', load);
      el.percent.textContent = load + '%';
      root.toggleAttribute('data-heavy', load >= 70);
      lastWeight = game.weight;
    }
    const grip = game.phase === 'paired' || game.phase === 'won' ? 'Matched!' :
      !game.sock.grip ? 'Falling' : game.weight >= 100 ? 'Overloaded' : game.linedUp ? 'Shake now!'
      : game.weight >= 70 ? 'Weak grip' : game.weight ? 'Clinging' : 'Static grip';
    if (grip !== lastGrip) {
      el.grip.textContent = grip;
      el.shake.classList.toggle('cl-aligned', grip === 'Shake now!');
      lastGrip = grip;
    }
  }

  function updatePanel() {
    const ready = game.phase === 'ready';
    const phase = paused ? 'paused' : game.phase;
    root.dataset.phase = phase;
    el.start.hidden = !ready;
    el.scoreboard.hidden = ready;
    el.pause.disabled = !playing();
    el.pause.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    el.pause.title = (paused ? 'Resume' : 'Pause') + ' (P)';
    el.shake.disabled = paused || game.phase !== 'playing';
    el.name.textContent = game.cycle.name;
    const cycle = cycles.indexOf(game.cycle) + 1;
    el.cycle.textContent = 'Cycle ' + cycle + ' / 3';
    root.querySelectorAll('.cl-bulbs i').forEach((light, i) => light.classList.toggle('lit', i < cycle));
    el.score.textContent = scoreText(game.score);
    el.best.textContent = scoreText(best.score);
    if (!ready) {
      el.goal.textContent = finished() ? game.pairs + ' of 3 pairs found' :
        game.phase === 'paired' ? 'Nice catch!' : 'Shake above the heart to fall!';
    }
    el.finish.hidden = !paused && !finished();
    if (!el.finish.hidden) {
      el.result.textContent = paused ? 'Paused' : game.phase === 'won' ? 'Matched Pair!' : 'Cycle Ended — Still Single';
      el.stats.textContent = game.score + ' points · ' + game.time.toFixed(2) + ' s';
      el.record.textContent = 'Best: ' + best.score + (best.time ? ' · Fastest: ' + best.time.toFixed(2) + ' s' : '');
      el.again.textContent = paused ? 'Resume' : 'Try again';
      if (!modal() && !document.hidden) el.again.focus({ preventScroll: true });
      announce(el.result.textContent + '. ' + el.stats.textContent);
    }
    updateGauges();
  }

  function onEvent(name) {
    view.event(name, game, motion.matches);
    sound.event(name);
    if (['start', 'cycle'].includes(name)) {
      nextThud = game.time + .49;
      announce(game.cycle.name + '. Climb above the heart and shake to fall.');
    } else if (name === 'match') {
      const saved = records();
      best.score = Math.max(best.score, saved.score, game.score);
      if (saved.time) best.time = Math.min(best.time ?? Infinity, saved.time);
      if (game.pairs === cycles.length) best.time = Math.min(best.time ?? Infinity, game.time);
      try { localStorage.setItem(storageKey, JSON.stringify(best)); } catch { /* Session best only. */ }
      announce('Pair ' + game.pairs + ' matched. Score ' + game.score + '.');
    } else if (name === 'cling') {
      announce(game.weight >= 100 ? 'Overloaded! Shake to drop.' : 'Weight ' + game.weight + '%.');
    } else if (name === 'buried') announce('Your match is buried at ' + position(game.mate) + '.');
    else if (name === 'slip') announce('Too heavy! You slipped.');
    else if (name === 'shake') announce('Shaken free. Falling.');
    if (['start', 'cycle', 'match', 'win', 'buzzer'].includes(name)) {
      if (name !== 'start') releaseInput();
      updatePanel();
    }
  }

  function start() {
    paused = false;
    lag = previous = 0;
    releaseInput();
    sound.unlock();
    if (game.phase !== 'ready') game.reset();
    syncSound();
    game.start();
    canvas.focus({ preventScroll: true });
  }

  function pause(value) {
    if (!playing() || value === paused) return;
    paused = value;
    previous = 0;
    releaseInput();
    syncSound();
    updatePanel();
    if (!paused) canvas.focus({ preventScroll: true });
  }

  function shake() {
    if (paused || modal()) return;
    sound.unlock();
    game.shake();
    updateGauges();
  }

  function toggleSound() {
    const muted = sound.toggle();
    el.sound.setAttribute('aria-pressed', String(muted));
    el.sound.title = muted ? 'Unmute (M)' : 'Mute (M)';
    syncSound();
  }

  function modalChange() {
    previous = 0;
    releaseInput();
    syncSound();
  }

  function help() {
    el.manual.showModal();
    modalChange();
  }

  el.start.addEventListener('click', start);
  el.again.addEventListener('click', () => paused ? pause(false) : start());
  el.pause.addEventListener('click', () => pause(!paused));
  el.help.addEventListener('click', help);
  el.sound.addEventListener('click', toggleSound);
  // Touching Shake with a second finger doesn't reliably produce a click.
  let touchAt = -Infinity;
  el.shake.addEventListener('touchend', event => {
    const { clientX, clientY } = event.changedTouches[0];
    if (el.shake.disabled || !el.shake.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    touchAt = performance.now();
    shake();
  }, { passive: false });
  el.shake.addEventListener('click', event => {
    if (!event.detail || performance.now() - touchAt > 550) shake();
  });
  for (const dialog of dialogs) {
    dialog.addEventListener('close', modalChange);
    new MutationObserver(modalChange).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  el.manual.addEventListener('click', event => {
    if (event.target !== el.manual) return;
    const { left, right, top, bottom } = el.manual.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) el.manual.close();
  });

  function aim(event) {
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width * 2 - 1) * radius;
    const y = ((event.clientY - box.top) / box.height * 2 - 1) * radius;
    game.aimAt(x, y);
  }

  document.addEventListener('pointerdown', () => { fromKeyboard = false; }, true);
  canvas.addEventListener('pointerdown', event => {
    if (pointer !== null || event.button !== 0 || paused || modal() || finished()) return;
    event.preventDefault();
    if (game.phase === 'ready') start();
    canvas.focus({ preventScroll: true });
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    aim(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer === event.pointerId) aim(event);
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (pointer === event.pointerId) pointer = null;
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') fromKeyboard = true;
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing || modal()) return;
    const command = action(event);
    if (!command) return;
    const key = physical(event);
    const activate = command === 'start' || command === 'shake';
    if (activate && event.repeat) {
      event.preventDefault();
      return;
    }
    if (activate && event.target.closest?.('button, a') &&
        (command === 'start' || fromKeyboard || paused || finished())) return;
    event.preventDefault();
    if (event.repeat || held.has(key)) return;
    if (command === 'help') return help();
    if (command === 'sound') return toggleSound();
    if (command === 'read') return read();
    if (command === 'retry') return start();
    if (command === 'pause') return pause(!paused);
    if (paused || finished()) {
      if (activate) paused ? pause(false) : start();
      return;
    }
    if (game.phase === 'ready') start();
    if (command === 'shake') return shake();
    if (command === 'start' || game.phase !== 'playing') return;
    canvas.focus({ preventScroll: true });
    held.set(key, command);
  });
  document.addEventListener('keyup', event => {
    if (held.delete(physical(event))) event.preventDefault();
  });
  function loseFocus() {
    releaseInput();
    if (!modal()) pause(true);
    syncSound();
  }
  window.addEventListener('blur', loseFocus);
  document.addEventListener('visibilitychange', () => document.hidden ? loseFocus() : syncSound());

  function repaint() {
    view.resize();
    view.draw(game, 0, motion.matches);
  }
  new ResizeObserver(repaint).observe(canvas);
  motion.addEventListener('change', repaint);
  function frame(now) {
    requestAnimationFrame(frame);
    if (paused || modal() || document.hidden || finished()) return;
    const dt = previous ? clamp((now - previous) / 1000, 0, .1) : 0;
    previous = now;
    if (game.phase === 'ready') {
      if (motion.matches || now - lastDraw < 60) return;
    } else {
      lag += dt;
      while (lag >= fixedStep) {
        game.step(fixedStep, direction(held, game.sock));
        lag -= fixedStep;
      }
      if (game.phase === 'playing' && game.time >= nextThud) {
        sound.event('thud');
        nextThud = game.time + .61 / game.cycle.pace;
      }
      updateGauges();
      syncSound();
    }
    view.draw(game, Math.min((now - lastDraw) / 1000, .1), motion.matches);
    lastDraw = now;
  }

  updatePanel();
  repaint();
  document.fonts.ready.then(repaint);
  el.start.disabled = false;
  root.setAttribute('aria-busy', 'false');
  requestAnimationFrame(frame);
}
