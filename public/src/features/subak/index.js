import { Subak, records, seasons } from './river.js';
import { Hillside, loadArt } from './view.js';
import { keyboard, neighbor, touch } from './controls.js';
import { ValleySound } from './sound.js';

const unsaved = new Map();
function read(key) {
  if (unsaved.has(key)) return unsaved.get(key);
  try { return JSON.parse(localStorage.getItem('subak:' + key)); } catch { return null; }
}

function save(key, value) {
  try {
    localStorage.setItem('subak:' + key, JSON.stringify(value));
    unsaved.delete(key);
  } catch { unsaved.set(key, value); }
}

function bestFor(mode) {
  const value = read(mode);
  return [value?.time, value?.balance, value?.shooed].every(Number.isFinite) ? value : null;
}

function write(node, text) {
  if (node.textContent === text) return;
  if (node.firstChild) node.firstChild.data = text;
  else node.textContent = text;
}

const focus = node => node.focus({ preventScroll: true });
const nameOf = gate => (gate.id % 2 === 0 ? 'Left' : 'Right') + ' gate ' + (1 + Math.floor(gate.id / 2));
function describe(gate) {
  const state = gate.open ? 'open' : 'closed';
  const alert = gate.open && gate.full === 4 ? ' Danger! Close now.' : '';
  const duck = gate.duck === 0 ? ' Shoo sitting duck first.' : gate.duck ? ' Duck approaching.' : '';
  return nameOf(gate) + ', ' + state + ', ' + gate.full + ' of 4 watered.' + alert + duck;
}

const stats = game => game.time.toFixed(2) + 's · ' + game.balance + '% balance · ' +
  game.shooed + (game.shooed === 1 ? ' duck shooed' : ' ducks shooed');

