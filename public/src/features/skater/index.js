import { Pressing, records, inspectCut, bypassed } from './pressing.js';
import { loadArt } from './turntable.js';
import { performanceView } from './performance.js';
import { scoreStrip } from './grooves.js';
import { concert } from './concert.js';

const titles = ['I', 'II', 'III', 'IV'];
const noises = { cough: 'Cough', throat: 'Throat clear', chair: 'Chair creak', sneeze: 'Sneeze' };
const bestKey = record => 'record-skater:' + record.label;

function best(record) {
  try { return Number(localStorage.getItem(bestKey(record))) || 0; }
  catch { return 0; }
}

function save(record, score) {
  if (best(record) < score) {
    try { localStorage.setItem(bestKey(record), String(score)); }
    catch { /* A private concert can still be played without storage. */ }
  }
}

function write(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function feedback(take) {
  const { record, phase, time, cuts } = take;
  if (phase === 'cue') return ['Needle down', ''];
  const play = phase === 'listen';
  const last = cuts.findLast(c => c.start <= time);
  const blemish = record.noises.findLast(m => m.time <= time);
  const covered = blemish && cuts.some(c => bypassed(c, blemish.time));
  if (blemish && !covered && time - blemish.time < .72 && (!last || last.start < blemish.time)) {
    return [noises[blemish.kind] + (play ? ' remains' : ' missed'), 'bad'];
  }
  if (last && time - last.end < .7) {
    const { caught, clipped } = inspectCut(record, last);
    if (!play && time < last.end) return ['', ''];
    if (clipped) return ['Note cut', 'bad'];
    if (caught) return [play ? (caught > 1 ? 'Double skip' : 'Skipped!') :
      (caught > 1 ? 'Double cut!' : 'Clean cut'), 'good'];
    return ['Empty cut', ''];
  }
  return ['', ''];
}

export async function mountSkater(root) {
  const get = id => root.querySelector('#rs-' + id);
  const stage = get('stage'), sheet = get('sheet'), jump = get('jump');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const sound = concert();
  const art = await loadArt();
  const draw = performanceView(stage, art);
  let index = 0, take = new Pressing(records[0]), home = true, previous = [];
  let clock = 0, last = performance.now(), frame, panel, muted = false;

  function paint() {
    const { record, cuts, time, phase } = take;
    const state = home ? 'home' : phase;
    if (root.dataset.phase !== state) root.dataset.phase = state;
    draw(take, home, clock, motion.matches);
    if (home) return;
    const skate = phase === 'skate';
    const marking = skate || phase === 'cue';
    const passed = m => cuts.some(c => bypassed(c, m.time) &&
      (phase === 'cue' || time >= (skate ? c.end : c.start)));
    const count = record.noises.filter(passed).length;
    const kept = record.notes.length - (take.result?.lost ?? record.notes.filter(passed).length);
    write(get('action'), skate ? 'Spin I · Skate' : 'Spin II · Listen');
    write(get('cut'), count + '/' + record.noises.length);
    write(get('count-label'), marking ? 'marked' : 'skipped');
    write(get('kept'), kept + '/' + record.notes.length);
    const onBeat = take.onBeat;
    if (root.dataset.onbeat !== String(onBeat)) root.dataset.onbeat = onBeat;
    jump.disabled = !skate;
    const [message, kind] = feedback(take);
    const hint = coarse.matches ? 'Tap' : 'Click or press Space';
    const firstJump = cuts.length === 1 && time < cuts[0].end + .5;
    const instruction = firstJump ? 'Your cuts play on the next spin' : hint + ' when red crosses the diamond';
    write(get('tip'), skate ? instruction : 'Listen for the skips  ·  ' + Math.round(100 * time / record.duration) + '%');
    write(get('feedback'), onBeat ? 'Jump!' : message);
    const ink = onBeat ? '' : kind;
    if (get('feedback').dataset.kind !== ink) get('feedback').dataset.kind = ink;
    scoreStrip(get('strip'), take, motion.matches ? 0 : clock, previous);
  }

  function freeze() {
    cancelAnimationFrame(frame);
    sound.hush();
  }

  function advance() {
    const now = performance.now();
    const dt = (now - last) / 1000;
    last = now;
    clock += dt;
    if (!home) {
      take.advance(dt);
      if (!muted && take.phase !== 'result') sound.update(take);
    }
  }

  function tick() {
    advance();
    paint();
    if (!home && take.phase === 'result') results();
    else if (!home || !motion.matches) frame = requestAnimationFrame(tick);
  }

  function close() {
    panel = null;
    sheet.close();
  }

  function resume() {
    close();
    cancelAnimationFrame(frame);
    if (!home && !muted) sound.unlock();
    last = performance.now();
    if (!home) jump.focus({ preventScroll: true });
    tick();
  }

  function layout() {
    const record = records[index];
    get('sleeve').hidden = get('brand').hidden = get('help').hidden =
      root.querySelector('.games-button').hidden = !home;
    get('hud').hidden = get('playing').hidden = get('rewind').hidden = get('pause').hidden = home;
    get('shelf').querySelector('img').src = get('playing').querySelector('img').src = art[record.label].src;
    write(get('choice'), record.name);
    write(get('track'), record.name);
  }

  function choose(i) {
    freeze();
    home = true;
    if (index !== i) previous = [];
    index = i;
    take = new Pressing(records[index]);
    layout();
    resume();
  }

  function start(i = index) {
    freeze();
    previous = !home && index === i ? take.cuts : [];
    home = false;
    index = i;
    take = new Pressing(records[index]);
    clock = 0;
    layout();
    resume();
  }

  function details(id, kicker, title, copy, buttons) {
    freeze();
    panel = id;
    write(get('kicker'), kicker);
    write(get('heading'), title);
    write(get('copy'), copy);
    get('medal').hidden = id !== 'tally' || !take.result.clean;
    if (!get('medal').hidden) get('medal').src = art[take.record.label].src;
    for (const name of ['catalog', 'guide', 'tally']) get(name).hidden = id !== name;
    get('options').replaceChildren(...buttons.map(([text, action], i) => {
      const b = document.createElement('button');
      b.textContent = text;
      if (!i) b.className = 'rs-gold';
      b.onclick = action;
      return b;
    }));
    if (!sheet.open) sheet.showModal();
    const focus = id === 'catalog' ? get('catalog').children[index] : get('options').firstElementChild;
    focus.focus({ preventScroll: true });
    sheet.scrollTop = 0;
  }

  function catalog() {
    const buttons = records.map((record, i) => {
      const b = document.createElement('button');
      const cover = new Image();
      cover.src = art[record.label].src;
      cover.alt = '';
      const title = document.createElement('b');
      title.textContent = titles[i] + ' · ' + record.name;
      const text = document.createElement('span');
      const description = document.createElement('small');
      description.textContent = record.description;
      text.append(title, description);
      const score = best(record);
      if (score) {
        const badge = document.createElement('em');
        badge.textContent = score === 100 ? 'Spotless Pressing' : 'Best: ' + score + '%';
        text.append(badge);
      }
      b.append(cover, text);
      b.onclick = () => choose(i);
      return b;
    });
    get('catalog').replaceChildren(...buttons);
    details('catalog', 'Four recordings', 'Choose a record', '', []);
  }

  function help() {
    details('guide', 'Playing notes', 'How to play',
      coarse.matches ? '' : 'R rewinds  ·  Esc pauses  ·  M toggles sound',
      [[home ? 'Play record' : 'Resume', home ? () => start() : resume]]);
  }

  function pause() {
    if (home || panel) return;
    details('pause', take.record.name, 'Paused', '', [
      ['Resume', resume], ['Rewind', () => start()], ['How to play', help], ['Records', catalog],
      ['Title screen', () => choose(index)],
    ]);
  }

  function results() {
    const { clean, remaining, lost, quality, advice } = take.result;
    save(take.record, quality);
    const title = clean ? 'Spotless Pressing' : lost ? 'Broken melody' :
      (remaining === 1 ? 'One noise remains' : remaining + ' noises remain');
    const count = take.record.noises.length;
    const notes = take.record.notes.length;
    write(get('tally'), (count - remaining) + '/' + count + ' skipped  ·  ' +
      (notes - lost) + '/' + notes + ' notes kept');
    details('tally', take.record.name + ' · ' + quality + '%', title, advice, [
      clean ? ['Next record', () => start((index + 1) % records.length)] : ['Rewind', () => start()],
      ['Hear edit', () => { take.replay(); resume(); }],
      ...(clean ? [['Rewind', () => start()]] : []),
      ['Records', catalog],
    ]);
  }

  function dismiss() {
    if (panel === 'tally') return choose(index);
    if (panel === 'catalog' && !home) {
      if (take.phase === 'result') return results();
      close();
      return pause();
    }
    resume();
  }

  function toggle() {
    muted = !muted;
    get('volume').setAttribute('aria-pressed', String(!muted));
    if (muted) sound.hush();
    else sound.unlock();
    if (!home && !panel) jump.focus({ preventScroll: true });
  }

  function carve() {
    if (home || panel || take.phase !== 'skate') return;
    advance();
    if (take.jump()) {
      if (!muted) sound.jump(take.record.leap);
      paint();
    }
  }

  get('start').disabled = false;
  write(get('start').querySelector('span'), 'Play record');
  get('start').onclick = () => start();
  get('shelf').onclick = catalog;
  get('help').onclick = help;
  get('volume').onclick = toggle;
  get('pause').onclick = pause;
  get('rewind').onclick = () => start();
  get('dismiss').onclick = dismiss;
  sheet.addEventListener('cancel', e => { e.preventDefault(); dismiss(); });
  root.addEventListener('pointerdown', e => {
    if (home || panel || e.button !== 0 || !e.isPrimary || e.target.closest('button:not(#rs-jump), a, dialog')) return;
    e.preventDefault();
    carve();
  });
  jump.onclick = e => { if (e.detail === 0) carve(); };
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || document.querySelector('dialog[open]:not(#rs-sheet)')) return;
    if (e.code === 'KeyR' && !home) start();
    else if (e.code === 'KeyM') toggle();
    else if (panel) return;
    else if (e.key === '?') help();
    else if (e.code === 'Escape' && !home) pause();
    else if (home && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
      choose((index + records.length + (e.code === 'ArrowRight' ? 1 : -1)) % records.length);
    } else if (e.code === 'Space' || e.code === 'Enter') {
      if (e.target.closest?.('button:not(#rs-jump, #rs-start), a')) return;
      if (home) start();
      else carve();
    } else return;
    e.preventDefault();
  });
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pause();
      freeze();
    } else if (!panel) resume();
  });
  window.addEventListener('resize', paint);
  motion.addEventListener('change', () => { if (!panel) resume(); });
  choose(0);
}
