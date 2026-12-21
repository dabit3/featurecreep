import { bounds, Concert, dailyExhibit, exhibits, marker, patrons } from './concert.js';
import { stage, loadArt } from './stage.js';
import { orchestra } from './sound.js';
import { giftShop } from './postcard.js';

export async function mountSwap(root) {
  const el = name => root.querySelector('#lss-' + name);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const sound = orchestra();
  const art = await loadArt();
  const scene = stage(el('stage'), art);
  const shop = giftShop(root, scene, art.bird);
  const action = el('action');
  const whisper = el('whisper');
  const program = el('program');
  const timing = el('timing');
  const track = el('track');
  const verdict = el('verdict');
  const medals = new Set();
  const catalogue = () => [...exhibits, dailyExhibit()];
  let index = 0;
  let run = new Concert();
  let previous = performance.now();
  let clock = 0;
  let lastDraw = -Infinity;
  let quietTimer;
  let keyboardControl;

  const inConcert = () => run.phase === 'playing' || run.phase === 'swap';
  const paused = () => document.hidden || !!document.querySelector('dialog[open]');

  function quiet() {
    clearTimeout(quietTimer);
    whisper.hidden = true;
    for (const seat of seats) seat.setAttribute('aria-pressed', 'false');
  }

  function listen(i) {
    if (inConcert() || run.paused) return;
    const patron = patrons[i];
    const seat = seats[i];
    const active = seat.getAttribute('aria-pressed') === 'true';
    quiet();
    sound.unlock();
    if (active) return sound.stop();
    seat.setAttribute('aria-pressed', 'true');
    const rect = seat.getBoundingClientRect();
    whisper.style.setProperty('--seat', rect.left + rect.width / 2 + 'px');
    whisper.querySelector('strong').textContent = patron.name;
    whisper.querySelector('span').textContent = '“' + patron.line + '”';
    whisper.hidden = false;
    sound.whisper(patron);
    quietTimer = setTimeout(quiet, 6400);
  }

  const seats = patrons.map((p, i) => {
    const button = document.createElement('button');
    button.setAttribute('aria-label', 'Seat ' + (i + 1) + ': ' + p.name);
    button.setAttribute('aria-pressed', 'false');
    button.title = 'Listen to ' + p.name + ' (' + (i + 1) + ')';
    const face = new Image();
    face.src = new URL('./art/' + p.seat + '.webp', import.meta.url);
    face.alt = '';
    const number = document.createElement('span');
    number.textContent = i + 1;
    const cheer = document.createElement('b');
    cheer.textContent = p.shout;
    button.append(face, number, cheer);
    button.onclick = () => listen(i);
    el('stalls').append(button);
    return button;
  });

  function showResult() {
    const { act, exhibit } = run;
    if (act.won) medals.add(exhibit.date || exhibit.name);
    const printed = !act.won && shop.capture(run);
    verdict.querySelector('h2').textContent = act.title;
    el('breakdown').textContent = [
      act.saved ? 'Milk saved' : 'Milk spilled',
      act.finished ? 'Concert finished' : 'Concert ruined',
      act.cheers.length === 1 ? '1 cheer' : act.cheers.length + ' cheers',
    ].join('  ·  ');
    verdict.querySelector('p').textContent = act.caption;
    el('souvenir').textContent = printed ? 'View new postcard' : 'View worst postcard';
    el('souvenir').hidden = act.won;
    el('forward').hidden = !act.won;
    root.dataset.won = act.won;
    verdict.hidden = false;
  }

  function sync() {
    const { phase, exhibit, act } = run;
    root.dataset.phase = phase;
    const result = phase === 'result';
    const playing = phase === 'playing';
    action.disabled = phase === 'swap';
    action.querySelector('span').textContent = {
      ready: 'Start concert', playing: 'Swap', swap: act?.missed ? 'Missed!' : 'Swapped!',
      result: act?.won ? 'Play again' : 'Retry',
    }[phase];
    action.querySelector('kbd').hidden = action.disabled;
    program.querySelector('span').textContent = exhibit.label;
    program.querySelector('b').textContent = exhibit.name;
    el('prev').disabled = el('next').disabled = inConcert();
    seats.forEach((seat, i) => {
      seat.disabled = inConcert();
      seat.classList.toggle('lss-cheer', result && act.cheers.includes(patrons[i]));
    });
    verdict.hidden = true;
    el('forward').hidden = el('souvenir').hidden = true;
    el('hint').hidden = result;
    const swapHint = touch.matches ? 'Tap the stage or ticket on gold' : 'Click the stage or press Space';
    el('hint').textContent = playing ? swapHint : inConcert() ? 'Listen to the audience…' : 'Tap a seat to eavesdrop';
    timing.hidden = !inConcert();
    if (playing) {
      const { open, close } = bounds(exhibit);
      el('gold').style.left = marker(exhibit, open) * 100 + '%';
      el('gold').style.width = (marker(exhibit, close) - marker(exhibit, open)) * 100 + '%';
    }
    if (result) showResult();
  }

  function gauge() {
    const { time, exhibit, act } = run;
    const { open, close } = bounds(exhibit);
    const gold = time >= open && time <= close;
    const percent = marker(exhibit, time) * 100;
    track.style.setProperty('--mark', percent + '%');
    track.setAttribute('aria-valuenow', Math.round(percent));
    timing.classList.toggle('lss-lit', gold);
    action.classList.toggle('lss-lit', gold && !act);
    const call = act ? act.missed ? 'No swap!' : 'The handoff' : gold ? 'Swap now!' : 'Swap on gold';
    if (el('call').textContent !== call) el('call').textContent = call;
  }

  function advance() {
    const now = performance.now();
    if (!run.paused) {
      const ms = now - previous;
      run.advance(ms);
      clock += ms;
    }
    previous = now;
  }

  function paint(force = false) {
    const changed = root.dataset.phase !== run.phase;
    if (force || changed || inConcert() || (run.phase === 'ready' && !reduced.matches && clock - lastDraw >= 32)) {
      scene.draw(run, clock, reduced.matches);
      lastDraw = clock;
    }
    if (changed || force) sync();
    if (inConcert()) {
      gauge();
      sound.cue(run);
    }
  }

  function frame() {
    if (!run.paused) {
      advance();
      paint();
    }
    requestAnimationFrame(frame);
  }

  function choose(i) {
    const options = catalogue();
    index = (i + options.length) % options.length;
    sound.stop();
    quiet();
    run = new Concert(options[index]);
    previous = performance.now();
    paint(true);
  }

  function showProgram() {
    const list = el('list');
    list.replaceChildren();
    catalogue().forEach((exhibit, i) => {
      const item = document.createElement('button');
      item.setAttribute('aria-current', index === i);
      const label = document.createElement('small');
      const title = document.createElement('b');
      const desc = document.createElement('span');
      label.textContent = exhibit.label + (exhibit.date ? '  ·  ' + exhibit.date + ' UTC' : '');
      title.textContent = exhibit.name;
      desc.textContent = exhibit.blurb;
      if (medals.has(exhibit.date || exhibit.name)) label.textContent += '  ·  Won';
      item.append(label, title, desc);
      item.onclick = () => {
        el('exhibits').close();
        choose(i);
      };
      list.append(item);
    });
    el('exhibits').showModal();
  }

  function start() {
    if (paused()) return;
    sound.unlock();
    sound.stop();
    quiet();
    if (run.exhibit.date) run.exhibit = dailyExhibit();
    run.start();
    previous = performance.now();
    paint(true);
  }

  function play() {
    if (paused()) return;
    if (!inConcert()) return start();
    if (run.phase === 'playing') {
      advance();
      run.swap();
      paint();
    }
  }

  function pauseForDialog() {
    const stop = paused();
    if (stop === run.paused) return;
    advance();
    run.paused = stop;
    sound.pause(stop && (inConcert() || document.hidden));
    if (stop) quiet();
  }

  function mute() {
    el('sound').setAttribute('aria-pressed', sound.toggle());
  }

  for (const dialog of document.querySelectorAll('dialog')) {
    new MutationObserver(pauseForDialog).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    if (!root.contains(dialog)) continue;
    dialog.addEventListener('click', event => {
      if (event.target.closest('.lss-close, [data-dismiss]')) dialog.close();
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && inConcert() && !document.querySelector('dialog[open]')) el('break').showModal();
    pauseForDialog();
  });
  el('guide').onclick = () => el('rules').showModal();
  el('pause').onclick = () => el('break').showModal();
  el('restart').onclick = () => { el('break').close(); start(); };
  el('sound').onclick = mute;
  el('cards').onclick = el('souvenir').onclick = shop.open;
  program.onclick = showProgram;
  el('next').onclick = el('forward').onclick = () => choose(index + 1);
  el('prev').onclick = () => choose(index - 1);
  action.onclick = play;
  // Score on contact, not after the finger comes back up.
  action.onpointerdown = el('stage').onpointerdown = event => {
    if (event.button === 0 && event.isPrimary && run.phase === 'playing') {
      event.preventDefault();
      play();
    }
  };
  // Check focus when it moves: pressing Space itself can make pointer focus visible.
  document.addEventListener('focusin', event => {
    keyboardControl = event.target.matches('button:focus-visible, a:focus-visible') ? event.target : null;
  });
  document.addEventListener('pointerdown', () => { keyboardControl = null; }, true);
  window.addEventListener('keydown', event => {
    if (paused() || event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.code;
    if (event.repeat) {
      if (event.target === action && (key === 'Space' || key === 'Enter')) event.preventDefault();
      return;
    }
    if (key === 'Space' || (key === 'Enter' && event.target === document.body)) {
      if (event.target === keyboardControl && event.target !== action) return;
      play();
    } else if (key === 'KeyR') start();
    else if (key === 'KeyM') mute();
    else if (key === 'Escape' || key === 'KeyP') el('break').showModal();
    else if (event.key === '?') el('rules').showModal();
    else if (/^[1-4]$/.test(event.key)) listen(Number(event.key) - 1);
    else if (!inConcert() && ['ArrowLeft', 'ArrowRight'].includes(key)) choose(index + (key === 'ArrowLeft' ? -1 : 1));
    else return;
    event.preventDefault();
  });
  new ResizeObserver(() => {
    quiet();
    scene.resize();
    scene.draw(run, clock, reduced.matches);
  }).observe(el('stage'));
  paint(true);
  pauseForDialog();
  requestAnimationFrame(frame);
}
