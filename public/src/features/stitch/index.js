import { Flight, Hz, pullTime, stitches } from './flight.js';
import { loadArt } from './materials.js';
import { Scene } from './scene.js';
import { Strings } from './sound.js';

const calls = {
  early: ['Too early', 'Let the needle reach gold.', 'red'],
  late: ['Too late', 'Catch the next gold arc.', 'red'],
  perfect: ['Perfect', 'Right through the center.', 'blue'],
  stitch: ['Stitched', 'The rift draws closer.', 'blue'],
  slip: ['Slipped', 'Thread the last loop again.', 'red'],
};

function instruction(flight, feedback) {
  const { phase, target, locked, holding, clear, ending } = flight;
  if (phase === 'closing') return ending === 'core'
    ? ['Sealed', 'You stayed inside.', 'red'] : ['Sealed', 'You cleared the crust.', 'blue'];
  if (phase === 'pull') return clear
    ? ['Pull now!', 'Pull to escape.', 'blue'] : ['Wait…', 'Pull now to become the core.', 'red'];
  if (feedback && flight.time < feedback.until && !locked) return calls[feedback.name];
  if (phase === 'dive') return target.final
    ? ['Last loop', 'Wait for blue to escape.', 'gold'] : ['Threading', 'Through both eyes.', 'blue'];
  if (locked) return [holding ? 'Release!' : 'Tap now!', 'Aim for the diamond.', 'gold'];
  if (holding) return ['Aiming', 'Release in the gold arc.', ''];
  return ['Hold to aim', target.final ? 'Thread the last loop in gold.' : 'Release in the gold arc.', ''];
}

