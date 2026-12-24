import { Cloth, PERIOD, WASH, PEEL } from './cloth.js';
import { motifs, dyes, nearestThread } from './motifs.js';
import { swatch } from './print.js';
import { Studio } from './studio.js';
import { Workshop } from './sound.js';
import { Cursor, coordinates, patch, physical, shortcut, touchButton } from './input.js';

const read = (name, fallback) => {
  try { return localStorage.getItem('batik:' + name) ?? fallback; } catch { return fallback; }
};
const save = (name, value) => {
  try { localStorage.setItem('batik:' + name, value); } catch { /* Storage is optional. */ }
};

export function mountBatik(root) {
  const el = Object.fromEntries([...root.querySelectorAll('[id^="btf-"]')].map(e => [e.id.slice(4), e]));
  const bowls = [...root.querySelectorAll('.btf-dyes li')];
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const blocked = () => document.hidden || el.book.open || history.open || games.open;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const studio = new Studio(root);
  const sound = new Workshop();
  sound.enabled = read('sound', 'off') === 'on';
  el.sound.setAttribute('aria-pressed', sound.enabled);
  el.motion.checked = media.matches;
  media.addEventListener('change', () => { el.motion.checked = media.matches; });
  let cloth, cursor, motif, point, pointer, pouring, last, lastSecond, alerted;
  let keyboardFocus = true;
  let dialogMode;

  function announce(message) {
    el.live.textContent = message;
  }

  function hint() {
    const { phase, stage, preview, active } = cloth;
    const sealed = preview.filter(r => r.sealed).length;
    let message;
    if (phase === 'washing') {
      message = dyes[stage] + ' flood · ' + sealed + '/' + active.length + ' sealed';
      if (alerted) message = 'Dye slipped through the red gap';
    } else if (phase === 'peeling') message = 'Lifting the wax…';
    else if (sealed === active.length) message = 'All ' + sealed + ' sealed · Wait for ' + dyes[stage];
    else if (!pouring && preview.some(r => r.crack && r.coverage > .68)) {
      message = el.assist.checked && preview.some(r => r.crack && r.coverage >= .86)
        ? 'Tap the red gap to patch it' : 'Trace across the red gap';
    } else if (cursor.loop) {
      message = preview[active.indexOf(cursor.loop)]?.sealed
        ? sealed + '/' + active.length + ' sealed · G for next loop' : 'Hold Space + → to trace · G to switch';
    } else if (phase === 'ready') message = 'Drag to seal the glowing loops';
    else if (phase === 'drawing') message = sealed + '/' + active.length + ' sealed · Trace the glow';
    if (message && message !== el.hint.textContent) el.hint.textContent = message;
  }

  function timer() {
    const { stage, phase, remaining, elapsed } = cloth;
    if (phase === 'finished') return;
    const time = stage === 2 && !cloth.drawable ? WASH + PEEL + 3 * PERIOD - elapsed
      : phase === 'washing' ? (stage + 2) * PERIOD - elapsed : remaining;
    const second = Math.ceil(time / 1000);
    if (second !== lastSecond) {
      lastSecond = second;
      el.clock.firstChild.data = String(second);
      el.clock.parentElement.parentElement.classList.toggle('btf-urgent', cloth.drawable && second <= 3);
      if (phase === 'drawing' && second < 10) sound.tick(second);
    }
    el.ring.style.strokeDashoffset = String(100 * (1 - time / PERIOD));
  }

  function finish() {
    const { score, sealed, leaks, master, win } = cloth.result();
    const best = Math.max(Number(read(cloth.motif.name, 0)), score);
    save(cloth.motif.name, best);
    const rank = master ? 'Batik master' : win ? 'Pattern won' : 'Keep tracing';
    el.rank.textContent = rank;
    el.tally.textContent = sealed + '/' + cloth.loops.length + ' sealed · ' + leaks + (leaks === 1 ? ' leak' : ' leaks');
    el.best.textContent = 'Best ' + best + '%';
    el['timer-label'].textContent = 'Match';
    el.clock.firstChild.data = String(score);
    el.unit.textContent = '%';
    el.ring.style.strokeDashoffset = String(100 - score);
    el.result.hidden = el.actions.hidden = false;
    root.dataset.outcome = master ? 'master' : win ? 'win' : 'retry';
    studio.draw(last, null, false, el.motion.checked);
    announce(rank + '. ' + score + '% match. ' + el.tally.textContent + '. R to retry, C for patterns.');
    if (document.activeElement === el.cloth) el.again.focus({ preventScroll: true });
  }

  function phaseChanged() {
    const { phase, stage } = cloth;
    root.dataset.phase = phase;
    root.dataset.flood = stage + 1;
    lastSecond = null;
    alerted = false;
    el.undo.disabled = !cloth.canUndo;
    bowls.forEach((bowl, i) => {
      if (stage === i && phase !== 'peeling' && phase !== 'finished') bowl.setAttribute('aria-current', 'step');
      else bowl.removeAttribute('aria-current');
      bowl.toggleAttribute('data-done', i < stage || phase === 'peeling' || phase === 'finished');
    });
    el['timer-label'].textContent = stage === 2 && !cloth.drawable ? 'Reveal in' : 'Next flood';
    if (phase === 'washing' || phase === 'peeling' || phase === 'finished') {
      release(false);
      point = null;
      if (phase === 'washing') {
        sound.water(false);
        sound.strike(146.83, .43, 1.9);
      } else if (phase === 'peeling') sound.reveal();
      else finish();
    } else {
      if (!pouring) point = cursor.point = cloth.active[0].points[0];
      announce(dyes[stage] + ' next. Seal ' + cloth.active.length + ' loops.');
    }
    hint();
  }

  function start(index) {
    if (cloth) release(false);
    sound.silence();
    motif = index;
    cloth = new Cloth(motifs[motif]);
    cursor = new Cursor(cloth);
    studio.reset(cloth, index);
    delete root.dataset.outcome;
    el.unit.textContent = 's';
    el.result.hidden = el.actions.hidden = true;
    el.name.textContent = cloth.motif.name;
    swatch(el.swatch, cloth.motif, index);
    phaseChanged();
    last = performance.now();
    timer();
    studio.draw(last, point, false, el.motion.checked);
  }

  function fresh(index) {
    if (el.book.open) el.book.close();
    start(index);
    el.cloth.focus({ preventScroll: true });
  }

  function begin(p) {
    const ready = cloth.phase === 'ready';
    cloth.start(p);
    pouring = true;
    point = p;
    el.undo.disabled = false;
    studio.wax.paint(p, p);
    if (ready) {
      last = performance.now();
      phaseChanged();
    } else hint();
    sound.wake();
    sound.water(true);
  }

  function move(p) {
    point = p;
    if (!pouring) return;
    const previous = cloth.strokes.at(-1).points.at(-1);
    cloth.move(p);
    if (previous !== cloth.strokes.at(-1).points.at(-1)) studio.trail(previous, p);
  }

  function lift(check = true) {
    if (pointer != null && el.cloth.hasPointerCapture(pointer)) el.cloth.releasePointerCapture(pointer);
    pointer = null;
    if (!pouring) return;
    pouring = false;
    sound.lift();
    if (check && cloth.drawable) {
      const before = cloth.preview.filter(r => r.sealed).length;
      const after = cloth.check().filter(r => r.sealed).length;
      if (after > before) sound.strike(587 * (1 + after / 4), .27, 1.12);
      hint();
    }
  }

  function release(check = true) {
    cursor.held.clear();
    cursor.loop = null;
    lift(check);
  }

  function snap(p, touch) {
    if (!el.assist.checked || cursor.loop) return p;
    return nearestThread(cloth.active, p, touch ? 15 : 10);
  }

  function advance(now) {
    if (blocked()) return;
    const ms = Math.max(0, now - last);
    last = now;
    if (cloth.drawable && cursor.held.size) {
      // Keep the curve continuous on slow displays, but never draw past a deadline.
      for (let dt = Math.min(ms, cloth.remaining); dt > 0; dt -= 18) {
        const p = cursor.step(Math.min(dt, 18));
        if (p) move(snap(p, false));
      }
    }
    const { phase, stage } = cloth;
    cloth.advance(ms);
    if (stage !== cloth.stage) release(false);
    if (phase !== cloth.phase || stage !== cloth.stage) phaseChanged();
    if (cloth.phase === 'washing' && !alerted) {
      const front = (cloth.elapsed - (cloth.stage + 1) * PERIOD) / WASH * (cloth.wave.last + 45);
      if (cloth.preview.some(r => r.crack && r.crack.time <= front)) {
        alerted = true;
        sound.alert();
        hint();
      }
    }
  }

  function frame() {
    if (!blocked() && cloth.phase !== 'finished') {
      const now = performance.now();
      advance(now);
      if (cloth.phase !== 'ready') timer();
      studio.draw(now, point, pouring, el.motion.checked);
    }
    requestAnimationFrame(frame);
  }

  el.cloth.addEventListener('pointerdown', event => {
    if (blocked() || event.button !== 0 || pouring || !event.isPrimary) return;
    advance(performance.now());
    if (!cloth.drawable) return;
    event.preventDefault();
    el.cloth.focus({ preventScroll: true });
    release();
    const p = coordinates(event, el.cloth.getBoundingClientRect());
    pointer = event.pointerId;
    el.cloth.setPointerCapture(pointer);
    begin(snap(p, event.pointerType === 'touch'));
    cursor.point = point;
  });

  function drawPointer(event) {
    if (blocked() || !event.isPrimary || (pointer == null && pouring)) return;
    advance(performance.now());
    if (!cloth.drawable || (pointer != null && pointer !== event.pointerId)) return;
    const rect = el.cloth.getBoundingClientRect();
    const touch = event.pointerType === 'touch';
    if (pointer != null) {
      for (const sample of event.getCoalescedEvents?.() ?? []) move(snap(coordinates(sample, rect), touch));
    } else if (touch || cursor.held.size) return;
    cursor.loop = null;
    move(snap(coordinates(event, rect), touch));
    cursor.point = point;
  }
  el.cloth.addEventListener('pointermove', drawPointer);
  el.cloth.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer) return;
    drawPointer(event);
    if (pointer != null && el.assist.checked) {
      const bridge = patch(cloth, cloth.strokes.at(-1).points);
      if (bridge) {
        for (const next of bridge) move(next);
        point = cursor.point;
      }
    }
    lift();
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    el.cloth.addEventListener(type, event => { if (event.pointerId === pointer) lift(); });
  }

  function progress() {
    if (cloth.phase === 'finished') return el.rank.textContent + ' · ' + el.clock.textContent + '%';
    if (!cloth.drawable) return el.hint.textContent;
    return cloth.motif.name + ' · ' + dyes[cloth.stage] + ' in ' + Math.ceil(cloth.remaining / 1000) +
      's · ' + cloth.preview.filter(r => r.sealed).length + '/' + cloth.active.length + ' sealed';
  }

  function open(mode) {
    if (el.book.open || history.open || games.open) return;
    dialogMode = mode;
    el.heading.textContent = { help: 'How to play', motif: 'Patterns', pause: 'Paused' }[mode];
    el.instructions.hidden = mode !== 'help';
    el.patterns.hidden = mode !== 'motif';
    el.break.hidden = mode !== 'pause';
    el.progress.textContent = progress();
    el.return.textContent = mode === 'pause' ? 'Resume' : 'Back to cloth';
    if (mode === 'motif') {
      el.choices.replaceChildren(...motifs.map((pattern, i) => {
        const choice = document.createElement('button');
        const square = document.createElement('canvas');
        square.width = square.height = 360;
        swatch(square, pattern, i);
        const best = document.createElement('small');
        best.textContent = 'Best ' + read(pattern.name, 0) + '%';
        choice.append(square, pattern.name, best);
        choice.addEventListener('click', () => fresh(i));
        return choice;
      }));
    }
    el.book.showModal();
    el.book.scrollTop = 0;
  }

  function interrupt() {
    release();
    sound.silence();
    if (cloth.phase !== 'ready' && cloth.phase !== 'finished') open('pause');
  }

  const modal = new MutationObserver(() => {
    if (blocked()) {
      release();
      sound.silence();
    } else {
      last = performance.now();
      hint();
    }
  });
  for (const dialog of [el.book, games, history]) modal.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
  window.addEventListener('blur', interrupt);
  el.book.addEventListener('click', e => {
    if (e.target !== el.book) return;
    const r = el.book.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) el.book.close();
  });

  const buttons = {
    close: () => el.book.close(),
    return: () => el.book.close(),
    reset: () => fresh(motif),
    help: () => open('help'),
    motif: () => open('motif'),
    pause: () => open('pause'),
    retry: () => fresh(motif),
    again: () => fresh(motif),
    next: () => fresh((motif + 1) % motifs.length),
    sound() {
      sound.enabled = !sound.enabled;
      el.sound.setAttribute('aria-pressed', sound.enabled);
      save('sound', sound.enabled ? 'on' : 'off');
      if (sound.enabled) {
        sound.wake();
        sound.strike(523);
        if (pouring) sound.water(true);
      } else sound.silence();
    },
    undo() {
      if (!cloth.canUndo) return;
      release(false);
      cloth.undo();
      studio.cooling = [];
      studio.wax.reset(cloth.strokes);
      el.undo.disabled = !cloth.canUndo;
      hint();
    },
  };
  for (const [id, click] of Object.entries(buttons)) {
    el[id].addEventListener('click', click);
    touchButton(el[id]);
  }
  for (const trigger of [root.querySelector('.games-button'), document.querySelector('#history-trigger')]) {
    touchButton(trigger);
  }
  document.addEventListener('pointerdown', () => { keyboardFocus = false; }, true);
  document.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing || event.defaultPrevented) return;
    if (event.key === 'Tab') {
      keyboardFocus = true;
      release();
      return;
    }
    const action = shortcut(event);
    if (!action) return;
    const control = event.target.closest('button, a, input, summary, video');
    if (action === 'pour' && control && (keyboardFocus || blocked() || cloth.phase === 'finished')) {
      if (event.repeat && !event.target.closest('video')) event.preventDefault();
      return;
    }
    if (blocked()) {
      if (el.book.open && action === dialogMode && event.key !== 'Escape' && !event.repeat) el.book.close();
      return;
    }
    event.preventDefault();
    if (event.repeat) return;
    advance(performance.now());
    if (Object.hasOwn(buttons, action)) return buttons[action]();
    if (action === 'read') return announce(progress());
    if (!cloth.drawable || pointer != null) return;
    el.cloth.focus({ preventScroll: true });
    if (action === 'guide') {
      releasePourKeys();
      cursor.guide();
      point = cursor.point;
      hint();
      return;
    }
    const id = physical(event);
    if (cursor.held.has(id)) return;
    cursor.held.set(id, action);
    if (action === 'pour' && !pouring) begin(snap(cursor.point, false));
  });

  function releasePourKeys() {
    for (const [key, value] of cursor.held) if (value === 'pour') cursor.held.delete(key);
    lift();
  }

  document.addEventListener('keyup', event => {
    const key = physical(event);
    if (!cursor.held.has(key)) return;
    event.preventDefault();
    advance(performance.now());
    cursor.held.delete(key);
    if (!cursor.pouring) lift();
  });

  start(0);
  requestAnimationFrame(frame);
}
