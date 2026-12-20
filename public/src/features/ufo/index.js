import { courses, Flight } from './flight.js';
import { loadArt, Yard } from './scene.js';
import { printResult } from './license.js';
import { Sound } from './sound.js';

function cue(run) {
  if (run.phase === 'aim') return run.aligned ? 'Steady…' : 'Aim at the gnome';
  if (run.phase === 'recover') return 'One more photo!';
  if (run.phase === 'expose' || run.phase === 'done') return 'Click!';
  if (!run.aligned) return 'Follow the gnome!';
  if (run.swerveTime !== null) return 'Hold that beam';
  if (run.windowOpen) return 'Swerve now!';
  return run.course.wind && run.time < run.course.timer - 1 ? 'Track the wind' : 'Wait for green';
}

function verdict(run) {
  const shot = run.shots.at(-1);
  if (!shot.sharp) return ['Fuzzy gnome', 'Center the beam on his hat and let it settle before the flash.'];
  if (!shot.blurred) return shot.error === null
    ? ['Caught on camera', 'The saucer is too sharp. Swerve when the marker reaches green.']
    : ['Too soon!', 'You stopped moving before the shutter opened. Wait for green, then swerve.'];
  if (run.course === courses[0]) return ['License issued!', 'Sharp gnome. Blurry saucer. Now try it in a crosswind.'];
  if (run.course === courses[1]) return ['Wind test passed!', 'Next, two neighbors have their phones out. Dodge both shutters.'];
  return ['Fully licensed!', 'Two photos, no proof. You’re cleared to fly in all weather.'];
}

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

