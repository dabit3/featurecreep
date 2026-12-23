import {
  advance, autoAim, begin, CAPACITY, CORN, distracted, LIMIT, newShift, PAR, PECK, recall, toss, walkTo,
} from './harvest.js';
import { bindControls } from './controls.js';
import { makeField } from './scene.js';
import { makeSound } from './audio.js';

function read(key) {
  try { return localStorage.getItem('crow-shift:' + key); } catch { return null; }
}

function save(key, value) {
  try { localStorage.setItem('crow-shift:' + key, value); } catch { /* A private run still works. */ }
}

function prompt(s, target, small) {
  if (s.attack) {
    const left = Math.ceil(PECK - (s.time - s.attack.at));
    return ['Corn in danger! ' + left + 's', 'Call your hat to shoo the crow.'];
  }
  if (target) return ['Aim your hat', distracted(target).size > 1
    ? 'Release to distract both crows.' : 'Release to distract the nearest crow.'];
  if (s.phase === 'ready') {
    return ['Bring all 6 ears to the barn', small
      ? 'Tap corn to walk. Avoid the amber gaze.'
      : 'Tap corn or use WASD • Stay out of sight'];
  }
  if (s.watchers.length > 1) return ['Both crows see you', 'Throw your hat to distract both.'];
  if (s.watchers.length) {
    const bird = s.watchers[0] === 0 ? 'Left' : 'Right';
    return [bird + ' crow sees you', s.hat ? 'Only one took the bait. Wait for a turn.' : 'Wait for a turn or throw your hat.'];
  }
  if (s.carried === CAPACITY || !s.ears.length) {
    return ['Back to the barn!', 'Tap the open doors to store your corn.'];
  }
  if (s.hat) return s.hat.returning ? ['Hat on its way', 'Keep moving.'] : ['Hat off!', 'Call it back before they eat the corn.'];
  if (s.stored && !s.carried) return [s.stored + ' safe in the barn', 'Pick up the rest before the truck arrives.'];
  return ['The coast is clear', small ? 'Carry up to 3 ears at a time.' : 'Carry up to 3 ears • Drag Throw hat to aim'];
}

