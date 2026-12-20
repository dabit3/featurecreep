import { Cove, courseAt, loadArt } from './cove.js';
import { Round, duration, tick } from './round.js';

function soundboard(button) {
  let ctx;
  const chimes = {
    bell: [493, 994, 1475], coin: [1174, 1760], blocked: [740, 987, 1318],
    spotted: [523, 415, 330], warning: [349, 349], sink: [240, 181, 120, 90],
    win: [392, 493, 587, 783, 987], end: [392, 349, 293, 196], reload: [660, 880],
  };
  function play(name) {
    if (!ctx || button.getAttribute('aria-pressed') !== 'true' || !chimes[name]) return;
    chimes[name].forEach((frequency, i) => {
      const osc = ctx.createOscillator();
      const volume = ctx.createGain();
      const start = ctx.currentTime + i * (name === 'bell' ? .012 : .087);
      const end = start + (name === 'bell' ? 1.25 : .28);
      osc.type = frequency < 500 ? 'triangle' : 'sine';
      osc.frequency.value = frequency;
      volume.gain.setValueAtTime(.0001, start);
      volume.gain.exponentialRampToValueAtTime(.105 / (1 + i * .38), start + .009);
      volume.gain.exponentialRampToValueAtTime(.0001, end);
      osc.connect(volume).connect(ctx.destination);
      osc.start(start);
      osc.stop(end);
    });
  }
  if (!window.AudioContext) button.hidden = true;
  button.addEventListener('click', () => {
    ctx ??= new AudioContext();
    ctx.resume();
    const enabled = button.getAttribute('aria-pressed') === 'false';
    button.setAttribute('aria-pressed', String(enabled));
    button.setAttribute('aria-label', enabled ? 'Turn off sound' : 'Turn on sound');
    play('coin');
  });
  return play;
}

function advice(game, danger, touch) {
  if (game.phase === 'ready') return [touch ? 'Tap a rival ship' : 'Click a rival ship', 'Least gold wins!'];
  if (game.phase === 'done') return [game.result === 'sunk' ? 'Too heavy!' : 'Time’s up!', ''];
  if (danger && !game.cooldown) return ['Ring the bell!', 'Guard your ship'];
  if (!game.ships[0].coins) return ['No gold left!', 'Guard the red ship'];
  if (game.player.seen > .05) return ['Dodge the light!', 'Move out of the beam'];
  if (game.player.returning) return ['Back for more', 'Pick your next ship'];
  if (game.player.progress) return ['Stashing…', 'Stay in the clear'];
  if (danger) return ['Bell recharging', 'Bump the pirate!'];
  if (game.ships[0].coins >= 10) return ['Heavy cargo!', '12 coins will sink you'];
  if (game.point) return ['Dodge the beams', 'Get close to stash gold'];
  return ['Pick a ship', touch ? 'Tap a rival or drag' : 'Click or press 1 or 2'];
}

function standings(section, game) {
  const { planted, blocked } = game.stats;
  section.querySelector('p').textContent = planted + (planted === 1 ? ' coin' : ' coins') +
    ' planted · ' + blocked + (blocked === 1 ? ' raid' : ' raids') + ' blocked';
  const standings = [...game.ships].sort((a, b) => a.coins - b.coins);
  section.querySelector('ol').replaceChildren(...standings.map(ship => {
    const line = document.createElement('li');
    line.dataset.team = ship.id;
    const count = document.createElement('b');
    count.textContent = ship.sunk ? 'Sunk!' : ship.coins + (ship.coins === 1 ? ' coin' : ' coins');
    line.append(ship.name, count);
    return line;
  }));
  const best = section.querySelector('#ss-record');
  best.textContent = '';
  try {
    const key = 'stash.best';
    const record = localStorage.getItem(key);
    if (game.result === 'win' && (record === null || game.ships[0].coins < +record)) {
      localStorage.setItem(key, game.ships[0].coins);
      best.textContent = 'Your lightest win yet!';
    } else if (record !== null) {
      best.textContent = 'Lightest win: ' + record + (+record === 1 ? ' coin' : ' coins');
    }
  } catch { /* Storage is optional. */ }
}

const directions = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

