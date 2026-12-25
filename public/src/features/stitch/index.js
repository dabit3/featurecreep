import { Flight, Hz, pullTime } from './flight.js';
import { Journey } from './journey.js';
import { loadArt } from './materials.js';
import { planets } from './planets.js';
import { Scene } from './scene.js';
import { Strings } from './sound.js';

const calls = {
  early: ['Too early', 'Let the needle reach gold.', 'red'],
  late: ['Too late', 'Catch the next gold arc.', 'red'],
  perfect: ['Perfect', 'Right through the center.', 'blue'],
  stitch: ['Stitched', 'The rift draws closer.', 'blue'],
  slip: ['Slipped', 'Thread the last loop again.', 'red'],
  burn: ['Scorched', 'Avoid the red spikes.', 'red'],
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
  if (flight.blocked) return ['Danger', 'Stay clear of red.', 'red'];
  const guide = target.final ? 'Thread the last loop in gold.'
    : target.index === 0 && !holding ? flight.planet.tip : 'Release in the gold arc.';
  return [holding ? 'Aiming' : 'Hold to aim', guide, ''];
}

function label(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function finish($, journey, flight) {
  journey.finish(flight);
  const core = flight.ending === 'core';
  const next = planets[flight.level + 1];
  label($('saved'), next ? flight.planet.name + ' saved' : 'All ten worlds saved');
  label($('next'), next ? 'Next · ' + next.name : 'Star chart');
  label($('fate'), core ? 'You became the core' : 'You made it out');
  label($('story'), core
    ? 'You pulled before you cleared the crust. Now every sunrise starts with you.'
    : 'One second was enough. The seam holds, and your needle is free.');
  label($('precision'), flight.accuracy + '%');
  label($('misses'), String(flight.misses));
  label($('endings'), journey.endings.size + ' / 2');
}

export async function mountStitch(root) {
  const $ = id => root.querySelector('#sew-' + id);
  const canvas = $('world');
  const base = await loadArt();
  const scene = new Scene(canvas, $('frame'), base);
  const journey = new Journey();
  const sounds = new Strings();
  const book = $('book');
  const chart = $('atlas');
  const shuttle = $('shuttle');
  const timer = $('clock');
  const touch = matchMedia('(pointer: coarse)');
  const dots = $('selvedge');
  const overlays = [book, chart, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const paused = () => document.hidden || overlays.some(dialog => dialog.open);
  let view = 'cover';
  let loading = false;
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
    const { marks, target, phase, closed, stitches } = flight;
    const count = Math.min(stitches, marks.length);
    label($('round'), target.final ? 'Final loop' : 'Stitch ' + (target.index + 1) + ' / ' + stitches);
    label($('seal'), Math.round(closed * 100) + '% sealed');
    if (dots.dataset.count !== String(count)) {
      dots.dataset.count = count;
      Array.from(dots.children).forEach((dot, i) => {
        dot.classList.toggle('sew-done', i < count);
        dot.classList.toggle('sew-here', i === count);
      });
    }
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
    $('loading').hidden = true;
    $('cover').hidden = view !== 'cover';
    $('ending').hidden = view !== 'end';
    $('hud').hidden = $('pause').hidden = view !== 'play';
    if (view === 'play') updateHud();
    if (view === 'cover') {
      scene.art = base;
      setDestination();
    }
    resize(true);
    (view === 'play' ? canvas : view === 'end' ? $('next') : $('start')).focus({ preventScroll: true });
    last = performance.now();
    control = null;
    remainder = 0;
  }

  function setDestination() {
    journey.refresh();
    const saved = journey.scores.length;
    label($('start'), saved === planets.length ? 'Choose planet' :
      saved ? 'Continue · ' + planets[saved].name : 'Enter orbit');
    label($('chart'), saved ? 'Star chart · ' + saved + '/' + planets.length : 'Star chart');
  }

  function openChart() {
    if (paused() || loading) return;
    journey.refresh();
    label($('progress'), journey.scores.length + ' / ' + planets.length + ' worlds saved');
    $('worlds').replaceChildren(...planets.map((planet, i) => {
      const button = document.createElement('button');
      const name = document.createElement('strong');
      name.textContent = (i + 1) + '. ' + planet.name;
      const state = document.createElement('span');
      const score = journey.scores[i];
      button.disabled = i > journey.scores.length;
      state.textContent = button.disabled ? 'Locked' : score === undefined ? 'Enter orbit' : score + '% best';
      button.style.setProperty('--slot', i);
      button.value = String(i);
      button.append(name, state);
      return button;
    }));
    chart.returnValue = '';
    chart.showModal();
  }

  function advance() {
    const level = view === 'end' ? flight.level + 1 : journey.scores.length;
    if (level === planets.length) openChart();
    else start(level);
  }

  async function start(level) {
    if (loading || level > journey.scores.length || !planets[level]) return;
    const planet = planets[level];
    if (scene.art.planet !== planet) {
      loading = true;
      label($('loading'), 'Entering ' + planet.name + '…');
      $('loading').hidden = false;
      try {
        scene.art = level === 0 ? base : { ...base, ...await loadArt(planet) };
      } catch {
        label($('loading'), 'Could not load ' + planet.name + '. Try again.');
        return;
      } finally {
        loading = false;
      }
    }
    flight = new Flight(cue, level);
    label($('planet'), (level + 1) + ' / ' + planets.length + ' · ' + planet.name);
    dots.replaceChildren(...planet.rows.map(() => document.createElement('i')));
    delete dots.dataset.count;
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
        if (control !== null && flight.phase === 'orbit' && !flight.holding) flight.press();
        scene.step(flight);
        remainder -= 1 / Hz;
        if (flight.phase === 'won') {
          finish($, journey, flight);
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
    if (paused() || loading) return;
    const playing = view === 'play';
    cancel();
    label($('book-title'), playing ? 'Orbit paused' : 'How to play');
    label($('return'), playing ? 'Resume' : 'Got it');
    $('options').hidden = !playing;
    book.returnValue = '';
    book.showModal();
  }

  function audio() {
    sounds.toggle(paused());
    $('audio').setAttribute('aria-pressed', String(sounds.on));
    if (view === 'play' && !paused()) canvas.focus({ preventScroll: true });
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
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    const action = key === ' ' || key === 'enter';
    if (event.repeat) {
      if (action) event.preventDefault();
      return;
    }
    if (book.open && key === 'p') return book.close();
    if (book.open && key === 'm') return audio();
    if (paused()) return;
    if (key === 'm') return audio();
    if (view === 'play' && ['escape', 'p'].includes(key)) {
      event.preventDefault();
      openBook();
      return;
    }
    if (!action) return;
    if (event.target !== shuttle && event.target.closest?.('button, a')) return;
    event.preventDefault();
    if (view === 'play') press(event.code);
    else advance();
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
  let pointerOverlay = false;
  for (const opener of [root.querySelector('.games-button'), document.querySelector('#history-trigger')]) {
    opener.addEventListener('click', event => { pointerOverlay = event.detail > 0; });
  }
  for (const dialog of overlays) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', () => {
      if (dialog === book && book.returnValue === 'restart') start(flight.level);
      else if (dialog === book && book.returnValue === 'title') show('cover');
      else if (dialog === chart && chart.returnValue) start(Number(chart.returnValue));
      else if ((dialog === book || pointerOverlay) && view === 'play' && !paused()) {
        canvas.focus({ preventScroll: true });
      }
    });
  }
  document.addEventListener('visibilitychange', freeze);
  function toolbar(button, activate) {
    let lastTap = -Infinity;
    button.addEventListener('touchend', event => {
      const { clientX, clientY } = event.changedTouches[0];
      if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
      event.preventDefault();
      lastTap = event.timeStamp;
      activate();
    }, { passive: false });
    button.addEventListener('click', event => {
      if (event.detail && event.timeStamp - lastTap < 500) return;
      activate();
    });
  }
  toolbar($('pause'), openBook);
  toolbar($('audio'), audio);
  $('help').addEventListener('click', openBook);
  $('chart').addEventListener('click', openChart);
  $('start').addEventListener('click', advance);
  $('next').addEventListener('click', advance);
  $('again').addEventListener('click', () => start(flight.level));
  $('back').addEventListener('click', () => { if (!loading) show('cover'); });
  new ResizeObserver(() => resize()).observe(canvas);
  scene.reduced.addEventListener('change', () => resize());
  $('start').disabled = false;
  setDestination();
  requestAnimationFrame(animate);
}
