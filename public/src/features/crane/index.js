import { Crossing, districts } from './crossing.js';
import { Mechanism } from './sound.js';
import { loadTown, Town } from './town.js';

const byId = name => document.getElementById('tc-' + name);
const setText = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};
const keyFor = i => 'typo-crane:best:' + i;

export async function mountCrane(root) {
  const canvas = byId('view');
  const modal = byId('modal');
  const history = document.getElementById('history-dialog');
  const picker = document.getElementById('games-menu');
  const town = new Town(canvas, await loadTown());
  const sound = new Mechanism();
  const grab = byId('grab');
  const cross = byId('cross');
  const coins = byId('coins');
  const outcome = byId('outcome');
  const keys = new Map();
  const best = districts.map(() => Infinity);
  let game;
  let last = 0;
  let time = 0;
  let frame;
  let drag;

  const focus = () => canvas.focus({ preventScroll: true });
  const blocked = () => history.open || picker.open || modal.open || document.hidden;
  const request = () => {
    if (!frame && !blocked()) frame = requestAnimationFrame(paint);
  };

  function bestTime(i) {
    // A different tab may have finished a faster crossing.
    try {
      const saved = Number(localStorage.getItem(keyFor(i)));
      if (saved > 0) best[i] = Math.min(best[i], saved);
    } catch { /* Use this tab's record when storage is unavailable. */ }
    return best[i];
  }

  function finish() {
    const won = game.result === 'won';
    const next = (game.index + 1) % districts.length;
    const record = won && game.time < bestTime(game.index);
    if (record) {
      best[game.index] = game.time;
      try { localStorage.setItem(keyFor(game.index), game.time); } catch { /* Keep the time in this tab. */ }
    }
    root.dataset.result = game.result;
    setText(byId('prize'), won ? game.route.name + ' · ' + (record ? 'Best time' : 'Prize won') : game.route.name);
    setText(byId('verdict'), won ? (next ? 'Across town!' : 'Prize jackpot!') : 'Stranded!');
    setText(byId('report'), won ? game.time.toFixed(1) + ' s · ' + (3 - game.grabs) +
      (game.grabs === 2 ? ' grab' : ' grabs') + ' · ' + game.route.words.join(' → ') : game.reason);
    setText(byId('again'), won ? (next ? 'Next district' : 'First district') : 'Try again');
    byId('replay').hidden = !won;
    outcome.hidden = false;
    keys.clear();
    byId('again').focus({ preventScroll: true });
  }

  function refresh() {
    const drop = game.aim === game.slot;
    const letter = game.held || game.source[game.aim];
    const action = game.held ? (drop ? 'Drop ' + letter : 'Put back') : 'Grab ' + (letter || '');
    setText(grab.firstElementChild, !game.free && !game.held ? 'Grab' : action);
    setText(cross.firstElementChild, game.moving ? 'Going…' : 'Cross');
    if (grab.disabled === game.free) grab.disabled = byId('left').disabled = byId('right').disabled = !game.free;
    if (byId('pause').disabled !== !!game.result) byId('pause').disabled = !!game.result;
    if (cross.disabled === game.canCross) cross.disabled = !game.canCross;
    setText(byId('instruction'), game.instruction);
    const remaining = game.grabs === 1 ? '1 grab left' : game.grabs + ' grabs left';
    if (coins.dataset.count !== String(game.grabs)) {
      coins.dataset.count = game.grabs;
      coins.setAttribute('aria-label', remaining);
      [...coins.children].forEach((coin, i) => coin.classList.toggle('tc-spent', i >= game.grabs));
    }
    const source = game.source.split('');
    if (game.missing >= 0) source[game.missing] = '_';
    setText(byId('state'), source.join('') + ' to ' + game.right + '. ' + remaining + '. ' + (game.free ? action : ''));
    if (game.result && outcome.hidden) finish();
  }

  // Reduced motion stops requesting frames at rest. Settle that idle time
  // before starting the next move so it cannot skip straight to the latch.
  function advance(now) {
    if (now <= last) return;
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    time += dt;
    game.advance(dt);
  }

  function paint(now) {
    frame = 0;
    if (blocked()) return;
    advance(now);
    const held = [...keys.values()].at(-1);
    if (held && now >= held.next) {
      game.steer(held.direction);
      held.next = now + 150;
    }
    refresh();
    town.paint(game, time);
    if (game.result ? !town.motion.matches && game.elapsed < 3 :
      !town.motion.matches || keys.size || game.moving || game.travel || game.phase !== 'ready') request();
  }

  function reset(index = game.index) {
    modal.close();
    sound.clear();
    keys.clear();
    drag = null;
    last = 0;
    game = new Crossing(index, (name, length) => sound.play(name, length));
    outcome.hidden = true;
    delete root.dataset.result;
    setText(byId('number'), 'District 0' + (index + 1) + ' / 03');
    setText(byId('location'), game.route.name);
    refresh();
    request();
  }

  function panel(type) {
    if (history.open || picker.open || type === 'pause' && game.result) return;
    const help = type === 'help';
    const routes = type === 'routes';
    setText(byId('heading'), help ? 'How to play' : routes ? 'Districts' : 'On pause');
    byId('options').hidden = help || routes;
    byId('help').hidden = !help;
    byId('routes').hidden = !routes;
    if (routes) {
      byId('routes').replaceChildren(...districts.map(({ name, words }, i) => {
        const choose = document.createElement('button');
        const label = document.createElement('small');
        const time = bestTime(i);
        label.textContent = Number.isFinite(time) ? 'Best ' + time.toFixed(1) + ' s' : words.length + ' crossings';
        if (i === game.index) choose.setAttribute('aria-current', 'true');
        choose.append('0' + (i + 1) + '  ' + name, label);
        choose.onclick = () => reset(i);
        return choose;
      }));
    }
    setText(byId('continue'), help ? 'Got it' : routes ? 'Back' : 'Resume');
    if (!modal.open) modal.showModal();
    byId('continue').focus({ preventScroll: true });
    modal.scrollTop = 0;
  }

  function action(type) {
    if (blocked()) return;
    advance(performance.now());
    if (type === 'left' || type === 'right') game.steer(type === 'left' ? -1 : 1);
    else if (type === 'grab') game.press();
    else if (type === 'cross') game.cross();
    else if (type === 'sound') byId('sound').setAttribute('aria-pressed', sound.toggle());
    else if (type === 'reset') reset();
    else if (type === 'again') reset(game.result === 'won' ? (game.index + 1) % districts.length : game.index);
    else if (type === 'guide') panel('help');
    else if (type === 'pause') panel('pause');
    else if (type === 'district') panel('routes');
    refresh();
    request();
  }

  for (const type of ['left', 'right', 'grab', 'cross', 'reset', 'sound', 'guide', 'pause', 'district', 'again']) {
    byId(type).onclick = () => action(type);
  }
  byId('replay').onclick = byId('retry').onclick = () => reset();
  byId('close').onclick = byId('continue').onclick = () => modal.close();
  byId('change').onclick = () => panel('routes');
  modal.addEventListener('click', event => {
    if (event.target !== modal) return;
    const bounds = modal.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientY < bounds.top ||
        event.clientX > bounds.right || event.clientY > bounds.bottom) modal.close();
  });

  // The history drawer restores its opener even on Escape. Preserve native
  // Space activation for keyboard openers, not for a click or a tap.
  function pointerFocus(event) {
    if (!event.detail || !event.target.closest('button')) return;
    const open = [history, picker, modal].find(d => d.open);
    if (open) open.addEventListener('close', focus, { once: true });
    else focus();
  }
  root.addEventListener('click', pointerFocus);
  document.getElementById('history-trigger').addEventListener('click', pointerFocus);

  function hit(event, dragging) {
    const bounds = canvas.getBoundingClientRect();
    return town.hit(game, event.clientX - bounds.left, event.clientY - bounds.top, dragging);
  }

  canvas.addEventListener('pointerdown', event => {
    if (blocked() || event.button !== 0 || !event.isPrimary) return;
    focus();
    drag = { id: event.pointerId, x: event.clientX, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (blocked()) return;
    if (!drag) {
      canvas.style.cursor = hit(event, false) === null ? 'default' : 'pointer';
      return;
    }
    if (drag.id !== event.pointerId) return;
    if (Math.abs(event.clientX - drag.x) > 7) drag.moved = true;
    if (drag.moved) {
      advance(performance.now());
      game.select(hit(event, true));
      request();
    }
  });
  canvas.addEventListener('pointerup', event => {
    if (blocked() || drag?.id !== event.pointerId) return;
    advance(performance.now());
    const stop = hit(event, drag.moved);
    if (stop === 'cross') game.cross();
    else if (stop !== null) {
      const y = event.clientY - canvas.getBoundingClientRect().top;
      if (drag.moved || y < town.signY - Math.max(town.size * 1.1, 24)) game.select(stop);
      else game.press(stop);
    }
    drag = null;
    request();
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });

  const bindings = {
    arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right', arrowup: 'cross', w: 'cross',
    ' ': 'grab', enter: 'cross', m: 'sound', p: 'pause', escape: 'pause', r: 'reset', '?': 'guide',
  };
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.altKey || event.ctrlKey ||
        history.open || picker.open || document.hidden) return;
    const key = event.key.toLowerCase();
    const confirm = key === ' ' || key === 'enter';
    if (modal.open) {
      if (event.repeat) return;
      if (key === 'r') reset();
      else if (key === 'p' || key === '?') modal.close();
      return;
    }
    if (confirm && event.target.closest?.('a,button')) {
      if (event.repeat) event.preventDefault();
      return;
    }
    const type = game.result && confirm ? 'again' : bindings[key];
    if (!type) return;
    event.preventDefault();
    if (event.repeat) return;
    if (type === 'left' || type === 'right') {
      keys.set(event.code || key, { direction: type === 'left' ? -1 : 1, next: performance.now() + 320 });
      focus();
    }
    action(type);
  });
  window.addEventListener('keyup', event => keys.delete(event.code || event.key.toLowerCase()));

  function suspend() {
    keys.clear();
    drag = null;
    last = 0;
    if (blocked()) {
      sound.clear();
      cancelAnimationFrame(frame);
      frame = 0;
    } else request();
  }

  for (const dialog of [history, picker, modal]) {
    new MutationObserver(suspend).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  window.addEventListener('blur', () => {
    keys.clear();
    drag = null;
    if (game.started && !blocked()) panel('pause');
  });
  document.addEventListener('visibilitychange', suspend);
  new ResizeObserver(() => {
    town.layout();
    request();
  }).observe(canvas);
  town.motion.addEventListener('change', request);
  reset(0);
}
