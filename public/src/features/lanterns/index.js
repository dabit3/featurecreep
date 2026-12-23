import { Match, courtyards, strengths, cupLength, cupRecovery } from './match.js';
import { Keys } from './keys.js';
import { garden, loadArt } from './garden.js';
import { gardenSound } from './sound.js';

const numbers = ['I', 'II', 'III'];
const motifs = ['blossom', 'crane', 'maple', 'crescent'];
const seconds = n => Math.max(0, Math.ceil(n * 10 - 1e-8) / 10).toFixed(1) + 's';
const direction = match => match.direction > 0 ? 'right' : 'left';

function write(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function label(button, name, key) {
  button.title = name + ' (' + key + ')';
  button.setAttribute('aria-label', name);
}

function status(match, paused, hint) {
  const { phase, count, remaining, risk } = match;
  if (paused) return ['Paused', 'Your match is safe.', 'Resume'];
  if (phase === 'ready') return ['', hint ? 'Start at the ' + motifs[match.hint()] + ' lantern. Follow the wind.'
    : 'Light all four before the flame reaches your fingers.', 'Strike match'];
  if (phase === 'won') return ['All four alight', seconds(remaining) + ' of match left · ' +
    (!match.cups ? 'No cups used' : match.cups + (match.cups === 1 ? ' cup' : ' cups')), 'Play again'];
  if (phase === 'blown') return ['Blown out', 'Cup the flame before moving upwind.', 'Retry'];
  if (phase === 'burned') return ['Ouch!', 'The fire reached your fingers. You dropped the match.', 'Retry'];

  let tip = 'Tap a lantern or guide the flame to a wick.';
  if (count > 0) tip = 'Wind blowing ' + direction(match) + '.';
  if (match.sheltered) tip = 'Sheltered · Wind blowing ' + direction(match) + '.';
  if (hint && match.holding < 0) {
    const i = match.hint();
    const upwind = (match.wick(i).x - match.tip.x) * match.direction < 0;
    tip = count >= 2 && upwind && !match.cupped
      ? 'Cup or wait to reach the ' + motifs[i] + '.'
      : 'Go to the ' + motifs[i] + ' lantern.';
  }
  if (match.untilFlip < .95) tip = 'Wind turning ' + (match.direction > 0 ? 'left' : 'right') + '…';
  if (match.holding >= 0) tip = 'Hold steady…';
  if (risk > .28) tip = match.recovery ? 'Find shelter at a wick!' : 'Sputtering! Cup the flame!';
  if (remaining < 2) tip = 'Watch your fingers!';
  const cupped = match.recovery - (cupRecovery - cupLength);
  const action = match.cupped ? 'Cupped ' + seconds(cupped)
    : match.recovery > 0 ? 'Rest ' + seconds(match.recovery) : 'Cup flame';
  return ['', count + ' / 4 lit · ' + tip, action];
}

function dashboard(root) {
  const get = selector => root.querySelector(selector);
  const clock = get('#fl-time');
  const stem = get('#fl-length');
  const rhythm = get('#fl-rhythm');
  const wind = get('.fl-wind');
  const strength = get('#fl-strength');
  const turn = get('#fl-turn');
  const title = get('#fl-result');
  const prompt = get('#fl-prompt');
  const action = get('[data-fl=action]');
  const caption = action.querySelector('span');
  const pause = get('[data-fl=pause]');
  const reset = get('.fl-actions [data-fl=reset]');
  const next = get('[data-fl=next]');
  let lastMatch;
  return (match, paused, hint) => {
    const phase = paused ? 'paused' : match.phase;
    if (root.dataset.phase !== phase) {
      root.dataset.phase = phase;
      label(pause, paused ? 'Resume' : 'Pause', 'P');
      reset.hidden = !paused;
      next.hidden = phase !== 'won';
      next.textContent = match.index === courtyards.length - 1 ? 'First courtyard' : 'Next courtyard';
    }
    const [heading, instruction, button] = status(match, paused, hint);
    write(title, heading);
    if (title.hidden !== !heading) title.hidden = !heading;
    write(prompt, instruction);
    write(caption, button);
    const unavailable = phase === 'playing' && match.recovery > 0;
    if (action.ariaDisabled !== String(unavailable)) action.ariaDisabled = String(unavailable);
    root.classList.toggle('fl-danger', phase === 'playing' && match.risk > .28);
    root.classList.toggle('fl-low', match.remaining <= 4);
    const left = seconds(match.remaining);
    if (match !== lastMatch || clock.textContent !== left || turn.textContent !== seconds(match.untilFlip)) {
      lastMatch = match;
      write(clock, left);
      stem.style.width = match.remaining / match.court.duration * 100 + '%';
      write(turn, seconds(match.untilFlip));
      rhythm.style.transform = 'scaleX(' + match.untilFlip / 5 + ')';
    }
    wind.classList.toggle('fl-left', match.direction < 0);
    wind.classList.toggle('fl-turning', match.untilFlip < 1);
    const name = strengths[Math.min(match.count, 3)];
    write(strength, name);
    const description = name + ' blowing ' + direction(match) + ' · time to reversal';
    if (wind.title !== description) {
      wind.title = description;
      wind.setAttribute('aria-label', description);
    }
  };
}

export async function mountLanterns(root) {
  const canvas = root.querySelector('#fl-garden');
  const paint = garden(canvas, await loadArt());
  const display = dashboard(root);
  const keys = new Keys();
  const audio = gardenSound();
  const sound = root.querySelector('[data-fl=sound]');
  const hintButton = root.querySelector('[data-fl=hint]');
  const selector = root.querySelector('[data-fl=courts]');
  const live = root.querySelector('#fl-live');
  const still = root.querySelector('#fl-still');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const history = document.querySelector('#history-trigger');
  const games = root.querySelector('.games-button');
  const choices = root.querySelector('.fl-choices');
  const help = root.querySelector('#fl-help');
  const courts = root.querySelector('#fl-courts');
  let match;
  let last;
  let hint = false;
  let paused = false;
  let blocked = false;
  let pointer = null;
  let pointerFocus = false;

  for (const [i, court] of courtyards.entries()) {
    const choice = document.createElement('button');
    choice.dataset.fl = 'choose';
    choice.dataset.index = i;
    choice.style.setProperty('--view', 'url("' + new URL('./art/' + court.art + '.webp', import.meta.url) + '")');
    choice.textContent = numbers[i] + ' · ' + court.name;
    const wind = document.createElement('small');
    wind.textContent = court.duration + ' seconds · starts blowing ' + (court.direction > 0 ? 'right' : 'left');
    choice.append(wind);
    choices.append(choice);
  }

  function render(delta = 0) {
    display(match, paused, hint);
    paint(match, delta, hint);
  }

  function release() {
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    pointer = null;
  }

  function reset(index) {
    keys.clear();
    release();
    paused = false;
    audio.pause(blocked);
    match = new Match(index, canvas.clientWidth, canvas.clientHeight);
    match.reduced = still.checked;
    root.dataset.art = match.court.art;
    root.querySelector('.fl-numeral').textContent = numbers[index];
    root.querySelector('#fl-name').textContent = match.court.name;
    selector.setAttribute('aria-label', 'Choose courtyard: ' + match.court.name);
    for (const choice of choices.children) {
      choice.setAttribute('aria-current', String(Number(choice.dataset.index) === index));
    }
    last = performance.now();
    write(live, match.court.name + '. ' + match.court.duration + ' seconds. Wind starts blowing ' + direction(match) + '.');
    render();
  }

  function event(type) {
    audio.play(type, match.count);
    if (type === 'flip') write(live, 'Wind now blowing ' + direction(match) + '.');
    else if (type === 'light') write(live, match.count + ' lit. ' + (strengths[match.count] ?? ''));
    else {
      write(live, status(match, false, hint).slice(0, 2).join('. '));
      keys.clear();
      release();
      display(match, paused, hint);
      if (match.reduced) paint(match, 0, hint);
    }
  }

  function advance() {
    const now = performance.now();
    const delta = (now - last) / 1000;
    last = now;
    if (paused || blocked) return;
    match.advance(delta, keys.axis(), event);
    audio.crackle(match);
    return delta;
  }

  function frame() {
    const delta = advance();
    if (delta && (!match.reduced || match.phase === 'playing')) {
      if (match.phase === 'playing') display(match, false, hint);
      paint(match, delta, hint);
    }
    requestAnimationFrame(frame);
  }

  function setPaused(value) {
    if (match.phase !== 'playing') return;
    paused = value;
    keys.clear();
    release();
    audio.pause(paused || blocked);
    last = performance.now();
    write(live, paused ? 'Paused. Resume to continue.' : 'Resumed.');
    render();
  }

  function sync() {
    blocked = document.hidden || !!document.querySelector('dialog[open]');
    if (blocked) {
      setPaused(true);
      keys.clear();
      release();
    }
    audio.pause(paused || blocked);
    last = performance.now();
  }

  function strike() {
    match.strike();
    audio.play('strike');
    last = performance.now();
    write(live, 'Match struck. Wind blowing ' + direction(match) + '.');
  }

  function cup() {
    if (match.cup()) {
      audio.play('cup');
      write(live, 'Flame cupped.');
    }
  }

  function act(action, button) {
    const dialog = button?.closest('dialog');
    if (action === 'close') {
      dialog.close();
      return;
    }
    if (action === 'choose' || action === 'reset' || action === 'next') {
      dialog?.close();
      const index = action === 'choose' ? Number(button.dataset.index)
        : action === 'next' ? (match.index + 1) % courtyards.length : match.index;
      reset(index);
      canvas.focus({ preventScroll: true });
      return;
    }
    if (blocked || document.querySelector('dialog[open]')) return;
    advance();
    if (action === 'sound') {
      const enabled = audio.toggle();
      const name = enabled ? 'Mute' : 'Unmute';
      label(sound, name, 'M');
      sound.setAttribute('aria-pressed', String(enabled));
      write(sound.querySelector('span'), name);
    } else if (action === 'hint') {
      hint = !hint;
      hintButton.setAttribute('aria-pressed', String(hint));
    } else if (action === 'help' || action === 'courts') {
      (action === 'help' ? help : courts).showModal();
      return;
    } else if (action === 'pause' || (action === 'action' && paused)) {
      setPaused(!paused);
      if (!paused) canvas.focus({ preventScroll: true });
    } else if (action === 'retry' || (action === 'action' && !['playing', 'ready'].includes(match.phase))) {
      reset(match.index);
      strike();
      canvas.focus({ preventScroll: true });
    } else if (!paused && (match.phase === 'ready' || match.phase === 'playing')) {
      if (match.phase === 'ready') strike();
      else if (action === 'action') cup();
      canvas.focus({ preventScroll: true });
    }
    render();
  }

  function aim(e) {
    const rect = canvas.getBoundingClientRect();
    match.aim(e.clientX - rect.left, e.clientY - rect.top);
  }
  canvas.addEventListener('pointerdown', e => {
    if (paused || blocked || e.button !== 0 || !['playing', 'ready'].includes(match.phase)) return;
    e.preventDefault();
    advance();
    if (match.phase !== 'playing' && match.phase !== 'ready') return;
    if (pointer !== null) {
      cup();
      return;
    }
    if (match.phase === 'ready') strike();
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    canvas.focus({ preventScroll: true });
    aim(e);
    render();
  });
  canvas.addEventListener('pointermove', e => {
    if (pointer !== e.pointerId) return;
    advance();
    if (pointer === e.pointerId) aim(e);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, e => {
      if (e.pointerId === pointer) release();
    });
  }
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // Dragging one finger can suppress the click from a second finger, even on a button.
  for (const button of [...root.querySelectorAll('button[data-fl]'), games, history]) {
    let touched = -Infinity;
    const shared = button === games || button === history;
    button.addEventListener('touchend', e => {
      // Scrollable dialogs use native clicks so a swipe cannot select a courtyard.
      if (button.closest('dialog')) return;
      const touch = e.changedTouches[0];
      if (!button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
      e.preventDefault();
      touched = e.timeStamp;
      if (shared) {
        button.focus({ preventScroll: true });
        button.click();
        pointerFocus = true;
      } else act(button.dataset.fl, button);
    }, { passive: false });
    button.addEventListener('click', e => {
      if (e.detail && e.timeStamp - touched < 600) {
        e.stopImmediatePropagation();
        return;
      }
      if (shared) pointerFocus = e.detail > 0;
      else act(button.dataset.fl, button);
    }, true);
  }

  // Space after a mouse-opened History should resume play, even though it restored focus.
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('dialog')) {
      pointerFocus = true;
      canvas.classList.add('fl-pointer');
    }
  }, true);
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented ||
        blocked || document.querySelector('dialog[open]')) return;
    if (e.key === 'Tab') {
      pointerFocus = false;
      canvas.classList.remove('fl-pointer');
    }
    const control = e.target.closest?.('a,button,input');
    if (control && (e.key === 'Enter' || (e.key === ' ' && !pointerFocus))) return;
    advance();
    const action = keys.press(e);
    if (action === undefined) return;
    e.preventDefault();
    if (action) act(action);
  });
  document.addEventListener('keyup', e => {
    advance();
    keys.release(e);
  });

  still.checked = media.matches;
  function motion() {
    match.reduced = still.checked;
    render();
  }
  media.addEventListener('change', () => {
    still.checked = media.matches;
    motion();
  });
  still.addEventListener('change', motion);
  for (const dialog of [courts, help]) {
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) {
        dialog.close();
      }
    });
  }
  const observer = new MutationObserver(sync);
  for (const dialog of document.querySelectorAll('dialog')) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  window.addEventListener('blur', () => {
    keys.clear();
    release();
    setPaused(true);
  });
  document.addEventListener('visibilitychange', sync);
  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (w && h && (w !== match.field.width || h !== match.field.height)) {
      match.resize(w, h);
      render();
    }
  }).observe(canvas);
  reset(0);
  sync();
  requestAnimationFrame(frame);
}
