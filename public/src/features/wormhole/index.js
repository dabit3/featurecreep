import { newFlight, step, phase, waypoint, STEP } from './flight.js';
import { loadArt } from './scene.js';
import { workspace } from './workspace.js';
import { windowPair } from './link.js';
import { radio } from './radio.js';

const moves = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS'];

function objective({ flight: f, link }, split, stacked) {
  if (f.hit && !f.result) return 'Laser hit · ' + f.hull + ' hull left';
  if (!link.linked && (!f.room || f.shift || split)) {
    if (split) {
      if (link.horizontal) return link.dx < 0 ? 'Move Window B right of A →' : 'Bring Window B closer to A ←';
      return link.dy > 0 ? 'Slide Window B up ↑' : 'Slide Window B down ↓';
    }
    if (f.shift) return 'Exit shifted · Realign the portals';
    return stacked ? 'Slide the title bars sideways to link' : 'Drag either title bar to align the portals';
  }
  if (f.shift) return f.room ? 'Exit linked · Fly back to A' : 'Land on the drop-off ring';
  if (!f.room) return stacked ? 'Linked · Tap the portal to fly down' : 'Linked · Fly right through the portal';
  if (f.phase) return 'Phased · Lasers pass through you';
  if (!f.charge) return 'Steal the crystals · Phase through lasers';
  return 'Dodge the red beams · Grab the gold';
}

function sheetContent(find, kind, f, split) {
  const ended = !!f.result;
  const next = kind === 'won' && f.level < 3;
  find('rank').textContent = 'Vault 0' + f.level + '  /  ' + ['Perimeter', 'Inner core', 'Black site'][f.level - 1];
  find('heading').textContent = {
    help: 'How to play', pause: 'Flight paused', lost: 'Hull breached', won: 'Heist complete',
  }[kind];
  find('guide').hidden = kind !== 'help';
  find('note').hidden = !ended;
  find('tally').hidden = kind === 'help';
  find('dismiss').hidden = ended;
  find('again').hidden = kind === 'help' || kind === 'lost';
  find('how-link').textContent = split
    ? 'Move the vault’s browser window to the right of A. Slide it up or down to line up the glowing rims.'
    : 'Drag either window by its title bar until the dotted line turns solid.';
  find('note').textContent = kind === 'lost'
    ? 'Three hits and the ship breaks up. Time your crossing with the gaps, or Phase straight through.'
    : next ? 'All three crystals delivered. The next vault has faster lasers and narrower gaps.'
      : 'All three vaults cleared. Think you can run them faster?';
  find('tally').textContent = f.loot + '/3 crystals  ·  ' + f.hull + '/3 hull  ·  ' + f.elapsed.toFixed(1) + ' s';
  find('continue').textContent = kind === 'help' ? 'Got it' : kind === 'lost' ? 'Retry'
    : kind === 'won' ? (next ? 'Next vault' : 'Start over') : 'Resume';
  find('again').textContent = kind === 'won' ? 'Replay' : 'Retry';
}

