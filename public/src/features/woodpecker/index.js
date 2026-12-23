import { CabinetSound } from './audio.js';
import { Cabinet, loadArt } from './cabinet.js';
import { controls } from './controls.js';
import { Pinball } from './game.js';
import { tables } from './physics.js';

const numerals = ['I', 'II', 'III'];
const pecks = n => n + (n === 1 ? ' peck' : ' pecks');

function mainLabel(game) {
  switch (game.run.phase) {
    case 'won': return game.index < tables.length - 1 ? 'Next table' : 'Play again';
    case 'lost': return 'Try again';
    case 'caught': return game.aiming ? 'Eject' : 'Aim';
    case 'rolling': return game.held ? 'Resume' : 'Hold';
    default: return 'Launch';
  }
}

function readout(game, path) {
  const prediction = path?.phase;
  const { phase, table, holes, banks } = game.run;
  const needed = Math.max(0, table.banks - banks);
  const target = needed ? 'Light ' + needed + (needed === 1 ? ' mushroom' : ' mushrooms') : 'Aim for the nest';
  if (phase === 'won') return ['Home in ' + pecks(holes.length) + '!',
    game.index === 2 ? 'The canopy is yours.' : 'The acorn is safe in your nest.'];
  if (phase === 'lost') return ['Acorn lost!', 'Undo to change the last shot.'];
  if (phase === 'rolling') {
    if (game.held) return ['On hold', game.remaining ? 'Peck the path or resume.' : 'Resume to keep rolling.'];
    return [banks ? target : 'In play', game.remaining ? 'Peck ahead of the acorn to catch it.' : 'No pecks left. Watch the bounce.'];
  }
  if (game.marker) return ['Follow the ring', 'Peck the marked spot on the oak.'];
  if (phase === 'caught') {
    if (game.placing) return ['Another hole?', 'Peck the oak, then aim.'];
    if (path?.points.some(p => p.type === 'bank')) {
      if (prediction === 'won') return ['Bank into the nest!', 'Eject along the green dots.'];
      if (prediction === 'caught') return ['Bank shot lined up', 'Eject off the mushroom into the next hole.'];
      return ['Mushroom in range', 'Eject to light it. Watch the rebound.'];
    }
    if (prediction === 'won') return ['Nest in sight!', 'Eject along the green dots.'];
    if (prediction === 'caught') return ['Next catch lined up', 'Eject into the next hole.'];
    if (needed && holes.filter(h => h.caught).length < 2) {
      return ['Caught!', 'Peck a second hole, then aim at it.'];
    }
    if (needed) return [target, 'Aim at an earlier mushroom to bank.'];
    return ['Caught!', 'Tap the nest to aim, then eject.'];
  }
  if (holes.length) return [prediction === 'caught' ? 'Catch lined up!' : 'Check the dots',
    prediction === 'caught' ? 'Launch to catch the acorn.' : 'Undo or peck a hole on the path.'];
  if (needed) return [target, 'Peck the ring for your first catch.'];
  return ['Catch the acorn!', 'Peck the ring, then launch.'];
}