function label(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

const achievements = new Set();

function finish(root, flight) {
  const $ = id => root.querySelector('#sew-' + id);
  const core = flight.ending === 'core';
  achievements.add(flight.ending);
  try {
    const key = 'stitch-the-planet:endings';
    const saved = localStorage.getItem(key)?.split(',') ?? [];
    for (const name of saved) if (name === 'core' || name === 'escape') achievements.add(name);
    localStorage.setItem(key, [...achievements].join(','));
  } catch { /* Private play still remembers both endings until reload. */ }
  label($('fate'), core ? 'You became the core' : 'You made it out');
  label($('story'), core
    ? 'You pulled before you cleared the crust. Now every sunrise starts with you.'
    : 'One second was enough. The seam holds, and your needle is free.');
  label($('precision'), flight.accuracy + '%');
  label($('misses'), String(flight.misses));
  label($('endings'), achievements.size + ' / 2');
}

export async function mountStitch(root) {
  const $ = id => root.querySelector('#sew-' + id);
  const canvas = $('world');
  const scene = new Scene(canvas, $('frame'), await loadArt());
  const sounds = new Strings();
  const book = $('book');
  const shuttle = $('shuttle');
  const timer = $('clock');
  const touch = matchMedia('(pointer: coarse)');
  const dots = [...$('selvedge').children];
  const overlays = [book, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const paused = () => document.hidden || overlays.some(dialog => dialog.open);
  let view = 'cover';
  let flight, feedback, control;
  let clock = 0;
  let last = performance.now();
  let remainder = 0;
  let drawn = -Infinity;

  function cue(name, p) {
    scene.cue(name, p, flight.time);
    sounds.play(name, flight.target.index);
    if (name in calls) feedback = { name, until: flight.time + (name === 'slip' ? 2 : 1.16) };
    if (!scene.reduced.matches && ['perfect', 'stitch', 'clear', 'core', 'escape'].includes(name)) {
      navigator.vibrate?.(18);
    }
  }

  function updateHud() {
    const { marks, target, phase, closed } = flight;
    const count = Math.min(stitches, marks.length);
    label($('round'), target.final ? 'Final loop' : 'Stitch ' + (target.index + 1) + ' / ' + stitches);
    label($('seal'), Math.round(closed * 100) + '% sealed');
    dots.forEach((dot, i) => {
      dot.classList.toggle('sew-done', i < count);
      dot.classList.toggle('sew-here', i === count);
    });
    const [action, guide, signal] = instruction(flight, feedback);
    if (root.dataset.signal !== signal) root.dataset.signal = signal;
    label($('action'), action);
    label($('guide'), guide);
    let hint = '';
    if (phase === 'orbit') {
      if (flight.locked) hint = flight.centered ? 'Dead center' : 'In the arc';
      else hint = touch.matches ? 'Touch anywhere' : 'Space or mouse';
    } else if (phase === 'pull') {
      hint = flight.clear ? (touch.matches ? 'Tap anywhere' : 'Space or click') : 'Still inside';
    }
    label($('key'), hint);
    const hideTimer = phase !== 'pull';
    if (timer.hidden !== hideTimer) timer.hidden = hideTimer;
    if (!timer.hidden) timer.firstElementChild.style.left = (flight.age / pullTime * 100) + '%';
  }

  function resize(transition = false) {
    scene.resize(transition ? clock : undefined);
    drawn = -Infinity;
    scene.draw(view, flight, clock);
  }

  function show(next) {
    view = root.dataset.view = next;
    $('cover').hidden = view !== 'cover';
    $('ending').hidden = view !== 'end';
    $('hud').hidden = $('pause').hidden = view !== 'play';
    if (view === 'play') updateHud();
    resize(true);
    (view === 'play' ? canvas : view === 'end' ? $('again') : $('start')).focus({ preventScroll: true });
    last = performance.now();
    control = null;
    remainder = 0;
  }

  function start() {
    flight = new Flight(cue);
    feedback = null;
    scene.reset();
    sounds.play('launch');
    show('play');
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const elapsed = Math.max(0, Math.min(.25, (now - last) / 1000));
    last = now;
    if (paused()) return;
    clock += elapsed;
    if (view !== 'play' && (scene.reduced.matches || now - drawn < 1000 / 30)) return;
    if (view === 'play') {
      scene.pace(elapsed);
      remainder += elapsed;
      while (remainder >= 1 / Hz) {
        flight.step();
        scene.step(flight);
        remainder -= 1 / Hz;
        if (flight.phase === 'won') {
          finish(root, flight);
          show('end');
          return;
        }
      }
      updateHud();
    }
    scene.draw(view, flight, clock);
    drawn = now;
  }

  function cancel() {
    flight?.cancel();
    control = null;
  }

  function press(id) {
    if (view !== 'play' || paused() || control !== null) return;
    control = id;
    if (flight.phase === 'orbit') feedback = null;
    flight.press();
    updateHud();
  }

  function release(id) {
    if (control !== id || view !== 'play') return;
    control = null;
    if (paused()) return flight.cancel();
    flight.release();
    updateHud();
  }

  function openBook() {
    if (paused()) return;
    const playing = view === 'play';
    cancel();
    label($('book-title'), playing ? 'Orbit paused' : 'How to play');
    label($('return'), playing ? 'Resume' : 'Got it');
    $('restart').hidden = !playing;
    book.returnValue = '';
    book.showModal();
  }

  function audio() {
    sounds.toggle();
    $('audio').setAttribute('aria-pressed', String(sounds.on));
    if (view === 'play') canvas.focus({ preventScroll: true });
  }

  for (const surface of [canvas, shuttle]) {
    surface.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary || view !== 'play') return;
      event.preventDefault();
      surface.setPointerCapture(event.pointerId);
      canvas.focus({ preventScroll: true });
      press(event.pointerId);
    });
    surface.addEventListener('pointerup', event => release(event.pointerId));
    for (const name of ['pointercancel', 'lostpointercapture']) {
      surface.addEventListener(name, event => { if (control === event.pointerId) cancel(); });
    }
    surface.addEventListener('contextmenu', event => event.preventDefault());
  }
  shuttle.addEventListener('click', event => {
    if (event.detail === 0) {
      press('activate');
      release('activate');
    }
  });
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if (book.open && event.code === 'KeyP') return book.close();
    if (paused()) return;
    if (event.code === 'KeyM') return audio();
    if (view === 'play' && ['Escape', 'KeyP'].includes(event.code)) {
      event.preventDefault();
      openBook();
      return;
    }
    if (!['Space', 'Enter'].includes(event.code)) return;
    if (event.target !== shuttle && event.target.closest?.('button, a')) return;
    event.preventDefault();
    if (view === 'play') press(event.code);
    else start();
  });
  window.addEventListener('keyup', event => release(event.code));
  window.addEventListener('blur', () => {
    cancel();
    if (view === 'play') openBook();
  });
  const freeze = () => {
    if (paused()) cancel();
    last = performance.now();
    sounds.mute(paused());
  };
  const observer = new MutationObserver(freeze);
  for (const dialog of overlays) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', () => {
      if (dialog === book && book.returnValue === 'restart') start();
      else if (view === 'play' && !paused()) canvas.focus({ preventScroll: true });
    });
  }
  document.addEventListener('visibilitychange', freeze);
  $('help').addEventListener('click', openBook);
  $('pause').addEventListener('click', openBook);
  $('audio').addEventListener('click', audio);
  $('start').addEventListener('click', start);
  $('again').addEventListener('click', start);
  $('back').addEventListener('click', () => show('cover'));
  new ResizeObserver(() => resize()).observe(canvas);
  scene.reduced.addEventListener('change', () => resize());
  $('start').disabled = false;
  label($('start'), 'Enter orbit');
  requestAnimationFrame(animate);
}
