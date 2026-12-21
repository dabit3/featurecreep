import { Yard, bays } from './yard.js';
import { artwork, Scene } from './scene.js';
import { instructions, keyAction, keyId, onChassis, pointerPlan } from './controls.js';
import { YardSound } from './audio.js';

const number = n => String(n).padStart(2, '0');
const clock = seconds => number(Math.floor(seconds / 60)) + ':' + number(Math.floor(seconds) % 60);

export async function mountBattery(root) {
  const el = id => root.querySelector('#ob-' + id);
  const canvas = el('yard'), panel = el('panel'), play = el('play');
  const overlays = ['history-dialog', 'games-menu'].map(id => document.getElementById(id));
  const buttons = [...root.querySelectorAll('[data-action]')];
  const sound = new YardSound();
  const held = new Map();
  const touch = matchMedia('(pointer: coarse)');
  const state = { charging: false, preview: null };
  let yard = new Yard();
  let drag = null, selected = null, cycle = 0, ended = 0, menu = '', chargeTime = 0;
  let last = 0, running = false;
  const active = () => running && !panel.open && !overlays.some(dialog => dialog.open) && !document.hidden;
  const target = () => selected && yard.targets.includes(selected) ? selected : yard.suggested;

  root.dataset.touch = String(touch.matches);
  const scene = new Scene(canvas, await artwork());
  const updateSound = () => {
    sound.playing = active();
    sound.sync();
    el('sound').setAttribute('aria-pressed', String(sound.enabled));
  };

  function cancelInput() {
    held.clear();
    for (const button of buttons) button.classList.remove('held');
    drag = selected = state.preview = null;
    cycle = 0;
    state.charging = false;
    yard.jumpBuffer = 0;
    if (yard.latched) yard.charge = -2.15;
  }

  function close() {
    menu = '';
    if (panel.open) panel.close();
    if (running) canvas.focus({ preventScroll: true });
    updateSound();
    last = performance.now();
  }

  function startBay() {
    cancelInput();
    ended = 0;
    scene.reset();
    el('number').textContent = number(yard.index + 1);
    el('bay').textContent = yard.bay.name;
    [...el('route').children].forEach((bar, i) => bar.classList.toggle('lit', i <= yard.index));
    close();
    scene.frame(yard, 0, null, target());
  }

  function start() {
    sound.unlock();
    yard = new Yard();
    running = true;
    root.dataset.view = 'play';
    startBay();
    sound.play('start');
  }

  function retry() {
    yard.retry();
    startBay();
    sound.play('dock');
  }

  function title() {
    running = false;
    close();
    cancelInput();
    root.dataset.view = 'title';
    scene.title(0);
    play.focus({ preventScroll: true });
  }

  function show(mode) {
    cancelInput();
    menu = mode;
    const guide = mode === 'guide', won = mode === 'won', lost = mode === 'lost';
    const id = number(yard.index + 1) + ' / ' + number(bays.length);
    el('stamp').textContent = guide ? 'One Battery' : won ? 'All five bays clear' : 'Bay ' + id;
    el('heading').textContent = guide ? 'How to play' : won ? 'Yard escaped' : lost ? 'Power lost' : 'Paused';
    el('manual').hidden = !guide;
    el('message').textContent = guide ? '' : won ? 'You threw the battery into yourself. Nothing left behind but scrap.'
      : lost ? yard.reason : yard.bay.name + ' · ' + instructions(yard, state, touch.matches)[0];
    el('stats').textContent = won ? clock(yard.time) + '  /  ' + yard.throws + ' throws  /  ' + yard.retries + ' retries' : '';
    el('continue').textContent = guide ? 'Got it' : lost ? 'Retry bay' : won ? 'Play again' : 'Resume';
    el('options').hidden = guide;
    el('retry').hidden = won || lost;
    el('help').hidden = lost || won;
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    el('continue').focus({ preventScroll: true });
    updateSound();
  }

  function pause() {
    if (active() && !yard.result) show('pause');
  }

  function proceed() {
    if (menu === 'won') start();
    else if (menu === 'lost') retry();
    else if (menu === 'guide' && running) show('pause');
    else close();
  }

  function toggleSound() {
    sound.enabled = !sound.enabled;
    sound.unlock();
    updateSound();
    sound.play('lock');
    if (active()) canvas.focus({ preventScroll: true });
  }

  function fire(path) {
    if (!yard.eject(path)) return;
    state.preview = selected = drag = null;
    cycle = 0;
    state.charging = false;
  }

  function aimAt(event) {
    if (event.clientX < 0 || event.clientX >= scene.width || event.clientY < 0 || event.clientY >= scene.height) return null;
    return pointerPlan(yard, scene.aim(event));
  }

  function down(id, action, reverse = false) {
    if (held.has(id)) return;
    if (action === 'sound') { toggleSound(); return; }
    if (action === 'pause') { pause(); return; }
    if (action === 'retry') { retry(); return; }
    if (!active() || yard.result) return;
    sound.unlock();
    held.set(id, action);
    for (const button of buttons) {
      if (button.dataset.action === action) button.classList.add('held');
    }
    if (!yard.actor || drag) return;
    if (action === 'jump') yard.jump();
    if (action === 'target' && yard.targets.length) {
      const list = yard.targets;
      const i = list.indexOf(target());
      selected = list[(i + (reverse ? list.length - 1 : 1)) % list.length];
      cycle = 3;
      state.preview = yard.plan(selected);
    }
    if (action === 'throw' && !state.charging) {
      if (yard.latched) {
        state.charging = true;
        chargeTime = 0;
        yard.charge = -2.15;
      } else if (yard.actor.grounded) {
        fire(yard.plan(target()));
      }
    }
  }

  function up(id, canceled = false) {
    const action = held.get(id);
    if (!action) return;
    held.delete(id);
    if ([...held.values()].includes(action)) return;
    for (const button of buttons) {
      if (button.dataset.action === action) button.classList.remove('held');
    }
    if (action === 'throw' && state.charging) {
      state.charging = false;
      if (!canceled && active()) fire(yard.plan());
      state.preview = null;
    }
  }

  function tick(dt) {
    if (state.charging) {
      chargeTime += dt;
      yard.charge = 2.15 - Math.abs(chargeTime * 2.5 % 8.6 - 4.3);
      const preview = yard.plan();
      if (preview?.locked && !state.preview?.locked) sound.play('lock');
      state.preview = preview;
    }
    if (cycle > 0 && !drag) {
      cycle -= dt;
      state.preview = yard.plan(selected);
      if (cycle <= 0 || !state.preview) {
        state.preview = selected = null;
        cycle = 0;
      }
    }
    const inputs = [...held.values()];
    const direction = drag ? 0 : Number(inputs.includes('right')) - Number(inputs.includes('left'));
    for (const event of yard.advance(dt, direction)) {
      scene.burst(event);
      sound.play(event.type);
    }
    sound.update(yard, dt);
    const [task, tip] = instructions(yard, state, root.dataset.touch === 'true');
    if (el('task').textContent !== task) el('task').textContent = task;
    if (el('tip').textContent !== tip) el('tip').textContent = tip;
    scene.frame(yard, dt, state.preview, target(), !!drag);
    if (!yard.result) return;
    ended += dt;
    if (yard.result === 'clear') {
      if (ended > 1.14) {
        yard.load(yard.index + 1);
        startBay();
      }
    } else if (ended > (yard.result === 'won' ? 1.54 : .62)) show(yard.result);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || panel.open || overlays.some(dialog => dialog.open)) return;
    const elapsed = (now - last) / 1000;
    if (!running && (scene.reduced || elapsed < 1 / 32)) return;
    last = now;
    if (running) tick(Math.min(.1, Math.max(0, elapsed)));
    else scene.title(elapsed);
  }

  play.addEventListener('click', start);
  el('guide').addEventListener('click', () => show('guide'));
  el('help').addEventListener('click', () => show('guide'));
  el('pause').addEventListener('click', pause);
  el('sound').addEventListener('click', toggleSound);
  el('retry').addEventListener('click', retry);
  el('reset').addEventListener('click', retry);
  el('home').addEventListener('click', title);
  el('continue').addEventListener('click', proceed);
  panel.addEventListener('cancel', event => {
    event.preventDefault();
    if (menu === 'guide' || menu === 'pause') proceed();
  });

  for (const button of buttons) {
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      down(event.pointerId, button.dataset.action);
    });
    button.addEventListener('pointerup', event => up(event.pointerId));
    button.addEventListener('lostpointercapture', event => up(event.pointerId, true));
    button.addEventListener('click', event => {
      if (event.detail) return;
      down('assist', button.dataset.action);
      up('assist');
    });
  }

  canvas.addEventListener('pointerdown', event => {
    if (!active() || drag || !yard.actor?.grounded || state.charging || yard.result || event.button !== 0) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    const aim = scene.aim(event), bot = yard.actor;
    bot.vx = 0;
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      fromBody: onChassis(bot, aim, .34),
    };
    cycle = 0;
    selected = null;
    state.preview = aimAt(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const path = aimAt(event);
    if (path?.locked && !state.preview?.locked) sound.play('lock');
    state.preview = path;
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const path = aimAt(event);
    const deliberate = drag.fromBody && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 16;
    if (active() && (path?.locked || deliberate)) fire(path);
    drag = state.preview = null;
  });
  canvas.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = state.preview = null;
  });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  root.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') root.dataset.touch = 'true';
  }, true);

  window.addEventListener('keydown', event => {
    if (overlays.some(dialog => dialog.open)) return;
    const action = keyAction(event);
    if (panel.open) {
      if (action === 'retry' && running && menu !== 'guide' && !event.repeat) retry();
      if (action === 'pause' && event.key !== 'Escape' && menu === 'pause' && !event.repeat) proceed();
      if (event.repeat && (action === 'throw' || event.key === 'Enter')) event.preventDefault();
      return;
    }
    const focused = event.target.closest?.('button, a');
    if (focused && (event.key === 'Enter' || action === 'throw')) {
      if (running && focused.dataset.action === 'throw' && !event.metaKey && !event.ctrlKey && !event.altKey && !event.isComposing) {
        event.preventDefault();
        if (!event.repeat) down(keyId(event), 'throw');
      }
      return;
    }
    if (!running) {
      if (!event.repeat && (action === 'throw' || event.key === 'Enter')) {
        event.preventDefault();
        start();
      }
      return;
    }
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) down(keyId(event), action, event.key.toLowerCase() === 'q');
  });
  window.addEventListener('keyup', event => up(keyId(event)));
  window.addEventListener('blur', () => { cancelInput(); pause(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && running && !panel.open && !yard.result && !overlays.some(o => o.open)) show('pause');
    cancelInput();
    updateSound();
    last = performance.now();
  });
  const onOverlay = new MutationObserver(() => {
    cancelInput();
    if (active()) canvas.focus({ preventScroll: true });
    updateSound();
    last = performance.now();
  });
  for (const dialog of overlays) onOverlay.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  window.addEventListener('resize', () => {
    cancelInput();
    scene.resize();
    if (running) scene.frame(yard, 0, null, target());
  });
  updateSound();
  play.disabled = false;
  requestAnimationFrame(frame);
}
