import { Town, houses, shifts, warning, complaintLimit, clamp } from './town.js';
import { physical, shortcut, lane, Stroke } from './motion.js';
import { Globe } from './globe.js';
import { MusicBox } from './music.js';

function read(name, fallback) {
  try { return localStorage.getItem('mayor:' + name) ?? fallback; } catch { return fallback; }
}

function save(name, value) {
  try { localStorage.setItem('mayor:' + name, value); } catch { /* Storage is optional. */ }
}

function label(node, value) {
  if (node.textContent === value) return;
  if (node.firstChild) node.firstChild.data = value;
  else node.textContent = value;
}

function makeOrder(container, x, y) {
  const plate = document.createElement('div');
  plate.className = 'sgmy-order';
  plate.style.left = x / 10 + '%';
  plate.style.top = y / 11.15 + '%';
  plate.innerHTML = '<b>0</b> / <span></span> <small>cm</small><div class="sgmy-line"><i></i></div>';
  container.append(plate);
  const amount = plate.querySelector('b');
  const target = plate.querySelector('span');
  const line = plate.querySelector('i');
  return (cm, order, exact, aim) => {
    label(amount, String(cm));
    label(target, String(order));
    const state = exact ? 'done' : cm > order ? 'over' : 'open';
    if (plate.dataset.status !== state) plate.dataset.status = state;
    plate.toggleAttribute('data-aim', aim);
    line.style.width = Math.min(100, 100 * cm / order) + '%';
  };
}