export async function mountCrow(root) {
  const el = id => root.querySelector('#cs-' + id);
  const canvas = el('field');
  const menu = el('menu');
  const motion = el('motion');
  const field = await makeField(canvas, root.querySelector('.cs-guide'));
  const sound = makeSound();
  const slots = root.querySelectorAll('.cs-basket i');
  const clock = el('clock');
  const truck = el('truck');
  const osMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const small = matchMedia('(max-width: 760px), (pointer: coarse)');
  let s = newShift();
  let aim = null;
  let best = Number(read('best')) || 0;
  let suspended = !!document.querySelector('dialog[open]') || document.hidden;
  let last = performance.now();
  let dirty = true;
  let confirmReset = false;
  const finished = () => !['playing', 'ready'].includes(s.phase);
  function updateMotion() {
    root.toggleAttribute('data-reduce', motion.checked);
    dirty = true;
  }
  function followSystemMotion() {
    motion.checked = osMotion.matches;
    updateMotion();
  }
  const savedMotion = read('motion');
  motion.checked = savedMotion === null ? osMotion.matches : savedMotion === 'true';
  if (savedMotion === null) osMotion.addEventListener('change', followSystemMotion);
  updateMotion();
  motion.addEventListener('change', () => {
    osMotion.removeEventListener('change', followSystemMotion);
    updateMotion();
    save('motion', motion.checked);
  });

  function text(id, value) {
    const element = el(id);
    if (element.textContent !== value) element.textContent = value;
  }
  function display(target) {
    const remaining = Math.ceil(LIMIT - s.time);
    const time = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
    if (clock.textContent !== time) clock.textContent = time;
    truck.style.setProperty('--trip', (s.time / LIMIT).toFixed(4));
    root.toggleAttribute('data-danger', !!s.attack);
    root.toggleAttribute('data-rush', remaining <= 10);
    text('stored', s.stored + '/' + CORN.length);
    text('carried', s.carried + '/' + CAPACITY);
    slots.forEach((slot, i) => slot.classList.toggle('filled', i < s.carried));
    text('action', s.hat ? s.hat.returning ? 'Returning' : 'Call hat' : 'Throw hat');
    const [notice, hint] = prompt(s, target, small.matches);
    text('notice', notice);
    text('hint', hint);
  }
  function show(kind) {
    const end = finished();
    const won = kind === 'won';
    const record = won && (!best || s.time < best);
    if (record) {
      best = s.time;
      save('best', best);
    }
    const title = {
      pause: 'Shift paused', help: 'How to play', won: 'All 6 in the barn!',
      late: 'The farmer’s back!', stolen: 'A crow got an ear!',
    };
    text('heading', title[kind]);
    el('rules').hidden = kind !== 'help';
    el('report').hidden = kind === 'help';
    const summary = s.stored + '/6 stored · ' + s.carried + ' carried';
    const reports = {
      pause: summary + ' · ' + Math.ceil(LIMIT - s.time) + 's left',
      won: (record ? 'New best! ' : '') + s.time.toFixed(2) + 's · ' + s.throws + (s.throws === 1 ? ' throw' : ' throws'),
      late: summary + '. Try throwing your hat when you freeze.',
      stolen: summary + '. Call your hat before the red ring runs out.',
    };
    text('report', reports[kind] ?? '');
    text('record', 'Par ' + PAR + 's  ·  Best ' + (best ? best.toFixed(2) + 's' : '—'));
    confirmReset = false;
    text('reset', 'Reset');
    text('continue', end ? won ? 'Play again' : 'Retry' : s.phase === 'ready' ? 'Back to field' : 'Resume');
    el('again').hidden = end || s.phase === 'ready';
    menu.showModal();
    el('continue').focus({ preventScroll: true });
    menu.scrollTop = 0;
  }
  function retry() {
    controls.release();
    s = newShift();
    dirty = true;
    menu.close();
    controls.focus();
  }
  function resume() {
    if (finished()) return retry();
    menu.close();
    controls.focus();
  }
  function reset() {
    if (!confirmReset) {
      text('reset', 'Clear best & retry?');
      confirmReset = true;
      return;
    }
    best = 0;
    save('best', 0);
    retry();
  }
  function audio() {
    try {
      el('audio').setAttribute('aria-pressed', sound.toggle());
    } catch {
      el('audio').disabled = true;
      el('audio').title = 'Sound unavailable';
    }
  }
  const pause = () => show('pause');
  const help = () => show('help');
  const controls = bindControls(root, {
    begin() { begin(s); },
    walk(e) { walkTo(s, field.point(e, s, false)); },
    aim(target) {
      aim = !target || s.hat ? null : target === 'auto' ? target : field.point(target, s, true);
      dirty = true;
    },
    hat(e) {
      aim = null;
      if (s.hat) recall(s);
      else toss(s, e ? field.point(e, s, true) : autoAim(s));
    },
    suspend(value) {
      suspended = value;
      sound.pause(value);
      last = performance.now();
      dirty = true;
    },
    away() { if (s.phase === 'playing') pause(); },
    pause, resume, retry, help, audio,
    buttons: { pause, help, retry, audio, reset, again: retry, continue: resume },
  });
  menu.addEventListener('cancel', e => {
    e.preventDefault();
    resume();
  });
  new ResizeObserver(() => {
    field.resize();
    dirty = true;
  }).observe(canvas);

  function frame(now) {
    requestAnimationFrame(frame);
    if (suspended && !dirty) return;
    if (s.phase === 'ready' && !dirty && (motion.checked || now - last < 32)) {
      if (motion.checked) last = now;
      return;
    }
    const dt = suspended ? 0 : Math.max(0, (now - last) / 1000);
    last = now;
    if (!suspended) advance(s, dt, controls.axis());
    const events = s.events.splice(0);
    sound.update(s, events, Math.ceil(LIMIT - s.time));
    const target = aim === 'auto' ? autoAim(s) : aim;
    display(target);
    field.draw(s, dt, target, motion.checked, events);
    dirty = false;
    if (finished() && !menu.open) show(s.phase);
  }
  requestAnimationFrame(frame);
}
