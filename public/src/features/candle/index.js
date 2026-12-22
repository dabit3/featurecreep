import { act, advance, finished, hint, newRun, retry, SONG_TIME, stages, undo } from './climb.js';
import { bindControls } from './controls.js';
import { createScene } from './scene.js';
import { drawScore, musicBox, played } from './song.js';

const chapters = ['I', 'II', 'III'];
const titles = {
  help: 'How to escape', pause: 'Hold that note',
  won: 'Out the window!', air: 'Out of air', melted: 'Just a wick', blown: 'One last breath',
};

function dashboard(part, root) {
  const score = drawScore(part('score'));
  const hand = part('playhead');
  const length = part('length');
  let last = -1;
  const text = (name, value) => {
    const node = part(name).firstChild;
    if (node.data !== value) node.data = value;
  };
  return s => {
    const count = played(s.time);
    const left = score.length - count;
    if (count !== last) {
      score.forEach((glyph, i) => {
        glyph.classList.toggle('ce-sung', i < count);
        glyph.classList.toggle('ce-now', i === count - 1);
      });
      text('notes', left + (left === 1 ? ' note left' : ' notes left'));
      last = count;
    }
    root.classList.toggle('ce-begun', s.time > 0 || s.phase !== 'ready');
    part('song').classList.toggle('ce-last', s.time >= SONG_TIME - 5);
    part('stock').classList.toggle('ce-low', s.wax < 30);
    hand.style.transform = 'scaleX(' + s.time / SONG_TIME + ')';
    length.style.transform = 'scaleX(' + s.wax / 100 + ')';
    text('stage', 'Stage ' + chapters[s.stage] + ' of III');
    text('location', stages[s.stage]);
    text('wax', Math.ceil(s.wax) + '%');
    text('time', '0:' + String(Math.ceil(SONG_TIME - s.time)).padStart(2, '0'));
    text('hint', hint(s));
    if (part('undo').disabled !== !s.history.length) part('undo').disabled = !s.history.length;
  };
}

export async function mountCandle(root) {
  const part = name => document.getElementById('ce-' + name);
  const canvas = part('table');
  const page = part('page');
  const dialogs = [page, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const paused = () => document.hidden || dialogs.some(d => d.open);
  const draw = await createScene(canvas, part('hint'));
  const hud = dashboard(part, root);
  const music = musicBox();
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = part('motion').querySelector('input');
  let state = newRun();
  let last = performance.now();
  let lastPaint = last;
  let clock = 0;
  let end = 0;
  let announced = false;
  let snap = true;
  let dirty = true;

  function updateMotion() {
    root.classList.toggle('ce-reduced', motion.checked);
    dirty = true;
  }
  function systemMotion() {
    motion.checked = preference.matches;
    updateMotion();
  }
  preference.addEventListener('change', systemMotion);
  motion.addEventListener('change', updateMotion);
  systemMotion();

  function tick() {
    const now = performance.now();
    const dt = (now - last) / 1000;
    last = now;
    if (paused()) return;
    clock += dt;
    if (finished(state)) {
      end += dt;
      if (!announced && end > (motion.checked ? .6 : 1.65)) show(state.phase);
      return;
    }
    const before = played(state.time);
    const events = advance(state, dt, controls.direction, controls.duck);
    const after = played(state.time);
    if (after > before) music.note(after - 1);
    events.forEach(music.cue);
    if (finished(state)) controls.clear();
  }

  function show(mode) {
    const result = finished(state);
    const won = state.phase === 'won';
    const descriptions = {
      pause: 'The song is paused. Your flame is safe.',
      won: 'Escaped with ' + (SONG_TIME - state.time).toFixed(1) + 's to spare and ' +
        Math.ceil(state.wax) + '% wax left.\n' + state.stairs.length + ' stairs poured · ' +
        Math.round(state.saved) + '% wax saved under glass',
      air: 'Your flame used up the air under glass. Release Duck before the ring empties.',
      melted: 'Your wax melted away. Duck through the hot drafts and skip unnecessary stairs.',
      blown: 'Everyone blew on the last note. Jump from the edges to save wax and time.',
    };
    part('overline').textContent = 'Stage ' + chapters[state.stage] + ' · ' + stages[state.stage];
    part('heading').textContent = titles[mode];
    part('detail').textContent = descriptions[mode] || '';
    part('guide').hidden = mode !== 'help';
    part('back').disabled = !state.history.length;
    part('continue').textContent = result ? (won ? 'Play again' : 'Retry stage') :
      mode === 'help' ? 'Got it' : 'Resume';
    part('retry').hidden = result && !won;
    part('reset').hidden = result && won;
    if (result) announced = true;
    page.showModal();
    page.scrollTop = 0;
  }

  function freeze() {
    controls.clear();
    lastPaint = last = performance.now();
    music.hush();
    dirty = true;
  }

  function rewind(mode) {
    if (mode === 'undo' && !undo(state)) return;
    if (mode === 'retry') retry(state);
    if (mode === 'reset') state = newRun();
    announced = false;
    snap = true;
    end = 0;
    if (page.open) page.close();
    freeze();
    hud(state);
  }

  function dispatch(action) {
    if (action === 'retry' || action === 'undo' || action === 'reset') return rewind(action);
    if (action === 'sound') {
      part('sound').setAttribute('aria-pressed', String(music.toggle()));
      return;
    }
    if (finished(state)) return show(state.phase);
    if (action === 'pause' || action === 'help') return show(action);
    act(state, action).forEach(music.cue);
    dirty = true;
  }

  const controls = bindControls(root, paused, tick, dispatch);
  for (const action of ['pause', 'help', 'undo', 'sound', 'retry', 'reset']) {
    part(action).addEventListener('click', () => {
      tick();
      if (page.open && action !== 'reset' && action !== 'retry') return;
      dispatch(action);
    });
  }
  part('back').addEventListener('click', () => rewind('undo'));
  part('close').addEventListener('click', () => page.close());
  part('continue').addEventListener('click', () => {
    if (finished(state)) rewind(state.phase === 'won' ? 'reset' : 'retry');
    else page.close();
  });
  const modal = new MutationObserver(freeze);
  for (const dialog of dialogs) modal.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('blur', () => {
    if (!paused() && state.phase === 'playing') show('pause');
    freeze();
  });
  document.addEventListener('visibilitychange', freeze);
  new ResizeObserver(() => { dirty = true; }).observe(canvas);
  document.fonts.ready.then(() => { dirty = true; });

  function loop() {
    tick();
    const dt = (last - lastPaint) / 1000;
    const playing = state.phase === 'playing';
    const animate = !motion.checked || playing || (finished(state) && !announced);
    if (dirty || (!paused() && animate && (playing || dt >= 1 / 32))) {
      hud(state);
      draw(state, clock, dt, end, motion.checked, snap);
      lastPaint = last;
      snap = dirty = false;
    }
    requestAnimationFrame(loop);
  }
  loop();
}