export async function mountFlurry(root) {
  const el = Object.fromEntries([...root.querySelectorAll('[id^="sgmy-"]')].map(e => [e.id.slice(5), e]));
  const dialogs = [el.book, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const blocked = () => document.hidden || dialogs.some(d => d.open);
  const town = new Town(effect);
  const music = new MusicBox();
  const globe = await Globe.load(el.town);
  const plates = [makeOrder(el.orders, 229, 386), makeOrder(el.orders, 500, 340), makeOrder(el.orders, 771, 364)];
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const held = new Map();
  let best = clamp(Number(read('best', 0)) || 0, 0, 100);
  let sound = read('audio', 'off') === 'on';
  let pointer, stroke, last, repeat, turn, nextPaint;
  let keyboardFocus = true;

  function announce(message) {
    el.say.textContent = message;
  }

  function report() {
    return houses.map((house, i) => house + ' ' + town.promised(i) + ' of ' + town.target[i] + ' cm').join('. ');
  }

  function paintSound() {
    el.sound.setAttribute('aria-pressed', String(sound));
    el.sound.title = sound ? 'Mute (M)' : 'Turn sound on (M)';
  }

  function toggleSound() {
    sound = !sound;
    if (sound && music.unlock()) music.play('on');
    else music.hush();
    save('audio', sound ? 'on' : 'off');
    paintSound();
  }

  function release() {
    held.clear();
    if (pointer != null && el.town.hasPointerCapture(pointer)) el.town.releasePointerCapture(pointer);
    pointer = stroke = null;
    globe.grip = 0;
    for (const button of [el.left, el.right, el.pulse]) button.classList.remove('sgmy-active');
  }

  function effect(name, i, direction) {
    if (sound) music.play(name, i);
    globe.react(name, i, direction);
    if (name === 'exact') announce(houses[i] + ' order delivered!');
    if (name === 'creak') announce('Danger! Stop shaking to keep the houses upright.');
    if (name === 'writing') announce('Snowman is writing! Shake within three seconds.');
    if (name === 'filed') {
      label(el.quote, ['“My carrot is getting sunburnt.”', '“I’ve seen more snow in a freezer.”', '“Consider this my two twigs’ notice.”'][town.complaints - 1]);
      label(el.stamp, 'Filed ' + town.complaints + ' of ' + complaintLimit);
      announce('Complaint ' + town.complaints + ' of ' + complaintLimit + ': insufficient flurry.');
    }
    if (!town.playing) {
      release();
      if (town.phase !== 'shift') {
        best = Math.max(best, town.approval);
        save('best', best);
      }
      const [title, reason, button] = {
        tipped: ['House Tipped!', houses[town.tipped] + ' went sideways. Rest between shakes.', 'Try again'],
        dismissed: ['Mayor Dismissed!', 'Three complaints. The snowman has your job.', 'Try again'],
        shift: ['Shift complete!', 'Three perfect roofs. A busier shift awaits.', 'Next shift'],
        won: ['Christmas Saved!', 'Nine perfect orders. The Golden Shovel is yours!', 'Play again'],
      }[town.phase];
      label(el.result, title);
      label(el.reason, reason);
      label(el.score, town.phase === 'shift'
        ? (town.shift + 1) * houses.length + ' of 9 orders · ' + town.time.toFixed(1) + 's'
        : town.approval + '% approval · Best ' + best + '%');
      label(el.next, button);
      el.award.hidden = town.phase !== 'won';
      showPhase();
      announce([title, reason, el.score.textContent, button].join(' '));
      if (document.activeElement === el.town || el.actions.contains(document.activeElement)) {
        el.next.focus({ preventScroll: true });
      }
    }
  }

  function showPhase() {
    root.dataset.phase = town.phase;
    el.verdict.hidden = el.next.hidden = town.playing;
    el.instructions.hidden = el.actions.hidden = !town.playing;
    label(el.shift, 'Shift ' + (town.shift + 1) + ' of ' + shifts.length);
  }

  function updateBoard() {
    if (root.dataset.phase !== town.phase) showPhase();
    const { aim, target, strain } = town;
    let filled = 0;
    plates.forEach((plate, i) => {
      const exact = town.exact(i);
      plate(town.promised(i), target[i], exact, town.playing && i === aim);
      if (exact) filled++;
    });
    label(el.filled, filled + '/3');
    label(el.count, town.complaints + '/' + complaintLimit);
    const showSlip = town.slip > 0 && (town.playing || town.phase === 'dismissed');
    if (el.slip.hidden === showSlip) el.slip.hidden = !showSlip;
    if (!town.playing) return;
    const wobble = String(Math.round(100 * strain));
    if (el.scale.getAttribute('aria-valuenow') !== wobble) {
      el.needle.style.left = wobble + '%';
      el.scale.setAttribute('aria-valuenow', wobble);
    }
    const left = target[aim] - town.promised(aim);
    const brush = left < 0;
    if (el.pulse.classList.contains('sgmy-brush') !== brush) {
      el.pulse.classList.toggle('sgmy-brush', brush);
      label(el.action, brush ? 'Brush off' : 'Shake');
      el.pulse.title = brush ? 'Brush off excess (↓)' : 'Shake (Space / ↑)';
    }
    const alert = strain >= warning ? 'danger' : town.writing ? 'writing' : brush ? 'over' : '';
    if (alert && alert !== root.dataset.alert) root.dataset.alert = alert;
    if (!alert && root.dataset.alert) delete root.dataset.alert;
    let cue = 'Drag the globe to make it snow.';
    let hint = 'Match each roof’s order exactly.';
    if (alert === 'danger') {
      cue = 'Easy! The houses might tip.';
      hint = 'Let the wobble drop into green.';
    } else if (town.writing) {
      cue = 'The snowman is writing…';
      hint = 'Shake within ' + Math.ceil(town.patience) + 's to stop a complaint!';
    } else if (brush) {
      cue = houses[aim] + ' is ' + (-left) + ' cm over!';
      hint = 'Tap that roof to brush off the extra.';
    } else if (town.phase === 'playing' || aim !== 1) {
      cue = houses[aim] + (left ? ' needs ' + left + ' cm more.' : town.exact(aim) ? ' delivered!' : ' · Let it settle…');
      hint = left ? 'Drag over that roof, or tap for 1 cm.' : 'Aim at another roof to keep going.';
    }
    label(el.cue, cue);
    label(el.hint, hint);
  }

  function start(retry) {
    release();
    music.hush();
    if (retry) town.reset();
    else town.advance();
    globe.reset();
    last = performance.now();
    showPhase();
    updateBoard();
    el.town.focus({ preventScroll: true });
    announce(el.shift.textContent + '. ' + report());
  }

  function aim(roof) {
    if (roof !== town.aim) {
      globe.lean(roof - town.aim);
      town.aim = roof;
      announce(houses[roof] + ': ' + town.promised(roof) + ' of ' + town.target[roof] + ' cm.');
    }
  }

  function step(amount) {
    aim(clamp(town.aim + amount, 0, 2));
    turn = 0.37;
  }

  function pulse() {
    if (sound) music.unlock();
    town.shake();
    repeat = 0.22;
  }

  const has = action => [...held.values()].includes(action);

  function frame(now) {
    requestAnimationFrame(frame);
    if (blocked()) return;
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    if (town.playing && held.size) {
      const dx = Number(has('right')) - Number(has('left'));
      if (dx && (turn -= dt) <= 0) step(dx);
      if (has('shake') && (repeat -= dt) <= 0) pulse();
    }
    town.tick(dt);
    updateBoard();
    if (now >= nextPaint) {
      globe.draw(town, now, el.reduce.checked);
      nextPaint = now + (el.reduce.checked || town.phase === 'ready' ? 32 : 0);
    }
  }

  function book(help) {
    el.guide.hidden = !help;
    label(el.heading, help ? 'How to play' : 'Town on pause');
    label(el.record, 'Best approval: ' + best + '%');
    label(el.resume, help ? 'Back to town' : 'Resume');
    el.book.showModal();
    el.book.scrollTop = 0;
  }

  function interrupt() {
    release();
    music.hush();
    last = performance.now();
    globe.stop();
  }

  const observer = new MutationObserver(interrupt);
  for (const dialog of dialogs) observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', interrupt);
  window.addEventListener('blur', () => {
    interrupt();
    if (town.phase === 'playing' && !blocked()) book(false);
  });

  function move(event) {
    const { left, top, width } = el.glass.parentElement.getBoundingClientRect();
    const x = (event.clientX - left) / width;
    const y = (event.clientY - top) / width;
    if (!stroke) stroke = new Stroke(x, y, event.timeStamp);
    stroke.move(x, y, event.timeStamp, (i, force, dir) => {
      if (!town.playing) return;
      aim(i);
      town.shake(force, dir);
    });
    if (!town.playing) return;
    globe.grip = clamp((x - 0.5) * 2 + stroke.vx * 0.22, -1, 1);
    aim(lane(x));
  }

  el.town.addEventListener('pointerdown', event => {
    if (blocked() || !town.playing || event.button !== 0 || pointer != null || !event.isPrimary) return;
    event.preventDefault();
    if (sound) music.unlock();
    el.town.focus({ preventScroll: true });
    el.town.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    town.wake();
    move(event);
  });
  el.town.addEventListener('pointermove', event => {
    if (pointer === event.pointerId && !blocked()) move(event);
  });
  function drop(event) {
    if (event.pointerId !== pointer) return;
    if (event.type === 'pointerup' && !blocked()) {
      move(event);
      if (stroke?.isTap(event.timeStamp)) town.tap();
    }
    pointer = stroke = null;
    globe.grip = 0;
  }
  for (const type of ['pointerup', 'lostpointercapture', 'pointercancel']) el.town.addEventListener(type, drop);

  function reduction(on) {
    root.classList.toggle('sgmy-still', on);
    el.reduce.checked = on;
    globe.stop();
  }
  function syncReduction() {
    reduction(read('reduced', media.matches ? 'on' : 'off') === 'on');
  }
  media.addEventListener('change', syncReduction);
  el.reduce.addEventListener('change', () => {
    media.removeEventListener('change', syncReduction);
    save('reduced', el.reduce.checked ? 'on' : 'off');
    reduction(el.reduce.checked);
  });

  const actions = {
    left: () => step(-1), right: () => step(1),
    pulse: () => { if (sound) music.unlock(); town.tap(); },
    sound: toggleSound, pause: () => book(false), help: () => book(true),
    next: () => start(false),
    close: () => el.book.close(), resume: () => el.book.close(),
    retry: () => { el.book.close(); start(true); },
  };
  for (const [id, fn] of Object.entries(actions)) el[id].addEventListener('click', fn);

  // A second finger on the toolbar may not get a click while a drag is captured.
  const triggers = [root.querySelector('.games-button'), document.querySelector('#history-trigger')];
  for (const button of [...triggers, ...root.querySelectorAll('button')]) {
    if (el.book.contains(button)) continue;
    button.addEventListener('touchend', event => {
      const touch = event.changedTouches[0];
      if (!event.cancelable || !touch || !button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
      event.preventDefault();
      keyboardFocus = false;
      button.click();
    }, { passive: false });
  }
  document.addEventListener('pointerdown', () => { keyboardFocus = false; }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab') keyboardFocus = true;
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const action = shortcut(event);
    if (!action) return;
    const activation = event.code === 'Space' || event.key === ' ' || action === 'enter';
    const control = event.target.closest?.('button, a, input, summary, video');
    if (activation && (event.repeat || held.has(physical(event)))) {
      event.preventDefault();
      return;
    }
    if (el.book.open && (action === 'pause' || action === 'help')) {
      event.preventDefault();
      if (!event.repeat) el.book.close();
      return;
    }
    if (blocked()) return;
    if (activation && control && (action === 'enter' || keyboardFocus || control === el.next)) return;
    event.preventDefault();
    if (event.repeat || held.has(physical(event))) return;
    if (action === 'sound') return toggleSound();
    if (action === 'pause' || action === 'help') return book(action === 'help');
    if (action === 'retry') return start(true);
    if (action === 'read') return announce(report());
    if (!town.playing) {
      if (activation) start(false);
      return;
    }
    el.town.focus({ preventScroll: true });
    held.set(physical(event), action);
    if (action === 'left' || action === 'right') {
      el[action].classList.add('sgmy-active');
      step(action === 'left' ? -1 : 1);
    } else if (action === 'shake') {
      el.pulse.classList.add('sgmy-active');
      pulse();
    } else if (action === 'brush') town.brush();
    else if (action === 'enter') actions.pulse();
  });
  document.addEventListener('keyup', event => {
    const key = physical(event);
    const action = held.get(key);
    if (!action) return;
    held.delete(key);
    if (!has(action)) {
      if (action === 'shake') el.pulse.classList.remove('sgmy-active');
      if (action === 'left' || action === 'right') el[action].classList.remove('sgmy-active');
    }
  });

  syncReduction();
  paintSound();
  last = nextPaint = performance.now();
  updateBoard();
  globe.draw(town, last, el.reduce.checked);
  el.loading.hidden = true;
  root.setAttribute('aria-busy', 'false');
  requestAnimationFrame(frame);
}
