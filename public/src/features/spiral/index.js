import { buildings, clamp, Lift } from './lift.js';
import { loadArt, Stairwell } from './scene.js';
import { controls } from './controls.js';
import { StairSounds } from './audio.js';

const numbers = ['I', 'II', 'III'];

function label(node, value) {
  if (node.firstChild.data !== value) node.firstChild.data = value;
}

function instruments(root) {
  const get = id => root.querySelector('#stair-' + id);
  const panel = get('controls'), target = get('target'), tip = get('tip');
  const zone = get('zone'), pin = get('pin'), ghost = get('ghost');
  const meter = get('gauge'), needle = get('needle');
  const home = get('home'), doors = get('doors');
  let floor;
  let low;

  function setup(s) {
    floor = -1;
    label(get('number'), numbers[s.level]);
    doors.replaceChildren(...s.doors.map(door => {
      const marker = document.createElement('i');
      marker.style.setProperty('--paint', door.color);
      return marker;
    }));
  }
  function update(s, guide, winding) {
    const entry = s.phase === 'entry';
    const fall = s.phase === 'fall';
    const index = entry ? s.home - 1 : s.home;
    const door = s.doors[index];
    const stop = door?.stop ?? s.building.roof;
    const margin = s.building.margin;
    if (index !== floor) {
      floor = index;
      low = s.doors[floor - 1]?.stop ?? 0;
      label(target, door ? door.shade + ' door' : 'Roof hatch');
      panel.style.setProperty('--paint', door?.color ?? '#ffdc91');
    }
    label(home, s.home + ' / ' + s.doors.length + ' home');
    for (let i = 0; i < doors.children.length; i++) {
      doors.children[i].classList.toggle('stair-home', i < s.home);
    }
    const start = Math.min(low - .5, s.position - .5);
    const end = stop + (door ? margin + 3.5 : .5);
    const percent = value => clamp((value - start) / (end - start)) * 100;
    const left = percent(stop - margin);
    zone.style.left = left + '%';
    zone.style.width = percent(stop + margin) - left + '%';
    pin.style.left = percent(s.position) + '%';
    ghost.style.left = percent(s.coast) + '%';
    ghost.toggleAttribute('hidden', !guide || !door || entry || fall);
    const release = guide && door && !entry && !fall && Math.abs(s.coast - stop) <= margin;
    panel.toggleAttribute('data-release', !!release);
    const strain = fall ? 1 : clamp(Math.max(s.strain, s.jolt * .68));
    needle.style.transform = 'rotate(' + (strain * 224 - 112) + 'deg)';
    const value = String(Math.round(strain * 100));
    if (meter.getAttribute('aria-valuenow') !== value) meter.setAttribute('aria-valuenow', value);
    panel.toggleAttribute('data-danger', fall || s.danger);
    let cue;
    if (fall) cue = 'Plop! Ease off early';
    else if (entry) cue = 'Welcome home!';
    else if (s.danger && s.speed < 0 && (!door || s.coast < stop - margin)) {
      cue = winding ? 'Too fast! Let go' : 'Let it coast';
    } else if (!door) cue = 'Hold Lift to escape';
    else if (s.dwell) cue = 'Stay still…';
    else if (release && winding) cue = 'Let go now!';
    else if (release) cue = 'Coasting…';
    else if (s.position > stop + margin) cue = s.speed > 0 ? 'Too far! Let go' : 'Back up gently';
    else if (s.aligned && s.speed && !s.danger) cue = 'Brake gently';
    else if (!guide) cue = s.danger ? 'Mind the jolt' : 'Match the step';
    else if (s.coast > stop + margin) cue = 'Too fast! Let go';
    else cue = winding ? 'Watch the marker' : 'Hold Lift';
    label(tip, cue);
  }
  return { setup, update };
}

