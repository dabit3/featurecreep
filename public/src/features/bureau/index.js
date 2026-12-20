import { Filing, LIMIT, STAMPS, WAIVERS } from './filing.js';
import { loadArt, windowScene } from './window.js';
import { officeSounds } from './sound.js';
import { pen, signatures } from './signatures.js';

const moveKeys = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const jumpKeys = ['Space', 'ArrowUp', 'KeyW'];
const recordKey = rush => 'bureau:best:' + (rush ? 'rush' : 'regular');

function label(node, value) {
  const text = node.firstChild;
  if (!text) node.textContent = value;
  else if (text.data !== value) text.data = value;
}

function bestTime(rush) {
  try { return Number(localStorage.getItem(recordKey(rush))) || 0; }
  catch { return 0; }
}

function ruling(game) {
  if (game.phase === 'filed') return 'You beat the clerk. Keep this copy for your records.';
  if (game.complete) return 'All filled out, never filed. Hit Submit 4B before the shutter drops.';
  if (game.waivers.length < WAIVERS) return 'Missing a waiver. Drag as you jump to sign once per leap.';
  if (game.hits) return 'Red tape voided your stamps. Jump as the beam reaches you.';
  return 'Not enough stamps. Stand on the gold rings to catch them.';
}

export async function mountBureau(root) {
  const el = id => root.querySelector('#bb-' + id);
  const cover = el('cover');
  const counter = el('counter');
  const stage = el('stage');
  const manual = el('manual');
  const pauseSheet = el('break');
  const receipt = el('receipt');
  const submit = el('submit');
  const cue = el('cue');
  const form = el('signatures');
  const clock = el('clock');
  const digits = clock.querySelectorAll('b');
  const stamps = el('stamps');
  const waivers = el('waivers');
  const instruction = el('instruction');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = officeSounds(el('sound'));
  const ink = pen(el('ink'));
  const directions = new Map();
  let game, last, ended, frame, target, pointer, eventIndex, lastTick, notice;
  let idleFrame = 0;
  let wall = 0;

  el('guide').onclick = el('remind').onclick = () => manual.showModal();
  manual.querySelector('.bb-x').onclick = el('understood').onclick = () => manual.close();
  manual.addEventListener('click', event => {
    if (event.target !== manual) return;
    const bounds = manual.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) manual.close();
  });

  const scene = windowScene(stage, await loadArt(), reduce);
  function resize() {
    if (!game) return;
    release();
    game.layout = scene.resize();
    ink.resize();
    placeCue();
    scene.paint(game, wall, ended === null ? 0 : 1);
  }
  function placeCue() {
    cue.style.top = Math.round(game.layout.floor * .703) + 'px';
  }
  function reset(rush) {
    cancelAnimationFrame(frame);
    pauseSheet.close();
    receipt.close();
    root.dataset.page = 'desk';
    cover.hidden = true;
    counter.hidden = false;
    game = new Filing(scene.resize(), rush);
    placeCue();
    ink.resize();
    release();
    ended = notice = null;
    eventIndex = 0;
    lastTick = LIMIT;
    last = performance.now();
    idleFrame = 0;
    signatures(form, []);
    clock.querySelector('small').hidden = !rush;
    stage.focus({ preventScroll: true });
    audio('ding');
    render();
  }
  function home() {
    cancelAnimationFrame(frame);
    release();
    game = null;
    receipt.close();
    pauseSheet.close();
    root.dataset.page = 'cover';
    cover.hidden = false;
    counter.hidden = true;
    el('start').focus({ preventScroll: true });
  }
  function finish() {
    const filed = game.phase === 'filed';
    const best = bestTime(game.rush);
    const record = filed && (!best || game.time < best);
    const fastest = record ? game.time : best;
    if (record) {
      try { localStorage.setItem(recordKey(game.rush), String(game.time)); }
      catch { /* The receipt also works without storage. */ }
    }
    if (filed) el('express').hidden = false;
    el('verdict').textContent = filed ? 'Approved' : 'Closed';
    el('ruling').textContent = ruling(game);
    el('count').textContent = game.stamps + '/' + STAMPS;
    el('signed').textContent = game.waivers.length + '/' + WAIVERS;
    el('elapsed').textContent = game.time.toFixed(2) + 's';
    el('fastest').textContent = fastest ?
      (game.rush ? 'Rush hour · ' : '') + (record ? 'New best: ' : 'Best: ') + fastest.toFixed(2) + 's' : '';
    el('copy').hidden = !game.waivers.length;
    signatures(el('copy'), game.waivers);
    el('again').textContent = filed ? 'Play again' : 'Try again';
    el('rush').hidden = !game.rush && !filed;
    el('rush').textContent = game.rush ? 'Regular service' : 'Rush hour · Faster lasers';
    receipt.classList.toggle('bb-filed', filed);
    receipt.showModal();
  }
  function pause() {
    if (!game || ended !== null || pauseSheet.open || receipt.open) return;
    advance();
    if (ended !== null) return;
    release();
    cancelAnimationFrame(frame);
    pauseSheet.showModal();
  }
  function resume() {
    pauseSheet.close();
    last = performance.now();
    stage.focus({ preventScroll: true });
    render();
  }
  function release() {
    directions.clear();
    pointer = target = null;
    game.penUp();
    ink.draw(null);
    for (const key of counter.querySelectorAll('.bb-held')) key.classList.remove('bb-held');
  }

  function direction() {
    let dir = 0;
    for (const held of directions.values()) dir = held;
    return dir;
  }
  function advance() {
    const now = performance.now();
    const dt = (now - last) / 1000;
    last = now;
    wall += dt;
    game.advance(dt, direction(), target);
    if (ended === null && (game.phase === 'filed' || game.phase === 'closed')) {
      ended = now;
      release();
    }
    if (pointer !== null && !game.stroke) {
      pointer = null;
      ink.lift(game.signedThisJump);
    }
  }
  function feedback() {
    for (; eventIndex < game.events.length; eventIndex++) {
      const e = game.events[eventIndex];
      audio(e.type);
      if (e.type === 'signed') {
        signatures(form, game.waivers);
        notice = { time: e.time, text: 'Waiver signed', tone: 'good' };
      } else if (e.type === 'catch') {
        notice = { time: e.time, text: '+1 stamp', tone: 'gold' };
      } else if (e.type === 'hit') {
        notice = { time: e.time, text: e.voided ? 'Stamp voided!' : 'Red tape!', tone: 'danger' };
      }
    }
    const left = Math.ceil(LIMIT - game.time);
    if (left < lastTick && left > 0 && left <= 5) audio('tick');
    lastTick = left;
  }
  function prompt() {
    if (ended !== null) return ['', ''];
    if (game.phase === 'ready') return ['Move to start', 'gold'];
    if (!game.airborne && game.beams.some(b => game.shouldJump(b, direction(), target))) {
      return ['Jump!', 'danger'];
    }
    if (game.complete) return ['Submit Form 4B!', 'good'];
    if (notice && game.time - notice.time < .75) return [notice.text, notice.tone];
    if (game.waivers.length < WAIVERS && game.stamps === STAMPS) return ['Jump & sign', 'gold'];
    return ['', ''];
  }
  function hud() {
    const ticks = Math.ceil((LIMIT - game.time) * 100);
    const value = String(ticks).padStart(4, '0');
    digits.forEach((node, i) => label(node, value[i]));
    clock.classList.toggle('bb-urgent', ticks <= 500);
    const n = game.waivers.length;
    label(stamps.querySelector('b'), game.stamps + '/' + STAMPS);
    label(waivers.querySelector('b'), n + '/' + WAIVERS);
    stamps.classList.toggle('bb-done', game.stamps === STAMPS);
    waivers.classList.toggle('bb-done', n === WAIVERS);
    const locked = !game.complete || ended !== null;
    if (submit.disabled !== locked) submit.disabled = locked;
    const signing = game.airborne && !game.signedThisJump && n < WAIVERS;
    counter.classList.toggle('bb-signing', signing);
    label(instruction, game.complete ? 'Ready to file!' : n === WAIVERS ? 'Catch the stamps' :
      signing ? 'Drag anywhere now!' : 'Jump + drag to sign');
    const [message, tone] = prompt();
    if (cue.textContent !== message) {
      cue.textContent = message;
      cue.dataset.tone = tone;
    }
    // Leave the center of the lane clear when the folder crosses the lettering.
    cue.classList.toggle('bb-clear', game.airborne && Math.abs(game.x - .5) < .29);
  }
  function render() {
    advance();
    feedback();
    hud();
    const outro = ended === null ? 0 : (last - ended) / 1000;
    if (game.phase !== 'ready' || last >= idleFrame) {
      scene.paint(game, wall, outro);
      idleFrame = last + 1000 / 24;
    }
    if (ended !== null && outro >= (reduce.matches ? .15 : .78)) {
      finish();
      return;
    }
    frame = requestAnimationFrame(render);
  }

  function canPlay() {
    return game && ended === null && !pauseSheet.open && !receipt.open;
  }
  // Resolve wall time before the input, including a submission on the last frame.
  function input(action) {
    if (!canPlay()) return;
    advance();
    if (ended === null) action();
  }
  function steer(id, direction) {
    game.start();
    directions.set(id, direction);
    target = null;
    showKeys();
  }
  function showKeys() {
    const held = [...directions.values()];
    el('left').classList.toggle('bb-held', held.includes(-1));
    el('right').classList.toggle('bb-held', held.includes(1));
  }
  function runTo(clientX) {
    game.start();
    const { margin, span } = game.layout;
    target = Math.max(0, Math.min(1, (clientX - margin) / span));
  }
  function down(e) {
    if (e.button !== 0 || !canPlay()) return;
    const key = e.target.closest('button');
    if (key === submit || key === el('pause')) return;
    e.preventDefault();
    const id = e.pointerId;
    input(() => {
      counter.setPointerCapture(id);
      if (key === el('left') || key === el('right')) {
        steer(id, key === el('left') ? -1 : 1);
      } else {
        if (key === el('jump')) game.jump();
        if (game.penDown(e.clientX, e.clientY)) {
          pointer = e;
          ink.draw(game.stroke, false);
        } else if (e.target === stage) {
          runTo(e.clientX);
        }
      }
    });
  }
  function move(e) {
    if (e.pointerId !== pointer?.pointerId) return;
    input(() => {
      game.penMove(e.clientX, e.clientY);
      ink.draw(game.stroke, game.signedThisJump);
      if (game.signedThisJump) signatures(form, game.waivers);
    });
  }
  function up(e) {
    if (directions.has(e.pointerId)) {
      input(() => directions.delete(e.pointerId));
      showKeys();
    }
    if (e.pointerId === pointer?.pointerId) {
      if (e.type === 'pointerup') {
        move(e);
        // A midair tap steers; a stroke signs without changing course.
        if (pointer?.target === stage && game.distance < 10) runTo(e.clientX);
      }
      game.penUp();
      ink.lift(game.signedThisJump);
      pointer = null;
      signatures(form, game.waivers);
    }
  }
  counter.addEventListener('pointerdown', down);
  counter.addEventListener('pointermove', move);
  counter.addEventListener('pointerup', up);
  counter.addEventListener('pointercancel', up);
  counter.addEventListener('lostpointercapture', up);
  counter.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || manual.open) return;
    const key = e.code;
    if (key === 'KeyR' && (pauseSheet.open || receipt.open)) {
      e.preventDefault();
      if (!e.repeat) reset(game.rush);
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (key === 'KeyM' && !e.repeat && !el('sound').hidden) el('sound').click();
    if (!canPlay()) return;
    if (key === 'Escape' || key === 'KeyP') {
      e.preventDefault();
      if (!e.repeat) pause();
      return;
    }
    if (!moveKeys[key] && !jumpKeys.includes(key) && key !== 'Enter' && key !== 'KeyR') return;
    if (e.target.closest('button') && (key === 'Enter' || key === 'Space')) {
      if (e.target === el('left') || e.target === el('right')) {
        e.preventDefault();
        if (!e.repeat) input(() => steer(key, e.target === el('left') ? -1 : 1));
      }
      return;
    }
    e.preventDefault();
    if (e.repeat) return;
    input(() => {
      if (moveKeys[key]) steer(key, moveKeys[key]);
      else if (jumpKeys.includes(key)) game.jump();
      else if (key === 'Enter') game.submit();
      else if (key === 'KeyR') reset(game.rush);
    });
  });
  window.addEventListener('keyup', e => {
    if (directions.has(e.code)) {
      input(() => directions.delete(e.code));
      showKeys();
    }
  });
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('resize', resize);
  el('start').onclick = () => reset(false);
  el('express').onclick = () => reset(true);
  el('pause').onclick = pause;
  el('sound').addEventListener('click', e => {
    if (e.detail && canPlay()) stage.focus({ preventScroll: true });
  });
  el('resume').onclick = resume;
  pauseSheet.addEventListener('cancel', e => { e.preventDefault(); resume(); });
  receipt.addEventListener('cancel', e => { e.preventDefault(); home(); });
  el('again').onclick = el('restart').onclick = () => reset(game.rush);
  el('rush').onclick = () => reset(!game.rush);
  for (const button of root.querySelectorAll('.bb-home')) button.onclick = home;
  el('jump').onclick = e => { if (e.detail === 0) input(() => game.jump()); };
  submit.onclick = () => input(() => game.submit());
  el('express').hidden = !bestTime(false);
  el('start').disabled = false;
}
