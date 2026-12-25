import { board, brisk, dryTime, periods, position, pressureFor, SchoolDay } from './lesson.js';
import { action, aim, contact, physical, Wipe } from './controls.js';
import { createBoard } from './board.js';
import { classroomAudio } from './audio.js';

function read(key) {
  try { return localStorage.getItem('homework:' + key); } catch { return null; }
}

function save(key, value) {
  try { localStorage.setItem('homework:' + key, value); } catch { /* Optional on school devices. */ }
}

function label(element, value) {
  if (element.textContent !== value) {
    if (element.firstChild) element.firstChild.data = value;
    else element.textContent = value;
  }
}

function describe(word) {
  if (!word || word.done) return 'Clear';
  return (word.star ? 'Star, gentle: ' : 'Note: ') + word.text;
}

export async function mountHomework(root) {
  const el = Object.fromEntries([...root.querySelectorAll('[id^="hw-"]')].map(e => [e.id.slice(3), e]));
  const dialogs = [el.dialog, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const blocked = () => document.hidden || dialogs.some(d => d.open);
  const day = new SchoolDay(report);
  const surface = createBoard(el.board);
  const audio = classroomAudio();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const held = new Map();
  const has = value => [...held.values()].includes(value);
  const cursor = { slot: 0, keyboard: false };
  const clock = root.querySelector('.hw-time');
  const grades = ['A+', 'A', 'B', 'C'];
  let best = Math.max(0, Number(read('score')) || 0);
  const savedGrade = read('grade');
  let grade = grades.includes(savedGrade) ? savedGrade : null;
  let enabled = read('sound') === 'on';
  let keyboardFocus = true;
  let pointer, wipe, last, repeatAt, feedbackUntil, writingUntil, nextWipeSound;
  let briskAt = 0;
  let repaint = true;

  function say(text) { label(el.live, text); }

  function syncMotion() {
    el.motion.checked = motion.matches || read('motion') === 'reduced';
    el.motion.disabled = motion.matches;
    root.classList.toggle('hw-still', el.motion.checked);
    repaint = true;
  }

  function syncSound() {
    el.sound.setAttribute('aria-pressed', String(enabled));
    el.sound.title = enabled ? 'Mute (M)' : 'Turn sound on (M)';
    audio.switchSound(enabled, blocked());
  }

  function toggleSound() {
    enabled = !enabled;
    save('sound', enabled ? 'on' : 'off');
    syncSound();
    audio.sound('star');
  }

  function showTime(tick) {
    const seconds = Math.ceil(day.remaining);
    label(el.timer, '0:' + String(seconds).padStart(2, '0'));
    el.hand.style.transform = 'rotate(' + (-6 * seconds) + 'deg)';
    clock.classList.toggle('hw-last', seconds <= 6);
    if (tick && seconds) {
      audio.sound('tick');
      if (seconds === 5) say('Five seconds to the bell!');
    }
  }

  function updateSheet() {
    const submitted = day.sheet.filter(w => w.star).length;
    const left = day.left;
    label(el.words, !left && day.warning ? 'More ink soon' : left + (left === 1 ? ' word left' : ' words left'));
    label(el.readable, submitted ? (submitted - day.mistakes) + '/' + submitted : '—');
    label(el.mistakes, day.mistakes + '/2');
    label(el.score, String(day.score));
    label(el.best, [grade, best || ''].filter(Boolean).join(' · ') || '—');
    el.empty.hidden = !!day.sheet.length;
  }

  function tip(message) {
    if (!message && cursor.keyboard) message = 'Space: gentle ★ · Shift: brisk · N: next';
    el.hint.firstElementChild.hidden = !!message;
    el.tip.hidden = !message;
    if (message) label(el.tip, message);
  }

  function transfer(word) {
    const i = day.sheet.indexOf(word);
    let note = el.notes.children[i];
    if (!note) {
      note = document.createElement('li');
      if (word.star) {
        const star = document.createElement('i');
        star.textContent = '★';
        note.append(star);
      }
      const text = document.createElement('span');
      text.textContent = word.text;
      note.style.color = word.color;
      note.append(text);
      el.notes.append(note);
    }
    note.classList.toggle('hw-smear', word.smeared);
    note.classList.toggle('hw-lost', word.star && word.smeared);
    const status = word.smeared ? 'Smudged' : 'Clear';
    const percent = Math.floor(word.residue * 100 + .0001) + '%';
    const lost = word.smeared && word.star;
    note.setAttribute('aria-label', (word.star ? 'Key word ' : '') + word.text + ', ' + status);
    const points = lost ? 'Smudge' : '+' + word.points;
    label(el.feedback, points + ' · ' + (word.star ? percent : 'Note'));
    el.feedback.style.left = Math.min(84, Math.max(16, word.x / board.width * 100)) + '%';
    el.feedback.style.top = 'max(1.95em, ' + (word.y - 32) / board.height * 100 + '%)';
    el.feedback.classList.toggle('hw-bad', lost);
    el.feedback.hidden = false;
    feedbackUntil = day.elapsed + 1.1;
    if (lost) tip('★ Smudged! Slow down and lift on green.');
    else if (word.star) tip('★ ' + day.streak + ' in a row · ' + percent + ' residue. Lift!');
    else tip(word.smeared ? 'Fast note! No star lost.' : 'Try a faster swipe on notes for +90.');
    say(word.text + ': ' + status + ', ' + percent + ' residue. ' + day.left + ' left.');
    audio.sound(word.smeared && word.star ? 'smear' : word.star ? 'star' : 'note');
    updateSheet();
  }

  function finish() {
    release();
    const won = day.phase === 'won';
    const between = day.phase === 'between';
    const [title, reason] = {
      dirty: ['Bell Rang — Board Still Dirty', 'Swipe fast on unstarred notes to save time.'],
      failed: ['Homework Unreadable — Student Failed', 'Two stars smudged. Wipe gently and lift on green.'],
      between: ['Period ' + (day.index + 1) + ' cleared!', 'Next up: ' + periods[day.index + 1]?.subject + '. Watch for more rewrites.'],
      won: [day.grade === 'A+' ? 'Honor Roll!' : 'Class dismissed!', 'Mia passed all three periods! ' + day.score + ' points · ' + Math.ceil(day.remaining) + 's to spare.'],
    }[day.phase];
    if (won && (!grade || grades.indexOf(day.grade) < grades.indexOf(grade))) {
      grade = day.grade;
      save('grade', grade);
    }
    if (day.score > best) {
      best = day.score;
      save('score', best);
    }
    updateSheet();
    root.dataset.phase = day.phase;
    el.parked.hidden = false;
    el.pad.hidden = true;
    el.teacher.hidden = el.feedback.hidden = true;
    el.result.hidden = false;
    el.board.inert = true;
    el.pause.disabled = true;
    label(el.outcome, title);
    label(el.mark, day.grade);
    label(el.summary, reason);
    label(el.continue, between ? 'Next period' : won ? 'Play again' : 'Retry period');
    el.new.hidden = won || day.index === 0;
    el.continue.focus({ preventScroll: true });
    say(title + ' ' + day.grade + '. ' + reason);
  }

  function report(event, word) {
    repaint = true;
    if (event === 'transfer' || event === 'smear') return transfer(word);
    audio.sound(event);
    if (event === 'warning') {
      el.teacher.hidden = false;
      label(el.call, day.lesson.rewrites[day.written] ? 'One more ★ word!' : 'Don’t forget this!');
      say('Teacher writing in space ' + (day.warning.slot + 1) + '.');
    } else if (event === 'rewrite') {
      writingUntil = day.elapsed + .7;
      label(el.call, word.text + '!');
      say('New word in space ' + (word.slot + 1) + '. ' + describe(word));
      updateSheet();
    } else {
      finish();
    }
  }

  function pressure(force) {
    const fast = force > brisk;
    el.needle.style.left = force * 100 + '%';
    el.speed.classList.toggle('hw-fast', fast);
    label(el.force, !force ? 'Lifted' : fast ? 'Brisk' : 'Gentle');
  }

  function place(point, tilt = 0) {
    if (!el.pad.classList.contains('hw-pressed')) {
      el.parked.hidden = true;
      el.pad.classList.remove('hw-aim');
      el.pad.hidden = false;
      el.pad.classList.add('hw-pressed');
    }
    el.pad.style.left = Math.max(1, Math.min(99, point.x / board.width * 100)) + '%';
    el.pad.style.top = Math.max(0, Math.min(100, point.y / board.height * 100)) + '%';
    el.pad.style.setProperty('--tilt', (el.motion.checked ? 0 : tilt) + 'deg');
  }

  function lift() {
    wipe = null;
    pressure(0);
    el.pad.classList.remove('hw-pressed');
    const aiming = cursor.keyboard && el.result.hidden;
    el.pad.classList.toggle('hw-aim', aiming);
    el.pad.hidden = !aiming && (day.phase !== 'ready' || day.index !== 0);
    el.parked.hidden = !el.pad.hidden;
    const point = position(cursor.slot, day.lesson.columns);
    el.pad.style.left = aiming ? point.x / board.width * 100 + '%' : '';
    el.pad.style.top = aiming ? (point.y - 49) / board.height * 100 + '%' : '';
  }

  function release() {
    held.clear();
    if (pointer && el.board.hasPointerCapture(pointer.id)) el.board.releasePointerCapture(pointer.id);
    pointer = null;
    lift();
  }

  function prepare(mode) {
    if (mode === 'new') day.prepare(0, 0, 0);
    if (mode === 'next') day.next();
    if (mode === 'retry') day.retry();
    root.dataset.phase = day.phase;
    el.result.hidden = el.teacher.hidden = el.feedback.hidden = true;
    el.board.inert = false;
    el.pause.disabled = false;
    cursor.slot = 0;
    cursor.keyboard = false;
    release();
    tip();
    el.notes.replaceChildren();
    label(el.period, 'Period ' + (day.index + 1) + ' / ' + periods.length);
    label(el.subject, day.lesson.subject);
    const art = day.lesson.art;
    el.left.src = new URL('./art/' + art[0] + '.webp', import.meta.url);
    el.right.src = new URL('./art/' + art[1] + '.webp', import.meta.url);
    nextWipeSound = writingUntil = feedbackUntil = 0;
    showTime(false);
    updateSheet();
    if (mode) {
      el.board.focus({ preventScroll: true });
      say(day.lesson.subject + '. ' + day.left + ' words. ' + day.remaining + ' seconds. ' + describe(day.slots[0]));
    }
    repaint = true;
  }

  function begin() {
    if (day.phase !== 'ready') return;
    day.start();
    last = performance.now();
    root.dataset.phase = day.phase;
    syncSound();
    repaint = true;
  }

  function scrub(from, to, force) {
    pressure(force);
    place(to, to.x > from.x ? 6 : -6);
    if (day.elapsed >= nextWipeSound) {
      audio.sound('wipe', force);
      nextWipeSound = day.elapsed + .055;
    }
    day.stroke(from, to, force);
    repaint = true;
  }

  el.board.addEventListener('pointerdown', event => {
    if (pointer || event.button !== 0 || blocked() || !el.result.hidden) return;
    event.preventDefault();
    const bounds = el.board.getBoundingClientRect();
    release();
    el.board.focus({ preventScroll: true });
    el.board.setPointerCapture(event.pointerId);
    cursor.keyboard = false;
    el.board.classList.add('hw-pointer');
    tip();
    begin();
    const point = contact(event, bounds);
    const word = day.at(point);
    if (word) cursor.slot = word.slot;
    pointer = { id: event.pointerId, bounds, point, word, start: day.elapsed };
    place(point);
    repaint = true;
  });

  function move(event) {
    if (event.pointerId !== pointer?.id || blocked()) return;
    const from = pointer.point;
    const to = contact(event, pointer.bounds);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    if (distance < (pointer.word ? 7 : .5)) {
      // A pen can press harder mid-hold without moving the tip.
      from.force = to.force;
      return;
    }
    pointer.point = to;
    pointer.word = wipe = null;
    const speed = distance / Math.max(1 / 240, to.t - from.t);
    scrub(from, to, pressureFor(speed, to.force));
  }

  el.board.addEventListener('pointermove', move);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    el.board.addEventListener(name, event => {
      if (event.pointerId !== pointer?.id) return;
      if (name === 'pointerup') move(event);
      release();
    });
  }

  function select(direction) {
    const next = aim(day, cursor.slot, direction);
    const moved = next !== cursor.slot;
    cursor.slot = next;
    if (moved || !wipe) lift();
    tip();
    say('Space ' + (next + 1) + '. ' + describe(day.slots[next]));
    repaint = true;
  }

  function step(dt, now) {
    if (held.size && now >= repeatAt) {
      const direction = [...held.values()].reverse().find(value => ['left', 'right', 'up', 'down'].includes(value));
      if (direction) select(direction);
      repeatAt = now + 185;
    }
    const fast = has('brisk') && now >= briskAt;
    let word;
    if (pointer?.word && day.elapsed - pointer.start >= .2) word = pointer.word;
    else if (fast || has('gentle')) word = day.slots[cursor.slot];
    if (!word || word !== day.slots[word.slot]) return;
    if (!wipe || wipe.word !== word) wipe = new Wipe(word);
    begin();
    const { from, to } = wipe.advance(Math.min(dt, .075), fast);
    scrub(from, to, fast ? 1 : pressureFor(370, pointer?.point.force));
  }

  function open(help) {
    if (blocked() || (!help && !el.result.hidden)) return;
    label(el.heading, help ? 'How to play' : 'Class paused');
    label(el.back, help ? 'Got it' : 'Resume');
    el.rules.hidden = !help;
    el.retry.hidden = help;
    el.dialog.showModal();
    el.dialog.scrollTop = 0;
  }

  function suspend() {
    release();
    last = performance.now();
    syncSound();
  }

  const opening = new MutationObserver(suspend);
  for (const dialog of dialogs) opening.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', suspend);
  motion.addEventListener('change', syncMotion);
  el.motion.addEventListener('change', () => {
    save('motion', el.motion.checked ? 'reduced' : 'normal');
    syncMotion();
  });
  el.board.addEventListener('focus', () => {
    if (keyboardFocus) {
      el.board.classList.remove('hw-pointer');
      cursor.keyboard = repaint = true;
      lift();
      tip();
      say(describe(day.slots[cursor.slot]));
    }
  });
  el.board.addEventListener('blur', release);
  el.continue.addEventListener('click', () => prepare(
    day.phase === 'between' ? 'next' : day.phase === 'won' ? 'new' : 'retry'));
  el.new.addEventListener('click', () => prepare('new'));
  el.sound.addEventListener('click', toggleSound);
  el.pause.addEventListener('click', () => open(false));
  el.help.addEventListener('click', () => open(true));
  el.back.addEventListener('click', () => el.dialog.close());
  el.retry.addEventListener('click', () => {
    el.dialog.close();
    prepare('retry');
  });

  // A captured scrub can suppress the next tap's click, including an immediate retry.
  const tapTargets = [...root.querySelectorAll('header button, #hw-result button'), document.querySelector('#history-trigger')];
  for (const button of tapTargets) {
    button.addEventListener('touchend', event => {
      const touch = event.changedTouches[0];
      if (!event.cancelable || !touch || !button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
      event.preventDefault();
      keyboardFocus = false;
      button.focus({ preventScroll: true });
      button.click();
    }, { passive: false });
  }
  document.addEventListener('pointerdown', () => { keyboardFocus = false; }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') {
      keyboardFocus = true;
      release();
    }
    if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    const command = action(event);
    if (!command) return;
    const key = physical(event);
    const activation = command === 'gentle' || command === 'enter';
    if (activation && (event.repeat || held.has(key))) {
      event.preventDefault();
      return;
    }
    if (el.dialog.open && (command === 'pause' || command === 'help')) {
      event.preventDefault();
      if (!event.repeat) el.dialog.close();
      return;
    }
    if (blocked()) return;
    const control = event.target.closest?.('button, a, input, summary, video');
    if (control && (keyboardFocus || !el.result.hidden) && (activation || command === 'brisk')) return;
    if (command === 'enter') return;
    event.preventDefault();
    if (event.repeat || held.has(key)) return;
    if (command === 'sound') return toggleSound();
    if (command === 'pause' || command === 'help') return open(command === 'help');
    if (command === 'retry') return prepare('retry');
    if (command === 'read') {
      say(Math.ceil(day.remaining) + ' seconds. ' + day.slots.map((w, i) => (i + 1) + ': ' + describe(w)).join('. '));
      return;
    }
    if (!el.result.hidden || pointer) return;
    el.board.focus({ preventScroll: true });
    el.board.classList.remove('hw-pointer');
    cursor.keyboard = repaint = true;
    if (command === 'brisk' && !has('brisk')) briskAt = performance.now() + 70;
    held.set(key, command);
    if (command !== 'gentle' && command !== 'brisk') {
      select(command);
      repeatAt = performance.now() + 340;
    }
  });
  document.addEventListener('keyup', event => {
    const key = physical(event);
    if (!held.delete(key)) return;
    if (!has('gentle') && !has('brisk')) lift();
  });

  function frame(now) {
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    if (!blocked() && el.result.hidden) {
      const seconds = Math.ceil(day.remaining);
      day.tick(dt);
      if (Math.ceil(day.remaining) !== seconds) showTime(true);
      if (el.result.hidden) {
        step(dt, now);
        if (!el.feedback.hidden && day.elapsed >= feedbackUntil) {
          el.feedback.hidden = true;
          tip();
        }
        if (!el.teacher.hidden && !day.warning && day.elapsed >= writingUntil) el.teacher.hidden = true;
      }
      if (day.warning || day.elapsed < writingUntil || day.sheet.some(word =>
        day.elapsed >= word.finished + dryTime && day.elapsed - dt < word.finished + dryTime)) repaint = true;
    }
    if (repaint) {
      surface.draw(day, cursor, el.motion.checked);
      repaint = false;
    }
    requestAnimationFrame(frame);
  }

  new ResizeObserver(() => {
    surface.resize();
    release();
    repaint = true;
  }).observe(el.board);
  prepare();
  syncMotion();
  syncSound();
  await document.fonts.load('67px "Homework Brush"').catch(() => {});
  surface.draw(day, cursor, el.motion.checked);
  root.setAttribute('aria-busy', 'false');
  last = performance.now();
  requestAnimationFrame(frame);
}
