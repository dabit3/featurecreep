import { Recital, step, pieces } from './recital.js';
import { Stage, loadArt } from './stage.js';
import { Score } from './score.js';
import { createSound } from './sound.js';

const numbers = ['I', 'II', 'III'];
const descriptions = ['Gentle · a wide ring', 'Brisk · a narrower ring', 'Swift · a precise landing'];
const results = {
  win: ['Moon framed!', 'All three feet down.'],
  low: ['Too low', 'Haul longer on the bass.'],
  high: ['Too high', 'Let out more rope.'],
  lifted: ['Piano aloft!', 'Let out sooner on high notes.'],
};
const holds = new Map([['arrowup', 1], ['w', 1], ['arrowdown', -1], ['s', -1]]);

function text(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

export async function mountRecital(root) {
  const el = id => root.querySelector('#mc-' + id);
  const scene = el('scene'), staff = el('staff');
  const target = el('target'), signal = el('signal');
  const cue = el('cue'), tip = el('tip'), hint = el('hint');
  const go = el('go'), caption = go.querySelector('span'), keys = el('keys');
  const haul = el('haul'), pay = el('pay'), pause = el('pause');
  const mute = el('sound'), motion = el('reduce'), program = el('program');
  const book = el('book'), history = document.querySelector('#history-dialog');
  const dialogs = [book, history, document.querySelector('#games-menu')];
  const blocked = () => document.hidden || dialogs.some(dialog => dialog.open);
  const focus = () => scene.focus({ preventScroll: true });
  const stage = new Stage(scene, await loadArt(), target, signal);
  const score = new Score(staff);
  const audio = createSound();
  const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
  const held = new Map();
  let game = new Recital(), state = 'ready', control = 0;
  let sound = window.AudioContext || window.webkitAudioContext ? audio : null;
  let last = performance.now(), remainder = 0, phase = 0, celebration = 0;
  let lastClick = 0, drag = null;

  function strike() {
    if (!sound) return;
    const { pitch, partner, register, duration } = game.note;
    if (register === 'chord') {
      game.piece.chord.forEach((key, i) => sound.note(key, .55 + .04 * (i % 3), 2, i * .018));
    } else {
      const downbeat = game.piece.notes[game.cursor - 1]?.register !== register;
      const force = register === 'bass' ? .78 : register === 'treble' ? .72 : .51;
      sound.note(pitch, force + (downbeat ? .13 : .025 * (game.cursor % 3)), duration * (downbeat ? 1.66 : 1.1));
      sound.note(partner, downbeat ? .39 : .31, duration * .93, downbeat ? .02 : .05);
    }
  }

  function paint() {
    stage.draw(game, state === 'running', control, motion.checked ? 0 : phase, celebration, motion.checked);
  }

  function update() {
    const { result, feet, note, jump, strain, aligned } = game;
    const running = state === 'running';
    const paused = state === 'paused';
    const next = result === 'win' && game.index < pieces.length - 1;
    const action = game.cue;
    const color = !running ? result === 'win' ? 'brake' : '' :
      action > 0 ? 'haul' : action < 0 ? 'pay' : 'brake';
    if (root.dataset.cue !== color) root.dataset.cue = color;
    let label = 'Moon in the ring', info = 'All three feet down on the last note.';
    if (result) [label, info] = results[result];
    else if (paused) {
      label = 'Paused';
      info = 'Your place is saved.';
    } else if (running) {
      label = action > 0 ? '↑ Haul in' : action < 0 ? '↓ Let out' : 'Release';
      if (feet < 3 || jump) info = 'Bring the piano down!';
      else if (strain > .64) info = 'Ease the tension!';
      else if (note.register === 'trim') info = aligned && !action ? 'Wait for the chord.' : 'Line up the moon.';
      else if (note.register === 'treble') info = 'Treble · Keep the feet down.';
      else info = action > 0 ? 'Bass · Lift the moon.' : action < 0 ? 'Lower the moon.' : 'Brake · Hold here.';
    }
    text(cue, label);
    text(tip, info);
    text(hint, running ? feet + ' / 3 feet down  ·  Release to brake' :
      result ? (next ? 'R to play again' : game.jumps + (game.jumps === 1 ? ' jump' : ' jumps')) :
        '↑ Haul on bass  ·  ↓ Let out on treble');
    const hideTarget = game.height >= 37 || !!result;
    const hideSignal = !running || (!jump && feet === 3 && strain < .75);
    if (target.hidden !== hideTarget) target.hidden = hideTarget;
    if (signal.hidden !== hideSignal) signal.hidden = hideSignal;
    if (!signal.hidden) text(signal, jump ? 'Jump!' : feet !== 3 ? feet + ' / 3 down' : 'Rope taut');
    const upcoming = game.piece.notes[game.cursor + 1];
    const phrase = note.register + (upcoming ? ', then ' + upcoming.register : '');
    if (staff.ariaLabel !== phrase) staff.ariaLabel = phrase;
    score.draw(game);
  }

  function show(next) {
    state = next;
    const paused = state === 'paused', running = state === 'running';
    root.toggleAttribute('data-performing', running || paused || !!game.jump);
    pause.disabled = !running && !paused;
    pause.toggleAttribute('data-paused', paused);
    pause.ariaLabel = paused ? 'Resume' : 'Pause';
    pause.title = pause.ariaLabel + ' (P)';
    keys.hidden = !running;
    go.hidden = running;
    text(caption, paused ? 'Resume' : !game.result ? 'Begin recital' : game.result !== 'win' ?
      'Try again' : game.index < pieces.length - 1 ? 'Next recital' : 'Play again');
    update();
    paint();
  }

  function hold(id, value) {
    if (!value) held.delete(id);
    else if (value !== held.get(id)) {
      held.delete(id);
      held.set(id, value);
    }
    const next = Array.from(held.values()).at(-1) || 0;
    if (next === control) return;
    control = next;
    haul.toggleAttribute('data-held', control > 0);
    pay.toggleAttribute('data-held', control < 0);
    if (control) {
      sound?.click(control);
      lastClick = game.turn;
    }
  }

  function release() {
    held.clear();
    drag = null;
    hold(null, 0);
  }

  function reset(index = game.index) {
    release();
    audio.stop();
    game = new Recital(index);
    remainder = celebration = lastClick = 0;
    text(el('number'), 'Recital ' + numbers[index]);
    text(el('name'), game.piece.name);
    Array.from(program.children).forEach((item, i) => {
      if (i === index) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
    show('ready');
  }

  function start() {
    if (blocked()) return;
    if (game.result) reset(game.result === 'win' && game.index < pieces.length - 1 ? game.index + 1 : game.index);
    focus();
    sound?.unlock();
    last = performance.now();
    show('running');
    strike();
  }

  function suspend() {
    release();
    audio.stop();
    if (state === 'running') show('paused');
  }

  function toggle() {
    if (state === 'running') suspend();
    else start();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.max(0, Math.min(.25, (now - last) / 1000));
    last = now;
    if (blocked() || state === 'paused') return;
    if (!motion.checked) phase += elapsed;
    if (state === 'running') {
      remainder += elapsed;
      while (remainder >= step && !game.result) {
        const cursor = game.cursor;
        game.tick(control, sound);
        if (cursor !== game.cursor) strike();
        remainder -= step;
      }
      if (game.result) {
        release();
        show('ended');
        return;
      }
      if (control && Math.abs(game.turn - lastClick) >= 1.4) {
        sound?.click(control);
        lastClick = game.turn;
      }
      update();
    } else if (motion.checked) return;
    if (game.result === 'win') celebration += elapsed;
    paint();
  }

  function panel(choose) {
    suspend();
    program.hidden = !choose;
    el('rules').hidden = choose;
    text(el('heading'), choose ? 'Choose a recital' : 'How to play');
    book.showModal();
  }

  pieces.forEach(({ name }, index) => {
    const button = document.createElement('button');
    const title = document.createElement('strong');
    title.textContent = numbers[index] + ' · ' + name;
    button.append(title, descriptions[index]);
    button.onclick = () => { book.close(); reset(index); };
    program.append(button);
  });
  el('piece').onclick = () => panel(true);
  el('help').onclick = () => panel(false);
  el('close').onclick = () => book.close();
  el('restart').onclick = () => reset();
  go.onclick = pause.onclick = toggle;
  mute.disabled = !sound;
  mute.ariaPressed = String(!!sound);
  mute.onclick = () => {
    if (mute.disabled) return;
    sound = sound ? null : audio;
    mute.ariaPressed = String(!!sound);
    if (!sound) audio.stop();
    else {
      sound.unlock();
      if (state === 'running') strike();
    }
  };
  motion.checked = prefersStill.matches;
  motion.onchange = () => { root.toggleAttribute('data-still', motion.checked); paint(); };
  prefersStill.addEventListener('change', e => { motion.checked = e.matches; motion.onchange(); });

  // History restores its trigger. Return Space to the winch only for pointer-opened menus.
  function restorePointerFocus(e) {
    if (!e.detail || !e.target.closest('button') || book.contains(e.target)) return;
    const dialog = dialogs.find(item => item.open);
    if (dialog) dialog.addEventListener('close', focus, { once: true });
    else focus();
  }
  root.addEventListener('click', restorePointerFocus);
  document.querySelector('#history-trigger').addEventListener('click', restorePointerFocus);
  for (const dialog of dialogs) {
    new MutationObserver(() => { if (dialog.open) suspend(); })
      .observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  book.addEventListener('click', e => {
    if (e.target !== book) return;
    const r = book.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) book.close();
  });
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });

  root.addEventListener('pointerdown', () => root.removeAttribute('data-tab'), true);
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey || blocked()) return;
    const key = e.key.toLowerCase();
    if (key === 'tab') root.toggleAttribute('data-tab', true);
    const activate = key === ' ' || key === 'enter';
    if (activate && e.target.closest?.('button,a,input') && !keys.contains(e.target)) {
      if (e.repeat) e.preventDefault();
      return;
    }
    const direction = activate && keys.contains(e.target) ? e.target === haul ? 1 : -1 : holds.get(key);
    if (!activate && !direction && !['r', 'm', 'p', 'escape', '?'].includes(key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (direction) {
      if (state === 'ready') start();
      if (state === 'running') hold(e.code || key, direction);
    } else if (key === 'r') { reset(); start(); }
    else if (key === 'm') mute.onclick();
    else if (key === '?') panel(false);
    else if (activate || (key === 'p' || key === 'escape') && !pause.disabled) toggle();
  });
  window.addEventListener('keyup', e => hold(e.code || e.key.toLowerCase(), 0));

  for (const surface of [scene, haul, pay]) {
    surface.addEventListener('pointerdown', e => {
      if (blocked() || e.button !== 0 || state !== 'running') return;
      if (surface === scene && drag) return;
      e.preventDefault();
      focus();
      surface.setPointerCapture(e.pointerId);
      if (surface === scene) drag = { id: e.pointerId, y: e.clientY };
      else hold(e.pointerId, surface === haul ? 1 : -1);
    });
    surface.addEventListener('pointermove', e => {
      if (e.pointerId !== drag?.id) return;
      const dy = drag.y - e.clientY;
      hold(e.pointerId, Math.abs(dy) > 10 ? Math.sign(dy) : 0);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      surface.addEventListener(event, e => {
        if (drag?.id === e.pointerId) drag = null;
        hold(e.pointerId, 0);
      });
    }
  }

  function resize() {
    stage.resize();
    score.resize();
    update();
    paint();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(scene);
  observer.observe(staff);
  window.addEventListener('resize', resize);
  root.toggleAttribute('data-still', motion.checked);
  go.disabled = false;
  resize();
  reset();
  requestAnimationFrame(frame);
}
