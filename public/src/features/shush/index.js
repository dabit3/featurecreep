import { Showing, direction } from './game.js';
import { artwork, Projection } from './projection.js';
import { CinemaSound } from './sound.js';

function label(el, value) {
  if (el.textContent !== value) el.textContent = value;
}

export async function mountShush(root) {
  const elements = new Map([...root.querySelectorAll('[id^="hush-"]')].map(el => [el.id.slice(5), el]));
  const el = name => elements.get(name);
  const action = el('action');
  const program = el('program');
  const sound = new CinemaSound();
  const projection = new Projection(root, await artwork());
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const tokens = [...el('strikes').querySelectorAll('i')];
  const inputs = new Set();
  let showing = null;
  let last = performance.now();
  let elapsed = 0;
  let ending = 0;
  let dirty = true;

  function view(name) {
    root.dataset.view = name;
    el('admit').hidden = name !== 'home';
    el('response').hidden = name !== 'result';
    el('lobby').hidden = name === 'play';
    for (const key of ['hud', 'pause', 'restart', 'action']) el(key).hidden = name !== 'play';
    dirty = true;
  }

  function hud() {
    const g = showing;
    if (root.dataset.level !== String(g.level)) root.dataset.level = g.level;
    if (root.dataset.phase !== g.phase) root.dataset.phase = g.phase;
    label(el('level'), (g.late ? 'Late show · ' : '') + 'Level ' + g.level);
    label(el('task'), g.level === 1 ? 'Open the bag' : 'Eat one chip');
    label(el('percent'), g.percent + '%');
    el('progress').style.transform = 'scaleX(' + g.percent / 100 + ')';
    const anger = Math.round(g.anger * 100);
    el('anger').style.transform = 'scaleX(' + anger / 100 + ')';
    el('anger').parentElement.setAttribute('aria-valuenow', anger);
    tokens.forEach((token, i) => token.classList.toggle('used', g.shushes > i));
    el('strikes').setAttribute('aria-label', g.shushes + ' of 3 shushes');
    const [title, tip, tone] = g.done ?
      (g.phase === 'won' ? ['Gulp!', 'Not a crumb left.', 'go'] : ['Shush #3!', 'The usher’s coming…', 'danger'])
      : direction(g);
    label(action.firstElementChild, title);
    label(action.lastElementChild, tip);
    if (action.dataset.tone !== tone) action.dataset.tone = tone;
  }

  function clearHold() {
    inputs.clear();
    showing?.hold(false);
  }

  function start(late = false) {
    clearHold();
    program.close();
    showing = new Showing(late);
    ending = 0;
    last = performance.now();
    sound.stop();
    sound.start();
    sound.mix(showing, ['cut']);
    view('play');
    hud();
    action.focus({ preventScroll: true });
  }

  function home() {
    program.close();
    clearHold();
    showing = null;
    sound.stop();
    view('home');
    el('play').focus({ preventScroll: true });
  }

  function result() {
    clearHold();
    const won = showing.phase === 'won';
    label(el('result'), (showing.late ? 'Late show' : 'Row G · Seat 13') + '  /  ' +
      (won ? showing.time.toFixed(1) + ' seconds' : '3 shushes'));
    label(el('verdict'), won ? 'One chip down!' : 'You’re out!');
    label(el('reason'), won ? 'He leans in one last time. “Can I have one?”' :
      showing.level === 1 ? 'Save his second shush for the seal at 85%. Release and grab again while he’s shushing.' :
        'He heard the ' + (showing.progress < 1.4 ? 'bag rustle' : 'crunch') + '. Save it for a loud scene.');
    label(el('again'), won ? 'Play again' : 'Try again');
    if (won) el('late').hidden = el('other').hidden = false;
    label(el('other'), showing.late ? 'Regular show' : el('late').textContent);
    view('result');
    el('again').focus({ preventScroll: true });
  }

  function guide() {
    clearHold();
    const paused = root.dataset.view === 'play';
    label(el('program-title'), paused ? 'Intermission' : 'How to play');
    label(el('return'), paused ? 'Resume' : 'Got it');
    el('quit').hidden = !paused;
    program.showModal();
    el('return').focus({ preventScroll: true });
    program.scrollTop = 0;
  }

  function toggle() {
    sound.toggle();
    el('sound').setAttribute('aria-pressed', String(sound.enabled));
    el('sound').blur();
  }

  const blocked = () => program.open || games.open || history.open || document.hidden;
  const canPlay = () => showing && !showing.done && !blocked();

  function input(key, down) {
    if (!canPlay()) return;
    if (down) inputs.add(key);
    else inputs.delete(key);
    showing.hold(inputs.size > 0);
  }

  root.addEventListener('pointerdown', e => {
    if (!canPlay() || e.button !== 0 || (e.target.closest('button, a') && !action.contains(e.target))) return;
    e.preventDefault();
    root.setPointerCapture(e.pointerId);
    input(e.pointerId, true);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    root.addEventListener(event, e => input(e.pointerId, false));
  }
  root.addEventListener('contextmenu', e => { if (canPlay()) e.preventDefault(); });
  el('play').onclick = () => start();
  el('late').onclick = () => start(true);
  el('again').onclick = el('restart').onclick = () => start(showing.late);
  el('other').onclick = () => start(!showing.late);
  el('quit').onclick = el('back').onclick = home;
  el('help').onclick = el('pause').onclick = guide;
  el('sound').onclick = toggle;
  el('close').onclick = el('return').onclick = () => program.close();
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || blocked()) return;
    if (e.code === 'Space') {
      if (e.target.closest('button,a') && e.target !== action) return;
      e.preventDefault();
      if (!showing) start();
      else if (showing.done) start(showing.late);
      else input('space', true);
    }
    if (e.code === 'KeyM') toggle();
    if (e.code === 'KeyR' && showing) start(showing.late);
    if ((e.code === 'Escape' || e.code === 'KeyP') && canPlay()) {
      e.preventDefault();
      guide();
    }
  });
  window.addEventListener('keyup', e => {
    if (e.code === 'Space') input('space', false);
  });

  function syncPause() {
    clearHold();
    sound.pause(blocked());
    last = performance.now();
    dirty = true;
    if (canPlay()) action.focus({ preventScroll: true });
  }
  const observer = new MutationObserver(syncPause);
  for (const dialog of [program, games, history]) observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && showing && !showing.done && !history.open && !program.open) guide();
    syncPause();
  });
  window.addEventListener('blur', clearHold);
  new ResizeObserver(() => {
    projection.resize();
    dirty = true;
  }).observe(root);

  function frame(now) {
    requestAnimationFrame(frame);
    const idle = blocked() || root.dataset.view === 'result';
    const delta = (now - last) / 1000;
    if (!dirty && (idle || !showing && (projection.reduced.matches || delta < 1 / 30))) return;
    last = now;
    const dt = idle ? 0 : Math.max(0, Math.min(0.125, delta));
    elapsed += dt;
    if (showing && !idle) {
      if (!showing.done) {
        const events = showing.advance(dt);
        sound.mix(showing, events);
        if (events.includes('shush')) navigator.vibrate?.(showing.covered ? [45, 50, 80] : 55);
        if (events.includes('open') || events.includes('crunch')) navigator.vibrate?.(32);
        hud();
      } else {
        ending += dt;
        if (ending > (showing.phase === 'won' ? 0.65 : 1.35)) result();
      }
    }
    projection.draw(showing, elapsed, dt, ending);
    dirty = false;
  }

  view('home');
  el('play').disabled = false;
  label(el('play').querySelector('span'), 'Play');
  requestAnimationFrame(frame);
}
