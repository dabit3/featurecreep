import { Orbit, duration, tick } from './orbit.js';
import { artBook } from './paint.js';
import { Sky } from './sky.js';
import { Sound } from './sound.js';

const motionKeys = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'];
const tractorKeys = ['ShiftLeft', 'ShiftRight', 'KeyT'];
const set = (node, value) => { if (node.textContent !== value) node.textContent = value; };

function scorecard(g) {
  let best = g.score;
  try {
    best = Math.max(g.score, Number(localStorage.getItem('nova.score')) || 0);
    localStorage.setItem('nova.score', String(best));
  } catch {}
  return Math.floor(g.time) + 's survived  ·  ' + g.saves + ' rescued\n' + g.score + ' points  ·  Best ' + best;
}

function message(g, keys) {
  if (g.phase !== 'live') return [''];
  if (g.tow) return ['Guide ' + g.tow.name + ' to the glowing orbit', 'tow'];
  if (g.spent) return [g.firing ? 'Release to reset the laser' : 'Laser recharging…', 'warn'];
  if (g.mood === 'wiggle') {
    const p = g.target.name;
    return [p + ' in danger! Hold ' + (keys ? 'Space' : 'in empty space') + ' to lure her', 'warn'];
  }
  if (g.mood === 'pounce' && g.victim === g.earth) return ['Not Earth!', 'warn'];
  const p = g.worlds.find(p => p.loose);
  if (p) return [keys ? 'Hold Shift and steer to the blue orbit' : 'Drag ' + p.name + ' to the blue orbit', 'tow'];
  if (g.mood === 'nap') return ['All played out. Catnap time!'];
  if (g.mood === 'box') return ['A black hole? If I fits, I sits.'];
  if (g.mood === 'rings') return ['Saturn’s rings have her mesmerized…'];
  if (g.laser) return ['Keep the dot off Earth!', 'warn'];
  if (g.mood === 'recoil') return ['Good kitty!'];
  if (g.turns < 1) return ['When she wiggles, hold ' + (keys ? 'Space' : 'in empty space') + ' to lure her'];
  return ['Nova is watching ' + g.target.name + '…'];
}

