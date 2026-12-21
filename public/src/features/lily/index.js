import { Crossing, keys, lanes, stone } from './crossing.js';
import { Piano } from './piano.js';
import { loadArt, Pond } from './pond.js';

export async function mountLily(root) {
  const get = id => root.querySelector('#ly-' + id);
  const keyboard = get('keys');
  const buttons = [...keyboard.querySelectorAll('button')];
  const book = get('book');
  const tempos = [...get('tempo').children];
  const result = get('result');
  const bar = get('countdown');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const piano = new Piano();
  const physical = new Set();
  const pond = new Pond(get('scene'), await loadArt());
  let game, paused, dirty, last, selectedTempo, rejoining;
  let touch = matchMedia('(pointer: coarse)').matches;
  let clock = 0;

  function start(reshuffle = false, tempo = game?.tempo ?? 1) {
    const order = [...lanes];
    if (reshuffle) {
      for (let i = 3; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    physical.clear();
    piano.quiet();
    pond.reset();
    game = new Crossing(tempo, order);
    rejoining = false;
    last = performance.now();
    update();
  }

  function update() {
    const { phase, down, rest, missing, matched, safe, done } = game;
    if (matched) rejoining = false;
    const change = phase === 'change';
    const ready = phase === 'ready' && !matched;
    root.dataset.phase = phase;
    root.toggleAttribute('data-playing', !ready && !done);
    get('held').textContent = down.size + ' / 3';
    get('landed').textContent = safe + ' / 4';
    get('counts').textContent = down.size + '/3 keys held  ·  ' + safe + '/4 on stone';
    get('goal').textContent = phase === 'won' ? 'A bow from ' + keys[game.soloist] : 'Land all four frogs on the stone';
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', down.has(i));
      button.toggleAttribute('data-lift', (change || rejoining) && rest === i && down.has(i));
      button.toggleAttribute('data-add', (change || rejoining) && missing.includes(i));
    });
    result.hidden = !done || game.elapsed < (phase === 'lost' ? .55 : 2.25);
    get('call').hidden = done;
    bar.hidden = !change || matched || !game.tempo;
    if (done) {
      const won = phase === 'won';
      result.querySelector('strong').textContent = won ? 'Bravissimo!' : 'Splash!';
      result.querySelector('p').textContent = won
        ? 'Four on the stone · ' + game.time.toFixed(1) + ' seconds'
        : game.reason === 'late' ? 'Swap keys before the gold line runs out.' : 'Keep all three keys down through the hop.';
      get('retry').textContent = won ? 'Play an encore' : 'Try again';
    } else if (ready) {
      const n = 3 - down.size;
      get('cue').textContent = (touch ? 'Tap ' : 'Hold ') + (n === 3 ? 'any 3 keys' : n === 2 ? '2 more keys' : '1 more key');
      get('hint').textContent = touch ? 'Tap again to release' : 'Or click to keep a key down';
    } else {
      const adding = missing.map(i => keys[i]).join(' ');
      const release = down.has(rest);
      get('cue').textContent = matched ? 'Hold the chord'
        : release && missing.length === 1 ? 'Swap ' + keys[rest] + ' → ' + adding
        : release ? 'Lift ' + keys[rest] : (touch ? 'Tap ' : 'Play ') + adding;
      get('hint').textContent = matched ? 'Keep all three down until they land'
        : rejoining ? 'Restore the chord to resume'
        : release && missing.length === 1 && !physical.has(rest)
          ? (touch ? 'Tap ' : 'Click ') + adding + ' to lift ' + keys[rest] + ' automatically'
          : 'Hold ' + lanes.filter(i => i !== rest).map(i => keys[i]).join(' · ');
    }
    dirty = true;
  }

  function press(i) {
    if (!game.press(i)) return;
    piano.strike(i);
    if (game.steps[i] < stone - 1 && i !== game.rest) pond.splash(i, game.steps[i] + 1, 'leaf');
  }

  function release(i) {
    game.release(i);
    piano.release(i);
    if (paused) {
      if (game.phase === 'flight' && !game.matched) rejoining = true;
      return;
    }
    for (const k of physical) {
      if (!game.down.has(k)) press(k);
    }
  }

  function input(i, fromKeyboard) {
    if (paused || game.done) return;
    piano.unlock();
    if (fromKeyboard) physical.add(i);
    if (!fromKeyboard && game.down.has(i)) {
      if (!physical.has(i)) release(i);
    } else {
      // A latched note can be replaced directly. Physical keys still need a keyup.
      if (game.down.size === 3 && !game.down.has(i) && (game.phase === 'change' || rejoining) && !physical.has(game.rest)) {
        release(game.rest);
      }
      press(i);
    }
    update();
  }

  buttons.forEach((button, i) => {
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      touch = event.pointerType !== 'mouse';
      input(i, false);
    });
    button.addEventListener('click', event => {
      if (event.detail === 0) input(i, false);
    });
  });

  function selectTempo(index) {
    selectedTempo = index;
    tempos.forEach((button, i) => button.setAttribute('aria-pressed', i === index));
    get('mode').textContent = ['Unlimited time to change chords.', 'Eight chords, with quicker changes as you go.',
      'A brisk crossing with half the time to switch.'][index];
    get('resume').textContent = index !== game.tempo ? 'Start new crossing' : game.bar || game.down.size ? 'Resume' : 'Back to the pond';
  }

  function open(help) {
    if (document.querySelector('dialog[open]')) return;
    get('title').textContent = help ? 'How to play' : 'Intermission';
    get('score').hidden = !help;
    selectTempo(game.tempo);
    book.showModal();
  }

  function mute() {
    piano.enabled = !piano.enabled;
    get('sound').setAttribute('aria-pressed', piano.enabled);
    if (piano.enabled) {
      piano.unlock();
      piano.play(72, .5);
    } else piano.quiet();
  }

  function syncPause() {
    paused = document.hidden || !!document.querySelector('dialog[open]');
    if (paused) piano.quiet();
    else if (!game.done && game.down.size) piano.unlock();
    last = performance.now();
    dirty = true;
  }

  get('pause').onclick = () => open(false);
  get('help').onclick = () => open(true);
  get('sound').onclick = mute;
  get('close').onclick = () => book.close();
  get('resume').onclick = () => {
    if (game.tempo !== selectedTempo) start(false, selectedTempo);
    book.close();
  };
  get('restart').onclick = () => { start(false, selectedTempo); book.close(); };
  get('retry').onclick = () => start(game.phase === 'won');
  tempos.forEach((b, i) => { b.onclick = () => selectTempo(i); });
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
    const key = event.key.toUpperCase();
    if (key === 'R' && book.open) {
      get('restart').click();
      return;
    }
    if (paused) return;
    if (keys.includes(key)) {
      touch = false;
      input(keys.indexOf(key), true);
    } else if (key === 'ESCAPE' || key === 'P') open(false);
    else if (key === '?') open(true);
    else if (key === 'M') mute();
    else if (key === 'R') start();
    else if (game.done && [' ', 'ENTER'].includes(key) && !event.target.closest('button,a')) get('retry').click();
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', event => {
    const i = keys.indexOf(event.key.toUpperCase());
    if (!physical.delete(i) || game.done) return;
    release(i);
    update();
  });
  window.addEventListener('blur', () => {
    if (game.done) return;
    if (game.bar || game.down.size) open(false);
    syncPause();
    for (const i of physical) release(i);
    physical.clear();
    update();
  });
  const watch = new MutationObserver(syncPause);
  document.querySelectorAll('dialog').forEach(d => watch.observe(d, { attributes: true, attributeFilter: ['open'] }));
  document.addEventListener('visibilitychange', syncPause);
  new ResizeObserver(() => {
    pond.resize(keyboard);
    dirty = true;
  }).observe(root);

  function advance(dt) {
    const phase = game.phase;
    const moving = game.phase === 'flight' ? lanes.filter(i => i !== game.rest && game.steps[i] < stone) : [];
    game.step(dt);
    if (phase !== game.phase) {
      if (game.phase === 'flight') piano.chord(game.down);
      if (game.phase === 'lost') {
        piano.splash();
        pond.splash(game.fallen, game.steps[game.fallen] + .6, 'fall');
      } else if (phase === 'flight') {
        for (const i of moving) {
          if (game.steps[i] !== stone) pond.splash(i, game.steps[i], 'land');
          else piano.play(79, .42);
        }
        if (game.phase === 'won') piano.flourish();
      }
      update();
    } else if (game.done && result.hidden && game.elapsed >= (phase === 'lost' ? .55 : 2.25)) {
      update();
    }
    if (!bar.hidden) {
      const fraction = Math.max(0, 1 - game.elapsed / game.limit);
      bar.firstElementChild.style.transform = 'scaleX(' + fraction + ')';
      bar.toggleAttribute('data-low', fraction < .32);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const idle = game.phase === 'ready' && !game.matched && !game.down.size;
    const dt = Math.max(0, Math.min(.1, (now - last) / 1000));
    const frozen = paused || rejoining;
    if (!dirty && (frozen || (idle && dt < 1 / 31))) return;
    last = now;
    if (!frozen) {
      clock += dt;
      advance(dt);
    }
    pond.render(game, frozen ? 0 : dt, clock, reduced.matches);
    dirty = false;
  }

  start();
  syncPause();
  pond.resize(keyboard);
  requestAnimationFrame(frame);
}
