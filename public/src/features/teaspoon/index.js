import { Breakfast, courses, step, LADLE } from './table.js';
import { setting, loadArt } from './paint.js';
import { controls } from './controls.js';
import { kitchen } from './audio.js';

const goals = [
  'Gravity follows the nearest spoon. Roll the berry to the star, then use the big spoon to get it home.',
  'Move the knife into the left lane. Bank the berry off its blade and onto the star.',
  'Slide the fork out from under the berry. Which way should the knife send it?',
];
const hints = [
  'Slide 1 right. At the left edge, slide 2 down. Wait for green before 6.',
  'Start with 4 left, then 1 right. At the left edge, slide 3 up. Wait for green before 6.',
  'Start with 4 right and 5 left. At the bottom, slide 1 left. At the knife, slide 2 down. Finish with 6.',
];

export async function mountTeaspoon(root) {
  const el = id => root.querySelector('#nt-' + id);
  const button = action => root.querySelector('[data-nt="' + action + '"]');
  const canvas = el('table');
  const menu = el('menu');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const paused = () => menu.open || history.open || games.open || document.hidden;
  const reduce = el('motion');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  reduce.checked = motion.matches;
  motion.addEventListener('change', () => { reduce.checked = motion.matches; });
  const sound = kitchen();
  const table = setting(canvas, await loadArt());
  let game = new Breakfast(0, sound.play);
  const input = controls(root, () => game, dispatch, suspend);
  let previous, lastState, page;
  let pending = 0, painted = 0, hint = false;

  function update() {
    const { course, moves, phase, plan, braced, lock } = game;
    const done = phase === 'won', spill = phase === 'spill';
    const ready = braced && !game.departed;
    const key = [course, moves, phase, braced, game.departed, lock, hint, ...game.pieces.map(p => p.target > .5)].join(':');
    if (key === lastState) return;
    lastState = key;
    const last = course === courses.length - 1;
    const score = moves + (moves === 1 ? ' slide' : ' slides');
    let title = plan.name;
    let copy = goals[course];
    if (spill) {
      title = 'Breakfast sideways!';
      copy = 'Too soon! Undo the spill. The big spoon is safe once the berry reaches the star.';
    } else if (done) {
      title = last ? 'Breakfast served!' : 'Berry home!';
      const result = moves < plan.par ? ' Under par!' : moves === plan.par ? ' Right on par!' : '';
      copy = (last ? 'All three courses cleared! Brunch' : plan.name) + ' in ' + score + '.' + result;
    } else if (ready) {
      title = 'Safe on the star!';
      copy = 'Now slide the big spoon toward the compass to roll the berry into its bowl.';
    } else if (game.departed) {
      copy = 'Follow the needle home. Keep the gold ladle closest to the compass.';
    }
    root.dataset.phase = phase;
    el('course').textContent = 'Course ' + (course + 1) + ' of ' + courses.length;
    el('name').textContent = title;
    el('goal').textContent = copy;
    el('short').textContent = done ? score : spill ? 'Undo and wait for the star.' : ready ? 'Slide the ladle now!' : 'Star first, then the ladle.';
    el('slides').textContent = score;
    el('par').textContent = 'Par ' + plan.par;
    el('next').hidden = !done;
    el('next').textContent = last ? 'Play again' : 'Next course →';
    button('undo').disabled = !game.history.length;
    button('hint').hidden = phase !== 'play';
    button('hint').setAttribute('aria-expanded', hint);
    button('hint').querySelector('span').textContent = hint ? 'Hide hint' : 'Need a hint?';
    el('hint').hidden = !hint || phase !== 'play';
    el('hint').textContent = hints[course];
    input.refresh(game);
    el('live').textContent = title + '. ' + copy + ' ' + score + '. Needle on ' + (lock === LADLE ? 'the ladle.' : 'spoon ' + (lock + 1) + '.');
  }

  function suspend() {
    previous = undefined;
    pending = 0;
    sound.hush(paused());
  }

  function start(course) {
    input.reset();
    game = new Breakfast(course, sound.play);
    hint = false;
    lastState = null;
    canvas.focus({ preventScroll: true });
    suspend();
    update();
  }

  function show(kind) {
    input.clear();
    page = kind;
    const reset = kind === 'reset', help = kind === 'help';
    el('menu-course').textContent = el('course').textContent;
    el('heading').textContent = reset ? 'Back to the start?' : help ? 'How to play' : 'Breakfast paused';
    el('guide').hidden = !help;
    el('detail').hidden = help;
    el('detail').textContent = reset ? 'Start again from Morning Teaspoon and clear all progress?'
      : game.plan.name + ' · ' + el('slides').textContent;
    el('prefs').hidden = reset;
    button('back').hidden = !reset;
    button('continue').textContent = reset ? 'Reset game' : help ? 'Back to breakfast' : 'Resume';
    if (!menu.open) menu.showModal();
    menu.scrollTop = 0;
    button(reset ? 'back' : 'continue').focus({ preventScroll: true });
    suspend();
  }

  function close() {
    menu.close();
    canvas.focus({ preventScroll: true });
    suspend();
  }

  function dispatch(action) {
    if (menu.open) {
      if (action === 'reset') return show('reset');
      if (action === 'back') return show('pause');
      if (action === 'continue' || (action === 'pause' && page === 'pause')) {
        close();
        if (page === 'reset') start(0);
      }
      return;
    }
    if (history.open || games.open) return;
    if (action === 'away') {
      if (game.phase === 'play' && game.moves) show('pause');
      return;
    }
    if (action === 'help' || action === 'pause') return show(action);
    if (action === 'sound') {
      el('sound').setAttribute('aria-pressed', sound.toggle());
      return;
    }
    if (action === 'next' && game.phase === 'won') return start((game.course + 1) % courses.length);
    if (action === 'retry') return start(game.course);
    if (action === 'undo') {
      input.clear();
      game.undo();
      canvas.focus({ preventScroll: true });
    }
    if (action === 'hint') hint = !hint;
    update();
  }

  menu.addEventListener('cancel', event => {
    event.preventDefault();
    if (page === 'reset') show('pause');
    else close();
  });

  function paint() {
    const target = game.braced && !game.departed ? LADLE : !game.moves && hint ? [0, 3, 3][game.course] : -1;
    table.paint(game, input, reduce.checked, target);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (paused()) {
      if (previous !== undefined) suspend();
      return;
    }
    if (previous === undefined) {
      sound.hush(false);
      previous = now;
    }
    pending += Math.min(.1, (now - previous) / 1000);
    previous = now;
    while (pending >= step) {
      game.advance();
      pending -= step;
    }
    update();
    const idle = game.phase === 'play' && !game.moves || game.phase !== 'play' && game.time > 1.3;
    if (idle && now - painted < 1000 / 30) return;
    paint();
    painted = now;
  }

  function resize() {
    table.resize();
    paint();
  }

  update();
  resize();
  new ResizeObserver(resize).observe(canvas);
  el('loading').hidden = true;
  requestAnimationFrame(frame);
}
