import { actionKey, courses, forms, Run } from './course.js';
import { createTrack, loadArt } from './track.js';
import { instruments } from './audio.js';

const digits = score => String(score).padStart(4, '0');
const bestKey = course => 'featurecreep:affinity:' + course.scene;

function loadBest(course) {
  try {
    const score = Number(localStorage.getItem(bestKey(course)));
    if (Number.isSafeInteger(score) && score > 0 && score <= course.gates.length * 200) return score;
  } catch { /* Local scores are optional. */ }
  return 0;
}

export async function mountAffinity(root) {
  const get = id => root.querySelector('#gaf-' + id);
  const canvas = get('track');
  const play = get('play');
  const dialog = get('dialog');
  const sound = get('sound');
  const action = get('action');
  const choices = get('choices');
  const hearts = [...get('lives').children];
  const buttons = { arrowup: get('up'), arrowdown: get('down') };
  for (const button of root.querySelectorAll('[data-form]')) buttons[button.dataset.form] = button;

  const games = document.querySelector('#games-menu');
  const history = document.querySelector('#history-dialog');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const reduce = get('reduce');
  reduce.checked = media.matches;
  const audio = instruments();
  const art = await loadArt();
  const track = createTrack(canvas, get('course'), art);
  const records = courses.map(() => 0);
  let courseIndex, run, previousBest, mode, returnTo;
  let lastFrame = 0;
  let tapped = false;
  let touch;
  let pointerFocus;
  const held = new Map();

  function say(message) { get('live').textContent = message; }

  function syncBest(index) {
    const saved = loadBest(courses[index]);
    if (saved > records[index]) {
      records[index] = saved;
      if (index === courseIndex) previousBest = saved;
    }
    return records[index];
  }

  function readTrack() {
    const current = 'Lane ' + (run.lane + 1) + ', ' + forms[run.form].label + '. ';
    if (run.finished) return current + (run.phase === 'lost' ? 'Out of lives.' : 'Course complete.');
    const names = [...run.next.lanes].map(key => forms[key].label);
    return current + 'Next: ' + names[run.lane] + '. Top to bottom: ' + names.join(', ') + '.';
  }

  function refreshRunner() {
    root.dataset.lane = run.lane + 1;
    root.dataset.shape = run.form;
    canvas.setAttribute('aria-label', readTrack());
    for (const key of Object.keys(forms)) buttons[key].setAttribute('aria-pressed', key === run.form);
  }

  function refresh() {
    refreshRunner();
    root.dataset.phase = run.phase;
    get('score').textContent = digits(run.score);
    get('best').textContent = digits(records[courseIndex]);
    get('streak').textContent = run.streak;
    get('lives').setAttribute('aria-label', run.lives + ' remaining');
    hearts.forEach((heart, i) => heart.classList.toggle('gaf-empty', i >= run.lives));
    const total = run.course.gates.length;
    get('progress').max = total;
    get('progress').value = run.passed;
    get('count').textContent = run.passed + ' / ' + total;
    const captions = { ready: 'Start run', running: 'Pause', paused: 'Resume', lost: 'Retry', won: 'Replay' };
    play.querySelector('span').textContent = captions[run.phase];
    play.setAttribute('aria-label', captions[run.phase]);
    get('continue').hidden = run.phase !== 'paused' || dialog.open;
  }

  function clearKeys() {
    for (const key of held.values()) buttons[key]?.classList.remove('gaf-held');
    held.clear();
    touch = null;
  }

  function select(index) {
    courseIndex = index;
    run = new Run(courses[index]);
    previousBest = syncBest(index);
    get('number').textContent = '0' + (index + 1);
    get('name').textContent = run.course.name;
    get('course').setAttribute('aria-label', 'Choose course: ' + run.course.name);
    track.reset(run);
    tapped = false;
    audio.silence(false);
    refresh();
    track.frame(0, reduce.checked);
  }

  function start() {
    if (dialog.open) dialog.close();
    if (run.finished) select(courseIndex);
    run.phase = 'running';
    lastFrame = performance.now();
    audio.silence(false);
    audio.tap();
    refresh();
    say(run.course.name + '. ' + readTrack());
  }

  function pause() {
    if (run.phase !== 'running') return;
    run.phase = 'paused';
    audio.silence(true);
    touch = null;
    refresh();
    say('Paused.');
  }

  function chooseCourses() {
    const options = courses.map((course, index) => {
      const option = document.createElement('button');
      const image = document.createElement('img');
      image.src = art[course.scene].src;
      image.alt = '';
      const label = document.createElement('span');
      const title = document.createElement('b');
      title.textContent = '0' + (index + 1) + '   ' + course.name;
      const detail = document.createElement('small');
      const pace = ['Easy', 'Brisk', 'Fast'][index];
      detail.textContent = pace + ' · ' + course.gates.length + ' gates · Best ' + digits(syncBest(index));
      label.append(title, detail);
      option.append(image, label);
      if (index === courseIndex) option.setAttribute('aria-current', 'true');
      option.addEventListener('click', () => {
        dialog.close();
        select(index);
        play.focus({ preventScroll: true });
        say(course.name + ' selected. Press Space to start.');
      });
      return option;
    });
    choices.replaceChildren(...options);
  }

  function show(nextMode) {
    if (nextMode === 'courses' && dialog.open) returnTo = mode;
    else returnTo = run.phase === 'running' || nextMode === 'pause' ? 'running' : null;
    pause();
    mode = nextMode;
    const paused = mode === 'pause';
    const result = paused || mode === 'lost' || mode === 'won';
    const hasNext = mode === 'won' && courseIndex < courses.length - 1;
    const titles = { help: 'How to play', courses: 'Choose course', pause: 'Run paused', won: 'Course complete!', lost: 'Out of lives' };
    const labels = { help: returnTo === 'running' ? 'Resume' : 'Got it', courses: 'Cancel', pause: 'Resume',
      won: hasNext ? 'Next course →' : 'Play again', lost: 'Retry' };
    get('eyebrow').textContent = result ? run.course.name + (run.score > previousBest && !paused ? ' · New best' : '') : 'Geometry Affinity';
    get('title').textContent = titles[mode];
    get('guide').hidden = mode !== 'help';
    choices.hidden = mode !== 'courses';
    get('result').hidden = !result;
    get('retry').hidden = !paused && !hasNext;
    get('retry').textContent = paused ? 'Restart' : 'Replay';
    get('pick').hidden = !result;
    action.textContent = labels[mode];
    if (result) {
      get('recap').textContent = run.matches + ' of ' + run.course.gates.length + ' gates matched · ' +
        run.lives + (run.lives === 1 ? ' life' : ' lives') + ' left';
      get('final').textContent = digits(run.score);
      get('record').textContent = digits(records[courseIndex]);
      get('combo').textContent = run.longest;
    }
    if (mode === 'courses') chooseCourses();
    if (!dialog.open) dialog.showModal();
    get('continue').hidden = true;
    dialog.scrollTop = 0;
    const focus = mode === 'courses' ? choices.querySelector('[aria-current]') : mode === 'help' ? get('close') : action;
    focus.focus({ preventScroll: true });
  }

  function dismiss() {
    if (returnTo && returnTo !== 'running') {
      show(returnTo);
      get('pick').focus({ preventScroll: true });
      return;
    }
    dialog.close();
    if (returnTo === 'running' && run.phase === 'paused') start();
    else refresh();
  }

  function restart(index) {
    dialog.close();
    select(index);
    start();
    play.focus({ preventScroll: true });
  }

  function toggleRun() {
    if (run.phase === 'running') show('pause');
    else start();
  }

  function toggleSound() {
    const enabled = audio.toggle();
    sound.setAttribute('aria-pressed', !!enabled);
    say(enabled === null ? 'Sound unavailable' : enabled ? 'Sound on' : 'Sound off');
  }

  function steer(key) {
    if (games.open || history.open || dialog.open) return;
    const { lane, form } = run;
    if (!run.steer(key)) return;
    track.change(lane, form);
    if (lane !== run.lane) audio.move(run.lane);
    else audio.morph(run.form);
    refreshRunner();
    say(readTrack());
    track.frame(0, reduce.checked);
  }

  function tick(dt) {
    const events = run.advance(dt);
    for (const event of events) {
      track.impact(event);
      audio.hit(event);
      tapped = false;
      if (run.score > syncBest(courseIndex)) {
        records[courseIndex] = run.score;
        try { localStorage.setItem(bestKey(run.course), String(run.score)); } catch { /* Keep this session's score. */ }
      }
      const result = event.points ? '+' + event.points : event.protectedMiss ? 'Shielded' :
        'Miss. ' + run.lives + (run.lives === 1 ? ' life' : ' lives');
      say(result + '. ' + readTrack());
      refresh();
    }
    if (!tapped && run.next && run.next.at - run.time < run.course.tempo * .48) {
      tapped = true;
      audio.tap();
    }
    if (run.finished) {
      audio.finish(run.phase === 'won');
      show(run.phase);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (dialog.open || games.open || history.open || document.hidden) return;
    if (run.phase === 'ready' && (reduce.checked || now - lastFrame < 40)) return;
    if (run.phase !== 'running' && run.phase !== 'ready') return;
    const dt = Math.min(.125, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (run.phase === 'running') tick(dt);
    track.frame(dt, reduce.checked);
  }

  get('close').addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dismiss();
  });
  action.addEventListener('click', () => {
    if (mode === 'won' || mode === 'lost') {
      const hasNext = mode === 'won' && courseIndex + 1 < courses.length;
      restart(hasNext ? courseIndex + 1 : courseIndex);
    } else dismiss();
  });
  get('pick').addEventListener('click', () => show('courses'));
  get('retry').addEventListener('click', () => restart(courseIndex));
  get('continue').addEventListener('click', start);
  play.addEventListener('click', toggleRun);
  sound.addEventListener('click', toggleSound);
  get('course').addEventListener('click', () => show('courses'));
  get('help').addEventListener('click', () => show('help'));
  reduce.addEventListener('change', () => track.frame(0, reduce.checked));
  media.addEventListener('change', () => {
    reduce.checked = media.matches;
    track.frame(0, reduce.checked);
  });

  for (const [key, button] of Object.entries(buttons)) {
    button.addEventListener('pointerdown', event => {
      if (event.button === 0) steer(key);
    });
    button.addEventListener('click', event => {
      if (event.detail === 0) steer(key);
    });
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || touch) return;
    canvas.setPointerCapture(event.pointerId);
    touch = { id: event.pointerId, y: event.clientY, lane: run.lane, moved: false };
  });
  function swipe(event) {
    if (touch?.id !== event.pointerId || touch.moved) return;
    const dy = event.clientY - touch.y;
    if (Math.abs(dy) >= clampSwipe(canvas.clientHeight)) {
      touch.moved = true;
      steer(touch.lane + Math.sign(dy));
    }
  }
  function clampSwipe(height) { return Math.min(56, Math.max(24, height * .12)); }
  canvas.addEventListener('pointermove', swipe);
  canvas.addEventListener('pointerup', event => {
    if (touch?.id !== event.pointerId) return;
    swipe(event);
    if (!touch.moved) steer(track.laneAt(event.clientY));
    touch = null;
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (touch?.id === event.pointerId) touch = null;
  });

  const menus = [root.querySelector('.games-button'), document.querySelector('#history-trigger')];
  for (const trigger of menus) trigger.addEventListener('click', pause, true);
  // A second finger during a swipe may not generate a click. Keep dialog scrolling native.
  for (const button of [...menus, play, sound, get('help'), get('course'), get('continue')]) {
    let lastTouch = -Infinity;
    button.addEventListener('touchend', event => {
      const point = event.changedTouches[0];
      if (!button.contains(document.elementFromPoint(point.clientX, point.clientY))) return;
      event.preventDefault();
      lastTouch = performance.now();
      button.focus({ preventScroll: true });
      button.click();
    }, { passive: false });
    button.addEventListener('click', event => {
      if (event.detail && performance.now() - lastTouch < 450) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
  }
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('dialog')) pointerFocus = event.target.closest('button, a');
  }, true);

  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') pointerFocus = null;
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
    const key = actionKey(event);
    if (!key) return;
    const id = event.code || key;
    const activate = key === 'enter' || key === ' ';
    if (activate && event.repeat && event.target.closest('button, a, summary')) {
      event.preventDefault();
      return;
    }
    if (games.open || history.open) return;
    if (dialog.open) {
      if ((key === 'p' && mode === 'pause') || (key === 'h' && mode === 'help') || (key === 'c' && mode === 'courses')) {
        event.preventDefault();
        if (!event.repeat && !held.has(id)) dismiss();
      }
      return;
    }
    // Only Space doubles as a run shortcut after pointer input.
    if (activate && event.target.closest('button, a') && (key === 'enter' || pointerFocus !== event.target)) return;
    event.preventDefault();
    if (event.repeat || held.has(id)) return;
    held.set(id, key);
    if (activate) toggleRun();
    else if (key === 'p' || key === 'escape') {
      if (run.phase === 'running' || run.phase === 'paused') toggleRun();
    } else if (key === 'm') toggleSound();
    else if (key === 'h') show('help');
    else if (key === 'c') show('courses');
    else if (key === 'l') say(readTrack());
    else {
      buttons[key]?.classList.add('gaf-held');
      steer(key);
    }
  });
  document.addEventListener('keyup', event => {
    const id = event.code || actionKey(event);
    const key = held.get(id);
    if (!key) return;
    held.delete(id);
    if (![...held.values()].includes(key)) buttons[key]?.classList.remove('gaf-held');
  });
  function suspend() {
    pause();
    clearKeys();
    audio.silence(true);
  }
  window.addEventListener('blur', suspend);
  window.addEventListener('pagehide', suspend);
  window.addEventListener('focus', () => {
    audio.silence(run.phase === 'paused');
    get('best').textContent = digits(syncBest(courseIndex));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
    else audio.silence(run.phase === 'paused');
  });

  select(0);
  play.disabled = false;
  new ResizeObserver(() => {
    track.resize();
    track.frame(0, reduce.checked);
  }).observe(canvas);
  requestAnimationFrame(frame);
}
