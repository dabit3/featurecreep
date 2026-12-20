import { Run, floors, gap } from './run.js';
import { Atrium, artwork } from './scene.js';
import { Counter } from './sound.js';

const keys = {
  ArrowLeft: 'left', ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down',
  KeyA: 'left', KeyW: 'up', KeyD: 'right', KeyS: 'down',
};
const format = seconds => seconds.toFixed(2) + 's';
const recordKey = index => 'featurecreep:returns:best:' + index;
const roomUrl = floor => new URL('./art/' + floor.room + '.webp', import.meta.url).href;

function record(index) {
  try {
    const seconds = Number(localStorage.getItem(recordKey(index)));
    if (Number.isFinite(seconds) && seconds > 0) return seconds;
  } catch { /* Allow play without persistent storage. */ }
  return null;
}

export async function mountReturns(root) {
  const get = id => root.querySelector('#rt-' + id);
  const desk = get('desk');
  const video = desk.querySelector('video');
  const canvas = get('stage');
  const paper = get('paper');
  const pocket = get('pocket');
  const hint = get('hint');
  const timer = get('time');
  const audio = new Counter();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const records = floors.map((_, i) => record(i));
  const blocked = () => document.hidden || document.querySelector('dialog[open]');
  let level = 0;
  let run = null;
  let previous = 0;
  let frame = 0;
  let warning = '';
  let expires = 0;
  let sheet = null;
  let returnSheet = null;
  let swipe = null;
  let heldButton = null;

  function animateDesk() {
    if (motion.matches || desk.hidden || blocked()) {
      video.pause();
      return;
    }
    if (!video.src) video.src = new URL('./art/desk.mp4', import.meta.url).href;
    video.play().catch(() => {});
  }
  motion.addEventListener('change', animateDesk);
  animateDesk();
  const scene = new Atrium(canvas, await artwork());
  const resize = new ResizeObserver(() => { if (run) scene.resize(); });
  resize.observe(canvas);
  root.querySelector('[data-action=start]').disabled = false;

  function start(index) {
    closePaper();
    level = index;
    run = new Run(floors[level]);
    root.dataset.view = 'play';
    desk.hidden = true;
    video.pause();
    get('store').style.setProperty('--room', 'url("' + roomUrl(run.floor) + '")');
    get('store').hidden = false;
    get('number').textContent = 'Floor ' + (level + 1) + ' / ' + floors.length;
    get('name').textContent = run.floor.name;
    get('goal').textContent = 'Express ' + format(run.floor.express);
    warning = '';
    scene.reset(run);
    canvas.focus({ preventScroll: true });
    updateHud();
    audio.play('ring');
    schedule();
  }

  function explain(message) {
    warning = message;
    expires = scene.clock + 1.45;
  }

  function guidance() {
    if (run.status === 'won') return 'Going up!';
    if (run.status === 'fell') return 'The clerk got there first.';
    if (run.status === 'stranded') return 'No way out!';
    if (run.deadline !== null) return run.landingZones.length
      ? 'Move! Step on a gold + to lay your tile.' : 'Move! Get off the red tile before it drops.';
    if (warning && scene.clock < expires) return warning;
    if (run.carrying) return 'One tile in hand. Step into a gap to lay it.';
    if (run.status === 'ready') return level === 0
      ? 'Reach the lift. Step twice on a tile to steal it.'
      : 'Clock starts on your first step. Beat the express time.';
    if (run.shortcuts) return 'Shortcut built. Make for the lift!';
    if (level === 0 && run.cells[run.neighbor(run.position, 'up')] === gap && !run.returns) {
      return 'Try one step sideways, then come back.';
    }
    return 'Fresh marble is safe. Step on teal to take a tile.';
  }

  function updateHud() {
    const text = guidance();
    if (hint.textContent !== text) hint.textContent = text;
    hint.classList.toggle('rt-alert', run.deadline !== null || run.carrying);
    if (pocket.classList.contains('rt-full') !== run.carrying) {
      pocket.classList.toggle('rt-full', run.carrying);
      pocket.querySelector('span').textContent = run.carrying ? '1 tile' : 'No tile';
    }
    const time = run.time.toFixed(2);
    if (timer.textContent !== time) timer.textContent = time;
  }

  function tick(now) {
    frame = 0;
    if (!run || blocked()) return;
    const dt = Math.max(0, now - previous) / 1000;
    previous = now;
    run.advance(dt);
    for (const event of run.events.splice(0)) {
      scene.react(event);
      if (scene.finish) writeReceipt();
      audio.play(event.kind);
      if (event.kind === 'missing') explain('No tile! Double back on teal to get one.');
      if (event.kind === 'edge') explain('That’s the edge of the floor.');
      if (event.kind === 'land' || event.kind === 'slap') warning = '';
    }
    scene.draw(dt);
    updateHud();
    if (scene.finish && scene.clock - scene.finish.at > .9) return showReceipt();
    frame = requestAnimationFrame(tick);
  }

  function schedule() {
    cancelAnimationFrame(frame);
    previous = performance.now();
    if (run && !blocked()) frame = requestAnimationFrame(tick);
  }

  function clearInput() {
    swipe = null;
    heldButton?.classList.remove('rt-pressed');
    heldButton = null;
    run?.stop();
  }

  function showPaper(kind, dept, title, primary, links = []) {
    clearInput();
    returnSheet = sheet;
    sheet = kind;
    get('department').textContent = dept;
    get('heading').textContent = title;
    get('manual').hidden = kind !== 'manual';
    get('directory').hidden = kind !== 'directory';
    get('outcome').hidden = kind !== 'outcome';
    const button = get('primary');
    button.textContent = primary[0];
    button.dataset.action = primary[1];
    paper.querySelector('.rt-close').hidden = kind === 'outcome';
    get('secondary').replaceChildren(...links.map(([label, action]) => {
      const option = document.createElement('button');
      option.textContent = label;
      option.dataset.action = action;
      return option;
    }));
    if (!paper.open) paper.showModal();
    button.focus({ preventScroll: true });
    paper.scrollTop = 0;
  }

  function closePaper() {
    sheet = null;
    paper.close();
    if (run) canvas.focus({ preventScroll: true });
  }

  function pause() {
    showPaper('pause', run.floor.name, 'On a break', ['Resume', 'back'],
      [['How to play', 'help'], ['Floors', 'directory'], ['Title', 'desk']]);
  }

  function directory() {
    get('directory').replaceChildren(...floors.map((floor, index) => {
      const option = document.createElement('button');
      const best = records[index];
      option.textContent = (index + 1) + '. ' + floor.name;
      const tag = document.createElement('span');
      tag.textContent = best ? (best <= floor.express ? '★ ' : '') + format(best) : '—';
      option.append(tag);
      option.dataset.floor = index;
      return option;
    }));
    showPaper('directory', 'Personal bests', 'Floor directory', ['Back', 'back']);
  }

  function writeReceipt() {
    const won = run.status === 'won';
    const last = level === floors.length - 1;
    if (won && !last) new Image().src = roomUrl(floors[level + 1]);
    const best = records[level];
    const time = Number(run.time.toFixed(2));
    const improved = won && (!best || time < best);
    if (improved) {
      records[level] = time;
      try { localStorage.setItem(recordKey(level), String(time)); } catch { /* Session best only. */ }
    }
    get('total').textContent = format(run.time);
    get('best').textContent = records[level] ? format(records[level]) : '—';
    get('tally').textContent = run.returns + ' / ' + run.shortcuts;
    let verdict, note;
    if (won) {
      const express = time <= run.floor.express;
      verdict = express ? 'Express' : 'Approved';
      note = improved && best ? 'New best! ' : '';
      if (last) {
        const count = records.filter(Boolean).length;
        note += count === floors.length ? 'All six floors cleared!' : count + ' of ' + floors.length + ' floors cleared.';
      } else if (express) note += 'A shortcut worthy of the staff entrance.';
      else note += 'Beat ' + format(run.floor.express) + ' for an express stamp.';
    } else {
      verdict = 'Returned';
      note = run.status === 'fell' ? 'Step off the red tile before the clerk pulls it away.'
        : 'That tile left you stranded. Lay it next to fresh marble.';
    }
    get('verdict').textContent = verdict;
    get('note').textContent = note;
  }

  function showReceipt() {
    const won = run.status === 'won';
    const last = level === floors.length - 1;
    const primary = !won ? ['Try again', 'retry'] : last ? ['Floor directory', 'directory'] : ['Next floor', 'next'];
    const options = won ? [['Retry', 'retry']] : [['How to play', 'help']];
    if (!last || !won) options.push(['Floors', 'directory']);
    options.push(['Title', 'desk']);
    showPaper('outcome', 'Floor ' + (level + 1) + ' • Receipt', run.floor.name, primary, options);
  }

  function back() {
    if (sheet === 'outcome') return start(level);
    if (sheet === 'manual' || sheet === 'directory') {
      if (returnSheet === 'outcome') return showReceipt();
      if (returnSheet === 'pause') return pause();
    }
    closePaper();
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { action, floor, dir } = button.dataset;
    if (floor !== undefined) return start(Number(floor));
    if (dir && !event.detail && run && !blocked()) run.press(dir);
    switch (action) {
      case 'start': start(0); break;
      case 'retry': start(level); break;
      case 'next': start(level + 1); break;
      case 'pause': if (!scene.finish) pause(); break;
      case 'directory': if (!run || !scene.finish || sheet) directory(); break;
      case 'audio': button.setAttribute('aria-pressed', String(audio.toggle())); break;
      case 'help':
        get('move').textContent = matchMedia('(pointer: coarse)').matches
          ? 'Use the arrows, swipe, or tap a tile in a straight line.'
          : 'Move with WASD or arrows, or click a tile in a straight line.';
        showPaper('manual', 'Returns department', 'How to play', run ? ['Back', 'back'] : ['Play', 'start']);
        break;
      case 'back': back(); break;
      case 'desk':
        closePaper();
        run = null;
        root.dataset.view = 'desk';
        get('store').hidden = true;
        desk.hidden = false;
        animateDesk();
        desk.querySelector('button').focus({ preventScroll: true });
        break;
    }
  });
  paper.addEventListener('cancel', event => { event.preventDefault(); back(); });
  const dialogs = new MutationObserver(() => {
    if (blocked()) clearInput();
    animateDesk();
    schedule();
  });
  document.querySelectorAll('dialog').forEach(el => dialogs.observe(el, { attributeFilter: ['open'] }));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && run && !scene.finish && !document.querySelector('dialog[open]')) pause();
    animateDesk();
    schedule();
  });
  window.addEventListener('blur', clearInput);
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    const code = event.code;
    const retryReceipt = code === 'KeyR' && sheet === 'outcome' && paper.contains(event.target);
    if (blocked() && !retryReceipt) return;
    if (!run) {
      if (['Enter', 'Space'].includes(code) && !event.target.closest('button,a')) {
        event.preventDefault();
        start(0);
      }
      return;
    }
    if (code === 'KeyR') return start(level);
    if (scene.finish) return;
    if (code === 'Escape' || code === 'KeyP') {
      event.preventDefault();
      pause();
    } else if (keys[code]) {
      event.preventDefault();
      run.press(keys[code], true);
    }
  });
  window.addEventListener('keyup', event => {
    if (run && run.held === keys[event.code]) run.held = null;
  });
  get('pad').querySelectorAll('button').forEach(button => {
    button.addEventListener('pointerdown', event => {
      if (blocked() || event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      heldButton?.classList.remove('rt-pressed');
      heldButton = button;
      button.classList.add('rt-pressed');
      run.press(button.dataset.dir, true);
    });
    button.addEventListener('lostpointercapture', () => {
      if (button === heldButton) {
        heldButton = null;
        button.classList.remove('rt-pressed');
        if (run?.held === button.dataset.dir) run.held = null;
      }
    });
  });
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    swipe = event;
  });
  canvas.addEventListener('pointerup', event => {
    if (swipe?.pointerId !== event.pointerId || blocked()) return;
    const dx = event.clientX - swipe.clientX;
    const dy = event.clientY - swipe.clientY;
    swipe = null;
    if (Math.hypot(dx, dy) > 21) {
      run.press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      return;
    }
    const cell = scene.pick(event);
    if (cell === -1 || cell === run.target) return;
    if (!run.aim(cell)) explain('Pick a tile straight across or straight ahead.');
    else if (run.cells[cell] === gap && !run.carrying) explain('Double back on teal first. You need a tile.');
    else run.walkTo(cell);
  });
  canvas.addEventListener('pointercancel', () => { swipe = null; });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    scene.hover = scene.pick(event);
    canvas.style.cursor = scene.hover >= 0 && run.aim(scene.hover) ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => { scene.hover = -1; });
}
