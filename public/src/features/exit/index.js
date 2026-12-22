import { AtriumAudio } from './audio.js';
import { Evacuation, floors, waiting } from './evacuation.js';
import { Atrium } from './scene.js';

const symbols = {
  take: 'M21 12H3m8-8-8 8 8 8',
  place: 'M6 2v20M18 2v20M6 5h12M6 12h12M6 19h12',
  push: 'M3 12h18m-8-8 8 8-8 8',
  exit: 'M11 3H4v18h7M9 12h13m-5-5 5 5-5 5',
};
const keys = { arrowleft: -1, a: -1, arrowright: 1, d: 1 };
const pad = n => String(n).padStart(2, '0');
const visitors = floors.reduce((n, f) => n + f.people.length + 1, 0);
const best = floors.reduce((n, f) => n + f.par, 0);
const text = (element, value) => {
  if (element.textContent !== value) element.textContent = value;
};

function instruction(g, target) {
  if (g.directed) return ['exit', 'Leave through the exit', g.safe < g.total
    ? 'Follow the visitors. You’ll wait for them at the door.' : 'You’re the last one here.'];
  if (g.held !== null) return ['place', 'Fit the arrow to the ladder', g.rungs.length + 1 === g.floor.signs.length
    ? 'One last step for the visitor upstairs.' : 'Each arrow moves the crowd to the left.'];
  if (target === 'ladder') return ['push', 'Push the first step',
    'Send everyone on green toward the exit.'];
  if (g.index === 0 && !g.rungs.length) return ['take', 'Take a wall arrow', 'Build a ladder for the visitor in yellow.'];
  if (g.index && !g.rungs.length) return ['take', 'Choose a wall arrow', 'The number is how many tiles visitors walk left.'];
  return ['take', 'Take a wall arrow', g.canPush ? 'Don’t let visitors cross the stripes.' : 'Bring the next group onto the green strip.'];
}

