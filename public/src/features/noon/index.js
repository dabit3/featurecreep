import { Race, clockTime, deadline } from './race.js';
import { Brakes, actionFor } from './keys.js';
import { Chimes } from './chimes.js';
import { createDial } from './dial.js';

const cues = {
  slow: ['Hold slow', 'Wait for the red hand to catch up.'],
  wait: ['Keep holding', 'Wait for red. Jump on the signal.'],
  release: ['Release slow', 'Run to the next crossing.'],
  jump: ['Jump now', 'Clear the approaching hand.'],
  pair: ['Jump both!', 'One leap. Pay only for the faster hand.'],
  triple: ['Jump all three!', 'Release Slow as you jump. Just +1s!'],
};

function write(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

function label(button, name, key) {
  button.setAttribute('aria-label', name);
  button.title = name + ' (' + key + ')';
}

function savedTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return [minutes && minutes + 'm', remainder && remainder + 's'].filter(Boolean).join(' ');
}

function message(race, paused, cue) {
  if (paused) return ['Race paused', 'Tap Resume or press P to continue.'];
  switch (race.phase) {
    case 'ready':
      return ['Run two laps before noon.', 'Clear hands together. Pay the lowest cost.'];
    case 'tripped':
      return [race.hit.name + ' hand tripped you!', 'Jump before the hand reaches your feet.'];
    case 'noon':
      return race.lastJump?.cost === 3600
        ? ['Noon! Hour hand +1h', 'Slow down. Jump with the red hand for +1s.']
        : ['The noon bell rang!', 'Pair the slower hands with red to save time.'];
    case 'won':
      return ['You beat the bell!', 'Two laps · ' + race.triples + ' triple jumps · ' +
        Math.ceil(race.remaining) + 's to spare'];
  }
  if (cue) return cues[cue];
  if (race.airborne) return ['In the air', 'One leap, one toll. The fastest counts.'];
  if (race.slowing) return ['Braking', 'The clock keeps ticking.'];
  return [race.lap === 1 ? 'First lap' : 'Final lap', race.index === 2
    ? 'Triple jumps: ' + race.triples + ' / 2' : 'Pass the gold hand with red for +1s.'];
}