export async function mountWormhole(root) {
  const find = id => root.querySelector('#wh-' + id);
  const art = await loadArt();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = radio();
  const controls = { act };
  const desk = workspace(root, art, controls);
  const sheet = find('sheet');
  const phaseButton = find('phase');
  const pop = find('pop');
  const games = document.querySelector('#games-menu');
  const history = document.querySelector('#history-dialog');
  const held = new Set();
  const input = { x: 0, y: 0, shift: 0 };
  let state = { flight: newFlight(), target: null, link: { linked: false }, t: 0, modal: '' };
  let notice = '', noticeUntil = 0;
  const pair = controls.pair = windowPair({
    canvases: desk.canvases, resize: desk.resize, command,
    receive: snapshot => {
      const f = snapshot.flight;
      if (snapshot.link.linked !== state.link.linked) sound.cue(snapshot.link.linked ? 'lock' : 'loose');
      if (f.phase > state.flight.phase) sound.cue('phase');
      playCues(state.flight, f);
      state = snapshot;
    },
    notice(message) { notice = message; noticeUntil = performance.now() + 3000; },
  });

  function stop() {
    held.clear();
    state.target = null;
  }
  function command(action, value) {
    const f = state.flight;
    switch (action) {
      case 'retry':
      case 'next':
        stop();
        state.modal = '';
        state.flight = newFlight(action === 'next' ? f.level % 3 + 1 : f.level);
        desk.reset();
        break;
      case 'sheet':
        if (f.result) return;
        stop();
        state.modal = value;
        break;
      case 'release':
        held.delete(value);
        break;
      case 'blur':
        held.clear();
        break;
      case 'key':
        if (state.modal) return;
        state.target = null;
        held.add(value);
        break;
      case 'aim':
        if (state.modal) return;
        state.target = waypoint(f, value.room, value.x, value.y, state.link.linked);
        break;
      case 'phase':
        if (!state.modal && phase(f)) sound.cue('phase');
        break;
    }
  }
  function act(action, value) {
    if (pair.role === 'b') pair.send({ command: [action, value] });
    else command(action, value);
  }
  function resume() {
    if (!state.flight.result) act('sheet', '');
    else act(state.flight.result === 'won' ? 'next' : 'retry');
  }
  function toggleSound() {
    sound.toggle();
    find('sound').setAttribute('aria-pressed', String(sound.on));
  }
  find('pause').onclick = () => act('sheet', 'pause');
  find('help').onclick = () => act('sheet', 'help');
  find('sound').onclick = toggleSound;
  find('refocus').onclick = pair.focus;
  phaseButton.onclick = () => act('phase');
  pop.onclick = () => {
    stop();
    pair.open();
  };
  find('continue').onclick = resume;
  find('again').onclick = () => act('retry');
  find('dismiss').onclick = resume;
  sheet.oncancel = e => {
    e.preventDefault();
    if (!state.flight.result) resume();
  };
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || history.open || games.open) return;
    if (e.code === 'KeyR' && !e.repeat) return act('retry');
    if (sheet.open) return;
    if (moves.includes(e.code)) {
      e.preventDefault();
      if (e.target instanceof HTMLButtonElement) e.target.blur();
      act('key', e.code);
    } else if (e.code === 'KeyQ' || e.code === 'KeyE') {
      const sign = e.code === 'KeyQ' ? -1 : 1;
      desk.nudge(1, sign * 24);
    } else if (!e.repeat) {
      if (e.code === 'Space') {
        if (e.target.matches('button:focus-visible') && e.target !== phaseButton) return;
        e.preventDefault();
        act('phase');
      } else if (e.code === 'Escape' || e.code === 'KeyP') act('sheet', 'pause');
      else if (e.code === 'KeyM') toggleSound();
      else if (e.key === '?') act('sheet', 'help');
    }
  });
  window.addEventListener('keyup', e => {
    if (moves.includes(e.code)) act('release', e.code);
  });
  window.addEventListener('blur', () => act('blur'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.flight.started && !state.modal) act('sheet', 'pause');
  });
  function axis(a, b, c, d) {
    return Number(held.has(a) || held.has(b)) - Number(held.has(c) || held.has(d));
  }
  function playCues(before, f) {
    if (f.room !== before.room && f.started) sound.cue('warp');
    if (f.hull < before.hull) sound.cue('hit');
    if (f.loot > before.loot) sound.cue('gem', f.loot);
    if (f.result && f.result !== before.result) sound.cue(f.result);
  }
  function advance(dt) {
    const { flight: f } = state;
    const x = axis('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft');
    const y = axis('KeyS', 'ArrowDown', 'KeyW', 'ArrowUp');
    input.x = desk.stacked ? y : x;
    input.y = desk.stacked ? x : y;
    input.target = state.target;
    input.shift = pair.remote?.shift || 58;
    input.still = reduced.matches;
    const { hull, loot, room } = f;
    while (dt >= STEP) {
      state.t += STEP;
      step(f, input, state.link.linked);
      dt -= STEP;
    }
    playCues({ hull, loot, room }, f);
    if (f.result) {
      stop();
      state.modal = f.result;
    }
    return dt;
  }

  const order = find('order').querySelector('span');
  const hull = find('hull'), loot = find('loot');
  const phaseText = phaseButton.querySelector('span');
  const popText = pop.querySelector('span');
  function label(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }
  let displayed = '', oldHull, oldLoot;
  function hud(now) {
    const { flight: f, link, modal } = state;
    if (displayed !== modal) {
      displayed = modal;
      if (modal) {
        sheetContent(find, modal, f, pair.role);
        if (!sheet.open) sheet.showModal();
      } else sheet.close();
    }
    if (f.hull !== oldHull) {
      oldHull = f.hull;
      hull.setAttribute('aria-label', 'Hull: ' + f.hull + ' of 3');
      find('armor').textContent = 'Hull  ' + f.hull + ' / 3';
      hull.querySelectorAll('i').forEach((el, i) => el.classList.toggle('spent', i >= f.hull));
    }
    if (f.loot !== oldLoot) {
      oldLoot = f.loot;
      loot.setAttribute('aria-label', 'Loot: ' + f.loot + ' of 3');
      loot.querySelector('b').textContent = f.loot;
    }
    root.toggleAttribute('data-link', link.linked);
    root.toggleAttribute('data-vault', !!f.room);
    root.toggleAttribute('data-shift', !!f.shift);
    label(order, now < noticeUntil ? notice : objective(state, pair.role, desk.stacked));
    const disabled = !f.room || !!f.shift || f.charge > 0;
    if (phaseButton.disabled !== disabled) phaseButton.disabled = disabled;
    label(phaseText, f.phase ? 'Phased' : f.charge ? 'Phase ' + Math.ceil(f.charge) + 's' : 'Phase');
    if (pop.disabled !== pair.opening) pop.disabled = pair.opening;
    label(popText, pair.opening ? 'Opening vault…' : pair.role ? 'Rejoin windows' : 'Pop out Vault Window');
  }

  desk.resize();
  pair.connect();
  let previous = performance.now(), remainder = 0;
  function frame(now) {
    const dt = Math.min(.1, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (pair.role === 'b') {
      pair.measure();
    } else {
      const link = desk.portals(state.flight.shift);
      if (link.linked !== state.link.linked) {
        sound.cue(link.linked ? 'lock' : 'loose');
        noticeUntil = 0;
      }
      state.link = link;
      if (games.open || history.open) stop();
      else if (!state.modal && !pair.opening) remainder = advance(dt + remainder);
      if (pair.role === 'a') pair.send({ snapshot: state });
    }
    hud(now);
    desk.draw(state.flight, state.t, state.link.linked, reduced.matches, state.target);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
