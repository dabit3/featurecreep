import { Crossing, limits, updateRecords } from './crossing.js';
import { loadArt, CanyonView } from './view.js';
import { bindControls, touchButton } from './controls.js';
import { RelayAudio } from './audio.js';

const results = {
  won: ['Power Restored!', 'The east relay is online. Can you save another letter?'],
  empty: ['Battery Drained!', 'The relay needs a live cell. Hold Jump to cover more ground.'],
  fall: ['Fell Into the Canyon!', 'Tap a nearby letter for a guided landing, or release the arrows and use Jump.'],
  dots: ['Only the Three Dots Left!', 'The bridge lost its last letter. Skip at least one on the way over.'],
};

const unsaved = new Map();
function read(key) {
  if (unsaved.has(key)) return unsaved.get(key);
  try { return JSON.parse(localStorage.getItem('please-wait:' + key)); } catch { return null; }
}

function save(key, value) {
  try {
    localStorage.setItem('please-wait:' + key, JSON.stringify(value));
    unsaved.delete(key);
  } catch { unsaved.set(key, value); }
}

function record(mode) {
  const best = read(mode);
  return [best?.charge, best?.time, best?.used].every(Number.isFinite) ? best : null;
}

const focus = el => el.focus({ preventScroll: true });
const write = (el, value) => {
  // Keep the timer's text node: child-list mutations invalidate site-wide :has() rules.
  if (el.textContent === value) return;
  if (el.firstChild) el.firstChild.data = value;
  else el.textContent = value;
};
const stats = ({ time, charge, used }) =>
  time.toFixed(2) + 's · ' + Math.ceil(charge) + '% left · ' + used + ' erased';

