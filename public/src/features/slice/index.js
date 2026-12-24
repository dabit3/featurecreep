import {
  courses, levels, unlocked, newRun, advance, cut, verdict, score, millimetres, hint, nextLevel,
} from './kitchen.js';
import { Board } from './physics.js';
import { loadArt, studio } from './studio.js';
import { studioSound } from './sound.js';
import { controls } from './controls.js';

const storageKey = 'featurecreep:slice:best';

function readScores() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) return saved.map(s => Number.isInteger(s) && s >= 0 && s <= 100 ? s : 0);
  } catch { /* Scores still work in memory when storage is unavailable. */ }
  return [];
}

function label(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export async function mountSlice(root) {
  const art = await loadArt();
  const get = id => root.querySelector('#sl-' + id);
  const canvas = get('scene');
  const sheet = get('sheet');
  const modal = [sheet, document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  const sound = studioSound();
  const view = studio(canvas, art);
  const best = readScores();
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const nowText = get('now').firstChild;
  const needle = get('needle');
  const centre = get('centre');
  const feedback = get('feedback');
  let run, board, time, lastTime, frame;
  let reduced = media.matches;
  let slow = false;

  function paused() {
    return document.hidden || modal.some(dialog => dialog.open);
  }

  function choose(i) {
    if (!unlocked(i, best)) {
      panel('menu', levels[i].course);
      return;
    }
    if (sheet.open) sheet.close();
    start(i);
    canvas.focus({ preventScroll: true });
  }

  const pantry = levels.map((level, i) => {
    const button = document.createElement('button');
    for (const item of level.items) {
      const image = art[item.id].cloneNode();
      image.alt = '';
      button.append(image);
    }
    const badge = label('span', '');
    badge.ariaHidden = 'true';
    button.append(badge);
    button.addEventListener('click', () => choose(i));
    get('pantry').append(button);
    return button;
  });

  function refreshPantry() {
    pantry.forEach((button, i) => {
      const passed = best[i] >= levels[i].pass;
      const lock = !unlocked(i, best);
      const note = lock ? ' · Locked' : best[i] ? ' · Best ' + best[i] + '%' : '';
      button.setAttribute('aria-current', String(i === run.index));
      button.title = levels[i].name + note;
      button.setAttribute('aria-label', button.title);
      button.classList.toggle('sl-locked', lock);
      button.classList.toggle('sl-passed', passed);
      button.lastChild.textContent = passed ? '✓' : '';
    });
  }

  function orders(course) {
    const list = get('orders');
    list.replaceChildren();
    Array.from(get('courses').children).forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === course)));
    get('unlocks').textContent = [
      'Earn 70% on each fruit to unlock the soap bar.',
      'Pass all four fruits, then score 75% on each studio cut to open the next.',
      'Earn 75% on Rainbow Cake to start. Cut the mystery centre and score 80% to unlock a three-fruit medley.',
    ][course];
    levels.forEach((level, i) => {
      if (level.course !== course) return;
      const button = document.createElement('button');
      const thumb = pantry[i].firstChild.cloneNode();
      const note = best[i] ? 'Best ' + best[i] + '%' : level.pass + '% to pass';
      button.disabled = !unlocked(i, best);
      button.setAttribute('aria-current', String(i === run.index));
      button.append(thumb, label('span', level.name), label('small', button.disabled ? 'Locked' : note));
      button.addEventListener('click', () => choose(i));
      list.append(button);
    });
  }

  courses.forEach((name, i) => {
    const tab = label('button', name);
    tab.addEventListener('click', () => orders(i));
    get('courses').append(tab);
  });

  function panel(action, course = run.level.course) {
    const sections = {
      help: ['instructions', 'How to play'], hint: ['advice', 'Chef’s hint'],
      menu: ['levels', 'Courses'], pause: ['rest', 'Paused'],
    };
    const [show, title] = sections[action];
    for (const [section] of Object.values(sections)) get(section).hidden = section !== show;
    get('sheet-title').textContent = title;
    get('back').textContent = run.phase === 'rolling' ? 'Resume' : 'Back to board';
    if (action === 'menu') orders(course);
    if (action === 'hint') get('tip').textContent = hint(run, slow);
    if (action === 'pause') {
      get('rest').textContent = run.item.name + ' · ' + run.pieces.length + ' of ' + run.item.count
        + ' slices · Target ' + millimetres(run.item.target);
    }
    sheet.dataset.opener = action;
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
  }

  function updateMeter() {
    const { position, last, item } = run;
    const width = run.phase === 'settling' ? run.pieces.at(-1).width : position - last;
    const mm = millimetres(width);
    if (nowText.data !== mm) nowText.data = mm;
    const ratio = width / item.target;
    needle.style.left = Math.min(100, ratio * 50) + '%';
    needle.classList.toggle('sl-on', Math.abs(1 - ratio) <= .15);
    const goal = (item.length / 2 - last) / item.target;
    const hideCentre = item.id !== 'mystery' || goal <= 0 || goal > 2 || Boolean(run.surprise);
    if (centre.hidden !== hideCentre) centre.hidden = hideCentre;
    if (!centre.hidden) centre.style.left = goal * 50 + '%';
  }

  function guide() {
    const { item, phase, level, previous } = run;
    get('start').hidden = phase !== 'ready';
    let text;
    if (phase === 'ready') {
      text = item.id === 'mystery' ? 'Cut the gold centre to reveal the emoji.'
        : 'Cut ' + item.count + ' even slices. Tap on the green line.';
    } else if (phase === 'rolling') {
      text = item.id === 'mystery' && !run.surprise ? 'Hit the gold mark at the centre.'
        : 'Tap on green. The last slice is automatic.';
    } else text = 'Last slice measured automatically';
    const leg = level.items.length > 1 ? (previous.length + 1) + '/3 · ' : '';
    get('guidance').textContent = leg + (slow ? 'Slow · ' : '') + text;
  }

  function tally() {
    const { pieces, item } = run;
    get('count').textContent = pieces.length + ' / ' + item.count;
    get('grade').textContent = (pieces.length ? score(run) : '—') + '%';
    const marks = Array.from({ length: item.count }, (_, i) => {
      const mark = document.createElement('i');
      if (pieces[i]) {
        const n = pieces[i].grade;
        mark.title = millimetres(pieces[i].width) + ' · ' + n + '%';
        mark.dataset.grade = n >= 85 ? 'high' : n >= 60 ? 'mid' : 'low';
      }
      return mark;
    });
    get('marks').replaceChildren(...marks);
  }

  function addPieces() {
    if (run.pieces.length === board.bodies.length) return;
    for (const piece of run.pieces.slice(board.bodies.length)) {
      board.drop(run.item, piece);
      if (!piece.heel) {
        sound.chop(run.item.id, piece.grade);
        if (!reduced) view.burst(run.item);
        feedback.hidden = false;
        feedback.replaceChildren(label('strong', piece.grade + '%'),
          label('span', millimetres(piece.width) + (piece.surprise ? ' · Found!' : '')));
        feedback.dataset.grade = piece.grade >= 85 ? 'high' : piece.grade >= 60 ? 'mid' : 'low';
      }
    }
    tally();
    guide();
  }

  function advanceOrder() {
    const { passed, more } = verdict(run);
    if (more) start(run.index, [...run.previous, score(run)]);
    else start(passed ? nextLevel(run.index, best) : run.index);
    canvas.focus({ preventScroll: true });
  }

  function result() {
    const { passed, photo, missed, value, more } = verdict(run);
    const { index, level, item, previous } = run;
    if (!more && !missed) {
      // Another tab may have finished a run since this board opened.
      readScores().forEach((saved, i) => { best[i] = Math.max(best[i] || 0, saved); });
      best[index] = Math.max(best[index] || 0, value);
      try { localStorage.setItem(storageKey, JSON.stringify(best)); } catch { /* Session-only. */ }
    }
    const next = more ? level.items[previous.length + 1].name : levels[nextLevel(index, best)].name;
    const end = index === levels.length - 1 && !more && passed;
    refreshPantry();
    get('award').textContent = photo ? 'Cover shot' : missed ? 'Hidden' : passed ? 'Passed' : 'Practice';
    get('total').textContent = value + '%';
    get('title').textContent = missed ? 'Centre missed' : end ? 'Menu complete!' :
      photo ? 'Picture perfect' : passed ? 'Nicely sliced' : 'Try a steadier beat';
    const medley = level.items.length > 1;
    get('summary').textContent = missed ? 'Cut at 76 mm to find the hidden emoji.' :
      medley ? 'Medley · ' + [...previous, score(run)].map(n => n + '%').join(' / ') + ' · 80% to pass' :
      passed ? item.name + ' · ' + (photo ? 'Cover shot earned!' : 'Reach 85% for a cover shot.') :
      'Aim for ' + millimetres(item.target) + ' each · ' + level.pass + '% to pass';
    const log = Array.from({ length: item.count }, (_, i) => {
      const entry = document.createElement('span');
      const slice = run.pieces[i];
      entry.append(label('small', slice ? millimetres(slice.width) : 'Missed'),
        label('b', (slice?.grade ?? 0) + '%'));
      return entry;
    });
    get('log').replaceChildren(...log);
    get('next').hidden = !(passed || more);
    get('next').textContent = (end ? 'Play again' : 'Next: ' + next) + ' →';
    get('again').textContent = medley && !more ? 'Retry medley' : 'Retry';
    get('controls').hidden = get('stats').hidden = feedback.hidden = true;
    get('end').hidden = false;
    get('end').classList.toggle('sl-photo', photo);
    sound.finish(verdict(run));
  }

  function tick(at) {
    // Travel follows elapsed time even if a slow frame crossed a beat.
    // Limit the rigid-body catch-up independently so it can't stall input.
    const dt = Math.max(0, (at - lastTime) / 1000);
    lastTime = Math.max(lastTime, at);
    time += dt;
    const phase = run.phase;
    advance(run, dt, slow, reduced);
    addPieces();
    if (!reduced) sound.clack(board.update(Math.min(dt, .2), run.position - run.last));
    if (phase === 'rolling') updateMeter();
    if (run.sinceCut > .72 && !feedback.hidden) feedback.hidden = true;
    if (phase !== 'result' && run.phase === 'result') result();
    view.paint(run, board, time, dt, reduced);
  }

  function animate(at) {
    if (paused()) return;
    tick(at);
    if (run.phase !== 'result' && !(reduced && run.phase === 'ready')) frame = requestAnimationFrame(animate);
  }

  function sync() {
    cancelAnimationFrame(frame);
    sound.pause(paused());
    lastTime = performance.now();
    if (!paused()) frame = requestAnimationFrame(animate);
  }

  function start(index, previous) {
    run = newRun(index, previous);
    board = new Board();
    view.reset();
    root.dataset.food = run.item.id;
    time = 0;
    get('end').hidden = feedback.hidden = true;
    get('stats').hidden = get('controls').hidden = false;
    get('menu').firstElementChild.textContent = courses[run.level.course];
    get('name').textContent = run.item.name;
    get('number').textContent = String(index + 1).padStart(2, '0');
    get('target').textContent = millimetres(run.item.target);
    refreshPantry();
    updateMeter();
    guide();
    tally();
    sync();
  }

  function retry() {
    const restart = run.phase === 'result' && !verdict(run).more;
    start(run.index, restart ? [] : run.previous);
    canvas.focus({ preventScroll: true });
  }

  function act(action) {
    if (action === 'slice') {
      if (run.phase === 'result') { advanceOrder(); return; }
      tick(performance.now());
      if (!cut(run)) return;
      time = Math.max(.4, time);
      addPieces();
      updateMeter();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(animate);
    } else if (action === 'retry') retry();
    else if (action === 'sound') {
      const enabled = sound.toggle();
      const button = get('sound');
      button.setAttribute('aria-pressed', String(enabled));
      button.setAttribute('aria-label', enabled ? 'Mute' : 'Unmute');
      button.title = button.getAttribute('aria-label') + ' (M)';
    } else if (typeof action === 'number') {
      panel('menu', action);
      sheet.dataset.opener = String(action);
    } else panel(action);
  }

  for (const name of ['menu', 'help', 'hint', 'pause', 'sound', 'retry']) {
    get(name).addEventListener('click', () => act(name));
  }
  get('next').addEventListener('click', advanceOrder);
  get('again').addEventListener('click', retry);
  get('back').addEventListener('click', () => sheet.close());
  get('close').addEventListener('click', () => sheet.close());
  get('slow').addEventListener('change', event => {
    slow = event.target.checked;
    get('tip').textContent = hint(run, slow);
    guide();
  });
  function motion() {
    reduced = media.matches || get('reduce').checked;
    root.classList.toggle('sl-reduced', reduced);
    sync();
  }
  get('reduce').addEventListener('change', motion);
  function preference() {
    get('reduce').checked = get('reduce').disabled = media.matches;
    motion();
  }
  media.addEventListener('change', preference);

  const observer = new MutationObserver(sync);
  for (const dialog of modal) observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', sync);
  controls(root, paused, act);
  view.resize();
  start(0);
  preference();
  new ResizeObserver(() => {
    view.resize();
    view.paint(run, board, time, 0, reduced);
  }).observe(canvas);
}