export async function mountStash(root) {
  const el = id => root.querySelector('#ss-' + id);
  const canvas = el('sea');
  const play = el('play');
  const start = el('start');
  const guard = el('guard');
  const course = el('course');
  const clock = el('clock');
  const log = el('log');
  const sound = soundboard(el('sound'));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const keys = new Set();
  let cove, game, frame, last, elapsed, finish, pointer;
  const busy = () => !!document.querySelector('dialog[open]') || document.hidden;

  function labelControls() {
    const touch = coarse.matches;
    canvas.setAttribute('aria-label', touch
      ? 'Tap Pip or Snap to stash gold. Drag to steer. Tap the bell to guard.'
      : 'Click Pip or Snap to stash gold. Move with arrows or WASD. Press Space to guard.');
    guard.title = touch ? 'Ring the guard bell' : 'Ring the guard bell (Space)';
    el('sound').title = touch ? 'Sound' : 'Sound (M)';
    el('pause').title = touch ? 'Pause' : 'Pause (Esc)';
  }

  function resetInput() {
    keys.clear();
    pointer = null;
    last = null;
  }

  function focusGame() {
    if (game && !busy()) canvas.focus({ preventScroll: true });
  }

  function layout() {
    cove.resize();
    if (game) game.reach = cove.f.reach;
  }

  function show(mode) {
    resetInput();
    const results = mode === 'result';
    const paused = mode === 'pause';
    const titles = { win: 'Lightest ship wins!', sunk: 'Down she goes!', tie: 'A dead heat!', loss: 'Too much gold!' };
    el('heading').textContent = results ? titles[game.result] : paused ? 'At anchor' : 'How to play';
    el('rules').hidden = results;
    el('haul').hidden = !results;
    el('exit').hidden = !game;
    el('continue').querySelector('span').textContent = results ? 'Play again' : paused ? 'Resume' : 'Got it';
    if (results) standings(el('haul'), game);
    log.showModal();
    log.scrollTop = 0;
  }

  function home() {
    if (log.open) log.close();
    cancelAnimationFrame(frame);
    game = null;
    play.hidden = el('pause').hidden = true;
    root.dataset.view = 'cover';
    el('cover').hidden = false;
    start.focus({ preventScroll: true });
  }

  function update() {
    const left = Math.ceil(duration - game.time - 1e-8);
    const label = '0:' + String(left).padStart(2, '0');
    const stamp = left === 60 ? '1:00' : label;
    if (clock.firstElementChild.textContent !== stamp) {
      clock.firstElementChild.textContent = stamp;
      clock.style.setProperty('--left', left / duration * 100 + '%');
      clock.toggleAttribute('data-low', left <= 10);
    }
    const danger = game.crew.some(a => game.intruder(a));
    const wait = Math.ceil(game.cooldown);
    const guardText = wait ? wait + 's' : 'Guard';
    if (guard.querySelector('span').textContent !== guardText) {
      guard.querySelector('span').textContent = guardText;
      guard.setAttribute('aria-disabled', String(!!wait));
    }
    guard.toggleAttribute('data-alert', danger && !wait);
    const [title, hint] = advice(game, danger, coarse.matches);
    if (course.firstChild?.nodeValue !== title || course.lastChild.textContent !== hint) {
      const small = document.createElement('small');
      small.textContent = hint;
      course.replaceChildren(title, small);
    }
    const score = game.ships.map(ship => ship.name + ': ' + ship.coins).join(', ');
    if (el('score').textContent !== score) el('score').textContent = score;
  }

  function draw(now) {
    if (!game) return;
    if (busy()) {
      last = null;
    } else {
      const dt = last === null ? 0 : Math.min(.25, (now - last) / 1000);
      last = now;
      elapsed += dt;
      const held = (key, alt) => Number(keys.has(key) || keys.has(alt));
      const dx = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft');
      const dy = held('KeyS', 'ArrowDown') - held('KeyW', 'ArrowUp');
      while (elapsed >= tick) {
        game.step(dx, dy);
        elapsed -= tick;
      }
      cove.render(game, dt, reduced.matches);
      update();
      if (game.phase === 'done') {
        finish += dt;
        if (finish >= (reduced.matches ? .15 : 1.24)) {
          show('result');
          return;
        }
      }
    }
    frame = requestAnimationFrame(draw);
  }

  function launch() {
    resetInput();
    finish = elapsed = 0;
    cove.reset();
    game = new Round((kind, actor, dest) => {
      cove.event(kind, actor, dest);
      if (kind !== 'spotted' || !actor.team) sound(kind === 'end' && game.result === 'win' ? 'win' : kind);
    }, Math.random() * Math.PI * 2);
    root.dataset.view = 'play';
    el('cover').hidden = true;
    play.hidden = el('pause').hidden = false;
    layout();
    focusGame();
    draw(performance.now());
  }

  function pause() {
    if (game && !busy() && game.phase !== 'done') show('pause');
  }

  function steer(e, drag = false) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const dest = drag ? cove.f.unproject(x, y) : courseAt(cove.f, x, y);
    if (dest.team !== undefined) game.raid(dest.team, dest.offset);
    else game.sail(dest.x, dest.y);
  }
  canvas.addEventListener('pointerdown', e => {
    if (!game || e.button !== 0 || pointer != null) return;
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(pointer.id);
    steer(e);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== pointer?.id) return;
    if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 6) pointer.drag = true;
    if (pointer.drag) steer(e, true);
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });
  guard.addEventListener('click', () => {
    game?.ring();
    focusGame();
  });
  el('sound').addEventListener('click', focusGame);
  el('pause').addEventListener('click', pause);
  el('how').addEventListener('click', () => show('help'));
  el('exit').addEventListener('click', home);
  el('continue').addEventListener('click', () => {
    log.close();
    if (game?.phase === 'done') launch();
    else focusGame();
  });
  log.addEventListener('cancel', e => {
    if (game?.phase === 'done') {
      e.preventDefault();
      home();
    }
  });
  window.addEventListener('keydown', e => {
    if (busy() || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyM' && !e.repeat && !el('sound').hidden) el('sound').click();
    if (!game || game.phase === 'done') return;
    if (directions.includes(e.code)) {
      keys.add(e.code);
    } else if (e.code === 'Space' && !e.target.closest('button,a')) {
      if (!e.repeat) game.ring();
    } else if (e.code === 'Digit1' || e.code === 'Digit2') {
      game.raid(+e.code.at(-1));
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat) pause();
    } else return;
    e.preventDefault();
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', resetInput);
  for (const dialog of document.querySelectorAll('dialog')) {
    new MutationObserver(resetInput).observe(dialog, { attributeFilter: ['open'] });
    dialog.addEventListener('close', focusGame);
  }
  labelControls();
  coarse.addEventListener('change', labelControls);
  start.addEventListener('click', launch);
  cove = new Cove(canvas, el('water'), await loadArt());
  new ResizeObserver(layout).observe(play);
  start.querySelector('span').textContent = 'Set sail';
  start.disabled = false;
}