export async function mountSpiral(root) {
  const get = id => root.querySelector('#stair-' + id);
  const canvas = get('scene');
  const manual = get('manual'), pause = get('rest'), directory = get('directory');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const historyButton = document.querySelector('#history-trigger');
  const gamesButton = root.querySelector('.games-button');
  const dialogs = [history, games, manual, pause, directory];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = new StairSounds();
  const panel = instruments(root);
  let level = 0, lift = null, guide = true, last = null;
  let frame = 0;
  const blocked = () => document.hidden || dialogs.some(dialog => dialog.open);
  const active = () => lift && lift.phase !== 'won' && !blocked();
  const playing = () => active() && lift.phase === 'turn';
  const scene = new Stairwell(canvas, await loadArt(), get('nav'), get('controls'));
  const input = controls(root, canvas, playing, shortcut);

  function resize() {
    if (!lift) return;
    scene.resize();
    scene.paint(lift, reduced.matches);
  }

  function loop(now) {
    frame = 0;
    if (!active()) return;
    const dt = last === null ? 0 : clamp((now - last) / 1000, 0, .1);
    last = now;
    const { direction, brake } = input.read(dt);
    const prior = Math.floor(lift.position * 2);
    lift.advance(dt, direction, brake);
    if (root.dataset.phase !== lift.phase) {
      root.dataset.phase = lift.phase;
      input.reset();
      if (lift.phase === 'won') win();
    }
    if (lift.phase === 'turn' && Math.floor(lift.position * 2) !== prior) {
      sound.play('turn', .8 + lift.strain * .35 + .08 * Math.sin(prior));
    }
    panel.update(lift, guide, direction !== 0);
    scene.paint(lift, reduced.matches);
    if (active()) frame = requestAnimationFrame(loop);
  }

  function sync() {
    input.reset();
    last = null;
    if (frame) cancelAnimationFrame(frame);
    frame = active() ? requestAnimationFrame(loop) : 0;
    sound.paused = blocked();
    sound.sync();
  }

  function start() {
    pause.close();
    lift = new Lift(level, event => sound.play(event));
    root.dataset.phase = lift.phase;
    get('out').hidden = true;
    get('current').textContent = lift.building.title;
    panel.setup(lift);
    panel.update(lift, guide, false);
    resize();
    sync();
    input.focus();
  }

  function win() {
    const { falls, home, building } = lift;
    get('finish').textContent = building.title;
    get('score').textContent = home + ' neighbors home. ' +
      (falls ? falls + (falls === 1 ? ' sit-down.' : ' sit-downs.') : 'Not a single sit-down!');
    get('next').textContent = level === buildings.length - 1 ? 'Play again' : 'Next building';
    get('out').hidden = false;
    get('next').focus({ preventScroll: true });
  }

  function lobby() {
    pause.close();
    lift = null;
    root.dataset.phase = 'title';
    get('out').hidden = true;
    sync();
    get('start').focus({ preventScroll: true });
  }

  function choose(i) {
    level = i;
    get('building').querySelector('b').textContent = numbers[i];
    get('building').querySelector('span').textContent = buildings[i].title;
    Array.from(get('options').children).forEach((button, index) => {
      button.setAttribute('aria-pressed', i === index);
    });
  }
  buildings.forEach((building, index) => {
    const button = document.createElement('button');
    const name = document.createElement('b');
    name.textContent = numbers[index] + '. ' + building.title;
    const summary = document.createElement('span');
    summary.textContent = building.stops.length + ' doors · ' + building.weight + ' momentum';
    button.append(name, summary);
    button.addEventListener('click', () => {
      choose(index);
      directory.close();
      get('start').focus({ preventScroll: true });
    });
    get('options').append(button);
  });
  choose(0);
  function shortcut(key) {
    if (pause.open && key === 'p') pause.close();
    else if (manual.open && key === 'h') manual.close();
    else if (blocked()) return false;
    else if (key === 'h') manual.showModal();
    else if (key === 'm') get('audio').click();
    else if (!lift && (key === 'enter' || key === ' ')) start();
    else if (!lift) return false;
    else if (key === 'r') start();
    else if (lift.phase === 'won' || lift.phase === 'pop') return false;
    else if (key === 'p' || key === 'escape') pause.showModal();
    else if (key === 'g') get('guide').click();
    else return false;
    return true;
  }

  get('start').addEventListener('click', start);
  get('building').addEventListener('click', () => directory.showModal());
  get('next').addEventListener('click', () => {
    choose((level + 1) % buildings.length);
    start();
  });
  get('retry').addEventListener('click', start);
  get('again').addEventListener('click', start);
  get('lobby').addEventListener('click', lobby);
  get('return').addEventListener('click', lobby);
  get('audio').addEventListener('click', e => {
    e.currentTarget.setAttribute('aria-pressed', sound.toggle());
    if (active() && input.pointer(e)) input.focus();
  });
  get('guide').addEventListener('click', e => {
    guide = !guide;
    e.currentTarget.setAttribute('aria-pressed', guide);
    if (input.pointer(e)) input.focus();
  });
  get('pause').addEventListener('click', () => pause.showModal());
  get('help').addEventListener('click', () => manual.showModal());
  for (const button of root.querySelectorAll('[data-stair-dismiss]')) {
    button.addEventListener('click', () => button.closest('dialog').close());
  }
  // Return pointer players to the wheel, keyboard players to their trigger.
  for (const [button, dialog] of [[historyButton, history], [gamesButton, games],
    [get('pause'), pause], [get('help'), manual]]) {
    let refocus = false;
    button.addEventListener('click', e => { refocus = input.pointer(e); });
    dialog.addEventListener('close', () => {
      if (refocus && active()) input.focus();
      refocus = false;
    });
  }
  const observer = new MutationObserver(sync);
  for (const dialog of dialogs) observer.observe(dialog, { attributeFilter: ['open'] });
  window.addEventListener('blur', input.reset);
  window.addEventListener('resize', resize);
  reduced.addEventListener('change', resize);
  document.addEventListener('visibilitychange', sync);
  sync();
  get('start').querySelector('span').textContent = 'Start climb';
  for (const id of ['start', 'building', 'help', 'audio']) get(id).disabled = false;
}
