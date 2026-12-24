import { acts, clamp, Lakon, numerals, steer } from './lakon.js';
import { Gamelan } from './gamelan.js';
import { createTheatre } from './theatre.js';

const directions = {
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  arrowup: [0, 1], w: [0, 1], arrowdown: [0, -1], s: [0, -1],
};

function write(element, text) {
  if (!element.firstChild) element.append(document.createTextNode(text));
  else if (element.firstChild.data !== text) element.firstChild.data = text;
}

// A second finger on a toolbar button doesn't always receive a compatibility
// click while the first is dragging. Do one in-bounds activation either way.
function touchButtons(container) {
  let lastTouch = -Infinity;
  container.addEventListener('touchend', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const touch = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
    event.preventDefault();
    lastTouch = performance.now();
    button.click();
  }, { passive: false });
  container.addEventListener('click', event => {
    if (event.detail && performance.now() - lastTouch < 500 && event.target.closest('button')) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  }, true);
  return () => performance.now() - lastTouch < 500;
}

export async function mountWayang(root) {
  const get = id => root.querySelector('#wy-' + id);
  const screen = get('kelir');
  const pad = get('pad');
  const rail = get('rail');
  const lamp = get('lamp');
  const flame = lamp.querySelector('.wy-flame');
  const deck = get('deck');
  const panel = get('dialog');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const theatre = await createTheatre(screen);
  const music = new Gamelan();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const held = new Map();
  const touched = touchButtons(root);
  const touchedFooter = touchButtons(document.querySelector('.site-footer'));
  const focusStage = () => screen.focus({ preventScroll: true });
  const blocked = () => panel.open || history.open || games.open || document.hidden;
  const running = () => game?.phase === 'playing';
  let game, pointer, menu, returnFocus, act = 0, guide = true;
  let lastTime = performance.now(), clock = 0, drawnCue, lastTick, pulse;

  function release() {
    held.clear();
    if (pointer !== undefined && pad.hasPointerCapture(pointer)) pad.releasePointerCapture(pointer);
    pointer = undefined;
    pulse?.cancel();
    lastTime = performance.now();
    music.silence();
  }

  function select(number) {
    act = number;
    write(get('act'), 'Act ' + numerals[act]);
    write(get('name'), acts[act].name);
    write(get('start').querySelector('span'), 'Begin Act ' + numerals[act]);
    get('choices').querySelectorAll('button').forEach((button, i) => {
      if (i === act) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  function showScene() {
    root.dataset.phase = game?.phase ?? 'title';
    get('cover').hidden = !!game;
    deck.hidden = get('pause').hidden = get('guide').hidden = !running();
    get('result').hidden = !game || running();
    if (game && !running()) {
      const won = game.phase === 'won';
      const dawn = game.phase === 'dawn';
      const last = act === acts.length - 1;
      const ending = won ? 'Moon stolen' : dawn ? 'Sunrise' : game.hit.part === 'Seal'
        ? 'Seal missed' : game.hit.part + ' clipped';
      const advice = won ? (last ? 'Three acts. The night is yours.' : 'You carried the moon through the last gate.')
        : dawn ? 'Dawn erased your shadow. Reach the moon sooner to leave time for the last gate.'
        : game.hint + (game.hit.part === 'Seal' ? '. Aim for the seal.' : '. Keep the red edge inside.');
      write(get('outcome'), 'Act ' + numerals[act] + ' · ' + (won ? 'Complete' : game.name));
      write(get('ending'), ending);
      write(get('advice'), advice);
      write(get('next'), won ? (last ? 'Play again' : 'Begin Act ' + numerals[act + 1]) : 'Retry act');
      write(get('live'), ending + '. ' + advice);
    }
    focusStage();
  }

  function start(number = act) {
    release();
    select(number);
    game = new Lakon(act, theatre.figure);
    drawnCue = undefined;
    lastTick = -1;
    showScene();
    updateDeck();
  }

  function home() {
    release();
    game = null;
    showScene();
  }

  function proceed() {
    if (game?.phase === 'won') start((act + 1) % acts.length);
    else if (!running()) start();
  }

  function openPanel(kind, event) {
    release();
    menu = kind;
    returnFocus = event && !event.detail && !touched() ? event.currentTarget : screen;
    get('instructions').hidden = kind !== 'help';
    get('choices').hidden = kind !== 'acts';
    get('break').hidden = kind !== 'pause';
    write(get('heading'), { help: 'How to play', pause: 'Paused', acts: 'Choose an act' }[kind]);
    write(get('back'), running() ? 'Resume' : 'Back');
    panel.showModal();
    panel.scrollTop = 0;
  }

  function closePanel() {
    panel.close();
    lastTime = performance.now();
    returnFocus.focus({ preventScroll: true });
  }

  for (const [i, item] of acts.entries()) {
    const button = document.createElement('button');
    const tempo = document.createElement('small');
    tempo.textContent = item.bpm + ' BPM';
    button.append(numerals[i] + ' · ' + item.name, tempo);
    button.addEventListener('click', () => {
      closePanel();
      select(i);
      if (game) start();
    });
    get('choices').append(button);
  }
  select(0);
  panel.addEventListener('cancel', event => { event.preventDefault(); closePanel(); });
  get('close').onclick = get('back').onclick = closePanel;
  get('retry').onclick = () => { closePanel(); start(); };
  get('home').onclick = () => { closePanel(); home(); };
  get('start').onclick = get('next').onclick = proceed;
  get('return').onclick = home;
  get('help').onclick = get('learn').onclick = event => openPanel('help', event);
  get('pause').onclick = event => openPanel('pause', event);
  get('acts').onclick = event => openPanel('acts', event);

  function toggleGuide() {
    guide = !guide;
    get('guide').setAttribute('aria-pressed', String(guide));
  }
  function toggleSound() {
    get('sound').setAttribute('aria-pressed', String(music.toggle()));
  }
  for (const [id, action] of [['guide', toggleGuide], ['sound', toggleSound]]) {
    get(id).addEventListener('click', event => {
      action();
      if (event.detail || touched()) focusStage();
    });
  }

  for (const [dialog, trigger, touch] of [
    [history, document.querySelector('#history-trigger'), touchedFooter],
    [games, root.querySelector('.games-button'), touched],
  ]) {
    let keyboard;
    trigger.addEventListener('click', event => {
      keyboard = !event.detail && !touch();
      release();
    }, true);
    dialog.addEventListener('close', () => {
      lastTime = performance.now();
      if (keyboard) trigger.focus({ preventScroll: true });
      else focusStage();
    });
  }

  function suspend() {
    release();
    if (running() && !panel.open && !history.open && !games.open) openPanel('pause');
  }
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
    lastTime = performance.now();
  });

  function drag(event) {
    const bounds = rail.getBoundingClientRect();
    const x = 2 * (event.clientX - bounds.left) / bounds.width - 1;
    const depth = 1 - (event.clientY - bounds.top) / bounds.height;
    const dx = (x - game.target.x) * bounds.width / 2;
    const dy = (depth - game.target.depth) * bounds.height;
    if (event.pointerType === 'touch' && guide && Math.hypot(dx, dy) < 9) {
      steer(game.lamp, game.target.x, game.target.depth);
    } else {
      steer(game.lamp, x, depth);
    }
  }
  pad.addEventListener('pointerdown', event => {
    if (!running() || blocked() || pointer !== undefined || event.button !== 0) return;
    event.preventDefault();
    pointer = event.pointerId;
    held.clear();
    pad.setPointerCapture(pointer);
    focusStage();
    drag(event);
  });
  pad.addEventListener('pointermove', event => {
    if (pointer === event.pointerId) drag(event);
  });
  pad.addEventListener('pointerup', event => {
    if (pointer === event.pointerId) {
      drag(event);
      pointer = undefined;
    }
  });
  pad.addEventListener('lostpointercapture', event => {
    if (pointer === event.pointerId) pointer = undefined;
  });

  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.toLowerCase();
    const confirm = key === ' ' || key === 'enter';
    if (confirm && event.repeat) { event.preventDefault(); return; }
    if (history.open || games.open || document.hidden) return;
    if (confirm && event.target.closest('button, a, summary, input, video')) return;
    if (panel.open) {
      if ((key === 'h' && menu === 'help') || (key === 'p' && menu === 'pause')) {
        event.preventDefault();
        if (!event.repeat) closePanel();
      }
      return;
    }
    if (Object.hasOwn(directions, key) && running()) {
      event.preventDefault();
      if (!event.repeat) {
        held.set(event.code || key, directions[key]);
        focusStage();
      }
      return;
    }
    if (!confirm && !['r', 'g', 'm', 'p', 'h', 'escape'].includes(key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (confirm) proceed();
    if (key === 'r') start();
    if (key === 'm') toggleSound();
    if (key === 'g') toggleGuide();
    if (key === 'h') openPanel('help');
    if ((key === 'p' || key === 'escape') && running()) openPanel('pause');
  });
  window.addEventListener('keyup', event => held.delete(event.code || event.key.toLowerCase()));

  function updateDeck() {
    const goal = get('goal');
    const count = get('count');
    const late = game.tooLate;
    const left = Math.min(game.act.beats, Math.ceil(game.end - game.beat));
    if (game.index !== drawnCue) {
      drawnCue = game.index;
      const step = game.moon ? 'Moonrise' : 'Gate ' + Math.min(game.index + 1, game.last) + ' / ' + game.last;
      write(get('step'), step);
      write(get('cue'), game.name);
      write(get('live'), step + '. ' + game.name + '. ' + game.hint);
      goal.style.left = (game.target.x + 1) * 50 + '%';
      goal.style.top = (1 - game.target.depth) * 100 + '%';
      count.dataset.left = '';
      if (game.moon) {
        const reserve = 'Leave ' + (game.act.beats + 1) + ' beats';
        count.textContent = reserve;
        count.setAttribute('aria-label', reserve + ' for the last gate');
      } else {
        count.replaceChildren(...Array.from({ length: game.act.beats }, () => document.createElement('i')));
      }
    }
    if (late) {
      if (count.dataset.left !== 'late') {
        count.dataset.left = 'late';
        count.textContent = 'Too late';
        count.setAttribute('aria-label', game.hint);
        write(get('live'), game.hint + '. Retry the act.');
      }
    } else if (!game.moon && count.dataset.left !== String(left)) {
      count.dataset.left = left;
      count.setAttribute('aria-label', left + ' beats until the gong');
      Array.from(count.children).forEach((mark, i) => mark.classList.toggle('wy-lit', i < left));
    }
    const hideGoal = !guide || game.aligned || late;
    if (goal.hidden !== hideGoal) goal.hidden = hideGoal;
    const approaching = !motion.matches && game.approach > 0;
    const fit = game.aligned && !approaching && !late;
    if (deck.dataset.aligned !== String(fit)) deck.dataset.aligned = fit;
    const hint = game.aligned && approaching && !late ? 'Steady · gate approaching'
      : late || game.aligned || guide ? game.hint : game.moon ? 'Reach the moon' : 'Match the opening';
    write(get('tip'), hint);
    write(get('time'), Math.ceil(game.sunrise - game.beat) + ' beats');
    lamp.style.left = (game.lamp.x + 1) * 50 + '%';
    lamp.style.top = (1 - game.lamp.depth) * 100 + '%';
  }

  function onBeat(beat) {
    get('sun').style.width = beat / game.sunrise * 100 + '%';
    if (!motion.matches) {
      pulse = flame.animate([{ scale: '1 1.32' }, { scale: '1 1' }], {
        duration: 60000 / game.act.bpm,
        easing: 'cubic-bezier(.1,.8,.3,1)',
      });
    }
  }

  function frame(now) {
    const dt = clamp((now - lastTime) / 1000, 0, .25);
    lastTime = now;
    if (!blocked()) {
      clock += dt;
      if (running()) {
        for (const [x, y] of held.values()) {
          steer(game.lamp, game.lamp.x + x * dt * 1.35, game.lamp.depth + y * dt * .78);
        }
        const cue = game.index;
        game.advance(dt);
        const tick = Math.floor(game.beat * 2);
        if (tick !== lastTick) {
          lastTick = tick;
          if (tick % 2 === 0) onBeat(tick / 2);
          music.pulse(tick, act);
        }
        if (cue !== game.index) music.accent(game.carrying ? 'steal' : 'pass');
        if (running()) updateDeck();
        else {
          release();
          music.accent(game.phase);
          showScene();
        }
      }
      theatre.draw(game, clock, motion.matches, guide);
    }
    requestAnimationFrame(frame);
  }
  get('start').disabled = false;
  requestAnimationFrame(frame);
}
