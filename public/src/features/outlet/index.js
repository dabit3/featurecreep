import { Circuit, circuits, distance, tick } from './circuit.js';
import { Sky, loadArt } from './scene.js';
import { makeAudio } from './audio.js';

const fail = {
  moon: 'A moon pulled the cord tight. Wait for a gap in its orbit or reel in when the cord turns red.',
  short: 'You ran out of cord. Connect nearby planets first, or undo the last hop to save length.',
  fast: 'That yank was faster than the reel. Try a slower drag or tap a planet to glide there.',
  pulled: 'You pulled the plug out of Earth. Grab the loose gold plug instead.',
};
const warning = {
  short: ['Out of cord!', 'Reel in and try a shorter hop'],
  moon: ['Moon snag!', 'Reel in before Earth comes loose'],
  fast: ['Too fast!', 'Ease off or reel in'],
};
const directionKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];

function record(game) {
  const key = 'outlet.time.' + game.index;
  const time = game.time;
  try {
    const old = Number(localStorage.getItem(key));
    if (!old || time < old) {
      localStorage.setItem(key, String(time));
      return 'New best · ' + time.toFixed(2) + ' s';
    }
    return 'Best · ' + old.toFixed(2) + ' s';
  } catch {
    return 'Time · ' + time.toFixed(2) + ' s';
  }
}