export async function mountSubak(root) {
  const ui = new Map([...root.querySelectorAll('[id]')].map(el => [el.id.slice(3), el]));
  const get = id => ui.get(id);
  const panel = get('panel');
  const history = document.querySelector('#history-dialog');
  const menu = document.querySelector('#games-menu');
  const away = () => history.open || menu.open || document.hidden;
  const paused = () => away() || panel.open;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = new ValleySound();
  sound.on = read('sound') === true;
  let reduced = read('reduce') ?? media.matches;
  let game = new Subak('valley', signal);
  let selected = 0;
  let hint = '', hintUntil = 0;
  let restore;
  const art = await loadArt();
  const buttons = game.gates.map(({ id }) => {
    const button = document.createElement('button');
    button.className = 'sk-gate';
    button.tabIndex = id === selected ? 0 : -1;
    button.addEventListener('focus', () => select(id));
    touch(button, () => use(id));
    get('gates').append(button);
    return button;
  });
  const view = new Hillside(get('paddies'), get('river'), buttons, art);
  let last = performance.now();

  function select(id) {
    buttons[selected].tabIndex = -1;
    selected = id;
    buttons[selected].tabIndex = 0;
  }

  function announce(message) {
    write(get('live'), message);
  }

  function signal(event, gate) {
    view.event(event, gate);
    sound.play(event, gate);
    if (!game.active) {
      const won = event === 'won';
      const best = bestFor(game.mode);
      if (won) save(game.mode, records(best, game));
      const title = won ? 'Golden Harvest!' : event === 'dry' ? 'Dry Season Arrived!' : 'Terrace Flooded!';
      const reason = won ? '40/40 Farms' : event === 'dry' ? game.watered + '/40 Farms' :
        nameOf(gate) + ' overflowed';
      write(get('outcome'), title);
      write(get('reason'), reason);
      write(get('stats'), stats(game));
      announce(title + ' ' + reason + '. ' + stats(game));
      root.querySelector('.sk-title').hidden = true;
      root.querySelector('.sk-end').hidden = false;
      get('hint').hidden = true;
      get('stats').hidden = get('retry').hidden = false;
      get('gates').inert = true;
      get('pause').setAttribute('aria-label', 'Season results');
      get('pause').title = 'Season results (P)';
      focus(get('retry'));
      sound.mix(game, paused());
    } else if (event === 'shoo') {
      hint = gate.open ? 'Duck gone! Tap again to close' : 'Duck gone! Tap again to open';
      hintUntil = view.time + 1.8;
      announce('Duck shooed. ' + describe(gate));
    } else if (event === 'warning' || event === 'sit') {
      announce(describe(gate));
    } else if (event === 'close' || event === 'open') {
      hintUntil = 0;
      announce(describe(gate));
      sound.mix(game, paused());
    }
  }

  function tip() {
    const danger = game.gates.filter(g => g.open && g.full === 4);
    if (danger.length) {
      const first = danger.reduce((a, b) => a.pressure > b.pressure ? a : b);
      return first.duck === 0 ? 'Shoo the duck, then close!' : 'Close the red gate now!';
    }
    if (hintUntil > view.time) return hint;
    if (game.phase === 'ready') return 'Tap a bamboo gate to start';
    if (game.gates.some(g => g.open && g.duck === 0)) return 'Tap the duck to free the gate';
    if (!game.channels) return 'Open another gate to keep watering';
    if (game.channels > 1) return 'River split · Close each after four';
    return 'Close when all four turn jade';
  }

  function update() {
    const phase = paused() && game.active ? 'paused' : game.phase;
    if (root.dataset.phase !== phase) root.dataset.phase = phase;
    const seconds = Math.ceil(game.remaining);
    write(get('time'), Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'));
    write(get('count'), game.watered + ' / 40');
    get('progress').style.width = (100 * game.time / game.season.duration).toFixed(2) + '%';
    root.toggleAttribute('data-low', seconds <= 10 && game.phase !== 'won');
    root.toggleAttribute('data-warning', game.active && game.gates.some(g => g.open && g.full === 4));
    if (game.active) write(get('hint'), tip());
    for (const gate of game.gates) {
      const button = buttons[gate.id];
      const name = describe(gate);
      if (name === button.getAttribute('aria-label')) continue;
      button.setAttribute('aria-label', name);
      button.setAttribute('aria-pressed', gate.open);
      button.dataset.watered = gate.full;
      button.dataset.duck = gate.duck === 0 ? 'sitting' : gate.duck ? 'walking' : 'none';
    }
  }

  function preferences() {
    for (const id of ['sound', 'audio']) get(id).setAttribute('aria-pressed', sound.on);
    get('sound').title = sound.on ? 'Mute sound (M)' : 'Enable sound (M)';
    get('reduce').setAttribute('aria-pressed', reduced);
  }

  function audio() {
    sound.on = !sound.on;
    save('sound', sound.on);
    sound.unlock();
    sound.mix(game, paused());
    if (!paused()) sound.play('on');
    preferences();
  }

  function step() {
    const now = performance.now();
    const delta = Math.max(0, now - last) / 1000;
    last = now;
    game.advance(delta);
    return delta;
  }

  function paint(delta) {
    update();
    view.draw(game, delta, reduced);
  }

  function use(id) {
    if (paused() || !game.active) return;
    const delta = step();
    if (game.active) {
      focus(buttons[id]);
      sound.unlock();
      sound.mix(game, false);
      game.activate(id);
    }
    paint(delta);
  }

  function sync() {
    last = performance.now();
    sound.mix(game, paused());
    update();
  }

  function show(help, keyboard) {
    if (away()) return;
    if (!panel.open) {
      if (game.active) paint(step());
      restore = keyboard && document.activeElement !== document.body ? document.activeElement :
        game.active ? buttons[selected] : get('retry');
    }
    write(get('heading'), help ? 'How to play' : game.active ? 'River paused' : 'Harvest log');
    const summary = help ? 'Water all 40 farms in ' + game.season.duration + ' seconds. The first gate starts the clock.' :
      game.watered + '/40 farms · ' + stats(game);
    write(get('summary'), summary);
    const best = bestFor(game.mode);
    write(get('best'), game.season.name + (best ? ' best: ' + stats(best) : ' · No harvest yet'));
    get('manual').hidden = !help;
    get('reset').hidden = game.phase === 'ready';
    write(get('resume'), game.phase === 'running' ? 'Resume' : 'Back');
    write(get('switch'), game.mode === 'wind' ? 'Bali · 60s' : 'Dry Wind · 26s');
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    sync();
  }

  function retry(mode = game.mode) {
    game = new Subak(mode, signal);
    view.reset();
    hintUntil = 0;
    get('gates').inert = false;
    get('pause').setAttribute('aria-label', 'Pause');
    get('pause').title = 'Pause (P)';
    get('hint').hidden = false;
    get('stats').hidden = get('retry').hidden = true;
    root.querySelector('.sk-title').hidden = false;
    root.querySelector('.sk-end').hidden = true;
    write(get('season'), mode === 'wind' ? 'Dry wind in' : 'Dry season in');
    restore = buttons[0];
    panel.close();
    focus(restore);
    sync();
    paint(0);
    announce('Ready. ' + seasons[mode].duration + ' seconds from the first gate.');
  }

  function command(action) {
    if (action === 'retry') retry();
    else if (action === 'sound') audio();
    else if (action === 'help' || action === 'pause') {
      if (panel.open && (action === 'pause' || !get('manual').hidden)) panel.close();
      else show(action === 'help', true);
    } else if (paused() || !game.active) return false;
    else if (action === 'use') use(selected);
    else if (action === 'read') {
      announce(describe(game.gates[selected]) + ' ' + game.watered + ' farms. ' + Math.ceil(game.remaining) + ' seconds.');
    } else focus(buttons[neighbor(selected, action)]);
    return true;
  }

  const clearKeys = keyboard(document, away, command);
  document.addEventListener('pointerdown', () => root.toggleAttribute('data-pointer', true), true);
  document.addEventListener('keydown', () => root.removeAttribute('data-pointer'), true);
  touch(get('sound'), audio);
  touch(get('audio'), audio);
  touch(get('help'), key => show(true, key));
  touch(get('pause'), key => show(false, key));
  for (const id of ['close', 'resume']) touch(get(id), () => panel.close());
  for (const id of ['reset', 'retry']) touch(get(id), () => retry());
  touch(get('switch'), () => retry(game.mode === 'wind' ? 'valley' : 'wind'));
  touch(get('reduce'), () => {
    reduced = !reduced;
    save('reduce', reduced);
    preferences();
  });
  media.addEventListener('change', () => {
    reduced = read('reduce') ?? media.matches;
    preferences();
  });
  panel.addEventListener('close', () => {
    sync();
    if (!away()) focus(restore);
  });
  for (const [dialog, trigger] of [[history, document.querySelector('#history-trigger')], [menu, root.querySelector('.games-button')]]) {
    let pointer;
    trigger.addEventListener('click', event => { pointer = event.detail > 0; }, true);
    new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', () => {
      if (pointer && !paused()) focus(game.active ? buttons[selected] : get('retry'));
    });
  }
  window.addEventListener('blur', clearKeys);
  document.addEventListener('visibilitychange', () => {
    clearKeys();
    sync();
  });
  function resize() {
    view.resize();
    paint(0);
  }
  new ResizeObserver(resize).observe(get('river'));
  preferences();
  resize();
  root.setAttribute('aria-busy', 'false');
  function frame() {
    if (!paused()) paint(step());
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
