import { Timetable, days, weeks } from './timetable.js';
import { loadArt, station } from './station.js';
import { controls } from './controls.js';
import { stationSounds } from './audio.js';

export async function mountExpress(root) {
  const el = id => root.querySelector('#xp-' + id);
  const canvas = el('scene');
  const slip = el('slip');
  const undo = root.querySelector('[data-xp="undo"]');
  const history = document.querySelector('#history-dialog');
  const menu = document.querySelector('#games-menu');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduce = el('motion');
  reduce.checked = motion.matches;
  motion.addEventListener('change', () => { reduce.checked = motion.matches; });
  const punches = days.map(day => {
    const mark = document.createElement('i');
    mark.textContent = day[0];
    el('punches').append(mark);
    return mark;
  });
  const sound = stationSounds();
  const room = station(canvas, await loadArt());
  const input = controls(root, dispatch, suspend);
  let game, previous, dialog, step;
  let lastState, lastPaint = 0, elapsed = 0;

  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    input.position(room.resize(game));
    room.paint(game, input.focus, reduce.checked);
  }

  function suspend() {
    previous = undefined;
    elapsed = 0;
    step = null;
    sound.hush(slip.open || history.open || menu.open || document.hidden);
  }

  function update() {
    const state = [game.phase, game.history.length, game.visited, game.hint].join(':');
    if (lastState === state) return;
    lastState = state;
    root.dataset.phase = game.phase;
    root.dataset.week = game.week + 1;
    el('roman').textContent = game.plan.roman;
    el('route').textContent = game.phase === 'erased'
      ? days[game.erased[0]] + ' never happened.' : game.plan.name;
    el('message').textContent = game.hint;
    undo.disabled = !game.history.length || !['play', 'erased'].includes(game.phase);
    punches.forEach((mark, day) => mark.toggleAttribute('data-stamped', day <= game.visited));
    input.refresh(game);
  }

  function start(week) {
    game = new Timetable(week, sound.play);
    input.clear();
    suspend();
    lastState = null;
    update();
    resize();
  }

  function open(kind) {
    const next = weeks[game.week + 1];
    const [heading, detail, action] = {
      help: ['How to play', 'Build a path across the week and catch the Sunday train.', 'Back to the wall'],
      pause: ['Journey paused', game.plan.name + ' · ' + game.history.length + ' pins pulled.', 'Resume'],
      reset: ['Back to Week I?', 'This resets your journey and puts every pin back on the wall.', 'Reset all weeks'],
      win: next
        ? ['Train caught!', 'Next stop: ' + next.name + '. ' + (game.week === 0
          ? 'Step on Monday to stamp the plans. One Thursday pin frees Friday; the other holds it up.'
          : 'Two double pins. Save the red ones for last and hop from the edges.'), 'Week ' + next.roman + ' →']
        : ['Right on time!', 'All three weeks crossed. The Sunday Express is away, with every day accounted for.', 'Play again'],
    }[kind];
    dialog = kind;
    el('number').textContent = 'Week ' + game.plan.roman + ' / III';
    el('heading').textContent = heading;
    el('detail').textContent = detail;
    el('guide').hidden = kind !== 'help';
    el('settings').hidden = kind === 'win' || kind === 'reset';
    el('back').textContent = kind === 'reset' ? 'Cancel' : 'Retry week';
    el('continue').textContent = action;
    input.clear();
    if (!slip.open) slip.showModal();
    slip.scrollTop = 0;
    (kind === 'reset' ? el('back') : el('continue')).focus({ preventScroll: true });
    suspend();
  }

  function close(week) {
    slip.close();
    canvas.focus({ preventScroll: true });
    if (week !== undefined) start(week);
    suspend();
  }

  function dispatch(action, dir) {
    if (slip.open) {
      if (action === 'back') {
        if (dialog === 'reset') return open('pause');
        return close(game.week);
      }
      if (action === 'reset') return open('reset');
      if (action === 'continue') {
        if (dialog === 'win') return close((game.week + 1) % weeks.length);
        return close(dialog === 'reset' ? 0 : undefined);
      }
      if (action === 'pause' && dialog === 'pause') close();
      return;
    }
    if (menu.open || history.open) return;
    if (action === 'help' || action === 'pause') return open(action);
    if (action === 'away') {
      if (game.history.length || game.player.walk || game.player.day === null) open('pause');
      return;
    }
    if (action === 'sound') {
      el('sound').setAttribute('aria-pressed', sound.toggle());
      return;
    }
    if (action === 'retry') return start(game.week);
    if (action === 'undo') {
      step = null;
      game.undo();
    }
    if (action === 'step') step = { dir, until: game.time + .25 };
    if (action === 'hop') game.jump(input.axis);
    if (action.startsWith('pin')) game.pull(Number(action.slice(3)) - 1, dir);
    update();
  }

  slip.addEventListener('cancel', event => {
    event.preventDefault();
    if (dialog === 'reset') open('pause');
    else if (dialog !== 'win') close();
  });

  function frame(now) {
    requestAnimationFrame(frame);
    if (slip.open || history.open || menu.open || document.hidden) {
      if (previous !== undefined) suspend();
      return;
    }
    if (previous === undefined) {
      sound.hush(false);
      previous = now;
    }
    elapsed += Math.min((now - previous) / 1000, .1);
    previous = now;
    if (step && (input.axis || game.time >= step.until)) step = null;
    const axis = input.axis || step?.dir || 0;
    while (elapsed >= 1 / 120) {
      game.tick(1 / 120, axis);
      elapsed -= 1 / 120;
    }
    const still = !axis && !game.player.speed && game.player.day !== null && game.phase === 'play' &&
      game.sheets.every(sheet => sheet.pulled === null || game.time - sheet.pulled > 1.2);
    if (still && now - lastPaint < 1000 / 30) return;
    lastPaint = now;
    update();
    room.paint(game, input.focus, reduce.checked);
    if (game.phase === 'arrived') open('win');
  }

  start(0);
  new ResizeObserver(resize).observe(canvas);
  el('loading').hidden = true;
  requestAnimationFrame(frame);
}
