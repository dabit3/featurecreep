import { Crossing, tick, sounds, passes } from './crossing.js';
import { soundstage } from './sound.js';
import { bottle } from './echoes.js';
import { framing } from './landscape.js';
import { loadArt, render } from './scene.js';

const guides = [
  'Bottle the whale song.',
  'Catch both sounds. Build a slab and steps.',
  'Finish with the bell. Jump from its rings.',
  'Chain three sounds. Jump off the slide.',
  'Build high. Save the bell for last.',
];

function instructions(game) {
  if (game.phase === 'fall') return 'Back to the rim…';
  if (game.phase === 'across') return game.gotNote ? 'Across with a gold note!' : 'Made it across!';
  if (game.phase === 'won') return 'Five canyons crossed!';
  const { pass, roads, index, slots } = game;
  if (index === 0 && slots[0] === 'full') return 'Pour the whale song to make a bridge.';
  if (game.atLaunchPoint) return 'Jump now!';
  if (roads.length === pass.sources.length) {
    if (index === 3) return 'Run right. Jump at the end!';
    if (index === 2 || index === 4) {
      return roads.at(-1).kind === 'bell' ? 'Run right. Jump from the purple rings!' : 'Retry and pour the bell last.';
    }
    return game.gotNote ? 'Note collected! Run to the flag.' : 'Run right. Jump for the gold note!';
  }
  if (slots.includes('full') && pass.sources.every((_, i) => slots[i] !== 'empty')) {
    return ['', 'Try steps first to reach the note.', 'Pour the song, then the bell.',
      'Pour the slide last.', 'Steps, song, then bell.'][index];
  }
  return guides[index];
}

function input(section, actions) {
  const held = new Map();
  const button = id => section.querySelector('#bs-' + id);
  const keys = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    KeyW: 'jump', Space: 'jump', ArrowUp: 'jump' };
  const heldControls = ['left', 'right', 'jump'];
  function hold(id, action) {
    held.set(id, action);
    button(action).toggleAttribute('data-down', true);
    if (action === 'jump') actions.jump();
  }
  function release(id) {
    const action = held.get(id);
    held.delete(id);
    if (action && ![...held.values()].includes(action)) button(action).removeAttribute('data-down');
  }
  function clear() { for (const id of held.keys()) release(id); }
  for (const name of heldControls) {
    const target = button(name);
    target.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      target.setPointerCapture(event.pointerId);
      hold(event.pointerId, name);
    });
    target.addEventListener('lostpointercapture', event => release(event.pointerId));
    target.addEventListener('click', e => { if (!e.detail && name === 'jump') actions.jump(); });
  }
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const target = ['Enter', 'Space'].includes(e.code) && e.target.closest('a,button');
    const focusedControl = target && heldControls.find(name => button(name) === target);
    if (target && !focusedControl) return;
    const action = focusedControl || keys[e.code];
    if (action) e.preventDefault();
    if (e.repeat) return;
    if (/^(Digit|Numpad)[1-3]$/.test(e.code)) actions.use(Number(e.code.at(-1)) - 1);
    else if (e.code === 'KeyM') actions.volume();
    else if (e.code === 'KeyR') actions.retry();
    else if (e.code === 'Escape') actions.help();
    else if (actions.intro()) {
      if (e.code === 'Enter' || e.code === 'Space') actions.use(0);
    } else if (action) {
      if (!focusedControl) button('world').focus({ preventScroll: true });
      hold(e.code, action);
    }
  });
  window.addEventListener('keyup', e => release(e.code));
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  section.addEventListener('contextmenu', e => { if (e.target.closest('button')) e.preventDefault(); });
  section.addEventListener('click', e => {
    if (e.detail && e.target.closest('button')) e.target.closest('button').blur();
  });
  return {
    clear,
    axis() {
      let axis = 0;
      for (const name of held.values()) {
        if (name === 'left') axis = -1;
        if (name === 'right') axis = 1;
      }
      return axis;
    },
  };
}

function saveResult(game) {
  const key = 'bottled-' + (game.encore ? 'encore' : 'crossing');
  try {
    const best = JSON.parse(localStorage.getItem(key));
    if (best && (best.notes > game.notes || (best.notes === game.notes && best.time <= game.elapsed))) {
      return 'Best: ' + best.notes + ' notes in ' + best.time.toFixed(1) + 's';
    }
    localStorage.setItem(key, JSON.stringify({ notes: game.notes, time: game.elapsed }));
    return 'New personal best!';
  } catch {
    return 'You brought the canyon to life.';
  }
}