export async function mountNoon(root) {
  const get = selector => root.querySelector(selector);
  const pick = action => get('[data-noon="' + action + '"]');
  const face = get('#noon-face');
  const clock = get('#noon-clock');
  const left = get('#noon-left');
  const lap = get('#noon-lap');
  const headline = get('.noon-copy strong');
  const tip = get('.noon-copy span');
  const call = get('#noon-call');
  const badge = get('#noon-badge');
  const tower = pick('tower');
  const chooser = get('#noon-towers');
  const options = [...chooser.querySelectorAll('button:not(:last-child)')];
  const help = get('#noon-help');
  const slow = pick('slow');
  const jump = pick('jump');
  const pause = pick('pause');
  const sound = pick('sound');
  const hint = pick('hint');
  const games = get('.games-button');
  const history = document.querySelector('#history-trigger');
  const brakes = new Brakes();
  const audio = new Chimes();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const dial = await createDial(get('.noon-track'), get('.noon-gears'));
  let race;
  let paused = false;
  let hints = true;
  let blocked = false;
  let pointerFocus = false;
  let last = performance.now();
  let lastDraw = 0;
  let idle = 0;
  const ended = () => !['ready', 'running'].includes(race.phase);

  function showBill(bill) {
    badge.classList.toggle('noon-save', !!bill.saved);
    const names = bill.hands.map(hand => hand.name.toUpperCase()).join(' + ');
    write(badge.querySelector('b'), names + (bill.saved ? ' → ' + bill.label + '!' : ''));
    write(badge.querySelector('strong'), bill.saved ? 'Saved ' + savedTime(bill.saved) + '!' : bill.label);
    badge.hidden = false;
  }

  function render() {
    const phase = paused ? 'paused' : race.phase;
    const cue = hints && !paused ? race.guide() : '';
    if (root.dataset.phase !== phase) {
      root.dataset.phase = phase;
      label(pause, paused ? 'Resume' : 'Pause', 'P');
      write(jump.querySelector('span'), paused ? 'Resume' : ended() ? 'Retry' : 'Jump');
    }
    if (root.dataset.cue !== cue) root.dataset.cue = cue;
    root.toggleAttribute('data-urgent', race.remaining < 30);
    root.toggleAttribute('data-air', !!race.airborne);
    const remaining = Math.ceil(race.remaining);
    write(lap, race.lap + ' / 2');
    write(clock, clockTime(Math.min(deadline, race.time)));
    write(left, Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0'));
    const [title, detail] = message(race, paused, cue);
    write(headline, title);
    write(tip, cue === 'wait' && brakes.pointers.size ? 'On cue, slide to Jump and release.' : detail);
    if (!badge.hidden && (paused || ended() || cue ||
        race.age - race.lastJump.at > (race.lastJump.saved ? 2 : .84))) badge.hidden = true;
    const prompt = paused || ended() || cue ? title : '';
    write(call, prompt);
    if (call.hidden !== !prompt) call.hidden = !prompt;
    if (slow.getAttribute('aria-pressed') !== String(race.brake)) {
      slow.setAttribute('aria-pressed', String(race.brake));
    }
    audio.brake(race.slowing && !paused);
    dial.draw(race, reducedMotion.matches ? 0 : idle, reducedMotion.matches, cue);
  }

  function advance() {
    const now = performance.now();
    const dt = (now - last) / 1000;
    last = now;
    if (blocked || paused || ended()) return;
    idle += dt;
    if (race.phase !== 'running') return;
    const bill = race.lastJump;
    const beat = Math.floor(idle * 2);
    race.advance(dt);
    if (ended()) {
      brakes.clear();
      race.brake = false;
      audio.brake(false);
      audio.finish(race.phase);
    } else if (bill !== race.lastJump) {
      showBill(race.lastJump);
      audio.land(race.lastJump);
    } else if (beat !== Math.floor((idle - dt) * 2)) audio.tick(beat);
  }

  function frame(now) {
    if (!blocked && !paused && !ended() && (race.phase === 'running' ||
        (!reducedMotion.matches && now - lastDraw >= 1000 / 30))) {
      lastDraw = now;
      advance();
      if (race.phase === 'ready') dial.tick(idle);
      else render();
    }
    requestAnimationFrame(frame);
  }

  function reset(index) {
    race = new Race(index);
    paused = false;
    brakes.clear();
    badge.hidden = true;
    root.dataset.scene = race.tower.scene;
    options.forEach((button, i) => {
      if (i === index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    write(tower.querySelector('span'), options[index].querySelector('b').textContent);
    audio.stop();
    audio.pause(blocked);
    last = performance.now();
    render();
  }

  function setPaused(value) {
    paused = value && !ended();
    brakes.clear();
    race.brake = false;
    audio.pause(paused || blocked);
    last = performance.now();
    render();
  }

  function sync() {
    blocked = document.hidden || !!document.querySelector('dialog[open]');
    setPaused(paused || (blocked && race.phase === 'running'));
  }

  function act(action) {
    if (blocked || document.querySelector('dialog[open]')) return;
    const retry = ended();
    advance();
    if (action === 'sound') {
      const enabled = audio.toggle();
      const name = enabled ? 'Mute' : 'Unmute';
      label(sound, name, 'M');
      sound.setAttribute('aria-pressed', String(enabled));
      write(sound.querySelector('span'), name);
    } else if (action === 'hint') {
      hints = !hints;
      hint.setAttribute('aria-pressed', String(hints));
    } else if (action === 'help') {
      help.showModal();
    } else if (action === 'tower') {
      chooser.returnValue = 'cancel';
      chooser.showModal();
    } else if (action === 'pause' || (action === 'jump' && paused)) {
      setPaused(!paused);
    } else if (action === 'retry') {
      reset(race.index);
    } else if (action === 'jump') {
      if (retry) reset(race.index);
      const starting = race.phase === 'ready';
      if (race.jump()) {
        if (!starting) brakes.toggle(false);
        race.brake = brakes.active;
        audio.jump();
      }
    }
    render();
  }

  function updateBrake() {
    race.brake = brakes.active && !paused && !blocked && !ended();
    render();
  }

  for (const button of [face, jump, slow]) {
    button.addEventListener('contextmenu', event => event.preventDefault());
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || blocked) return;
      event.preventDefault();
      button.focus({ preventScroll: true });
      if (button !== slow) {
        act('jump');
      } else if (!paused && !ended()) {
        advance();
        button.setPointerCapture(event.pointerId);
        brakes.pointers.add(event.pointerId);
        updateBrake();
      }
    });
    button.addEventListener('click', event => {
      if (event.detail) return;
      if (button !== slow) act('jump');
      else if (!blocked && !paused && !ended()) {
        // A screen reader may send a click without a pointer to hold.
        advance();
        brakes.toggle();
        updateBrake();
      }
    });
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    slow.addEventListener(type, event => {
      if (!brakes.pointers.has(event.pointerId)) return;
      advance();
      brakes.pointers.delete(event.pointerId);
      updateBrake();
      if (type === 'pointerup' && jump.contains(document.elementFromPoint(event.clientX, event.clientY))) {
        act('jump');
      }
    });
  }

  // A held finger can suppress the synthetic click on a second touch.
  // Leave scrollable dialogs entirely to the browser.
  for (const button of [...root.querySelectorAll('.noon-mast button'), tower, history]) {
    const shared = button === games || button === history;
    let touched = -Infinity;
    button.addEventListener('touchend', event => {
      const finger = event.changedTouches[0];
      if (!button.contains(document.elementFromPoint(finger.clientX, finger.clientY))) return;
      event.preventDefault();
      touched = event.timeStamp;
      if (shared) {
        button.focus({ preventScroll: true });
        button.click();
        pointerFocus = true;
      } else act(button.dataset.noon);
    }, { passive: false });
    button.addEventListener('click', event => {
      if (event.detail && event.timeStamp - touched < 600) {
        event.stopImmediatePropagation();
        return;
      }
      if (shared) pointerFocus = event.detail > 0;
      else act(button.dataset.noon);
    }, true);
  }

  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('dialog')) pointerFocus = true;
  }, true);
  document.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing || event.defaultPrevented ||
        blocked || document.querySelector('dialog[open]')) return;
    if (event.key === 'Tab') pointerFocus = false;
    const focused = event.target.closest?.('a, button');
    if (focused && !pointerFocus && [' ', 'Enter'].includes(event.key)) {
      if (focused !== slow) return;
      event.preventDefault();
      if (!event.repeat && !paused && !ended()) {
        advance();
        brakes.keys.add(event.code || event.key.toLowerCase());
        updateBrake();
      }
      return;
    }
    const action = actionFor(event.key);
    if (!action) return;
    event.preventDefault();
    if (event.repeat) return;
    if (action !== 'slow') act(action);
    else if (!paused && !ended()) {
      advance();
      brakes.press(event);
      updateBrake();
    }
  });
  document.addEventListener('keyup', event => {
    if (!brakes.keys.size) return;
    advance();
    brakes.release(event);
    updateBrake();
  });
  chooser.addEventListener('close', () => {
    if (chooser.returnValue !== 'cancel') reset(Number(chooser.returnValue));
  });
  for (const dialog of [chooser, help]) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  }
  const observer = new MutationObserver(sync);
  for (const dialog of document.querySelectorAll('dialog')) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  window.addEventListener('blur', () => setPaused(paused || race.phase === 'running'));
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', render);
  new ResizeObserver(() => {
    dial.resize();
    render();
  }).observe(face);
  reset(0);
  sync();
  requestAnimationFrame(frame);
}