export async function mountUfo(root) {
  const el = id => root.querySelector('#uf-' + id);
  const canvas = el('yard');
  const book = el('book');
  const flash = el('flash');
  const flight = el('flight');
  const swerve = el('swerve');
  const rail = el('rail');
  const meter = el('meter');
  const status = el('cue');
  const clock = el('clock');
  const counter = el('exposure');
  const sound = new Sound();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const art = await loadArt(['suburb', 'mobile', 'witness', 'saucer', 'gnome', 'gnome-rest', 'raise', 'orbit', 'coast', 'rain']);
  const yard = new Yard(canvas, art);
  const keys = new Set();
  let run = null;
  let pointer = null;
  let last = performance.now();
  let sceneTime = 0;
  let ready = false;
  let photo;
  let print;
  let reveal = 0;
  let dirty = true;
  let current = 0;

  function screen(name) {
    root.dataset.screen = name;
    el('opening').hidden = name !== 'title';
    el('pause').hidden = flight.hidden = name !== 'play';
    el('result').hidden = name !== 'result';
    dirty = true;
  }

  function hud() {
    const c = run.course;
    const aiming = run.phase === 'aim';
    const recovering = run.phase === 'recover';
    const now = run.windowOpen;
    if (now && !ready) {
      sound.play('ready');
      if (!reduced.matches) navigator.vibrate?.(24);
    }
    if (now !== ready) flight.dataset.now = now;
    ready = now;
    const miss = String(!aiming && !run.aligned);
    if (flight.dataset.miss !== miss) flight.dataset.miss = miss;
    setText(status, cue(run));
    const number = Math.min(c.shots, run.shots.length + 1);
    setText(counter, c.shots === 1 ? '' : 'Photo ' + number + ' / ' + c.shots);
    const disabled = run.phase !== 'lift' || run.swerveTime !== null;
    if (swerve.disabled !== disabled) swerve.disabled = disabled;
    const hide = aiming || recovering;
    if (meter.hidden !== hide) meter.hidden = hide;
    if (!meter.hidden) {
      rail.style.setProperty('--pointer', 100 * (1 - run.remaining / c.timer) + '%');
      setText(clock, run.remaining.toFixed(1) + 's');
    }
  }

  function resetInput() {
    pointer = null;
    keys.clear();
    last = performance.now();
  }

  function start(index) {
    book.close();
    resetInput();
    current = index;
    run = new Flight(courses[index]);
    photo = print = null;
    el('print').replaceChildren();
    screen('play');
    setText(el('class'), 'Class ' + run.course.grade + ' · ' + run.course.name);
    rail.style.setProperty('--zone', 100 * run.course.window / run.course.timer + '%');
    setText(el('steer span'), touch.matches ? 'Drag to steer' : 'Arrow keys or drag');
    flash.classList.remove('uf-fired');
    hud();
    yard.resize(run);
    canvas.focus({ preventScroll: true });
    sound.play('start');
  }

  function menu() {
    book.close();
    resetInput();
    run = photo = print = null;
    screen('title');
    yard.resize(null);
    el('start').focus({ preventScroll: true });
  }

  function result() {
    const passed = run.shots.at(-1).passed;
    const next = passed ? (current + 1) % courses.length : current;
    const [title, advice] = verdict(run);
    print = printResult(run, photo, art.orbit);
    el('print').replaceChildren(print);
    el('print').classList.toggle('uf-rejected', !passed);
    el('grade').textContent = 'Class ' + run.course.grade + ' · ' + run.course.name;
    el('verdict').textContent = title;
    el('advice').textContent = advice;
    el('again').textContent = !passed ? 'Try again' : next === 0 ? 'Fly again' : 'Next: ' + courses[next].name;
    el('again').onclick = () => start(next);
    el('retry').hidden = el('save').hidden = !passed;
    screen('result');
    el('verdict').focus({ preventScroll: true });
    sound.play(passed ? 'pass' : 'miss');
  }

  function showBook() {
    const playing = !!run;
    if (document.querySelector('dialog[open]') || run?.phase === 'done') return;
    resetInput();
    el('heading').textContent = playing ? 'Test paused' : 'How to fly';
    el('tests').hidden = playing;
    el('break').hidden = !playing;
    book.showModal();
    book.scrollTop = 0;
  }

  courses.forEach((c, i) => {
    const button = document.createElement('button');
    const tag = document.createElement('span');
    button.textContent = c.name;
    tag.textContent = 'Class ' + c.grade;
    button.append(tag);
    button.onclick = () => start(i);
    el('tests').append(button);
  });

  el('start').disabled = false;
  el('start').onclick = () => start(0);
  el('help').onclick = el('pause').onclick = showBook;
  el('resume').onclick = () => book.close();
  el('restart').onclick = el('retry').onclick = () => start(current);
  el('end').onclick = el('exit').onclick = menu;
  el('audio').hidden = typeof AudioContext === 'undefined';
  el('audio').onclick = () => {
    el('audio').setAttribute('aria-pressed', sound.toggle());
    if (run && !flight.hidden) canvas.focus({ preventScroll: true });
  };
  el('save').onclick = () => {
    const link = document.createElement('a');
    link.download = 'saucer-license-' + run.course.grade + '.png';
    link.href = print.toDataURL('image/png');
    link.click();
  };
  swerve.onpointerdown = event => {
    if (event.button === 0) {
      event.preventDefault();
      run.swerve();
    }
  };
  swerve.onclick = event => { if (event.detail === 0) run.swerve(); };
  canvas.onpointerdown = event => {
    if (flight.hidden || event.button !== 0 || pointer !== null) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    run.point(yard.aim(event.clientX));
  };
  canvas.onpointermove = event => {
    if (event.pointerId === pointer) run.point(yard.aim(event.clientX));
  };
  canvas.onlostpointercapture = event => {
    if (event.pointerId === pointer) pointer = null;
  };

  const steering = ['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'];
  document.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
    const code = event.code;
    if (code === 'KeyM' && !event.repeat && !el('audio').hidden) el('audio').click();
    if (code === 'KeyR' && run && !event.repeat) start(current);
    if (flight.hidden) {
      if (!event.target.closest('a, button') && !event.repeat && (code === 'Enter' || code === 'Space')) {
        event.preventDefault();
        el(run ? 'again' : 'start').click();
      }
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      event.preventDefault();
      if (!event.repeat) showBook();
    } else if (steering.includes(code)) {
      event.preventDefault();
      keys.add(code);
    } else if (code === 'Space' && (event.target === swerve || !event.target.closest('button, a'))) {
      event.preventDefault();
      if (!event.repeat) run.swerve();
    }
  });
  document.addEventListener('keyup', event => keys.delete(event.code));
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('close', () => {
      resetInput();
      if (!flight.hidden && !document.querySelector('dialog[open]')) canvas.focus({ preventScroll: true });
    });
  }
  window.addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => {
    resetInput();
    if (document.hidden && !flight.hidden) showBook();
  });
  window.addEventListener('resize', () => {
    yard.resize(run);
    dirty = true;
  });
  reduced.addEventListener('change', () => { dirty = true; });
  flash.addEventListener('animationend', () => flash.classList.remove('uf-fired'));

  function simulate(dt) {
    if (run.phase === 'done') {
      reveal -= dt;
      if (reveal <= 0) result();
      return;
    }
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    const remaining = Math.ceil(run.remaining);
    run.advance(dt, Number(right) - Number(left));
    if (run.phase === 'lift' && Math.ceil(run.remaining) < remaining) sound.play('tick');
    for (const event of run.events) {
      sound.play(event);
      if (event === 'click' && !reduced.matches) flash.classList.add('uf-fired');
      if (event === 'photo') {
        photo = yard.draw(run, sceneTime, reduced.matches, run.shots.at(-1));
        reveal = reduced.matches ? .1 : .36;
      }
    }
    run.events.length = 0;
    hud();
  }

  function frame(time) {
    const dt = Math.max(0, Math.min((time - last) / 1000, .1));
    last = time;
    if (!document.hidden && !document.querySelector('dialog[open]')) {
      sceneTime += dt;
      if (!flight.hidden) simulate(dt);
      if (dirty || !flight.hidden || (!run && !reduced.matches)) {
        yard.draw(run, sceneTime, reduced.matches);
        dirty = false;
      }
    }
    requestAnimationFrame(frame);
  }

  yard.resize(null);
  requestAnimationFrame(frame);
}