export async function mountWoodpecker(root) {
  const get = id => root.querySelector('#wp-' + id);
  const button = action => root.querySelector('[data-wp="' + action + '"]');
  const menu = get('menu');
  const descriptions = [...get('select').querySelectorAll('small')].map(el => el.textContent);
  const sound = new CabinetSound();
  const cabinet = new Cabinet(get('board'), await loadArt());
  const games = [], best = [];
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let game, paused = false, reduced = preference.matches, manualMotion = false;
  let dirty = true, notice = '', expires = 0, previous = performance.now();

  function tell(text) {
    notice = text;
    expires = cabinet.time + 2.4;
    dirty = true;
  }

  function effect(type, point) {
    cabinet.effect(type, point);
    sound.play(type);
    if (type === 'won') {
      const score = game.run.holes.length;
      best[game.index] = Math.min(best[game.index] ?? Infinity, score);
    }
    if (type === 'locked') tell('Catch first, then light any required mushrooms.');
    else if (type === 'bank') tell('Bank! Mushroom lit.');
    else if (type !== 'rail' && type !== 'star' && type !== 'bump') tell('');
  }

  function select(index, retry = false) {
    if (game?.moving) game.held = true;
    if (retry || !games[index]) games[index] = new Pinball(index, effect);
    game = games[index];
    cabinet.reset(game);
    tell('');
  }

  function motion(value) {
    reduced = value;
    root.dataset.reduced = String(reduced);
    button('motion').setAttribute('aria-pressed', String(reduced));
    button('motion').querySelector('span').textContent = reduced ? 'On' : 'Off';
    dirty = true;
  }

  function panel(kind) {
    get('menu-title').textContent = {
      help: 'How to play', pause: 'Paused', reset: 'Reset game?', tables: 'Choose a table',
    }[kind];
    get('guide').hidden = kind !== 'help';
    get('select').hidden = kind !== 'tables';
    get('settings').hidden = kind !== 'pause' && kind !== 'help';
    get('confirm').hidden = button('confirm').hidden = kind !== 'reset';
    button('resume').textContent = kind === 'reset' ? 'Cancel' : 'Resume';
    get('select').querySelectorAll('small').forEach((el, i) => {
      el.textContent = best[i] ? 'Best: ' + pecks(best[i]) : descriptions[i];
    });
    if (!menu.open) menu.showModal();
    menu.scrollTop = 0;
    if (kind === 'reset') button('resume').focus();
  }

  function update() {
    const { phase, table } = game.run;
    const [headline, instruction] = readout(game, cabinet.path);
    const label = mainLabel(game);
    get('name').textContent = table.name;
    get('number').textContent = 'Table ' + numerals[game.index] + (best[game.index] ? ' · Best ' + best[game.index] : '');
    get('count').textContent = pecks(game.remaining) + ' left';
    [...get('feathers').children].forEach((el, i) => el.classList.toggle('wp-spent', i >= game.remaining));
    if (get('state').textContent !== headline) get('state').textContent = headline;
    const tip = notice || instruction;
    if (get('tip').textContent !== tip) get('tip').textContent = tip;
    get('main').querySelector('span').textContent = label;
    get('main').dataset.action = label.toLowerCase();
    get('main').disabled = false;
    get('mode').hidden = phase !== 'caught' || !game.remaining || game.placing;
    button('undo').disabled = game.history.length === 0;
    button('hint').disabled = game.done;
    button('hint').setAttribute('aria-pressed', String(game.guided));
    root.dataset.phase = phase;
    root.dataset.table = String(game.index + 1);
    dirty = false;
  }

  function primary() {
    const { phase } = game.run;
    if (phase === 'won') select((game.index + 1) % tables.length, true);
    else if (phase === 'lost') select(game.index, true);
    else if (phase === 'rolling') game.held = !game.held;
    else if (game.placing) game.placing = game.guided = false;
    else game.launch();
  }

  function act(action, arg) {
    if (action !== 'steer') tell('');
    dirty = true;
    cabinet.invalidate();
    switch (action) {
      case 'steer': game.steer(arg.x, arg.y, arg.fine); break;
      case 'aim': game.aim(arg); break;
      case 'play':
      case 'peck':
        if (action === 'play' && !game.targeting && !game.moving) {
          primary();
        } else if (!game.strike(arg)) {
          tell(game.remaining ? 'Find a clear patch of oak.' : 'No pecks left. Undo to move one.');
        }
        break;
      case 'main': primary(); break;
      case 'mode':
        if (game.run.phase === 'caught' && game.remaining) {
          game.guided = false;
          game.placing = !game.placing;
          if (game.placing) {
            const { x, y } = game.run.ball;
            game.cursor = { x, y: y < 480 ? y + 102 : y - 102 };
          }
        }
        break;
      case 'undo':
        game.undo();
        cabinet.reset(game);
        break;
      case 'retry': select(game.index, true); break;
      case 'hint': tell(game.hint()); break;
      case 'previous': select((game.index + tables.length - 1) % tables.length); break;
      case 'next': select((game.index + 1) % tables.length); break;
      case 'select': select(Number(arg)); menu.close(); break;
      case 'pause':
      case 'help':
      case 'tables':
      case 'reset': panel(action); break;
      case 'confirm':
        games.length = best.length = 0;
        select(0);
        menu.close();
        break;
      case 'close':
      case 'resume': menu.close(); break;
      case 'motion':
        manualMotion = true;
        motion(!reduced);
        break;
      case 'audio':
        try {
          sound.toggle();
          get('audio').setAttribute('aria-pressed', String(sound.enabled));
        } catch {
          tell('Sound is unavailable in this browser.');
        }
        break;
    }
  }

  select(0);
  motion(reduced);
  preference.addEventListener('change', e => { if (!manualMotion) motion(e.matches); });
  const steer = controls(root, cabinet, act, frozen => {
    paused = frozen;
    sound.suspend(paused);
    previous = performance.now();
    dirty = true;
  });
  new ResizeObserver(() => {
    cabinet.resize();
    dirty = true;
    cabinet.paint(0, reduced);
  }).observe(cabinet.canvas);

  let lastHover = null, lastPull = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (paused) return;
    const dt = Math.max(0, Math.min(.08, (now - previous) / 1000));
    previous = now;
    steer(dt);
    game.advance(dt);
    const { ball } = game.run;
    if (sound.enabled) sound.rolling(game.moving ? Math.hypot(ball.vx, ball.vy) : 0);
    if (notice && cabinet.time >= expires) tell('');
    if (!reduced || dirty || game.moving || notice || cabinet.hover !== lastHover || cabinet.pull !== lastPull) {
      cabinet.paint(dt, reduced);
      lastHover = cabinet.hover;
      lastPull = cabinet.pull;
    }
    if (dirty) update();
  }
  frame(performance.now());
}
