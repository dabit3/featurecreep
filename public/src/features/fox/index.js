import { Crossing, letter, moves, shortcut } from './score.js';
import { parlor } from './parlor.js';
import { parlorSound } from './sound.js';

const names = { tail: 'Tail', step: 'Step', leap: 'Leap' };
const arrows = { tail: '←', step: '→', leap: '↑' };

export async function mountFox(root) {
  const el = name => root.querySelector('#fk-' + name);
  const canvas = el('stage');
  const book = el('book');
  const play = el('play');
  const score = el('score');
  const pads = [...root.querySelectorAll('[data-move]')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = parlorSound();
  const scene = await parlor(el('room'), canvas);
  let game = null;
  let motion = null;
  let pending = null;
  let hint = null;
  let t = 0, previous = performance.now(), snoreAt = 0;
  let dirty = true;
  let mutedByDialog = false;
  const playing = () => game?.state === 'playing';
  const blocked = () => document.hidden || !!document.querySelector('dialog[open]');
  const passage = () => (game.memory ? 'Encore' : 'Lullaby') + '  ·  Phrase ' +
    (game.phrase + 1) + ' of ' + game.music.length;

  function cue(text) {
    el('cue').textContent = text;
    el('live').textContent = text;
  }

  function updateScore() {
    el('phrase').textContent = passage();
    const beats = [...game.line].map((letter, i) => {
      const note = document.createElement('span');
      note.className = i < game.beat ? 'played' : i === game.beat ? 'next' : '';
      note.style.setProperty('--tone', 'GABCDEF'.indexOf(letter));
      note.textContent = letter;
      return note;
    });
    el('notes').replaceChildren(...beats);
    score.setAttribute('aria-label', passage() + '. ' + [...game.line].join(', ') +
      '. Next: ' + game.next + '. Show hint.');
    const options = [];
    for (const pad of pads) {
      const move = pad.dataset.move;
      const key = game.keyFor(move);
      const raised = game.raised.has(key);
      const pitch = key === null ? '—' : letter(key);
      const label = names[move] + (key === null ? ', out of reach' : raised ? ', raised key' : ' to ' + pitch);
      pad.disabled = key === null;
      pad.classList.toggle('raised', raised);
      pad.setAttribute('aria-label', label);
      pad.title = label;
      pad.querySelector('b').textContent = raised ? '↑' : pitch;
      pad.removeAttribute('data-hint');
      if (key !== null && !raised) options.push(label);
    }
    const lesson = [
      'Step on A to begin the lullaby.',
      'A rose one octave ahead. Leap to C.',
      'Match each letter on the score.',
      'Tap a key or use the controls.',
      'Each paw raises another key.',
      'The step is raised. Leap over it.',
      'Tap E with your tail to lower the keys.',
    ];
    const advice = !game.memory && !game.phrase ? lesson[game.beat]
      : game.raised.has(game.foot + 1) ? 'Raised keys block your paws.'
      : 'Tap the score for a hint.';
    cue(advice);
    el('live').textContent = passage() + '. Next: ' + game.next + '. ' + options.join('. ') + '. ' + advice;
  }

  function update() {
    const state = game?.state ?? 'cover';
    root.dataset.scene = state;
    el('front').hidden = !!game;
    score.hidden = !playing();
    el('finish').hidden = !game || playing();
    el('steps').hidden = !playing();
    el('actions').hidden = playing();
    el('pause').hidden = !playing();
    el('reset').hidden = !game;
    play.disabled = false;
    el('extra').textContent = game ? 'Back to title' : 'How to play';
    if (playing()) {
      updateScore();
    } else if (!game) {
      play.textContent = 'Play the lullaby';
    } else {
      const won = state === 'won';
      const wakes = game.wakes;
      el('result').textContent = won ? (game.memory ? 'Encore' : 'Lullaby') + '  ·  A₀ to C₈' : passage();
      el('finish').querySelector('h2').textContent = won ? 'Across the keys!' : 'The hound woke up!';
      el('finish').querySelector('p').textContent = won
        ? '42 notes. ' + (wakes ? wakes + (wakes === 1 ? ' wake-up.' : ' wake-ups.') : 'Not a single wake-up.')
        : 'You played ' + letter(motion.key) + '. The next note was ' + game.next + '.';
      play.textContent = won ? game.memory ? 'Play the lullaby' : 'Play the encore' : 'Retry phrase ' + (game.phrase + 1);
    }
    dirty = true;
  }

  function begin(next) {
    motion = pending = hint = null;
    game = next;
    if (book.open) book.close();
    if (game) sound.open();
    else sound.hush();
    snoreAt = t + .57;
    update();
    canvas.focus({ preventScroll: true });
  }

  function accept() {
    if (game?.state === 'awake') {
      game.retry();
      begin(game);
    } else if (!playing()) {
      begin(new Crossing(!!game && !game.memory));
    }
  }

  function showBook(help) {
    pending = null;
    el('heading').textContent = help ? 'How to play' : 'Intermission';
    el('instructions').hidden = !help;
    el('break').hidden = help;
    if (!help) el('break').textContent = passage() + '  ·  Next note: ' + game.next;
    el('other').hidden = !game;
    el('return').textContent = playing() ? 'Resume' : 'Got it';
    sound.hush();
    book.showModal();
  }

  function lightNote() {
    if (!playing() || motion?.landed === null) return;
    const move = game.solution;
    hint = game.keyFor(move);
    cue(arrows[move] + '  ' + names[move] + ' to play ' + game.next + '.');
    pads.find(pad => pad.dataset.move === move).dataset.hint = '';
    dirty = true;
  }

  function strike(move) {
    if (!playing() || blocked()) return;
    if (pending || motion?.landed === null) {
      pending ??= move;
      return;
    }
    const key = game.keyFor(move);
    if (key === null) {
      cue(move === 'tail' ? 'The tail needs four keys behind it.' : 'The keyboard ends at C.');
      return;
    }
    if (game.raised.has(key)) {
      cue('That key is raised. Try ' + names[game.solution] + ' instead.');
      return;
    }
    hint = null;
    sound.open();
    const duration = move === 'leap' ? .216 : move === 'tail' ? .178 : .153;
    motion = {
      move, key, from: game.foot, start: t, duration: reduced.matches ? 0 : duration,
      before: new Set(game.raised), landed: null,
    };
    dirty = true;
  }

  function land() {
    motion.landed = t;
    game.strike(motion.move);
    sound.note(motion.key, motion.move === 'tail', game.state);
    update();
  }

  function clickKey(event) {
    if (!playing() || motion?.landed === null) return;
    const key = scene.keyAt(event.offsetX, event.offsetY);
    if (key === null) return;
    const move = Object.keys(moves).find(m => game.keyFor(m) === key);
    if (move) strike(move);
    else cue('Reach one or two ahead, or four back.');
  }

  function toggleSound() {
    sound.toggle();
    el('mute').setAttribute('aria-pressed', String(sound.enabled));
    if (sound.enabled && playing()) sound.snore();
  }

  function onKey(event) {
    // Opening a dialog moves focus to Resume before a held Enter repeats.
    if (event.repeat && event.key === 'Enter' && root.contains(event.target)) {
      event.preventDefault();
      return;
    }
    const action = shortcut(event);
    if (!action || event.defaultPrevented) return;
    if (book.open) {
      if (action === 'pause') {
        event.preventDefault();
        book.close();
      }
      return;
    }
    if (blocked()) return;
    // Let Enter and Space activate a focused button or link normally.
    if (action === 'accept' && event.target.closest?.('a,button')) return;
    event.preventDefault();
    if (action === 'accept') accept();
    else if (action === 'sound') toggleSound();
    else if (action === 'help') showBook(true);
    else if (!game) return;
    else if (action === 'reset') begin(new Crossing(game.memory));
    else if (action === 'hint') lightNote();
    else if (action === 'pause' && playing()) showBook(false);
    else if (action in moves) strike(action);
  }

  function animate(now) {
    const dt = Math.min(.1, (now - previous) / 1000);
    previous = now;
    if (blocked()) {
      if (!mutedByDialog) {
        sound.hush();
        pending = null;
        mutedByDialog = true;
      }
    } else {
      if (mutedByDialog && playing()) sound.open();
      mutedByDialog = false;
      t += dt;
      if (motion?.landed === null && t - motion.start >= motion.duration) land();
      if (playing() && t >= snoreAt) {
        sound.snore();
        snoreAt = t + 2 * Math.PI / 2.15;
      }
    }
    if (dirty || (!mutedByDialog && !reduced.matches)) {
      scene.render(game, motion, t, hint, reduced.matches);
      dirty = reduced.matches && motion?.move === 'tail' && motion.landed !== null && t - motion.landed < .36;
    }
    if (pending && motion?.landed != null && t - motion.landed >= .07) {
      const move = pending;
      pending = null;
      strike(move);
    }
    requestAnimationFrame(animate);
  }

  play.addEventListener('click', accept);
  el('extra').addEventListener('click', () => game ? begin(null) : showBook(true));
  el('help').addEventListener('click', () => showBook(true));
  el('mute').addEventListener('click', toggleSound);
  el('pause').addEventListener('click', () => showBook(false));
  el('reset').addEventListener('click', () => begin(new Crossing(game.memory)));
  el('rewind').addEventListener('click', () => begin(new Crossing(game.memory)));
  el('title').addEventListener('click', () => begin(null));
  el('return').addEventListener('click', () => book.close());
  score.addEventListener('click', lightNote);
  for (const pad of pads) pad.addEventListener('click', () => strike(pad.dataset.move));
  canvas.addEventListener('click', clickKey);
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', () => {
    scene.resize(!game);
    dirty = true;
  });
  document.addEventListener('visibilitychange', () => {
    previous = performance.now();
    if (!document.hidden) return;
    sound.hush();
    if (playing() && !document.querySelector('dialog[open]')) showBook(false);
  });
  reduced.addEventListener('change', () => { dirty = true; });
  document.fonts.ready.then(() => { dirty = true; });
  update();
  requestAnimationFrame(animate);
}
