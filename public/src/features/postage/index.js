import { Delivery, routes } from './delivery.js';
import { loadArt, Scene } from './scene.js';
import { MailSounds } from './sound.js';

const byId = id => document.getElementById('pg-' + id);
const two = n => String(n).padStart(2, '0');

function label(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function readRecord(index) {
  try {
    const seconds = Number(localStorage.getItem('postage-planet:best:' + index));
    if (seconds > 0 && seconds < routes[index].limit) return seconds;
  } catch { /* The stamp book also works without storage. */ }
  return Infinity;
}

function prompts(game) {
  const i = game.next;
  if (i < 0) {
    if (game.toss) return ['Letter away!', 'Straight into the slot.'];
    if (game.speed) return ['Home stretch!', 'The mailbox is just ahead.'];
    return ['Run to the mailbox!', 'The whole road is pinned.'];
  }
  if (game.rings[i].stamp) return ['Road ' + (i + 1) + ' missed', 'Peel and retry. Costs 2 seconds.'];
  if (game.aligns(i)) return ['Stamp ' + (i + 1) + ' now!', 'Green means the road lines up.'];
  const ready = game.rings.findIndex((ring, j) => !ring.stamp && game.aligns(j));
  if (ready !== -1) return ['Road ' + (ready + 1) + ' is green!', 'Tap stamp ' + (ready + 1) + ' to pin it ahead.'];
  if (game.connected > game.progress && !game.speed) {
    return ['Road ' + game.connected + ' pinned!', 'Run now or wait for the next green.'];
  }
  return ['Watch road ' + (i + 1), 'Stamp when its number turns green.'];
}

export async function mountPostage(root) {
  const canvas = byId('globe');
  const scene = new Scene(canvas, await loadArt());
  const audio = new MailSounds();
  const note = byId('note');
  const games = document.getElementById('games-menu');
  const history = document.getElementById('history-dialog');
  const buttons = Array.from(byId('book').children);
  const stamp = byId('stamp');
  const run = byId('run');
  const play = byId('play');
  const timeLabel = byId('time');
  const records = routes.map((_, i) => readRecord(i));
  const held = new Set();
  let game;
  let title = true;
  let frame = 0;
  let last = 0;
  let clock = 0;
  let after = 0;

  function blocked() {
    return document.hidden || history.open || games.open || note.open;
  }

  function refresh() {
    const { time, next, connected, progress } = game;
    const countdown = '0:' + two(Math.ceil(time));
    if (timeLabel.textContent !== countdown || game.result) {
      label(timeLabel, countdown);
      byId('clock').classList.toggle('urgent', time <= 5);
      byId('address').style.setProperty('--remaining', time / game.route.limit);
    }
    buttons.forEach((button, i) => {
      const state = game.state(i);
      if (button.dataset.state === state) return;
      button.dataset.state = state;
      button.disabled = state === 'pinned';
      button.setAttribute('aria-label', (state === 'miss' ? 'Peel' : 'Stamp') + ' road ' + (i + 1) + ', ' + state);
    });
    if (game.result) {
      if (root.dataset.view !== 'result') finish();
      return;
    }
    const [hint, tip] = prompts(game);
    label(byId('hint'), hint);
    label(byId('tip'), tip);
    const peel = game.rings[next]?.stamp;
    label(stamp.firstElementChild, next === -1 ? 'Pinned' : peel ? 'Peel −2s' : 'Stamp ' + (next + 1));
    stamp.toggleAttribute('disabled', next === -1);
    run.toggleAttribute('disabled', connected <= progress);
    label(run.firstElementChild, game.speed ? 'Running' : 'Run');
    const ready = String(next !== -1 && game.state(next) === 'ready');
    if (play.dataset.ready !== ready) play.dataset.ready = ready;
    const sprint = String(connected === 3);
    if (play.dataset.sprint !== sprint) play.dataset.sprint = sprint;
    label(run.lastElementChild, next === -1 ? '↑ or Space' : 'Hold ↑');
  }

  function finish() {
    const won = game.result === 'delivered';
    const duration = game.route.limit - game.time;
    if (won && duration < records[game.index]) {
      records[game.index] = duration;
      try {
        localStorage.setItem('postage-planet:best:' + game.index, String(duration));
      } catch { /* Keep the best time in this tab. */ }
    }
    root.dataset.view = 'result';
    byId('play').hidden = byId('pause').hidden = true;
    byId('result').hidden = false;
    for (const button of buttons) button.disabled = true;
    byId('replay').hidden = !won;
    label(byId('outcome'), won ? 'Delivered!' : game.result === 'stranded' ? 'Stranded!' : 'Missed pickup!');
    const report = game.result === 'stranded' ? 'No time to peel the missed stamp.' :
      game.connected === 3 ? 'The lid shut. Run as soon as a road is pinned.' : 'The lid shut before you made it.';
    label(byId('report'), won ? duration.toFixed(1) + 's · ' + game.perfect + ' perfect · ' +
      game.peels + (game.peels === 1 ? ' peel' : ' peels') : report);
    label(byId('again'), !won ? 'Try again' : game.index === routes.length - 1 ? 'First route' : 'Next route');
    held.clear();
    canvas.focus({ preventScroll: true });
  }

  function advance(options) {
    const now = performance.now();
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    clock += dt;
    if (game.result) after += dt;
    else if (!title) game.step(dt, held.size > 0, options);
  }

  function request() {
    if (!frame && !blocked()) frame = requestAnimationFrame(draw);
  }

  function draw() {
    frame = 0;
    if (blocked()) return;
    advance();
    if (!title && root.dataset.view !== 'result') refresh();
    scene.paint(game, title, clock, after);
    const idle = scene.motion.matches;
    if (title ? !idle : !game.result || !idle && after < 2.3) request();
  }

  function reset(index, preview = false) {
    note.close();
    held.clear();
    title = preview;
    game = new Delivery(index, (...args) => audio.play(...args));
    clock = after = 0;
    root.dataset.view = title ? 'title' : 'play';
    byId('result').hidden = true;
    byId('front').hidden = byId('depart').hidden = !title;
    byId('address').hidden = byId('play').hidden = byId('pause').hidden = title;
    label(byId('destination'), two(index + 1) + ' · ' + game.route.name);
    label(byId('route'), two(index + 1) + ' / ' + game.route.region);
    label(byId('to'), game.route.name);
    buttons.forEach((button, i) => {
      delete button.dataset.state;
      delete button.dataset.record;
      button.disabled = false;
      if (title) {
        if (Number.isFinite(records[i])) button.dataset.record = records[i].toFixed(1) + 's';
        button.setAttribute('aria-pressed', i === index);
        button.setAttribute('aria-label', routes[i].name + (button.dataset.record ? ', best ' + button.dataset.record : ''));
      } else button.removeAttribute('aria-pressed');
    });
    audio.clear();
    if (!title) {
      canvas.focus({ preventScroll: true });
      audio.start();
      audio.play('start');
      refresh();
    }
    scene.layout(index);
    last = performance.now();
    request();
  }

  function press(i) {
    if (title || blocked() || game.result) return;
    advance({ betweenFrames: true });
    game.press(i);
    refresh();
    request();
  }

  function sprint() {
    if (title || blocked() || game.result) return;
    advance({ betweenFrames: true });
    game.runToMailbox();
    request();
  }

  function openNote(help) {
    if (blocked() || !help && (title || game.result)) return;
    byId('guide').hidden = !help;
    byId('options').hidden = byId('rest').hidden = help;
    label(byId('heading'), help ? 'How to play' : 'Mail on hold');
    label(byId('continue'), help ? 'Got it' : 'Resume');
    note.showModal();
    byId('continue').focus({ preventScroll: true });
    note.scrollTop = 0;
  }

  const cycle = step => reset((game.index + step + routes.length) % routes.length, true);
  const retry = () => reset(game.index);
  const again = () => reset(game.result === 'delivered' ? (game.index + 1) % routes.length : game.index);
  byId('prev').onclick = () => cycle(-1);
  byId('next').onclick = () => cycle(1);
  byId('start').onclick = byId('reset').onclick = byId('replay').onclick = retry;
  byId('again').onclick = again;
  byId('home').onclick = byId('routes').onclick = () => cycle(0);
  byId('close').onclick = byId('continue').onclick = () => note.close();
  byId('pause').onclick = () => openNote(false);
  byId('help').onclick = () => openNote(true);
  byId('sound').onclick = () => byId('sound').setAttribute('aria-pressed', audio.toggle());
  stamp.onclick = () => press();
  run.onclick = sprint;
  buttons.forEach((button, i) => button.onclick = () => title ? reset(i, true) : press(i));
  canvas.addEventListener('click', event => {
    if (title || game.result) return;
    const i = scene.hit(event);
    if (i >= 0 && !game.rings[i].stamp?.ok) press(i);
    else if (game.connected > 0) sprint();
  });

  // History restores focus to its opener, even on Escape. Keep that native
  // Space behavior for keyboard users only; pointer clicks return to play.
  function pointerFocus(event) {
    if (!event.detail || !event.target.closest('button')) return;
    const dialog = [history, games, note].find(d => d.open);
    const focus = () => canvas.focus({ preventScroll: true });
    if (dialog) dialog.addEventListener('close', focus, { once: true });
    else focus();
  }
  document.getElementById('history-trigger').addEventListener('click', pointerFocus);
  root.addEventListener('click', pointerFocus);

  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.isComposing ||
        history.open || games.open || document.hidden) return;
    const key = event.key.toLowerCase();
    if (note.open) {
      if (event.repeat) return;
      if (key === 'p' && byId('guide').hidden || key === '?' && !byId('guide').hidden) note.close();
      if (key === 'r' && byId('guide').hidden) retry();
      return;
    }
    if ((key === ' ' || key === 'enter') && event.target.closest?.('button, a')) return;
    const runKey = key === 'arrowup' || key === 'w';
    if (!runKey && !['1', '2', '3', ' ', 'enter', 'r', 'p', 'escape', 'm', '?', 'arrowleft', 'arrowright'].includes(key)) return;
    event.preventDefault();
    if (event.repeat) return;
    const confirm = key === ' ' || key === 'enter';
    if (key === 'm') byId('sound').click();
    else if (key === '?') openNote(true);
    else if (title) {
      if (confirm) retry();
      if (key === 'arrowleft') cycle(-1);
      if (key === 'arrowright') cycle(1);
    } else if (key === 'r') retry();
    else if (game.result) {
      if (confirm) again();
      if (key === 'escape') cycle(0);
    } else if (key === 'p' || key === 'escape') openNote(false);
    else if (key === 'enter' || key === ' ' && game.next === -1) sprint();
    else if (key === ' ') press();
    else if (['1', '2', '3'].includes(key)) press(Number(key) - 1);
    else if (runKey) {
      advance({ betweenFrames: true });
      held.add(event.code || key);
    }
  });
  window.addEventListener('keyup', event => {
    const id = event.code || event.key.toLowerCase();
    if (!held.has(id)) return;
    if (!blocked()) advance({ betweenFrames: true });
    held.delete(id);
  });

  function suspend() {
    held.clear();
    last = 0;
    if (blocked()) audio.clear();
    request();
  }
  window.addEventListener('blur', () => openNote(false));
  document.addEventListener('visibilitychange', suspend);
  for (const dialog of [note, games, history]) {
    new MutationObserver(suspend).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  new ResizeObserver(() => {
    scene.layout(game.index);
    request();
  }).observe(canvas);
  scene.motion.addEventListener('change', request);
  reset(0, true);
  byId('start').disabled = false;
}
