import { courses } from './courses.js';
import { Bench } from './game.js';
import { HEIGHT, WIDTH, size } from './geometry.js';
import { DraftingTable } from './draw.js';
import { bindControls } from './controls.js';
import { BenchSound } from './sound.js';

const two = n => String(n).padStart(2, '0');
function clock(t) {
  return two(Math.floor(t / 60)) + ':' + two(Math.floor(t % 60)) + '.' + Math.floor(t * 10) % 10;
}

export async function mountGrowingCursor(root) {
  const byId = id => root.querySelector('#gc-' + id);
  const canvas = byId('board'), result = byId('result');
  const view = new DraftingTable(canvas);
  await view.load();
  const audio = new BenchSound();
  const help = byId('manual'), picker = byId('picker'), pause = byId('break');
  const sound = byId('sound'), hint = byId('hint'), shed = byId('shed');
  const status = byId('status'), timer = byId('time');
  const touch = matchMedia('(pointer: coarse)');
  let game, courseIndex, lastFrame, lastInput = touch.matches ? 'touch' : 'mouse';
  let showHint = false, suspended = false, warning = false;
  const playing = () => game.phase === 'ready' || game.phase === 'running';
  const finished = new Set();

  function refresh() {
    byId('scale').textContent = (size(game.mass) / size(0)).toFixed(1) + '×';
    byId('count').textContent = game.stars.length;
    [...byId('stars').children].forEach((s, i) => s.classList.toggle('on', i < game.stars.length));
    [...byId('gauge').children].forEach((s, i) => s.classList.toggle('on', i <= game.mass));
    byId('undo').disabled = !game.history.length;
    shed.disabled = !playing() || !game.mass;
    hint.disabled = !playing();
    hint.setAttribute('aria-pressed', String(showHint && playing()));
    if (playing()) {
      result.hidden = true;
      return;
    }
    const won = game.phase === 'won', last = courseIndex === courses.length - 1;
    const point = won ? game.tip : game.contact.point;
    result.dataset.edge = (view.tall ? point.x / WIDTH : point.y / HEIGHT) < .5 ? 'bottom' : 'top';
    result.toggleAttribute('data-lost', !won);
    if (won) {
      byId('verdict').textContent = finished.size === courses.length ? 'All five cleared!' : 'Course clear!';
      const cuts = game.chunks.length;
      byId('cause').textContent = '7 stars in ' + clock(game.time) + ' · ' + cuts + (cuts === 1 ? ' cut' : ' cuts');
      byId('next').textContent = last ? 'Courses' : 'Next course';
    } else {
      const { chunk, growth } = game.contact;
      byId('verdict').textContent = chunk ? 'Parked piece hit!' : growth ? 'Grew into a mine!' : 'Mine contact!';
      byId('cause').textContent = chunk ? 'Keep cuts off the tracks.' : 'The cross marks first contact.';
      byId('next').textContent = 'Retry';
    }
    result.hidden = false;
  }

  function event(action, data) {
    audio.event(action, game.stars.length);
    if (action === 'win' || action === 'hit') {
      controls.disengage();
      if (action === 'hit') view.effect('hit', data.point);
      else {
        finished.add(courseIndex);
        courseButtons[courseIndex].dataset.won = '';
      }
    } else if (action === 'star') view.effect('star', data);
    else if (action === 'shed') view.effect('shed', data.poly[2]);
  }

  function reset(index = courseIndex) {
    controls.disengage();
    audio.quiet();
    courseIndex = index;
    game = new Bench(courses[index], event);
    lastFrame = performance.now();
    byId('name').textContent = game.course.name;
    byId('number').textContent = two(index + 1);
    courseButtons.forEach((b, i) => {
      if (index === i) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    view.effects.length = 0;
    view.resize(game.course);
    refresh();
  }

  function message() {
    let line, tone;
    const touchPad = lastInput === 'touch';
    const risk = playing() && game.risky;
    if (risk !== warning) {
      warning = risk;
      shed.dataset.risk = String(risk);
    }
    if (game.phase === 'lost') {
      line = game.history.length ? 'Retry or undo the last pickup or cut.' : 'Retry to start again.';
      tone = 'warning';
    } else if (game.phase === 'won') {
      line = game.course.name + ' complete';
      tone = 'hint';
    } else if (game.chunks.some(p => p.risky)) {
      line = 'Piece on a track! Undo or beat the mine.';
      tone = 'warning';
    } else if (showHint) {
      line = game.course.hint;
      tone = 'hint';
    } else if (game.phase === 'ready') {
      if (game.time || game.history.length) {
        line = touchPad ? 'Drag again to steer.' : 'Move onto the arrow or use the keys.';
      } else {
        line = touchPad ? 'Drag anywhere. Catch 7 stars with the tip.' : 'Move onto START or use the arrow keys.';
      }
    } else if (!controls.mouse && lastInput === 'mouse') {
      line = 'Move back onto the arrow to steer.';
    } else if (risk) {
      line = 'On a mine track. Move before shedding!';
      tone = 'warning';
    } else if (game.mass) {
      line = touchPad ? 'Clear to shed. Park off the tracks.' : 'Clear to shed. Click or press Space.';
    } else if (game.chunks.length) {
      line = 'Piece parked safely. Keep collecting!';
    } else {
      line = 'Only the tip collects stars. Avoid red mines.';
    }
    if (line !== status.textContent) {
      status.textContent = line;
      if (tone) status.dataset.tone = tone;
      else delete status.dataset.tone;
    }
    const time = clock(game.time);
    if (timer.textContent !== time) timer.textContent = time;
  }

  function tick(now) {
    const dt = Math.min(.12, Math.max(0, now - lastFrame) / 1000);
    lastFrame = Math.max(lastFrame, now);
    if (suspended || game.phase !== 'running') return;
    const stars = game.stars.length;
    const delta = controls.delta(dt);
    const steps = delta ? Math.max(1, Math.ceil(dt * 120)) : 1;
    for (let i = 0; i < steps && game.phase === 'running'; i++) {
      game.advance(dt / steps);
      if (delta) game.move({ x: game.tip.x + delta.x / steps, y: game.tip.y + delta.y / steps });
    }
    if (!playing() || stars !== game.stars.length) refresh();
  }

  function loop(now) {
    if (!suspended) {
      tick(now);
      const docked = game.phase === 'ready' || (game.phase === 'running' && lastInput === 'mouse' && !controls.mouse);
      const distance = view.draw(game, { hint: showHint, docked, finger: controls.finger }, now);
      if (game.phase === 'running') audio.proximity(distance);
      message();
    }
    requestAnimationFrame(loop);
  }

  function start() {
    if (game.phase === 'ready') {
      lastFrame = performance.now();
      game.start();
    }
  }

  function cut() {
    if (!game.mass || !playing() || suspended) return;
    start();
    tick(performance.now());
    if (game.shed()) refresh();
  }

  function toggleSound() {
    if (!audio.toggle()) {
      sound.disabled = true;
      sound.setAttribute('aria-label', 'Sound unavailable');
      return;
    }
    const label = audio.muted ? 'Unmute' : 'Mute';
    sound.setAttribute('aria-pressed', String(!audio.muted));
    sound.setAttribute('aria-label', label);
    sound.title = label + ' (M)';
  }

  function openPause() {
    if (document.querySelector('dialog[open]')) return;
    byId('summary').textContent = game.course.name + ' · ' + game.stars.length + ' / 7 stars · ' + clock(game.time);
    pause.showModal();
  }

  function proceed() {
    if (game.phase !== 'won') reset();
    else if (courseIndex < courses.length - 1) reset(courseIndex + 1);
    else picker.showModal();
  }

  const courseButtons = courses.map((course, i) => {
    const button = document.createElement('button');
    button.textContent = course.name;
    button.dataset.index = two(i + 1);
    button.addEventListener('click', () => {
      picker.close();
      reset(i);
    });
    byId('list').append(button);
    return button;
  });

  const controls = bindControls(canvas, view, {
    tip: () => game.tip,
    playable: () => !suspended && playing(),
    move(target) {
      if (suspended || !playing()) return;
      lastInput = controls.touching ? 'touch' : 'mouse';
      start();
      tick(performance.now());
      const stars = game.stars.length;
      game.move(target);
      if (!playing() || stars !== game.stars.length) refresh();
    },
    start() {
      lastInput = 'keyboard';
      start();
    },
    shed: cut,
    command(key) {
      if (key === 'r') reset();
      else if (key === 'm') toggleSound();
      else if (key === 'p' || key === 'escape') openPause();
      else if (key === 'h') help.showModal();
      else if (!playing()) proceed();
      else cut();
    },
    dialogKey(key, repeat) {
      if (pause.open && key === 'p') {
        if (!repeat) pause.close();
      } else if (help.open && key === 'h') {
        if (!repeat) help.close();
      } else return false;
      return true;
    },
  });

  byId('next').addEventListener('click', proceed);
  byId('help').addEventListener('click', () => help.showModal());
  byId('course').addEventListener('click', () => picker.showModal());
  byId('pause').addEventListener('click', openPause);
  byId('restart').addEventListener('click', () => reset());
  byId('undo').addEventListener('click', () => {
    controls.disengage();
    audio.quiet();
    view.effects.length = 0;
    game.undo();
    refresh();
  });
  shed.addEventListener('click', cut);
  sound.addEventListener('click', toggleSound);
  hint.addEventListener('click', () => {
    showHint = !showHint;
    refresh();
  });
  pause.querySelector('.gc-back').addEventListener('click', () => {
    pause.close();
    reset();
  });
  for (const modal of [help, picker, pause]) {
    modal.querySelector('button:not([data-index])').addEventListener('click', () => modal.close());
  }

  function syncDialogs() {
    suspended = Boolean(document.querySelector('dialog[open]')) || document.hidden;
    lastFrame = performance.now();
    if (suspended) {
      controls.disengage();
      audio.quiet();
    }
  }
  const dialogs = new MutationObserver(syncDialogs);
  for (const modal of [help, picker, pause, document.querySelector('#history-dialog'), document.querySelector('#games-menu')]) {
    dialogs.observe(modal, { attributes: true, attributeFilter: ['open'] });
  }
  window.addEventListener('blur', () => {
    controls.disengage();
    if (game.phase === 'running') openPause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.phase === 'running') openPause();
    syncDialogs();
  });
  document.addEventListener('pointerdown', () => audio.wake());
  document.addEventListener('keydown', () => audio.wake());

  reset(0);
  syncDialogs();
  new ResizeObserver(() => {
    controls.disengage();
    view.resize(game.course);
    refresh();
  }).observe(canvas);
  requestAnimationFrame(loop);
}
