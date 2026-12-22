import { Broadsheet, editions, fallbackTypeScale, narrow, wide } from './press.js';
import { townBand } from './sound.js';

export async function mountMayor(root) {
  const $ = selector => root.querySelector(selector);
  const rule = $('#gm-rule');
  const scale = $('#gm-scale');
  const lines = $('#gm-lines');
  const goal = $('#gm-goal');
  const cry = $('#gm-cry');
  const meter = $('.gm-meter div');
  const note = $('#gm-note');
  const pace = $('#gm-pace');
  const caption = $('#gm-caption');
  const read = $('#gm-read');
  const undo = $('#gm-undo');
  const dialog = $('#gm-dialog');
  const sound = $('#gm-sound');
  const band = townBand();
  sound.disabled = !window.AudioContext;

  // Measure the same type used for print, once, outside the drag path.
  const font = '530 100px Newsreader, Georgia, serif';
  const faces = await document.fonts.load(font).catch(() => []);
  const context = document.createElement('canvas').getContext('2d');
  context.font = font;
  const advance = text => context.measureText(text).width / 100;
  const typeScale = faces.length ? 1 : fallbackTypeScale(advance);
  lines.style.fontSize = typeScale + 'em';
  const measure = word => advance(word) * typeScale;

  let sheet, issue, drag, frame, lastFrame, remaining, speaking, layout;
  let paused = false;
  let audible = false;
  let automatic = true;
  let lastClick = 0;
  const timed = () => automatic && sheet.phase === 'reading';

  const streamers = $('.gm-streamers');
  for (let i = 0; i < 36; i++) {
    const strip = document.createElement('i');
    strip.style.left = (i * 37 % 100) + '%';
    strip.style.animationDelay = (i * 17 % 31) / 18 + 's';
    strip.style.animationDuration = (2.1 + (i % 6) * 0.25) + 's';
    streamers.append(strip);
  }

  function typeset() {
    const rows = [...sheet.locked, ...sheet.loose];
    const count = sheet.locked.length;
    rule.style.left = 'calc(' + sheet.width + 'em + var(--gutter))';
    rule.setAttribute('aria-valuenow', Math.round((sheet.width - narrow) * 100 / (wide - narrow)));
    const next = [issue, count, ...rows.map(row => row.end)].join('/');
    if (next === layout) return;
    layout = next;
    const step = 100 / Math.max(5, rows.length);
    lines.style.setProperty('--step', step + '%');
    rule.style.top = count * step + '%';
    rule.setAttribute('aria-valuetext', sheet.finished ? 'Reading finished' :
      'Line ' + (count + 1) + ' ends with ' + sheet.loose[0].call + '. Aim for ' + sheet.target + '.');

    const fragment = document.createDocumentFragment();
    for (const [i, row] of rows.entries()) {
      const line = document.createElement('div');
      if (i < count) line.className = sheet.phase === 'wrong' && i === count - 1 ? 'gm-misprint' : 'gm-set';
      else if (i === count && !sheet.finished) line.className = 'gm-current';
      if (row.lead) line.append(row.lead + ' ');
      const end = document.createElement('mark');
      end.textContent = row.last;
      line.append(end);
      fragment.append(line);
    }
    lines.replaceChildren(fragment);
  }

  function render() {
    const { edition, phase, locked } = sheet;
    const count = locked.length;
    const wrong = phase === 'wrong';
    const won = phase === 'won';
    root.dataset.phase = phase;
    root.dataset.timed = timed();
    rule.setAttribute('aria-disabled', sheet.finished);
    undo.disabled = !count;
    read.disabled = false;
    pace.disabled = sheet.finished;
    pace.setAttribute('aria-pressed', automatic);
    pace.textContent = automatic ? 'Auto · ' + edition.interval / 1000 + 's' : 'Manual';
    if (sheet.finished) caption.textContent = won ? 'By royal decree' : 'Make him say instead';
    else if (speaking) caption.textContent = '“' + locked.map(line => line.call).join(' ') + '…”';
    else caption.textContent = 'Make him say';
    for (const [i, word] of Array.from(goal.children).entries()) {
      const current = i === count - Number(wrong);
      word.className = current ? 'gm-wanted' : i < count ? 'gm-said' : '';
    }
    $('#gm-read span').textContent = won ? (issue === editions.length - 1 ? 'Play again' : 'Next edition')
      : wrong ? 'Try again' : timed() ? 'Read now' : count ? 'Read line' : 'Ring bell';
    if (won) note.textContent = edition.victory;
    else if (wrong) note.textContent = 'He cried “' + locked.at(-1).call + '” instead of “' + sheet.goal[count - 1] + '”!';
    else {
      const target = document.createElement('b');
      target.textContent = sheet.target;
      note.replaceChildren('End line ' + (count + 1) + ' with ', target);
    }
    typeset();
    $('#gm-announcer').textContent = (count ? 'He called ' + locked.at(-1).call + '. ' : '') + note.textContent;
  }

  function pose(name) {
    if (root.dataset.pose === name) return;
    root.dataset.pose = name;
    if (name === 'idle') caption.textContent = 'Make him say';
    if (name === 'inhale') {
      caption.textContent = 'Breathing in…';
      band.cue('inhale');
    }
  }

  function animate(now) {
    const elapsed = Math.max(0, now - lastFrame);
    lastFrame = now;
    speaking = Math.max(0, speaking - elapsed);
    if (timed()) {
      remaining -= elapsed;
      if (remaining <= 0) {
        proclaim();
        return;
      }
      meter.style.transform = 'scaleX(' + remaining / sheet.edition.interval + ')';
    }
    cry.hidden = !speaking && sheet.phase !== 'wrong';
    pose(sheet.finished ? sheet.phase : speaking ? 'calling' : timed() && remaining <= 920 ? 'inhale' : 'idle');
    if (speaking || timed()) frame = requestAnimationFrame(animate);
  }

  function restartClock() {
    cancelAnimationFrame(frame);
    lastFrame = performance.now();
    remaining = sheet.edition.interval;
    animate(lastFrame);
  }

  function endDrag() {
    if (!drag) return;
    const { element, id } = drag;
    drag = null;
    root.removeAttribute('data-drag');
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
  }

  function stopReading() {
    endDrag();
    if (audible) {
      band.silence();
      band.enable();
    }
    speaking = 0;
  }

  function printEdition(index) {
    stopReading();
    issue = index;
    sheet = new Broadsheet(editions[index], measure);
    root.dataset.issue = issue;
    $('#gm-number').textContent = issue + 1;
    $('#gm-edition').textContent = sheet.edition.title;
    goal.replaceChildren();
    for (const word of sheet.goal) {
      const span = document.createElement('span');
      span.textContent = word;
      if (goal.childElementCount) goal.append(' ');
      goal.append(span);
    }
    render();
    restartClock();
  }

  function rewind() {
    if (!sheet.locked.length) return;
    stopReading();
    sheet.undo();
    render();
    restartClock();
    band.cue('slide');
  }

  function proclaim() {
    if (paused) return;
    if (sheet.phase === 'wrong') return rewind();
    if (sheet.phase === 'won') return printEdition((issue + 1) % editions.length);
    if (!sheet.locked.length) band.cue('bell');
    cry.textContent = sheet.read() + '!';
    speaking = 880;
    band.cue('word', sheet.locked.length - 1);
    if (sheet.finished) {
      endDrag();
      band.cue(sheet.phase);
    }
    render();
    restartClock();
  }

  function move(width) {
    if (sheet.finished || paused) return;
    const previous = sheet.loose[0].call;
    const before = sheet.width;
    sheet.setWidth(width);
    if (before === sheet.width) return;
    const now = performance.now();
    if (previous !== sheet.loose[0].call || now - lastClick > 85) {
      band.cue('slide');
      lastClick = now;
    }
    typeset();
  }

  function pull(event) {
    if (drag?.id !== event.pointerId) return;
    move(drag.width + (event.clientX - drag.x) / drag.em);
  }

  root.style.setProperty('--min-width', narrow + 'em');
  root.style.setProperty('--travel', (wide - narrow) + 'em');
  for (const element of [rule, scale]) {
    // Make the ticks themselves a touch target, not the nearby pace button.
    element.addEventListener('touchstart', event => {
      if (event.cancelable && event.touches.length === 1) event.preventDefault();
    }, { passive: false });
    element.addEventListener('pointerdown', event => {
      if (drag || sheet.finished || paused || event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      const bounds = scale.getBoundingClientRect();
      const em = bounds.width / (wide - narrow);
      // Touch hit expansion can retarget an exposed tick to the nearby grip.
      if (document.elementFromPoint(event.clientX, event.clientY) === scale) {
        move(narrow + (event.clientX - bounds.left) / em);
      }
      drag = { element, em, width: sheet.width, x: event.clientX, id: event.pointerId };
      element.setPointerCapture(event.pointerId);
      rule.focus({ preventScroll: true });
      root.dataset.drag = '';
    });
    element.addEventListener('pointermove', pull);
    element.addEventListener('pointerup', event => {
      if (drag?.id === event.pointerId) {
        pull(event);
        endDrag();
      }
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      element.addEventListener(type, event => {
        if (drag?.id === event.pointerId) endDrag();
      });
    }
  }

  function toggleSound() {
    if (sound.disabled) return;
    audible = !audible;
    if (audible) {
      band.enable();
      band.cue('bell');
    } else band.silence();
    sound.setAttribute('aria-pressed', audible);
  }

  function freeze() {
    paused = true;
    endDrag();
    cancelAnimationFrame(frame);
    root.dataset.paused = '';
    band.silence();
  }

  function show(help) {
    if (paused) return;
    freeze();
    $('#gm-heading').textContent = help ? 'How to play' : 'Press paused';
    $('#gm-lessons').hidden = !help;
    $('#gm-intermission').hidden = help;
    $('#gm-return').textContent = help ? 'Back to the square' : 'Resume';
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  // A pointer-opened menu should not take the next Space meant for the bell.
  // Retain native focus and Space activation for keyboard-opened dialogs.
  let pointerMenu = false;
  let ringOnClose = false;
  for (const trigger of [$('.games-button'), document.querySelector('#history-trigger'), $('#gm-pause'), $('#gm-help')]) {
    trigger.addEventListener('click', event => {
      pointerMenu = event.detail > 0;
      if (trigger === $('#gm-pause') || trigger === $('#gm-help')) show(trigger === $('#gm-help'));
      else freeze();
    }, true);
  }
  for (const popup of [dialog, document.querySelector('#games-menu'), document.querySelector('#history-dialog')]) {
    popup.addEventListener('close', () => {
      if (document.querySelector('dialog[open]')) return;
      if (pointerMenu) (sheet.finished ? read : rule).focus({ preventScroll: true });
      pointerMenu = false;
      paused = false;
      root.removeAttribute('data-paused');
      if (audible) band.enable();
      lastFrame = performance.now();
      animate(lastFrame);
      if (ringOnClose) {
        ringOnClose = false;
        proclaim();
      }
    });
  }
  $('#gm-return').addEventListener('click', () => dialog.close());
  $('#gm-close').addEventListener('click', () => dialog.close());
  const leave = () => {
    endDrag();
    if (sheet.phase === 'reading' && !paused) show(false);
  };
  window.addEventListener('blur', leave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

  printEdition(0);
  sound.addEventListener('click', toggleSound);
  read.addEventListener('click', proclaim);
  undo.addEventListener('click', rewind);
  $('#gm-reset').addEventListener('click', () => printEdition(issue));
  pace.addEventListener('click', () => {
    automatic = !automatic;
    render();
    restartClock();
  });
  root.addEventListener('click', event => {
    if (event.detail && event.target.closest('button') && !paused) rule.focus({ preventScroll: true });
  });
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
    const key = event.key.toLowerCase();
    if (paused) {
      // Escape clears dialog.open before the queued close event restores focus.
      if (key === ' ' && pointerMenu && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        if (!event.repeat) ringOnClose = true;
      }
      if (dialog.open && key === 'p' && !event.repeat) dialog.close();
      return;
    }
    if (key === 'arrowleft' || key === 'arrowright') {
      event.preventDefault();
      move(sheet.width + (key === 'arrowleft' ? -1 : 1) * (event.shiftKey ? 0.6 : 0.2));
      rule.focus({ preventScroll: true });
      return;
    }
    if ((key === 'home' || key === 'end') && event.target === rule) {
      event.preventDefault();
      move(key === 'home' ? narrow : wide);
      return;
    }
    if (event.target.closest('a, button') && (key === ' ' || key === 'enter')) return;
    if (key === ' ' || (key === 'enter' && event.target === rule)) {
      event.preventDefault();
      if (!event.repeat) proclaim();
      return;
    }
    if (event.repeat) return;
    if (key === 'p' || key === 'escape') show(false);
    if (key === '?' || key === 'h') show(true);
    if (key === 'z') rewind();
    if (key === 'r') printEdition(issue);
    if (key === 'm') toggleSound();
  });
}
