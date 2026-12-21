import { Run, pigments, step } from './run.js';
import { Display, loadGlass } from './display.js';
import { Speaker } from './audio.js';

function instruction(run) {
  if (run.stun) return run.rebuilt ? 'Missed! Jump closer to the edge.' : 'Knocked back! Steal before contact.';
  if (run.ink >= 0) return 'Spend ' + pigments[run.ink].name.toLowerCase() + ' to build the bridge';
  if (!run.rebuilt) {
    if (run.reachable) return 'Steal ' + pigments[run.bank.ink].name.toLowerCase() + ' from the drone';
    if (run.bank.high && run.x >= run.bank.end - 285) return 'Jump and steal in midair';
    return 'Move right to reach the drone';
  }
  if (!run.grounded && run.x >= run.bank.lip) return 'Keep moving right';
  if (run.bank.lip - run.x <= 76) return 'Hold right and jump the gap';
  return 'Run right. Jump at the arrows.';
}

function bestTime(run) {
  const key = 'last-pixel:' + (run.rush ? 'rush' : 'classic');
  const time = run.time.toFixed(2);
  try {
    const best = Number(localStorage.getItem(key));
    if (!best || Number(time) < best) {
      localStorage.setItem(key, time);
      return time + ' s · New best';
    }
    return time + ' s · Best ' + best.toFixed(2) + ' s';
  } catch {
    return time + ' s';
  }
}

