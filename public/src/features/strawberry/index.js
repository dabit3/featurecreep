import { ClockFlight, shopTime } from './flight.js';
import { Dial, loadArt } from './dial.js';
import { ShopSound } from './sound.js';

const directions = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

function label(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export async function mountClock(root) {
  const nodes = Object.fromEntries([...root.querySelectorAll('[id^=sc-]')].map(n => [n.id.slice(3), n]));
  const { card, flight, stick, sky, machine } = nodes;
  const dial = new Dial(flight, await loadArt());
  const audio = new ShopSound();
  const keys = new Set();
  const coarse = matchMedia('(pointer: coarse)');
  const menus = [document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  let game = new ClockFlight();
  let pointer = null;
  let phase = 'home';
  let last = performance.now();
  let time = 0;
  let ending = 0;
  let best = Infinity;

  function release() {
    keys.clear();
    game.input = null;
    pointer = null;
    stick.firstElementChild.style.transform = '';
  }

  function view(name) {
    release();
    phase = root.dataset.view = name;
    nodes.home.hidden = name !== 'home';
    nodes.game.hidden = name === 'home';
    nodes.pause.hidden = name !== 'play';
    if (name === 'play') {
      last = performance.now();
      flight.focus({ preventScroll: true });
    } else {
      audio.fly(0);
    }
  }

  function hud() {
    const next = game.nearest();
    label(nodes.now, shopTime(game.minutes));
    label(nodes.count, String(game.count));
    label(nodes.jump, next ? 'Next jump +' + next.cost + ' min' : 'All picked');
    const needsDrop = game.needsDrop;
    const late = needsDrop || game.minutes >= 52;
    if (nodes.game.dataset.late !== String(late)) nodes.game.dataset.late = late;
    const hideWarning = !needsDrop || !game.refund || !!game.result;
    const disableDrop = !game.refund || game.falling || phase !== 'play';
    if (nodes.warn.hidden !== hideWarning) nodes.warn.hidden = hideWarning;
    if (nodes.drop.disabled !== disableDrop) nodes.drop.disabled = disableDrop;
    label(nodes.buy, game.refund ? 'Rewind ' + game.refund + ' min · fall' : 'Trade height for time');
    const dusk = Math.max(0, (Math.floor(game.minutes * 10) / 10 - 35) / 25);
    nodes.flour.style.opacity = dusk;
    const closing = game.result === 'closed' ? Math.min(1, ending / .75) : 0;
    nodes.shutters.style.transform = 'translateY(' + ((1 - closing) * (-102 + 37 * dusk ** 4)) + '%)';
  }

  function start() {
    card.close();
    game = new ClockFlight();
    ending = 0;
    dial.trail.length = 0;
    audio.reset();
    audio.play('start');
    view('play');
    hud();
  }

  function home() {
    card.close();
    audio.reset();
    game = new ClockFlight();
    view('home');
    hud();
    nodes.play.focus({ preventScroll: true });
  }

  function showCard(guide) {
    if (phase === 'ending') return;
    if (phase === 'play') view('paused');
    const paused = phase === 'paused';
    const won = game.result === 'won';
    nodes.steps.hidden = !guide;
    nodes.receipt.hidden = guide;
    nodes.extras.hidden = phase === 'home';
    nodes.retry.hidden = !paused;
    nodes.close.hidden = !!game.result;
    nodes.prize.hidden = !won;
    label(nodes.title, guide ? 'How to play' : paused ? 'On a break' : won ? 'A perfect dozen!' : 'Shop closed');
    label(nodes.action, paused ? 'Resume' : guide ? 'Take flight' : 'Fly again');
    const duration = game.elapsed.toFixed(1) + 's';
    if (paused) label(nodes.receipt, game.count + ' of 12 picked · ' + shopTime(game.minutes));
    else if (won) {
      best = Math.min(best, game.elapsed);
      label(nodes.receipt, 'All 12 by ' + shopTime(game.minutes) + ' in ' + duration + '\n' +
        game.drops + (game.drops === 1 ? ' drop' : ' drops') + ' · Best ' + best.toFixed(1) + 's');
    } else if (!guide) {
      const tip = game.count ? 'Drop a berry to wind the hand back.' : 'Fly into the berries to pick them.';
      label(nodes.receipt, game.count === 12 ? 'Your last jump hit 6:00.\nDrop one back before the final pluck.' :
        game.count + ' of 12 picked by 6:00.\n' + tip);
    }
    if (!card.open) card.showModal();
    nodes.action.focus({ preventScroll: true });
  }

  function dismiss() {
    card.close();
    if (phase === 'paused') view('play');
    else if (game.result) home();
  }

  function drop() {
    if (phase !== 'play' || !game.drop(pointer !== null)) return;
    audio.play('drop');
    hud();
    flight.focus({ preventScroll: true });
  }

  function sound() {
    audio.toggle();
    nodes.audio.setAttribute('aria-pressed', String(audio.enabled));
    if (phase === 'play') flight.focus({ preventScroll: true });
  }

  nodes.play.onclick = start;
  nodes.action.onclick = () => phase === 'paused' ? dismiss() : start();
  nodes.retry.onclick = start;
  nodes.back.onclick = home;
  nodes.close.onclick = dismiss;
  nodes.guide.onclick = nodes.help.onclick = () => showCard(true);
  nodes.pause.onclick = () => showCard(false);
  nodes.audio.onclick = sound;
  nodes.drop.onclick = drop;
  card.oncancel = event => {
    event.preventDefault();
    dismiss();
  };
  if (!window.AudioContext) nodes.audio.hidden = true;
  if (coarse.matches) {
    label(nodes.tip, 'Steer or tap to fly');
    label(nodes.instructions, 'Tap, drag, or use the red stick.');
  }

  function point(event) {
    if (pointer !== event.pointerId || phase !== 'play') return;
    const joystick = event.currentTarget === stick;
    const rect = (joystick ? stick : machine).getBoundingClientRect();
    const x = (event.clientX - rect.left) * 2 / rect.width - 1;
    const y = (event.clientY - rect.top) * 2 / rect.height - 1;
    if (joystick) {
      const k = 54 / Math.max(.75, Math.hypot(x, y));
      stick.firstElementChild.style.transform = 'translate(' + x * k + '%, ' + y * k + '%)';
    }
    game.input = joystick ? { x: x * 1.6, y: y * 1.6, direction: true } : { x, y };
  }

  for (const surface of [sky, stick]) {
    surface.addEventListener('pointerdown', event => {
      if (phase !== 'play' || pointer !== null || event.button !== 0) return;
      event.preventDefault();
      surface.setPointerCapture(event.pointerId);
      pointer = event.pointerId;
      point(event);
    });
    surface.addEventListener('pointermove', point);
    surface.addEventListener('lostpointercapture', event => {
      if (pointer !== event.pointerId) return;
      pointer = null;
      if (surface === stick) {
        stick.firstElementChild.style.transform = '';
        game.input = null;
      }
    });
    surface.addEventListener('pointercancel', release);
  }

  function steer() {
    let x = 0, y = 0;
    for (const key of keys) {
      x += directions[key][0];
      y += directions[key][1];
    }
    game.input = { x, y, direction: true };
  }

  document.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || menus.some(menu => menu.open)) return;
    const code = event.code;
    if (phase === 'play' && directions[code]) {
      event.preventDefault();
      keys.add(code);
      steer();
      return;
    }
    if (event.repeat) return;
    if (code === 'KeyR' && phase !== 'home') start();
    else if (code === 'KeyM' && !nodes.audio.hidden) sound();
    else if (card.open) return;
    else if (code === 'Escape' && phase === 'play') showCard(false);
    else if (event.key === '?') showCard(true);
    else if (event.target.closest('a,button')) return;
    else if (code === 'Space' && phase === 'play') drop();
    else if (['Enter', 'Space'].includes(code) && phase === 'home') start();
    else return;
    event.preventDefault();
  });
  document.addEventListener('keyup', event => {
    if (keys.delete(event.code)) steer();
  });

  function pause() {
    if (phase === 'play') showCard(false);
  }
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    last = performance.now();
  });
  for (const menu of menus) {
    new MutationObserver(() => {
      if (menu.open && phase === 'play') view('paused');
      if (!menus.some(m => m.open) && phase === 'paused' && !card.open) showCard(false);
    }).observe(menu, { attributeFilter: ['open'] });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (phase === 'paused' || phase === 'result' || card.open || menus.some(menu => menu.open)) return;
    const dt = Math.min(.25, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    if (phase === 'play') {
      game.reduced = dial.reduced.matches;
      const previous = Math.floor(game.minutes);
      const events = game.advance(dt);
      for (const event of events) audio.play(event.type, game.count - 1);
      if (!events.length && Math.floor(game.minutes) !== previous) audio.play('tick', previous);
      audio.fly(Math.hypot(game.bee.vx, game.bee.vy));
      if (game.result) {
        view('ending');
        audio.play(game.result);
      }
      hud();
    } else if (phase === 'ending') {
      ending += dt;
      if (game.motion) game.motion.age += dt;
      hud();
      if (ending >= .94) {
        view('result');
        showCard(false);
      }
    }
    dial.draw(game, time, phase === 'home');
  }

  label(nodes.play, 'Take flight');
  nodes.play.disabled = false;
  requestAnimationFrame(frame);
}