export async function mountBottled(section) {
  const find = id => section.querySelector('#bs-' + id);
  const c = find('world').getContext('2d', { alpha: false });
  const art = await loadArt();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const book = find('book');
  const finish = find('finish');
  const start = find('start');
  const volume = find('volume');
  let game = new Crossing(event);
  let frame, context, audio;
  let silent = false;
  let pixelBudget = 3200000;
  let frameCount = 0;
  let frameSeconds = 0;
  let time = 0;
  let tip = '';
  let until = 0;
  const pulses = [];
  const rack = [];
  const sources = [];
  const fx = { pulses, bursts: [], camera: 0, reduced: false };

  function listen() {
    if (silent) return;
    try {
      if (!context) {
        context = new AudioContext();
        audio = soundstage(context);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch { /* Visual feedback still works without audio. */ }
  }

  function layout() {
    const w = section.clientWidth;
    const h = section.clientHeight;
    if (!w || !h) return;
    frameCount = frameSeconds = 0;
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(pixelBudget / (w * h)));
    c.canvas.width = Math.round(w * scale);
    c.canvas.height = Math.round(h * scale);
    c.setTransform(c.canvas.width / w, 0, 0, c.canvas.height / h, 0, 0);
    c.imageSmoothingQuality = 'medium';
    frame = framing(w, h, game);
    find('sources').classList.toggle('bs-crowded', frame.tight || (!frame.tall && frame.sources.length === 3));
    for (const [i, el] of sources.entries()) {
      const point = frame.sources[i];
      el.hidden = !point;
      if (!point) continue;
      const { kind, x, y, height } = point;
      const title = el.querySelector('span');
      title.lastChild.textContent = sounds[kind].name;
      el.style.setProperty('--tone', sounds[kind].color);
      el.style.left = x + 'px';
      el.style.top = y - height * .58 + 'px';
      el.style.width = Math.max(86, height * (kind === 'whale' ? 2 : 1.4)) + 'px';
      el.style.height = height * 1.21 + title.offsetHeight + 'px';
    }
    for (const item of rack) {
      const { left, top, width, height } = item.c.canvas.getBoundingClientRect();
      item.center = { x: left + width / 2, y: top + height * .63 };
    }
  }

  function refresh() {
    section.dataset.state = game.intro ? 'intro' : 'playing';
    find('pass').textContent = (game.encore ? 'Encore ' : '') + (game.index + 1) + ' / ' + passes.length;
    find('name').textContent = game.pass.name;
    find('score').textContent = game.notes + Number(game.gotNote && game.playing) + ' / ' + passes.length;
    for (const [i, { button, label }] of rack.entries()) {
      const state = game.slots[i];
      const kind = game.pass.sources[i];
      const verb = state === 'empty' ? 'Bottle' : 'Pour';
      const action = kind ? (state === 'spent' ? sounds[kind].shape : verb + ' ' + sounds[kind].name)
        : 'Empty bottle';
      sources[i].disabled = button.disabled = !kind || !game.playing || state === 'spent';
      button.setAttribute('aria-label', action + ' · ' + (i + 1));
      sources[i].setAttribute('aria-label', action);
      const color = kind ? sounds[kind].color : '#ffedce';
      button.style.setProperty('--tone', color);
      button.style.setProperty('--light', color + '90');
      label.textContent = kind ? (i + 1) + ' · ' + verb : 'Empty';
    }
  }

  function event(name, payload) {
    if (!silent) audio?.play(name, payload?.kind ?? payload);
    if (name === 'step' || name === 'land' || name === 'jump' || name === 'spring' || name === 'note') {
      fx.bursts.push({ name, x: game.player.x, y: game.player.y, at: time, kind: payload });
    }
    if (name === 'catch' || name === 'pour') {
      until = 0;
      const { i, kind } = payload;
      const from = name === 'catch' ? frame.sources[i] : rack[i].center;
      pulses.push({ i, kind, name, from, at: time, road: name === 'pour' ? payload : null });
    }
    if (['faded', 'retry', 'returned', 'checkpoint'].includes(name)) {
      pulses.length = fx.bursts.length = 0;
      fx.camera = 0;
      tip = { faded: 'The road faded. Pour again!', retry: 'Back at the rim. Bottles refilled.',
        returned: 'Try again. Your sounds are safe.', checkpoint: '' }[name];
      until = tip ? time + 1.25 : 0;
    }
    if (['catch', 'pour', 'spring', 'won', 'across'].includes(name) && !reduced.matches) {
      navigator.vibrate?.(name === 'catch' ? 10 : 23);
    }
    if (name === 'won') {
      find('end-title').textContent = game.notes === passes.length ? 'Perfect harmony' : 'The last echo';
      find('result').textContent = game.notes + '/5 notes · ' + game.elapsed.toFixed(1) + 's · ' +
        game.falls + (game.falls === 1 ? ' fall' : ' falls');
      find('record').textContent = saveResult(game);
    }
    if (['step', 'land', 'jump', 'spring', 'fade'].includes(name)) return;
    const wasIntro = section.dataset.state === 'intro';
    refresh();
    if (wasIntro !== game.intro || name === 'checkpoint') layout();
  }

  function use(i) {
    listen();
    if (game.use(i)) find('world').focus({ preventScroll: true });
  }
  function mute() {
    silent = !silent;
    volume.setAttribute('aria-pressed', silent);
    volume.setAttribute('aria-label', silent ? 'Enable sound' : 'Mute sound');
    volume.title = volume.getAttribute('aria-label') + ' (M)';
    listen();
    audio?.mute(silent);
    if (!silent) audio?.play('listen', game.pass.sources[0]);
  }
  function help() {
    const notes = find('fieldnotes');
    notes.replaceChildren();
    for (const sound of Object.values(sounds)) {
      const term = document.createElement('dt');
      term.textContent = sound.name;
      term.style.color = sound.color;
      const shape = document.createElement('dd');
      shape.textContent = sound.shape + ' · ' + Math.round(game.lifetime(sound) * 10) / 10 + 's';
      notes.append(term, shape);
    }
    book.showModal();
  }
  function retry() { if (!game.intro) game.retry(); }
  function again(encore) {
    finish.close();
    game = new Crossing(event, encore);
    event('checkpoint');
  }
  const controls = input(section, { intro: () => game.intro, use, retry, help, volume: mute, jump: () => game.jump() });
  volume.onclick = mute;
  find('guide').onclick = help;
  find('retry').onclick = retry;
  find('close').onclick = find('resume').onclick = () => book.close();
  find('again').onclick = () => again(false);
  find('encore').onclick = () => again(true);
  finish.addEventListener('cancel', e => { e.preventDefault(); again(false); });
  for (let i = 0; i < 3; i++) {
    const source = document.createElement('button');
    source.className = 'bs-source';
    const key = document.createElement('b');
    key.textContent = i + 1;
    const caption = document.createElement('span');
    caption.append(key, document.createTextNode(''));
    source.append(caption);
    sources.push(source);
    find('sources').append(source);
    const button = document.createElement('button');
    button.className = 'bs-bottle';
    const flask = document.createElement('canvas');
    flask.width = 174;
    flask.height = 246;
    const label = document.createElement('span');
    button.append(flask, label);
    button.onclick = source.onclick = () => use(i);
    find('rack').append(button);
    rack.push({ button, label, c: flask.getContext('2d') });
  }
  start.disabled = false;
  start.querySelector('span').textContent = 'Bottle the whale song';
  start.onclick = () => use(0);
  refresh();
  layout();
  new ResizeObserver(() => {
    if (frame?.w !== section.clientWidth || frame?.h !== section.clientHeight) layout();
  }).observe(section);
  let last = performance.now();
  let budget = 0;
  let lastPaint = -1;
  const cue = find('cue');
  function draw(now) {
    const delta = Math.min(.1, (now - last) / 1000);
    last = now;
    if (!frame || document.hidden || document.querySelector('dialog[open]')) {
      controls.clear();
      requestAnimationFrame(draw);
      return;
    }
    time += delta;
    // Only lower world resolution after sustained missed frames on a dense display.
    // Labels, controls and the independent bottle canvases stay sharp.
    if (c.canvas.width * c.canvas.height > 1600000) {
      frameSeconds += delta;
      if (++frameCount === 32) {
        if (frameSeconds > .72) {
          pixelBudget = 1250000;
          layout();
        }
        frameCount = frameSeconds = 0;
      }
    }
    budget += delta;
    const axis = controls.axis();
    while (budget >= tick) {
      game.step(axis);
      budget -= tick;
    }
    fx.reduced = reduced.matches;
    const prompt = time < until ? tip : instructions(game);
    if (cue.textContent !== prompt) cue.textContent = prompt;
    const ambient = fx.reduced ? 0 : time;
    for (const [i, item] of rack.entries()) {
      const state = game.slots[i];
      const pulse = pulses.findLast(p => p.i === i);
      const age = pulse ? time - pulse.at : 1;
      if (item.state !== state || item.pulse !== pulse ||
          (state === 'full' && time - lastPaint > 1 / 30) || age < .48) {
        bottle(item.c, art, state, game.pass.sources[i], ambient, pulse?.name, fx.reduced ? 1 : age);
        item.state = state;
        item.pulse = pulse;
      }
      if (state === 'spent') {
        const road = game.roads.find(r => r.i === i);
        const remaining = Math.ceil(road.life - Math.max(0, road.age));
        const value = remaining > 0 ? remaining + 's' : 'Faded';
        if (value !== item.label.textContent) item.label.textContent = value;
      }
    }
    if (time - lastPaint > 1 / 30) lastPaint = time;
    render(c, art, frame, game, time, delta, fx, rack);
    if (game.phase === 'won') finish.showModal();
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
