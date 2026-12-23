import { canEat, danger, drop, eat, grab, lesson, raise, choose, step, submit } from './lesson.js';
import { flicked, lessonKeys } from './keys.js';
import { classroom } from './scene.js';
import { classroomAudio } from './sound.js';

const slots = [1, 3, 0, 4, 2];

function inside(target, point, margin = 0) {
  const { left, top, right, bottom } = target.getBoundingClientRect();
  return point.clientX >= left - margin && point.clientX <= right + margin &&
    point.clientY >= top - margin && point.clientY <= bottom + margin;
}

export function mountFries(root) {
  const stage = root.querySelector('.ff-stage');
  const carton = root.querySelector('.ff-carton');
  const mouth = root.querySelector('.ff-face');
  const fries = [...carton.querySelectorAll('i')];
  const help = root.querySelector('#ff-help');
  const sound = root.querySelector('[data-ff="sound"]');
  const history = document.querySelector('#history-trigger');
  const ui = classroom(root);
  const audio = classroomAudio();
  const keys = lessonKeys();
  let run = lesson();
  let hint = false;
  let paused = false;
  let pointer;
  let pointerFocus = false;
  let lastTime = performance.now();

  function release() {
    if (!pointer) return;
    const id = pointer.start.pointerId;
    pointer = null;
    if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
    ui.clearFry();
    drop(run);
  }

  function freeze() {
    const frozen = paused || document.hidden || !!document.querySelector('dialog[open]');
    if (run.paused !== frozen) {
      run.paused = frozen;
      audio.pause(frozen);
      release();
      keys.clear();
      lastTime = performance.now();
    }
    ui.draw(run, hint, paused);
  }

  const observer = new MutationObserver(freeze);
  for (const dialog of document.querySelectorAll('dialog')) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  document.addEventListener('visibilitychange', freeze);
  window.addEventListener('blur', () => {
    keys.clear();
    release();
  });

  function advance() {
    const now = performance.now();
    const delta = Math.min((now - lastTime) / 1000, .15);
    lastTime = now;
    const phase = run.phase;
    step(run, delta);
    if (phase !== run.phase) {
      if (run.phase === 'turning') {
        audio.cue('turning');
        audio.cue('glint');
        if (pointer) {
          const { clientX, clientY } = pointer.last;
          pointer.origin = { clientX, clientY, timeStamp: now };
        }
      } else if (run.phase === 'watching') audio.cue('ahem');
      else if (run.outcome) {
        release();
        audio.cue(run.outcome);
      }
    }
    if (!run.outcome) audio.tick(run);
  }

  function frame() {
    if (!run.paused && !run.outcome) {
      advance();
      ui.draw(run, hint, paused);
    }
    requestAnimationFrame(frame);
  }

  function bite(fromCarton) {
    const index = run.fry;
    if (!eat(run)) return;
    ui.bite(fromCarton ? index : null);
    audio.cue('crunch');
  }

  function act(action) {
    if (action === 'close') {
      help.close();
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (!run.paused && !run.outcome) advance();
    if (action === 'again') action = paused ? 'pause' : 'retry';
    if (action === 'enter') action = run.phase === 'question' ? 'submit' : run.outcome ? 'retry' : 'eat';

    if (action === 'sound') {
      const on = audio.toggle();
      sound.setAttribute('aria-pressed', String(on));
      sound.setAttribute('aria-label', on ? 'Mute' : 'Unmute');
      sound.querySelector('span').textContent = on ? 'Mute' : 'Unmute';
    } else if (action === 'help') {
      help.showModal();
    } else if (action === 'retry') {
      release();
      if (paused) audio.pause(false);
      paused = false;
      hint = false;
      run = lesson();
      lastTime = performance.now();
    } else if (action === 'pause' && !run.outcome) {
      paused = !paused;
    } else if (!run.paused && !run.outcome) {
      if (action === 'hint') hint = !hint;
      if (action === 'eat' && grab(run, slots.find(i => !run.gone.has(i)))) bite(true);
      if (action === 'raise' && raise(run)) {
        release();
        audio.cue('raise');
        audio.cue('ahem');
      }
      if (choose(run, Number(action))) audio.cue('finger');
      if (action === 'submit' && submit(run)) {
        hint = false;
        audio.cue(run.outcome || 'moving');
      }
    }
    freeze();
    if (!run.paused && !run.outcome && action !== 'sound' && action !== 'hint') {
      stage.focus({ preventScroll: true });
    }
  }

  function move(event) {
    if (pointer?.start.pointerId !== event.pointerId) return;
    if (danger(run) && flicked(pointer.origin, event)) {
      act('raise');
      return;
    }
    if (event.timeStamp - pointer.origin.timeStamp >= 300 || event.clientY > pointer.origin.clientY) {
      pointer.origin = pointer.last;
    }
    pointer.last = { clientX: event.clientX, clientY: event.clientY, timeStamp: event.timeStamp };
    if (!pointer.dragging || run.bite) return;
    ui.looseFry(run.fry, event.clientX, event.clientY);
    if (inside(mouth, event, 10) && run.phase === 'writing') {
      bite(false);
      // Keep the same finger captured for a mid-chew flick.
      pointer.dragging = false;
      ui.clearFry();
      ui.draw(run, hint, paused);
    }
  }

  stage.addEventListener('pointerdown', event => {
    if (event.button !== 0 || run.paused || run.outcome || pointer) return;
    const inCarton = carton.contains(event.target);
    if (event.target.closest('.ff-answer')) return;
    advance();
    if (!danger(run) && !run.bite && !(inCarton && canEat(run))) return;
    event.preventDefault();
    stage.focus({ preventScroll: true });
    stage.setPointerCapture(event.pointerId);
    const dragging = inCarton && canEat(run);
    pointer = { start: event, origin: event, last: event, dragging };
    if (dragging) {
      const slot = fries.indexOf(event.target);
      grab(run, slot === -1 ? slots.find(i => !run.gone.has(i)) : slot);
      ui.looseFry(run.fry, event.clientX, event.clientY);
      ui.draw(run, hint, paused);
    }
  });
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerup', event => {
    if (pointer?.start.pointerId !== event.pointerId) return;
    move(event);
    if (!pointer) return;
    const { start, dragging } = pointer;
    const tap = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < 14;
    if (dragging && tap) bite(true);
    else if (tap && start.target.closest('.ff-signal, .ff-raise') && danger(run)) act('raise');
    release();
    ui.draw(run, hint, paused);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    stage.addEventListener(type, event => {
      if (pointer?.start.pointerId === event.pointerId) release();
    });
  }
  stage.addEventListener('contextmenu', event => event.preventDefault());

  // A touch ending on a second control during a drag need not generate a click.
  for (const button of root.querySelectorAll('button[data-ff]')) {
    let touchTime = -Infinity;
    if (button !== carton) button.addEventListener('touchend', event => {
      if (button.disabled || !inside(button, event.changedTouches[0])) return;
      event.preventDefault();
      touchTime = event.timeStamp;
      act(button.dataset.ff);
    }, { passive: false });
    button.addEventListener('click', event => {
      if (event.detail && (button === carton || event.timeStamp - touchTime < 600)) return;
      act(button.dataset.ff);
    });
  }

  // History restores trigger focus. Its opening input, not how it closed,
  // decides whether Space raises the hand or reopens the dialog.
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('dialog')) pointerFocus = true;
  }, true);
  for (const trigger of [history, root.querySelector('.games-button')]) {
    trigger.addEventListener('click', event => { pointerFocus = event.detail > 0; });
  }
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
        event.defaultPrevented || document.querySelector('dialog[open]')) return;
    if (event.key === 'Tab') pointerFocus = false;
    const control = event.target.closest?.('a, button, input');
    if (control && (event.key === 'Enter' ||
        (event.key === ' ' && (!pointerFocus || control.matches('[data-ff="again"]'))))) return;
    const action = keys.press(event);
    if (action === undefined) return;
    event.preventDefault();
    if (action) act(action);
  });
  document.addEventListener('keyup', event => keys.release(event));

  freeze();
  requestAnimationFrame(frame);
}