export async function mountPixel(root) {
  const get = id => root.querySelector('#px-' + id);
  const canvas = get('view'), panel = get('panel'), pause = get('pause');
  const pad = get('pad'), play = get('play'), hint = get('hint');
  const pulse = pad.querySelector('[data-key=pulse]');
  const buttons = [...pad.querySelectorAll('button')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const dialogs = [panel, document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  const blocked = () => document.hidden || dialogs.some(d => d.open);
  const speaker = new Speaker();
  const held = new Map();
  const displays = get('strip');
  const keys = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyE: 'pulse', KeyX: 'pulse',
  };
  let run, display, last, frame, remainder = 0, ending = 0;
  let ready = false, requested = false;
  const images = loadGlass();

  function clear() {
    held.clear();
    buttons.forEach(b => delete b.dataset.down);
    if (run) run.pullBuffer = run.jumpBuffer = 0;
    last = performance.now();
    remainder = 0;
  }

  function help(paused) {
    clear();
    get('heading').textContent = paused ? 'Paused' : 'How to play';
    get('continue').textContent = run && !run.outcome ? 'Resume' : 'Got it';
    get('reset').hidden = get('home').hidden = get('history').hidden = !run || !!run.outcome;
    panel.showModal();
  }

  function update() {
    const task = instruction(run);
    if (hint.textContent !== task) hint.textContent = task;
    const state = run.rebuilt ? 'cross' : run.ink >= 0 ? 'build' : run.reachable ? 'steal' : 'approach';
    if (root.dataset.action !== state || Number(root.dataset.bank) !== run.index) {
      root.dataset.bank = run.index;
      root.dataset.action = state;
      pulse.lastElementChild.textContent = run.ink >= 0 ? 'Build' : 'Steal';
      pulse.setAttribute('aria-disabled', String(run.rebuilt));
      pulse.style.setProperty('--charge', run.ink < 0 ? 'var(--accent)' : pigments[run.ink].hex);
      [...displays.children].forEach((bar, i) => {
        bar.className = i < run.painted ? 'px-filled' : i === run.index && run.ink >= 0 ? 'px-charged' : '';
      });
      get('count').textContent = run.painted + ' / 6 rebuilt';
    }
    const danger = Math.max(0, Math.ceil(run.lead));
    const lead = 'Deletion ' + danger + ' px';
    if (get('lead').textContent !== lead) {
      get('lead').textContent = lead;
      get('lead').dataset.danger = danger < 152;
    }
    const time = (run.rush ? 'Rush · ' : '') + run.time.toFixed(1) + ' s';
    if (get('clock').textContent !== time) get('clock').textContent = time;
  }

  function title() {
    cancelAnimationFrame(frame);
    clear();
    run = display = null;
    requested = false;
    root.dataset.phase = 'title';
    canvas.hidden = pause.hidden = get('hud').hidden = get('finish').hidden = true;
    get('start').hidden = false;
    play.focus({ preventScroll: true });
  }

  function start(rush = false) {
    if (play.disabled) return;
    if (!ready) {
      requested = true;
      play.querySelector('span').textContent = 'Powering up…';
      return;
    }
    cancelAnimationFrame(frame);
    clear();
    root.dataset.phase = 'run';
    delete root.dataset.action;
    get('start').hidden = get('finish').hidden = true;
    canvas.hidden = pause.hidden = get('hud').hidden = false;
    canvas.focus({ preventScroll: true });
    run = new Run(rush);
    display = new Display(canvas, art, run);
    ending = 0;
    displays.replaceChildren(...run.banks.slice(0, -1).map(b => {
      const segment = document.createElement('i');
      segment.style.setProperty('--dye', pigments[b.ink].hex);
      return segment;
    }));
    update();
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function finish() {
    clear();
    const win = run.outcome === 'restored';
    root.dataset.phase = run.outcome;
    get('finish').hidden = false;
    get('stat').textContent = run.painted + ' / 6 colors restored';
    get('result').querySelector('h2').textContent = win ? 'World restored' : 'Pixel deleted';
    if (!win) get('record').textContent = 'The wave caught you after ' + run.time.toFixed(1) + ' s.';
    get('again').textContent = win ? 'Run again' : 'Try again';
    get('mode').hidden = !win && !run.rush;
    get('mode').textContent = run.rush ? 'Classic run' : 'Faster wave';
  }

  function tick(now) {
    const dt = Math.max(0, Math.min(.1, (now - last) / 1000));
    last = now;
    if (!blocked()) {
      const controls = [...held.values()];
      const dir = Number(controls.includes('right')) - Number(controls.includes('left'));
      remainder += dt;
      while (remainder >= step) {
        run.advance(dir);
        remainder -= step;
      }
      for (const event of run.events) {
        if (event.kind === 'restored') get('record').textContent = bestTime(run);
        display.flash(event);
        speaker.play(event);
      }
      run.events.length = 0;
      display.draw(run, dt, motion.matches);
      if (!run.outcome) update();
      else {
        if (!ending) get('hud').hidden = pause.hidden = true;
        ending += dt;
        if (ending >= (motion.matches ? .08 : run.outcome === 'restored' ? 1.15 : .55)) {
          finish();
          return;
        }
      }
    }
    frame = requestAnimationFrame(tick);
  }

  function press(id, key) {
    if (blocked() || !run || run.outcome) return;
    held.set(id, key);
    buttons.find(b => b.dataset.key === key).dataset.down = true;
    if (key === 'jump') run.jump();
    if (key === 'pulse') run.pulse();
  }

  function release(id) {
    if (!held.delete(id)) return;
    const active = [...held.values()];
    for (const b of buttons) if (!active.includes(b.dataset.key)) delete b.dataset.down;
  }

  function sound() {
    speaker.toggle();
    get('sound').setAttribute('aria-pressed', String(speaker.enabled));
  }

  play.onclick = () => start();
  get('again').onclick = () => start(run.rush);
  get('mode').onclick = () => start(!run.rush);
  get('quit').onclick = title;
  get('sound').onclick = e => {
    sound();
    if (e.detail && run && !run.outcome) canvas.focus({ preventScroll: true });
  };
  get('help').onclick = () => help(false);
  pause.onclick = () => help(true);
  get('close').onclick = get('continue').onclick = () => panel.close();
  get('reset').onclick = () => { panel.close(); start(run.rush); };
  get('home').onclick = () => { panel.close(); title(); };
  get('history').onclick = () => document.querySelector('#history-trigger').click();
  for (const dialog of dialogs) {
    new MutationObserver(clear).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', () => {
      if (run && !run.outcome && !blocked()) canvas.focus({ preventScroll: true });
    });
  }
  document.addEventListener('visibilitychange', clear);
  window.addEventListener('blur', clear);
  window.addEventListener('resize', () => {
    if (!display) return;
    display.resize();
    display.draw(run, 0, motion.matches);
  });
  window.addEventListener('keydown', e => {
    if (blocked() || e.metaKey || e.altKey || e.ctrlKey || e.repeat) return;
    const code = e.code;
    if (code === 'KeyM') { sound(); return; }
    if (code === 'KeyR' && run) { start(run.rush); return; }
    if (code === 'Escape' && run && !run.outcome) { help(true); return; }
    const activate = code === 'Space' || code === 'Enter';
    if (activate && buttons.includes(e.target)) {
      e.preventDefault();
      press(code, e.target.dataset.key);
      return;
    }
    if (activate && e.target.closest('button, a') && e.target.matches(':focus-visible')) return;
    if (!run || run.outcome) {
      if (activate && (!run || !get('finish').hidden)) {
        e.preventDefault();
        start(run?.rush);
      }
    } else if (Object.hasOwn(keys, code)) {
      e.preventDefault();
      press(code, keys[code]);
    }
  });
  window.addEventListener('keyup', e => release(e.code));
  for (const b of buttons) {
    b.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      press(e.pointerId, b.dataset.key);
    });
    b.addEventListener('lostpointercapture', e => release(e.pointerId));
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || blocked() || !run || run.outcome) return;
    if (run.rebuilt) run.jump();
    else run.pulse();
  });
  let art;
  try {
    art = await images;
    if (!canvas.getContext('2d', { alpha: false })) throw new Error('Canvas 2D unavailable');
  } catch (error) {
    play.disabled = true;
    play.querySelector('span').textContent = 'Unavailable';
    play.querySelector('kbd').hidden = true;
    throw error;
  }
  ready = true;
  play.querySelector('span').textContent = 'Start game';
  if (requested) start();
}