export async function mountCanyon(root) {
  const ui = new Map(Array.from(root.querySelectorAll('[id]'), el => [el.id.slice(3), el]));
  const get = name => ui.get(name);
  const canvas = get('scene');
  const view = new CanyonView(canvas, get('terrain'), await loadArt());
  const meter = root.querySelector('.pw-battery');
  const panel = get('panel');
  const history = document.getElementById('history-dialog');
  const menu = document.getElementById('games-menu');
  const away = () => document.hidden || history.open || menu.open;
  const blocked = () => away() || panel.open;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = new RelayAudio();
  audio.on = read('sound') === true;
  let reduced = read('reduced') ?? media.matches;
  let game = new Crossing('standard', signal);
  let restore = canvas;
  let last = performance.now();
  let outcomeTime = 0, noticeUntil = 0;
  let notice = '';

  function position() {
    const p = game.ground;
    const location = !p ? 'Airborne' : !p.id ? 'West cliff' : p.glyph === '.' ?
      'Dot ' + (p.id - 10) : p.glyph ? p.glyph + ', letter ' + p.id : 'East relay';
    return location + '. ' + game.letters + ' letters left. ' + Math.ceil(game.charge) + '% charge.';
  }

  function hint(message) {
    notice = message;
    noticeUntil = view.clock + 1.6;
    write(get('live'), message);
  }

  function signal(name, platform) {
    view.event(name, platform, game);
    audio.play(name);
    if (name === 'jump') noticeUntil = 0;
    if (name === 'land') write(get('live'), position());
    if (results[name]) {
      if (name === 'won') save(game.mode, updateRecords(record(game.mode), game));
      release();
      outcomeTime = view.clock + (name === 'won' ? 1.25 : .48);
      write(get('live'), results[name][0]);
    }
  }

  function refresh() {
    const phase = blocked() && game.active ? 'paused' : game.phase;
    if (root.dataset.phase !== phase) root.dataset.phase = phase;
    const percent = Math.ceil(game.charge);
    if (meter.getAttribute('aria-valuenow') !== String(percent)) {
      meter.setAttribute('aria-valuenow', percent);
      get('charge').style.width = percent + '%';
      write(get('percent'), percent + '%');
      if (percent <= 30) root.dataset.low = percent <= 15 ? 'critical' : 'low';
      else delete root.dataset.low;
    }
    write(get('time'), game.elapsed.toFixed(2) + 's');
    write(get('count'), game.letters + ' left');
    const result = results[game.phase];
    const rush = game.mode === 'overclock';
    write(get('mission'), result?.[0] ?? (rush ? 'Overclock · 6 seconds' : 'Deliver the battery'));
    const tip = game.letters === 1 && game.ground?.id === 10 ? 'Last letter! You needed to skip one.' :
      game.x >= 1150 ? 'Jump to the socket. Dots never vanish.' :
      percent <= 25 ? 'Low charge! Hold Jump to leap farther.' :
      'Jump off a letter and it vanishes. Skip at least one.';
    write(get('hint'), result ? stats({ time: game.elapsed, charge: game.charge, used: game.erased.size }) :
      view.clock < noticeUntil ? notice : tip);
  }

  function config() {
    get('sound').setAttribute('aria-pressed', audio.on);
    get('sound').title = audio.on ? 'Mute sound (M)' : 'Turn sound on (M)';
    get('audio').setAttribute('aria-pressed', audio.on);
    write(get('audio'), audio.on ? 'Sound on' : 'Sound off');
    get('reduce').setAttribute('aria-pressed', reduced);
  }

  function release() {
    game.clearInput();
    resetControls();
  }

  function suspend() {
    last = performance.now();
    release();
    audio.mix(game, blocked());
    refresh();
  }

  function retry(mode = game.mode) {
    game = new Crossing(mode, signal);
    restore = canvas;
    noticeUntil = 0;
    view.reset();
    write(get('live'), 'Ready. ' + limits[mode] + ' seconds from your first move.');
    panel.close();
    suspend();
    view.draw(game, 0, reduced);
    focus(canvas);
  }

  function show(help, keyboard) {
    if (blocked()) return;
    const done = !game.active;
    const rush = game.mode === 'overclock';
    const best = record(game.mode);
    restore = keyboard && document.activeElement !== document.body ? document.activeElement : canvas;
    write(get('label'), 'Please Wait / ' + (rush ? 'Overclock' : 'Standard'));
    write(get('title'), done ? results[game.phase][0] : help ? 'Crossing guide' : 'Delivery paused');
    const intro = 'Reach the socket on the right in ' + limits[game.mode] + ' seconds. ' +
      'Every letter you jump off disappears. Leave at least one standing.';
    write(get('copy'), done ? results[game.phase][1] : help ? intro : position());
    get('guide').hidden = !help;
    get('close').hidden = done;
    get('result').hidden = !done;
    write(get('result'), done ? stats({ time: game.elapsed, charge: game.charge, used: game.erased.size }) : '');
    write(get('records'), best ? 'Best: ' + stats(best) : '');
    write(get('continue'), done ? 'Retry' : game.phase === 'ready' ? 'Back to game' : 'Resume');
    get('retry').hidden = done || game.phase === 'ready';
    write(get('mode'), rush ? 'Standard · 18s' : 'Overclock · 6s');
    panel.showModal();
    if (!done && panel.scrollHeight > panel.clientHeight) focus(get('close'));
    panel.scrollTop = 0;
    suspend();
  }

  function command(action, keyboard) {
    if (away()) return;
    if (action === 'sound') {
      audio.on = !audio.on;
      save('sound', audio.on);
      audio.unlock();
      audio.mix(game, blocked());
      if (!panel.open) {
        audio.play('on');
        if (!keyboard) focus(canvas);
      }
      config();
    } else if (action === 'retry') retry();
    else if (action === 'read') write(get('live'), position());
    else if (action === 'help' || action === 'pause') {
      if (panel.open) {
        if (game.active) panel.close();
      } else show(game.active && action === 'help', keyboard);
    }
  }

  function step(now) {
    const seconds = Math.max(0, now - last) / 1000;
    last = now;
    const charge = game.charge;
    game.advance(seconds);
    if (game.active && charge > 25 && game.charge <= 25) audio.play('low');
    return seconds;
  }

  function play(input, focusScene) {
    if (blocked() || !game.active) return;
    const dt = step(performance.now());
    if (game.active) {
      if (focusScene) focus(canvas);
      audio.unlock();
      input(game);
    }
    audio.mix(game, false);
    view.draw(game, dt, reduced);
    refresh();
  }

  const resetControls = bindControls({ get, view, away, blocked, play, command, hint });
  for (const action of ['help', 'sound', 'pause', 'retry']) {
    get(action).addEventListener('click', event => command(action, !event.detail && !root.hasAttribute('data-pointer')));
  }
  get('audio').addEventListener('click', () => command('sound'));
  get('close').addEventListener('click', () => panel.close());
  get('continue').addEventListener('click', () => game.active ? panel.close() : retry());
  get('mode').addEventListener('click', () => retry(game.mode === 'standard' ? 'overclock' : 'standard'));
  get('reduce').addEventListener('click', () => {
    reduced = !reduced;
    save('reduced', reduced);
    config();
    view.draw(game, 0, reduced);
  });
  panel.addEventListener('cancel', event => {
    if (!game.active) {
      event.preventDefault();
      retry();
    }
  });
  panel.addEventListener('close', () => {
    if (blocked()) return;
    suspend();
    focus(restore);
  });

  root.querySelectorAll('.pw-tools button, .pw-sheet button').forEach(touchButton);
  for (const [dialog, opener] of [[menu, root.querySelector('.games-button')],
    [history, document.getElementById('history-trigger')]]) {
    let keyboard = false;
    touchButton(opener);
    opener.addEventListener('click', e => { keyboard = !e.detail && !root.hasAttribute('data-pointer'); }, true);
    new MutationObserver(suspend).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', () => {
      if (!blocked()) focus(keyboard ? opener : canvas);
    });
  }
  document.addEventListener('visibilitychange', suspend);
  window.addEventListener('blur', () => {
    if (game.phase === 'running' && !blocked()) show(false, false);
    else release();
  });
  media.addEventListener('change', () => {
    reduced = media.matches;
    config();
    view.draw(game, 0, reduced);
  });
  new ResizeObserver(() => {
    view.resize();
    view.draw(game, 0, reduced);
  }).observe(canvas);

  function frame() {
    requestAnimationFrame(frame);
    if (blocked()) return;
    const now = performance.now();
    if (game.phase === 'ready' && now - last < 1000 / 30) return;
    const dt = step(now);
    if (game.phase !== 'ready') audio.mix(game, false);
    view.draw(game, dt, reduced);
    refresh();
    if (!game.active && view.clock >= outcomeTime) show(false, false);
  }

  config();
  refresh();
  view.draw(game, 0, reduced);
  root.setAttribute('aria-busy', 'false');
  requestAnimationFrame(frame);
}