export async function mountExit(root) {
  const el = id => root.querySelector('#ex-' + id);
  const canvas = el('floor');
  const panel = el('panel');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = new AtriumAudio();
  const scene = new Atrium(canvas);
  const held = new Map();
  const scores = [];
  const play = (cue, n) => audio.play(cue, n);
  let game = new Evacuation(0, play);
  let mode, pointer, keyboard;
  let loading = true;
  let previous = performance.now(), painted = 0, lastStatus;
  const focus = () => canvas.focus({ preventScroll: true });
  const paused = () => loading || games.open || history.open || panel.open || document.hidden;
  const release = () => {
    held.clear();
    pointer = null;
    audio.quiet();
    previous = performance.now();
  };

  function updateStatus() {
    const target = game.nearest();
    const status = [game.index, game.held, game.rungs.length, game.pushes, game.safe, game.canUndo,
      target, game.noteUntil > game.time && game.note, game.result].join('/');
    if (lastStatus === status) return;
    lastStatus = status;
    text(el('number'), pad(game.index + 1));
    text(el('name'), game.floor.name);
    text(el('safe'), game.safe + ' / ' + game.total);
    const counters = el('people');
    if (counters.childElementCount !== game.total) {
      counters.innerHTML = '<svg viewBox="0 0 12 24"><circle cx="6" cy="3" r="2.8"/><path d="M2 7h8l1.5 9H9l-1 8H4l-1-8H.5z"/></svg>'.repeat(game.total);
    }
    Array.from(counters.children).forEach((person, i) => person.classList.toggle('ex-rescued', i < game.safe));
    el('undo').disabled = !game.canUndo;
    const [symbol, verb, hint] = instruction(game, target);
    el('symbol').setAttribute('d', symbols[symbol]);
    text(el('verb'), verb);
    const sign = game.floor.signs[target];
    text(el('selection'), sign
      ? `Arrow ${target + 1} from the left. Moves visitors ${sign.steps} ${sign.steps === 1 ? 'tile' : 'tiles'} left.`
      : '');
    text(el('hint'), game.note && game.noteUntil > game.time ? game.note : hint);
    const arrows = game.floor.signs.map((s, i) => game.available(i) ? s.steps : 'empty');
    const tiles = game.people.filter(waiting).map(p => p.tile);
    canvas.setAttribute('aria-label', game.floor.name + '. Wall arrows from left: ' + arrows.join(', ') +
      '. Steps fitted: ' + game.rungs.length + '. Visitors in line, tiles from the ladder: ' +
      (tiles.join(', ') || 'none') + '. ' + game.safe + ' of ' + game.total + ' visitors out.');
  }

  function draw() {
    const hover = pointer ? scene.hit(game, ...pointer) : null;
    const target = game.job?.target ?? (keyboard ? game.nearest() : hover);
    canvas.style.cursor = hover == null ? 'default' : 'pointer';
    scene.draw(game, target, el('motion').checked);
    painted = performance.now();
    updateStatus();
  }

  function resize() {
    scene.resize(game);
    draw();
  }

  async function start(index) {
    loading = true;
    canvas.setAttribute('aria-busy', 'true');
    release();
    try {
      await scene.load(index);
      game = new Evacuation(index, play);
      scores.length = index;
      keyboard = false;
      el('error').hidden = true;
      lastStatus = null;
      resize();
      if (panel.open) panel.close();
      focus();
    } catch {
      el('error').hidden = false;
    } finally {
      loading = false;
      previous = performance.now();
      canvas.setAttribute('aria-busy', 'false');
    }
  }

  function undo() {
    if (!game.canUndo || loading) return;
    release();
    game.undo();
    if (panel.open) panel.close();
    draw();
  }

  function toggleSound() {
    audio.toggle();
    el('sound').setAttribute('aria-pressed', String(audio.enabled));
  }

  function show(next) {
    mode = next;
    if (mode !== 'clear') release();
    else held.clear();
    const last = game.index === floors.length - 1;
    const par = game.floor.par;
    const total = scores.reduce((n, score) => n + score, game.pushes);
    const choices = {
      pause: ['Paused', 'The visitors will wait for you.', 'Resume', 'Retry floor'],
      help: ['How to play', 'You’re the little man on the exit sign.', 'Got it'],
      reset: ['Start over?', 'Return to the first floor and clear your progress.', 'Reset game', 'Cancel'],
      blocked: ['Missed the turn', game.reason, 'Undo last move', 'Retry floor'],
      clear: last ? ['Everyone’s out', 'All ' + visitors + ' visitors escaped, and you left last. ' +
        total + ' pushes across three floors. Best possible: ' + best + '.',
        'Play again', 'Retry floor'] : ['Floor clear', 'All ' + game.total + ' visitors and you are safe. ' +
        game.pushes + ' pushes' + (game.pushes === par ? ' — a perfect route.' : '. Best possible: ' + par + '.'),
        'Next floor →', 'Retry floor'],
    };
    const [heading, message, primary, secondary] = choices[mode];
    text(el('kicker'), 'Floor ' + pad(game.index + 1) + ' / ' + game.floor.name);
    text(el('heading'), heading);
    text(el('message'), message);
    text(el('confirm'), primary);
    text(el('alt'), secondary || '');
    el('alt').hidden = !secondary;
    el('reset').hidden = mode !== 'pause';
    el('guide').hidden = mode !== 'help';
    el('preferences').hidden = mode !== 'pause' && mode !== 'help';
    if (!panel.open) panel.showModal();
    el('confirm').focus({ preventScroll: true });
    panel.scrollTop = 0;
  }

  panel.addEventListener('submit', event => {
    event.preventDefault();
    if (loading) return;
    const choice = event.submitter?.value;
    if (choice === 'reset') return show('reset');
    if (choice === 'alternate') return mode === 'reset' ? show('pause') : start(game.index);
    if (mode === 'reset') return start(0);
    if (mode === 'clear') {
      scores[game.index] = game.pushes;
      return start((game.index + 1) % floors.length);
    }
    if (mode === 'blocked') return undo();
    panel.close();
  });
  panel.addEventListener('cancel', event => {
    if (game.result || loading) event.preventDefault();
  });
  panel.addEventListener('close', () => {
    previous = performance.now();
    focus();
  });

  function activate(target) {
    if (paused() || game.result) return;
    game.activate(target);
    draw();
  }

  function button(name, action) {
    el(name).addEventListener('click', event => {
      if (paused()) return;
      if (event.detail) focus();
      action();
    });
  }
  button('action', () => activate());
  button('undo', undo);
  button('retry', () => start(game.index));
  button('sound', toggleSound);
  button('help', () => show('help'));
  button('pause', () => show('pause'));

  const point = event => {
    const bounds = canvas.getBoundingClientRect();
    return [event.clientX - bounds.x, event.clientY - bounds.y];
  };
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    keyboard = false;
    pointer = point(event);
  });
  canvas.addEventListener('pointerleave', () => { pointer = null; });
  canvas.addEventListener('click', event => {
    if (paused() || game.result) return;
    focus();
    keyboard = false;
    const [x, y] = point(event);
    const target = scene.hit(game, x, y);
    if (target != null) activate(target);
    else game.moveTo(x / scene.view.w);
  });

  // Pointer dismissal hands Space back to the floor. Tab-opened controls
  // retain native keyboard focus, even after closing the dialog with Esc.
  for (const [dialog, trigger] of [
    [history, document.querySelector('#history-trigger')], [games, root.querySelector('.games-button')],
  ]) {
    let clicked = false;
    trigger.addEventListener('click', event => {
      clicked = event.detail > 0;
      release();
    });
    dialog.addEventListener('close', () => {
      previous = performance.now();
      if (clicked) focus();
    });
  }

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || games.open || history.open || loading) return;
    const key = e.key.toLowerCase();
    if (panel.open) {
      if (!e.repeat && (key === 'p' && mode === 'pause' || key === '?' && mode === 'help')) panel.close();
      if (!e.repeat && key === 'z' && mode === 'blocked') undo();
      if (!e.repeat && key === 'r' && mode !== 'reset') start(game.index);
      return;
    }
    if (key === ' ' && e.target.closest?.('button, a, input')) return;
    if (Object.hasOwn(keys, key)) {
      if (!e.repeat && !game.result) {
        keyboard = true;
        focus();
        game.cancelApproach();
        held.set(e.code || key, keys[key]);
      }
    } else if ([' ', 'p', 'escape', '?', 'r', 'z', 'm'].includes(key)) {
      if (!e.repeat) {
        if (key === 'r') start(game.index);
        else if (key === 'z') undo();
        else if (key === 'm') toggleSound();
        else if (key === ' ') {
          keyboard = true;
          activate();
        } else if (!game.result) show(key === '?' ? 'help' : 'pause');
      }
    } else return;
    e.preventDefault();
  });
  window.addEventListener('keyup', e => held.delete(e.code || e.key.toLowerCase()));
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);
  el('motion').checked = motion.matches;
  motion.addEventListener('change', () => { el('motion').checked = motion.matches; });

  function frame(now) {
    requestAnimationFrame(frame);
    if (paused()) return;
    const axis = Array.from(held.values()).reduce((n, value) => n + value, 0);
    const active = axis || game.job || game.walking || game.destination != null ||
      game.people.some(p => p.exitAt > game.time || p.shiftAt + p.shiftTime > game.time) ||
      game.visitor.downAt > game.time || game.visitor.exitAt > game.time;
    if (!active && now - painted < 35) return;
    let dt = Math.min(.25, (now - previous) / 1000);
    previous = now;
    while (dt > 0) {
      const step = Math.min(dt, 1 / 90);
      game.step(step, Math.sign(axis));
      dt -= step;
    }
    draw();
    if (game.result && game.time - game.finishedAt >= (game.result === 'blocked' ? .68 : .55)) show(game.result);
  }

  await Promise.all([scene.load(0), document.fonts.load('800 18px Atrium').catch(() => {})]);
  resize();
  new ResizeObserver(resize).observe(canvas);
  loading = false;
  previous = performance.now();
  canvas.setAttribute('aria-busy', 'false');
  requestAnimationFrame(frame);
}
