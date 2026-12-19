import { DANCE, GUESTS, TOSS, Wedding, landing } from './routine.js';
import { scene } from './scene.js';
import { band } from './music.js';

const movement = {
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
};
const recordKey = 'featurecreep.wedding.best';
const results = {
  sun: ['Too much sun!', 'A guest ran for cover. Keep the whole dance in your shadow.'],
  caught: ['Happily ever after', 'You shaded the party and caught the bouquet!'],
  missed: ['Wedding saved!', 'All 40 made it, but the bouquet landed on the beach.'],
};

export async function mountWedding(root) {
  const get = id => root.querySelector('#w-' + id);
  const canvas = get('scene');
  const invite = get('invite');
  const sails = get('sails');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const music = band();
  const keys = new Set();
  let game = null;
  let panel = null;
  let pointer = null;
  let last = 0;
  let elapsed = 0;
  let celebration = 0;
  let record = 0;

  function clearInput() {
    keys.clear();
    pointer = null;
    if (game) game.target = null;
  }

  function close() {
    panel = null;
    invite.close();
    if (game) canvas.focus({ preventScroll: true });
    else get('start').focus({ preventScroll: true });
    last = performance.now();
  }

  function show(mode) {
    clearInput();
    panel = mode;
    const help = mode === 'help';
    const done = mode === 'result';
    get('tips').hidden = done;
    get('results').hidden = !done;
    get('retry').hidden = mode !== 'pause';
    get('home').hidden = help;
    get('dismiss').hidden = done;
    get('action').textContent = help ? 'Take flight' : done ? 'Fly again' : 'Resume';
    if (done) {
      const [heading, message] = results[game.result];
      get('heading').textContent = heading;
      get('message').textContent = message;
      get('score').textContent = game.score.toLocaleString();
      get('streak').textContent = game.longest.toFixed(1) + 's';
      record = Math.max(record, game.score);
      try {
        const saved = Number(localStorage.getItem(recordKey)) || 0;
        if (record > saved) localStorage.setItem(recordKey, String(record));
        else record = saved;
      } catch { /* session best */ }
      get('record').textContent = record.toLocaleString();
    } else {
      get('heading').textContent = help ? 'You’re the eclipse' : 'Dance break';
      get('message').textContent = help ? 'Two vampires booked a beach wedding at noon. They hired your spaceship.' : 'The party can wait.';
    }
    invite.showModal();
    invite.scrollTop = 0;
  }

  function play(start) {
    clearInput();
    game = start ? new Wedding() : null;
    root.classList.toggle('playing', start);
    get('title').hidden = start;
    get('pause').hidden = !start;
    get('hud').hidden = !start;
    celebration = 0;
    music.reset();
    close();
    if (start) hud();
    renderer.draw(game, elapsed, celebration);
  }

  function pause() {
    if (game && !game.result && !panel) show('pause');
  }
  function unfurl() {
    if (!panel && game?.unfurl()) {
      music.chime([69, 76, 81, 88]);
      hud();
      canvas.focus({ preventScroll: true });
    }
  }
  function cue() {
    if (game.tossing) return game.coversLanding ? 'Hold it there!' : 'Cover the gold ring!';
    if (game.heat > 1.15) return 'Back into shade!';
    if (game.sailsAt === null && game.time > 19.2 && game.time < 23.2) {
      return game.time < 20.8 ? 'Big spin coming!' : 'Open your sails!';
    }
    if (game.time < 3.8) return 'Drag the shadow over the dancers';
    if (game.time > 30) return 'Get ready for the bouquet!';
    if (game.streak >= 3) return Math.floor(game.streak) + 's in full shade';
    return '';
  }
  function setText(id, text) {
    const node = get(id);
    if (node.textContent !== text) node.textContent = text;
  }
  function hud() {
    setText('count', String(game.tossing ? GUESTS : game.shaded));
    setText('status', game.tossing ? 'saved' : 'shaded');
    if (get('sun').hidden !== game.tossing) get('sun').hidden = game.tossing;
    if (!game.tossing && get('sun').value !== game.heat) get('sun').value = game.heat;
    get('count').closest('.w-guests').classList.toggle('hot', !game.tossing && game.shaded < GUESTS);
    setText('seconds', String(Math.ceil(DANCE + (game.tossing ? TOSS : 0) - game.time)));
    setText('phase', game.tossing ? 'Toss' : 'Dance');
    setText('cue', cue());
    const used = game.sailsAt !== null;
    if (sails.disabled !== used) sails.disabled = used;
    sails.classList.toggle('spent', used && !game.sailsLeft);
    sails.classList.toggle('ready', !used && game.time >= 20.8 && game.time < 23.2);
    const left = Math.ceil(game.sailsLeft * 10) / 10;
    setText('boost', !used ? '3× shade · 3s' : left ? left.toFixed(1) + 's left' : 'Used');
  }

  const renderer = await scene(canvas, reduced);
  get('start').textContent = 'Take flight';
  get('start').disabled = false;
  get('start').onclick = () => play(true);
  get('help').onclick = () => show('help');
  get('action').onclick = () => panel === 'pause' ? close() : play(true);
  get('home').onclick = () => play(false);
  get('dismiss').onclick = close;
  get('pause').onclick = pause;
  get('retry').onclick = () => play(true);
  get('sound').onclick = event => {
    get('sound').setAttribute('aria-pressed', String(music.toggle()));
    if (game && event.detail > 0) canvas.focus({ preventScroll: true });
  };
  sails.onclick = unfurl;
  invite.oncancel = event => {
    event.preventDefault();
    if (panel === 'result') play(false);
    else close();
  };
  history.addEventListener('close', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !history.open) pause();
    last = performance.now();
  });
  window.addEventListener('blur', () => {
    if (!history.open) pause();
  });
  window.addEventListener('resize', () => {
    clearInput();
    renderer.resize();
    renderer.draw(game, elapsed, celebration);
  });

  window.addEventListener('keydown', event => {
    if (history.open || games.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 'r' && game && !event.repeat) return play(true);
    if (panel) return;
    if (key === 'escape' && game) {
      // Don't let the same keypress immediately cancel the new native dialog.
      event.preventDefault();
      pause();
      return;
    }
    if (!game || game.result) return;
    if (key === ' ' && !event.target.closest('button,a')) {
      event.preventDefault();
      if (!event.repeat) unfurl();
    }
    if (Object.hasOwn(movement, key)) {
      event.preventDefault();
      keys.add(key);
      canvas.focus({ preventScroll: true });
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
  function steer(event) {
    if (!game || panel || pointer?.id !== event.pointerId) return;
    const p = renderer.view.inverse(event.clientX + pointer.x, event.clientY + pointer.y);
    game.aim(p.x, p.y);
  }
  canvas.onpointerdown = event => {
    if (!game || panel || pointer || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({ preventScroll: true });
    const { r, point, inverse } = renderer.view;
    const shadow = point(game);
    const ship = renderer.ship;
    const tap = inverse(event.clientX, event.clientY);
    const onRing = game.tossing && Math.hypot(tap.x - landing.x, tap.y - landing.y) <= .65;
    const onShip = !onRing && Math.hypot(ship.x - event.clientX, (ship.y - event.clientY) * 1.65) < r;
    pointer = {
      id: event.pointerId,
      x: onShip ? shadow.x - event.clientX : 0,
      y: onShip ? shadow.y - event.clientY : 0,
    };
    steer(event);
  };
  canvas.onpointermove = steer;
  canvas.onlostpointercapture = event => {
    if (pointer?.id === event.pointerId) pointer = null;
  };

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.08, Math.max(0, (now - last) / 1000));
    last = now;
    if (panel || history.open || games.open || document.hidden) return;
    elapsed += dt;
    if (game && !game.result) {
      let x = 0, y = 0;
      for (const key of keys) {
        x += movement[key][0];
        y += movement[key][1];
      }
      const direction = renderer.view.axes(x, y);
      const tossing = game.tossing;
      const warning = game.heat > 1.65;
      game.step(dt, direction.x, direction.y);
      music.beat(game.time);
      if (!tossing && game.tossing) music.chime([76, 79, 84]);
      if (!warning && game.heat > 1.65) music.chime([62, 57]);
      if (game.result) music.chime(game.result === 'sun' ? [65, 64, 57] : [72, 76, 79, 84]);
      hud();
    }
    if (game?.result) {
      celebration += dt;
      if (celebration >= (game.result === 'sun' ? .25 : 1)) show('result');
    }
    renderer.draw(game, elapsed, game?.result === 'sun' ? 0 : celebration);
  }
  requestAnimationFrame(frame);
}
