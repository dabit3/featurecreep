import { Run, GOAL } from './rhythm.js';
import { BEDROOM_AT, drawScene, loadArt } from './scene.js';
import { NightSounds } from './sound.js';

const key = 'counting-sheep';
const MAX_FRAME_MS = 90;

function readRecord() {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}

function save(record, preference) {
  try {
    // Another tab can finish a run while this one is paused.
    const stored = readRecord();
    record.best = Math.max(record.best, stored.best || 0);
    record.streak = Math.max(record.streak, stored.streak || 0);
    if (preference) stored[preference] = record[preference];
    localStorage.setItem(key, JSON.stringify({ ...stored, best: record.best, streak: record.streak }));
  } catch { /* Private browsing can still keep a session best. */ }
}

// Non-scrolling controls need a real tap even when another finger is down.
// Leave native dialog taps alone so lists can scroll.
function touchButton(button) {
  let lastTap = -Infinity;
  button.addEventListener('touchend', event => {
    const { clientX, clientY } = event.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    lastTap = performance.now();
    button.focus({ preventScroll: true });
    button.click();
  }, { passive: false });
  button.addEventListener('click', event => {
    if (event.detail && performance.now() - lastTap < 450) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
}

export async function mountSheep(root) {
  const get = id => root.querySelector('#wool-' + id);
  const canvas = get('world');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const sound = new NightSounds();
  const art = await loadArt();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const guide = get('guide');
  const menus = [document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const play = get('play');
  const prompt = get('prompt');
  const held = new Set();
  const record = { best: 0, streak: 0, muted: true, captions: false, ...readRecord() };
  const captions = get('captions');
  const mute = get('sound');
  let phase = 'ready', run, pointerFocus, hold;
  let sleep = 0, time = 0, ending = 0, step = 0;
  let width, height, last;

  function mix() {
    const silent = record.muted || phase === 'paused' || document.hidden;
    if (silent) sound.quiet();
    else if (phase === 'running') sound.enable();
    const label = record.muted ? 'Unmute' : 'Mute';
    mute.title = label + ' (M)';
    mute.setAttribute('aria-label', label);
    root.classList.toggle('wool-muted', record.muted);
    get('listen').disabled = !window.AudioContext;
    get('listen').setAttribute('aria-pressed', String(!record.muted));
    get('audio-tip').textContent = !window.AudioContext ? 'Visual cues on for the last lap'
      : record.muted ? 'Turn on sound to play by ear'
      : record.captions ? 'Sound and visual cues on' : 'Sound on · Last lap by ear';
  }

  function cancelHold() {
    clearTimeout(hold);
    hold = null;
  }

  function setPhase(next) {
    phase = root.dataset.phase = next;
    const running = phase === 'running';
    play.hidden = get('score').hidden = get('pause').hidden = !running;
    get('break').hidden = phase !== 'paused';
    get('result').hidden = phase !== 'lost' && phase !== 'won';
    if (!running) {
      cancelHold();
      root.classList.remove('wool-dark');
    }
  }

  function score() {
    if (record.best < run.laps || record.streak < run.longest) {
      record.best = Math.max(record.best, run.laps);
      record.streak = Math.max(record.streak, run.longest);
      save(record);
    }
    get('lap').firstChild.data = Math.min(run.laps + 1, GOAL);
    get('chain').firstChild.data = run.laps >= 16 && !record.captions && !record.muted ? 'Follow the bells…'
      : run.streak ? `Perfect streak · ${run.streak}` : `Best · ${record.best} / 20`;
  }

  function cue(state, text) {
    prompt.dataset.cue = state;
    prompt.firstChild.data = text;
  }

  function event(type) {
    sound.play(type, run);
    switch (type) {
      case 'early':
        cue('wait', 'Wait for the bell…');
        break;
      case 'bell':
        cue('now', run.pass === 'over' ? 'Tap to jump!' : 'Tap to duck!');
        break;
      case 'jump':
      case 'duck':
        cue('yes', run.perfect ? 'Perfect!' : type === 'jump' ? 'Over!' : 'Under!');
        score();
        break;
      case 'lap':
        score();
        break;
      case 'lost':
      case 'won':
        setPhase('ending');
        ending = .001;
        break;
    }
  }

  function finish() {
    const won = run.result === 'won';
    get('line').textContent = won ? 'Fast asleep.' : 'Wait, I lost count.';
    get('hint').textContent = won ? 'Twenty laps. Two sleepyheads.'
      : run.pass === 'over' ? 'Jump on the high bell.' : 'Duck on the double bell.';
    get('record').textContent = `${run.laps} / 20 laps · Best ${record.best} · Top streak ${record.streak}`;
    get('retry').textContent = won ? 'Play again' : 'Try again';
    setPhase(run.result);
  }

  function start() {
    sound.quiet();
    run = new Run(event);
    sleep = ending = step = 0;
    last = performance.now();
    setPhase('running');
    mix();
    score();
    cue('wait', 'Tap when the bell rings…');
  }

  function pause() {
    if (phase !== 'running') return;
    get('progress').textContent = `Lap ${run.laps + 1} of 20 · ${run.pass === 'over' ? 'Over' : 'Under'} the fence`;
    setPhase('paused');
    sound.quiet();
  }

  function resume() {
    if (phase !== 'paused') return;
    run.resume();
    if (run.waiting) cue('wait', 'Listen…');
    last = performance.now();
    setPhase('running');
    mix();
  }

  function toggleSound() {
    record.muted = !record.muted;
    save(record, 'muted');
    mix();
  }

  function help() {
    pause();
    guide.showModal();
    get('instructions').scrollTop = 0;
  }

  function act() {
    if (phase === 'running') run.tap();
    else if (phase === 'paused') resume();
    else if (phase !== 'ending') start();
  }

  function resize() {
    width = root.clientWidth;
    height = root.clientHeight;
    const scale = Math.min(2, devicePixelRatio, Math.sqrt(3000000 / (width * height)));
    canvas.width = Math.round(scale * width);
    canvas.height = Math.round(scale * height);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    draw();
  }

  function draw() {
    drawScene(ctx, art, width, height, run, time, sleep, ending, motion.matches);
  }

  function advance(dt) {
    time += dt;
    if (phase === 'running') {
      const pass = run.pass;
      run.advance(dt);
      if (pass !== run.pass) cue('wait', 'Listen…');
      if (run.waiting && time >= step) {
        sound.hoof(run.position(width < height * 1.14) * .78);
        step = time + run.period / 7;
      }
      sleep = Math.min(run.laps, sleep + dt * 3.1);
      const dark = run.laps === GOAL - 1 && !record.captions && sound.audible && !run.result;
      root.classList.toggle('wool-dark', dark);
    } else if (phase === 'ending' || phase === 'won') {
      ending += dt;
      if (run.result === 'lost') sleep = Math.max(0, sleep - dt * 140);
      if (phase === 'ending' && ending >= BEDROOM_AT) finish();
    }
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (hold || phase === 'paused' || document.hidden || now <= last) return;
    const active = phase === 'running' || phase === 'ending';
    if (!active && (motion.matches || phase === 'lost' || now - last < 40)) return;
    advance(Math.min(MAX_FRAME_MS, now - last) / 1000);
    last = now;
    draw();
  }

  get('start').disabled = false;
  get('start').addEventListener('click', start);
  get('retry').addEventListener('click', start);
  get('pause').addEventListener('click', pause);
  get('resume').addEventListener('click', resume);
  get('back').addEventListener('click', () => {
    run = null;
    sleep = ending = 0;
    setPhase('ready');
    draw();
  });
  mute.addEventListener('click', toggleSound);
  get('listen').addEventListener('click', toggleSound);
  get('help').addEventListener('click', help);
  get('close').addEventListener('click', () => guide.close());
  captions.checked = record.captions;
  captions.addEventListener('change', () => {
    record.captions = captions.checked;
    save(record, 'captions');
    mix();
  });
  play.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary || hold) return;
    e.preventDefault();
    play.setPointerCapture(e.pointerId);
    if (root.classList.contains('wool-dark')) hold = setTimeout(pause, 520);
    else run.tap();
  });
  play.addEventListener('pointerup', e => {
    if (!hold || !play.hasPointerCapture(e.pointerId)) return;
    cancelHold();
    // Score at press time, then catch up without dropping held time or
    // skipping a turn and its bell in one long frame.
    run.tap();
    const now = performance.now();
    while (last < now && phase === 'running') {
      const next = Math.min(now, last + MAX_FRAME_MS);
      advance((next - last) / 1000);
      last = next;
    }
  });
  play.addEventListener('lostpointercapture', e => {
    if (e.isPrimary && hold) pause();
  });
  play.addEventListener('click', e => { if (!e.detail) run.tap(); });

  const history = document.querySelector('#history-trigger');
  for (const trigger of [root.querySelector('.games-button'), history]) {
    trigger.addEventListener('click', pause, true);
  }
  for (const button of [history, ...root.querySelectorAll('.wool-bar button')]) touchButton(button);
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('dialog')) pointerFocus = e.target.closest('button, a');
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Tab') {
      pointerFocus = null;
      if (root.classList.contains('wool-dark')) pause();
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    const action = e.key.toLowerCase();
    if (![' ', 'enter', 'arrowup', 'p', 'escape', 'h', 'm'].includes(action)) return;
    const activate = action === ' ' || action === 'enter';
    if (activate && e.repeat) {
      e.preventDefault();
      return;
    }
    if (menus.some(menu => menu.open)) return;
    if (guide.open) {
      if (action === 'h' && !e.repeat) guide.close();
      return;
    }
    if (activate && e.target !== play && e.target.closest('button, a') &&
        (action === 'enter' || e.target !== pointerFocus)) return;
    e.preventDefault();
    const id = e.code || action;
    if (e.repeat || held.has(id)) return;
    held.add(id);
    if (action === 'p' || action === 'escape') phase === 'paused' ? resume() : pause();
    else if (action === 'm') toggleSound();
    else if (action === 'h') help();
    else act();
  });
  document.addEventListener('keyup', e => held.delete(e.code || e.key.toLowerCase()));
  function suspend() {
    held.clear();
    pause();
    sound.quiet();
  }
  window.addEventListener('blur', suspend);
  window.addEventListener('pagehide', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  new ResizeObserver(resize).observe(root);
  motion.addEventListener('change', draw);
  mix();
  resize();
  last = performance.now();
  requestAnimationFrame(tick);
}