export async function mountCat(root) {
  const el = id => root.querySelector('#nc-' + id);
  const canvas = el('sky'), book = el('book'), play = el('play');
  const menus = [...document.querySelectorAll('#history-dialog, #games-menu')];
  const sound = new Sound(el('sound'));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Set();
  const ui = Object.fromEntries(['time', 'clock', 'score', 'saved', 'battery', 'cell', 'charge', 'percent', 'hint']
    .map(id => [id, el(id)]));
  const fill = ui.cell.firstElementChild;
  let sky, game, pointer, keyboard, action, frame, previous, remainder, elapsed;
  let titleTime = 0;

  function cancel() {
    keys.clear();
    pointer = action = null;
    game?.release();
    sound.beam(null);
  }

  function display() {
    const seconds = Math.ceil(duration - game.time);
    set(ui.time, Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
    ui.clock.toggleAttribute('data-urgent', seconds <= 10);
    set(ui.score, String(game.score));
    set(ui.saved, String(game.saves));
    const percent = Math.round(game.energy * 100) + '%';
    if (ui.percent.textContent !== percent) {
      set(ui.percent, percent);
      fill.style.width = percent;
      ui.cell.setAttribute('aria-valuenow', Math.round(game.energy * 100));
    }
    ui.battery.toggleAttribute('data-empty', game.spent);
    set(ui.charge, game.spent ? 'Recharging' : 'Laser');
    const [hint, tone = ''] = message(game, keyboard);
    set(ui.hint, hint);
    if (ui.hint.dataset.tone !== tone) ui.hint.dataset.tone = tone;
    const mode = game.tow ? 'tow' : game.laser ? 'laser' : '';
    const cursor = mode || (game.nearest(9 / sky.unit) ? 'hover' : '');
    if (root.dataset.beam !== cursor) root.dataset.beam = cursor;
    sound.beam(mode, game.energy);
  }

  function screen(active) {
    root.dataset.view = active ? 'play' : 'title';
    for (const id of ['brand', 'games', 'cover']) el(id).hidden = active;
    for (const id of ['stats', 'deck', 'pause']) el(id).hidden = !active;
    sky?.resize(active);
    if (!active && sky) sizeTitle();
  }

  function start() {
    sound.unlock();
    cancel();
    if (book.open) book.close();
    game = new Orbit(sky.height);
    elapsed = remainder = 0;
    sky.reticle = keyboard;
    screen(true);
    canvas.focus({ preventScroll: true });
    sound.effect('start');
    playLoop();
  }

  function panel(page) {
    if (book.open) return;
    cancelAnimationFrame(frame);
    cancel();
    const guide = page === 'guide' || page === 'pause';
    const [heading, button] = {
      guide: ['How to play', 'Got it'],
      pause: ['Time out', 'Resume'],
      won: ['Earth saved!', 'Play again'],
      lost: ['Game over', 'Try again'],
    }[page];
    book.dataset.page = page;
    el('heading').textContent = heading;
    el('next').textContent = button;
    el('picture').hidden = el('result').hidden = guide;
    el('guide').hidden = !guide;
    el('options').hidden = page === 'guide';
    el('retry').hidden = page !== 'pause';
    if (!guide) {
      const won = page === 'won';
      el('line').textContent = won ? 'Humanity lives to see another catnap.' :
        'Humanity survived 4.6 billion years, only to become a cat toy.';
      el('lesson').textContent = won ? 'Nova promises to be good. Until she wakes up.' : {
        laser: 'Nova followed your dot to Earth. Aim for empty space next time.',
        paw: 'Nova caught Earth. When she wiggles, hold in empty space to lure her away.',
        collision: game.collider + ' hit Earth! Drag strays back to the blue orbit.',
      }[game.reason];
    }
    book.showModal();
    book.scrollTop = 0;
  }

  function title() {
    book.close();
    cancel();
    game = null;
    screen(false);
    delete root.dataset.beam;
    play.focus({ preventScroll: true });
    playLoop();
  }

  function resume() {
    const page = book.dataset.page;
    if (page === 'guide') return title();
    if (page !== 'pause') return start();
    book.close();
    canvas.focus({ preventScroll: true });
    playLoop();
  }

  function pause() {
    if (game?.phase === 'live' && !book.open) panel('pause');
  }

  function steer() {
    const axis = (a, b) => Number(keys.has(a) || keys.has(b));
    const x = axis('KeyD', 'ArrowRight') - axis('KeyA', 'ArrowLeft');
    const y = axis('KeyS', 'ArrowDown') - axis('KeyW', 'ArrowUp');
    if (!x && !y) return;
    const step = tick * (game.tow ? 314 : 462) * game.scale / Math.hypot(x, y);
    game.steer(game.aim.x + x * step, game.aim.y + y * step);
  }

  function draw(now) {
    const dt = previous ? Math.min((now - previous) / 1000, .15) : 0;
    previous = now;
    if (!game) {
      if (menus.some(menu => menu.open)) return;
      titleTime = reduced.matches ? 0 : titleTime + Math.min(dt, 1 / 30);
      if (dt || reduced.matches) sky.cover(titleTime);
      if (reduced.matches) return;
    } else {
      remainder += dt;
      while (remainder >= tick && game.phase === 'live') {
        if (keys.size) steer();
        game.step();
        remainder -= tick;
      }
      elapsed = game.phase === 'live' ? game.time : elapsed + dt;
      if (game.events.length) {
        for (const { type } of game.events) {
          if (type === 'won' || type === 'lost') el('record').textContent = scorecard(game);
          sound.effect(type);
        }
        sky.receive(game.events, elapsed);
        game.events.length = 0;
      }
      if (game.phase !== 'live' && (game.laser || game.tow)) cancel();
      display();
      sky.play(game, elapsed, reduced.matches);
      if (elapsed - game.time > .8) return panel(game.phase);
    }
    frame = requestAnimationFrame(draw);
  }

  function playLoop() {
    cancelAnimationFrame(frame);
    previous = null;
    if (sky && !book.open) frame = requestAnimationFrame(draw);
  }

  function aim(event) {
    const pos = sky.local(event.clientX, event.clientY);
    game.steer(pos.x, pos.y);
    sky.reticle = keyboard = false;
  }

  canvas.addEventListener('pointerdown', event => {
    if (game?.phase !== 'live' || pointer != null || book.open || event.button > 2) return;
    event.preventDefault();
    cancel();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    aim(event);
    const reach = event.pointerType === 'touch' ? 20 : 9;
    const planet = game.nearest(event.button === 2 ? Infinity : reach / sky.unit);
    if (event.button === 0 || planet) game.press(planet);
  });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('pointermove', event => {
    if (!game) {
      if (sky && event.pointerType === 'mouse' && !reduced.matches) sky.look = { x: event.clientX, y: event.clientY };
    } else if (game.phase === 'live' && !book.open && !action && !keys.size &&
      (event.pointerId === pointer || (pointer == null && event.pointerType === 'mouse'))) aim(event);
  });
  canvas.addEventListener('pointerleave', () => { if (sky) sky.look = null; });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, e => {
      if (e.pointerId !== pointer) return;
      if (e.type === 'pointerup') aim(e);
      cancel();
    });
  }

  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || menus.some(menu => menu.open)) return;
    if (game && e.code === 'KeyR' && !e.repeat) return start();
    if (book.open) return;
    if (e.code === 'KeyM' && !e.repeat) sound.toggle();
    if (game?.phase !== 'live') return;
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (!e.repeat) { e.preventDefault(); pause(); }
      return;
    }
    if (pointer != null || e.target instanceof HTMLButtonElement) return;
    const tow = tractorKeys.includes(e.code);
    if (!motionKeys.includes(e.code) && !tow && e.code !== 'Space') return;
    e.preventDefault();
    sky.reticle = keyboard = true;
    if (e.repeat) return;
    if (motionKeys.includes(e.code)) keys.add(e.code);
    else {
      const p = tow && game.nearest();
      if (tow && !p) return;
      action = e.code;
      if (p) {
        game.release();
        game.steer(p.x, p.y);
      }
      game.press(p);
    }
  });
  window.addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === action) {
      game.release();
      action = null;
    }
  });

  play.addEventListener('click', start);
  el('help').addEventListener('click', () => panel('guide'));
  el('sound').addEventListener('click', () => {
    sound.toggle();
    if (game) canvas.focus({ preventScroll: true });
  });
  el('pause').addEventListener('click', pause);
  for (const menu of menus) menu.addEventListener('close', () => { if (!game) playLoop(); });
  el('next').addEventListener('click', resume);
  el('retry').addEventListener('click', start);
  el('title').addEventListener('click', title);
  book.addEventListener('cancel', e => {
    e.preventDefault();
    if (game && game.phase !== 'live') title();
    else resume();
  });
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  const launch = el('launch');
  let launchHeight;
  function sizeTitle() {
    launchHeight = launch.offsetHeight;
    sky.frameTitle(root.querySelector('h1'), launch);
    sky.cover(titleTime);
  }

  sky = new Sky(canvas, el('lights'), await artBook());
  play.querySelector('span').textContent = 'Save Earth';
  sizeTitle();
  const resize = new ResizeObserver(() => {
    const changed = sky.w !== canvas.clientWidth || sky.h !== canvas.clientHeight;
    if (!changed && (game || launchHeight === launch.offsetHeight)) return;
    if (changed) sky.resize(!!game);
    if (game) {
      cancel();
      game.resize(sky.height);
      sky.play(game, elapsed, reduced.matches);
    } else sizeTitle();
  });
  resize.observe(canvas);
  resize.observe(launch);
  reduced.addEventListener('change', playLoop);
  // Paint the complete still before starting the idle animation.
  requestAnimationFrame(() => {
    play.disabled = false;
    if (!reduced.matches) playLoop();
  });
}