export async function mountOutlet(root) {
  const el = name => root.querySelector('#ou-' + name);
  const field = el('field'), panel = el('panel'), reel = el('reel');
  const play = el('play'), pause = el('pause'), audio = el('audio');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const sound = makeAudio(audio);
  const arrows = new Set();
  const meter = el('gauge').querySelector('i');
  const counter = el('powered').querySelector('strong');
  const length = el('length'), scale = el('scale');
  const [message, detail] = el('notice').children;
  const reelText = reel.querySelector('span');
  let sky, game, action, pointer;
  let last, remainder, time, ended, lastSnag;
  let frame = 0;

  function clearInput() {
    arrows.clear();
    if (pointer?.pull && game?.phase === 'live') game.tug({ x: 0, y: 0 });
    pointer = null;
  }

  function setScreen(screen) {
    root.dataset.screen = screen;
    const title = screen === 'title';
    for (const item of ['cover', 'logo', 'games']) el(item).hidden = !title;
    for (const item of ['pause', 'board', 'powered', 'circuit']) el(item).hidden = title;
  }

  function start(index) {
    if (panel.open) panel.close();
    clearInput();
    game = new Circuit(index);
    setScreen('live');
    el('circuit').querySelector('small').textContent = 'Circuit ' + (index + 1) + ' / ' + circuits.length;
    el('circuit').querySelector('strong').textContent = circuits[index].name;
    sky.resize();
    sky.hover = null;
    sky.power.clear();
    field.focus({ preventScroll: true });
    time = remainder = 0;
    lastSnag = -1;
    ended = null;
    sound('start');
    run();
  }

  function show(kind) {
    clearInput();
    cancelAnimationFrame(frame);
    const guide = kind === 'help' || kind === 'paused';
    const final = game?.index === circuits.length - 1;
    const [kicker, title, button] = {
      help: ['Earth • Field manual', 'How to play', 'Got it'],
      paused: ['Circuit on hold', 'Paused', 'Resume'],
      dark: ['Universal blackout', 'Earth unplugged', 'Reconnect'],
      won: ['All sockets online', final ? 'Universe online!' : 'Circuit live!', final ? 'Play again' : 'Next circuit'],
    }[kind];
    el('kicker').textContent = kicker;
    el('heading').textContent = title;
    el('manual').hidden = !guide;
    el('result').hidden = guide;
    el('score').hidden = kind !== 'won';
    if (kind === 'dark') el('result').textContent = fail[game.reason];
    if (kind === 'won') {
      el('result').textContent = (final ? 'All five circuits are lit. ' : circuits[game.index].name + ' complete. ') +
        game.time.toFixed(2) + ' s with ' + (game.left / 100).toFixed(1) + ' AU of cord to spare.';
      el('score').textContent = record(game);
    }
    el('continue').textContent = button;
    el('options').hidden = kind === 'help';
    el('restart').hidden = kind === 'dark';
    action = kind;
    panel.showModal();
  }

  function close() {
    panel.close();
    if (action === 'help') play.focus();
    else if (action === 'paused') {
      field.focus({ preventScroll: true });
      run();
    } else if (action === 'won') start((game.index + 1) % circuits.length);
    else start(game.index);
  }

  function leave() {
    panel.close();
    game = null;
    setScreen('title');
    root.removeAttribute('data-alert');
    play.focus();
  }

  function updateText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function instruments() {
    const count = game.connected;
    const pull = pointer?.pull;
    const alert = warning[game.strain];
    const danger = !!alert || game.tension > .08;
    const idle = game.parked && !count;
    const [hint, sub] = pull ? ['Easy on Earth!', 'Release to keep the lights on'] :
      game.phase === 'won' ? ['All planets powered', 'Circuit complete'] :
      game.returning ? ['Reeling in…', ''] : alert ||
      (!game.started ? [touch.matches ? 'Drag the plug or tap a planet' : 'Drag the plug or click a planet',
        touch.matches ? 'Keep the cord clear of moons' : 'Or steer with the arrow keys · Avoid moons'] :
        count === game.worlds.length - 2 ? ['One more planet', 'Watch the cord length'] :
        ['Power every planet', 'Keep the loose cord clear of moons']);
    updateText(message, hint);
    updateText(detail, sub);
    updateText(counter, count + ' / ' + (game.worlds.length - 1));
    updateText(reelText, game.parked && count ? 'Undo' : 'Reel in');
    const disabled = idle || game.returning || game.phase !== 'live';
    if (reel.disabled !== disabled) reel.disabled = disabled;
    root.toggleAttribute('data-alert', danger);
    updateText(scale, danger ? 'Tension' : 'Cord left');
    updateText(length, danger ? Math.round(game.tension * 100) + '%' : (game.left / 100).toFixed(1) + ' AU');
    meter.style.transform = 'scaleX(' + (danger ? game.tension : Math.max(0, game.left / game.limit)) + ')';
  }

  function event(type) {
    if (type === 'dock') {
      sky.power.set(game.anchor, time);
      if (!pointer?.pull) pointer = null;
    }
    if (type === 'dark' || type === 'won') {
      setScreen(game.phase);
      ended = time;
      clearInput();
    }
    if (type !== 'snag' || time - lastSnag > .25) {
      sound(type, game.connected);
      if (type === 'snag') lastSnag = time;
      if (!reduced.matches && touch.matches && ['dock', 'warning', 'dark'].includes(type)) {
        navigator.vibrate?.(type === 'dock' ? 14 : 40);
      }
    }
  }

  const held = (a, b) => Number(arrows.has(a) || arrows.has(b));
  function draw(now) {
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    time += dt;
    remainder += dt;
    const keys = sky.view.direction(held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA'),
      held('ArrowDown', 'KeyS') - held('ArrowUp', 'KeyW'));
    while (remainder >= tick) {
      game.step(keys);
      remainder -= tick;
    }
    for (const type of game.events.splice(0)) event(type);
    instruments();
    const elapsed = ended === null ? 0 : time - ended;
    sky.draw(game, time, elapsed, reduced.matches);
    if (ended !== null && elapsed > (reduced.matches ? .32 : 1.18)) show(game.phase);
    else frame = requestAnimationFrame(draw);
  }

  function run() {
    cancelAnimationFrame(frame);
    last = performance.now();
    frame = requestAnimationFrame(draw);
  }

  function aim(e) {
    const rect = field.getBoundingClientRect();
    return sky.view.toWorld(e.clientX - rect.left, e.clientY - rect.top);
  }
  field.addEventListener('pointerdown', e => {
    if (pointer || e.button !== 0 || game.phase !== 'live') return;
    const p = aim(e);
    field.setPointerCapture(e.pointerId);
    arrows.clear();
    pointer = { id: e.pointerId, origin: p, pull: distance(game.home, p) < game.home.r * .55 };
    if (!pointer.pull && distance(p, game.plug) > 49) game.aim(p);
  });
  field.addEventListener('pointermove', e => {
    if (!game || game.phase !== 'live') return;
    const p = aim(e);
    sky.hover = game.worlds.find(w => distance(w, p) <= w.r);
    if (pointer?.id !== e.pointerId) return;
    const o = pointer.origin;
    if (pointer.pull) game.tug({ x: p.x - o.x, y: p.y - o.y });
    else if (distance(o, p) > 5) game.aim(p, true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    field.addEventListener(type, e => {
      if (pointer?.id === e.pointerId) clearInput();
    });
  }
  field.addEventListener('pointerleave', () => { sky.hover = null; });

  el('help').addEventListener('click', () => show('help'));
  el('continue').addEventListener('click', close);
  el('restart').addEventListener('click', () => start(game.index));
  el('exit').addEventListener('click', leave);
  panel.addEventListener('cancel', e => {
    e.preventDefault();
    if (action === 'help' || action === 'paused') close();
    else leave();
  });
  pause.addEventListener('click', () => {
    if (game.phase === 'live') show('paused');
  });
  play.addEventListener('click', () => start(0));
  reel.addEventListener('click', () => {
    game.reel();
    field.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (panel.open) {
      if (!e.repeat && action === 'paused' && e.code === 'KeyP') close();
      if (!e.repeat && game && e.code === 'KeyR') start(game.index);
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (e.code === 'KeyM' && !e.repeat && !audio.hidden) audio.click();
    if (e.target.closest('button, a') && (e.code === 'Space' || e.code === 'Enter')) return;
    if (!game) {
      if (['Enter', 'Space'].includes(e.code) && !e.repeat) play.click();
      return;
    }
    if (game.phase !== 'live') return;
    if (directionKeys.includes(e.code)) {
      arrows.add(e.code);
      e.preventDefault();
    } else if (!e.repeat) {
      if (e.code === 'Escape' || e.code === 'KeyP') show('paused');
      if (e.code === 'KeyR') start(game.index);
      if (e.code === 'Space' || e.code === 'Backspace') {
        e.preventDefault();
        game.reel();
      }
    }
  });
  document.addEventListener('keyup', e => arrows.delete(e.code));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game?.phase === 'live' && !panel.open) show('paused');
  });
  window.addEventListener('blur', clearInput);
  new ResizeObserver(() => {
    if (!sky || !game || !field.clientWidth || !field.clientHeight) return;
    clearInput();
    sky.resize();
    if (panel.open) sky.draw(game, time, ended === null ? 0 : time - ended, reduced.matches);
  }).observe(field);

  sky = new Sky(field, el('worlds'), await loadArt());
  play.querySelector('span').textContent = 'Play';
  play.disabled = false;
}
