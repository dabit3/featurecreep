import { Journey, LAND, SPLASH, STEP, TIDE } from './journey.js';
import { loadArt, Scene } from './scene.js';
import { steering } from './steer.js';
import { Chimes } from './chimes.js';

const words = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};

export async function mountReflection(root) {
  const el = name => root.querySelector('#mr-' + name);
  const canvas = el('world');
  const book = el('book');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = new Chimes();
  const dialogs = [book, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const paused = () => document.hidden || dialogs.some(dialog => dialog.open);
  const active = () => !['result', 'pool'].includes(game.phase);
  const endings = new Set();
  let game = new Journey();
  let best = Infinity;
  try {
    for (const name of ['tear', 'blink']) {
      if (localStorage.getItem('reflection-' + name)) endings.add(name);
    }
    best = Number(localStorage.getItem('reflection-tide')) || Infinity;
  } catch { /* Keep discoveries for this visit. */ }

  function showBook() {
    if (paused()) return;
    words(el('heading'), active() ? 'Paused' : 'Two ways home');
    words(el('back'), active() ? 'Resume' : 'Back to the pool');
    el('restart').hidden = !active();
    el('challenge').hidden = !game.tide && !endings.size;
    book.showModal();
  }
  el('guide').onclick = showBook;
  el('pause').onclick = showBook;
  el('close').onclick = () => book.close();
  el('back').onclick = () => game.phase === 'result' ? restart() : book.close();
  book.onclick = event => {
    if (event.target !== book) return;
    const rect = book.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) book.close();
  };

  const scene = new Scene(canvas, await loadArt());
  const steeringNow = () => game.phase === 'roll' && !game.closing && !paused();
  const inputs = steering(canvas, el('left'), el('right'), steeringNow);
  let time = 0;
  let previous = 0;
  let bank = 0;
  let panel = '';
  let dirty = true;
  const draw = () => scene.draw(game, time, motion.matches);
  const pulse = ms => {
    if (!motion.matches) navigator.vibrate?.(ms);
  };

  function result() {
    const { ending, elapsed, tide } = game;
    const caught = ending === 'tear';
    const blink = ending === 'blink';
    if (caught || blink) {
      endings.add(ending);
      if (caught && tide) best = Math.min(best, elapsed);
      try {
        localStorage.setItem('reflection-' + ending, '1');
        if (best < Infinity) localStorage.setItem('reflection-tide', String(best));
      } catch { /* Session only. */ }
    }
    words(el('count'), tide ? 'High tide' : endings.size + ' / 2 ways home');
    words(el('ending'), caught ? 'Earth in a tear' : blink ? 'In a blink' : 'Daybreak');
    let detail;
    if (caught) {
      detail = tide ? `Home in ${elapsed.toFixed(2)}s. Best: ${best.toFixed(2)}s.`
        : 'You brought the whole world back in a drop of water.';
    } else if (blink) {
      detail = tide ? 'You made it home. Can you bring Earth back before dawn?'
        : 'Your eyes open by the pool. Even your boots are dry.';
    } else {
      detail = 'The tide took the reflection. Try catching Earth as it turns.';
    }
    words(el('after'), detail);
    words(el('again'), tide ? 'Retry high tide' : 'Jump again');
    words(el('tide'), tide ? 'Untimed jump' : 'High tide · 18s');
    el('again').focus({ preventScroll: true });
  }

  function update() {
    const { phase, closing, eyes, charged, picked, tide } = game;
    if (root.dataset.phase !== phase) {
      root.dataset.phase = phase;
      panel = '';
      inputs.clear();
      el('cover').hidden = phase !== 'pool';
      el('guide').hidden = active();
      el('pause').hidden = !active();
      el('skip').hidden = !game.diving;
      el('flight').hidden = phase !== 'roll';
      el('end').hidden = phase !== 'result';
      if (phase === 'result') result();
      if (phase === 'roll') sound.chord([1175, 880]);
      if (phase === 'catch') {
        sound.chord([294, 440, 587, 740, 880, 1175]);
        pulse(44);
      }
    }
    if (phase !== 'roll') return;

    const closed = eyes === 1;
    if (tide && !closing) words(el('time'), (TIDE - game.elapsed).toFixed(1) + 's');
    const next = closing ? closed ? 'closed' : 'closing' : String(picked.length);
    if (panel === next) return;
    panel = next;
    el('flight').toggleAttribute('data-closed', closing);
    el('task').hidden = closing;
    el('left').hidden = el('right').hidden = closing;
    el('eye').hidden = closing && !closed;
    words(el('eye').querySelector('span'), closed ? 'Open eyes' : 'Close eyes');
    el('time').hidden = !tide || closing;
    const status = charged ? 'Fit Earth in the tear' : 'Tilt the Moon';
    const tip = charged ? 'Let go to brake. Keep Earth inside.'
      : picked.length ? 'Roll through the remaining stars.' : 'Hold left or right to collect three stars.';
    words(el('objective'), status);
    words(el('instruction'), tip);
    [...el('progress').children].forEach((star, i) => star.classList.toggle('lit', i < picked.length));
  }

  function jump(tide = false) {
    game.jump(tide);
    sound.note(294, .44, .063, 0, 660);
    pulse(10);
    update();
    dirty = true;
  }
  function restart() {
    book.close();
    game = new Journey();
    update();
    dirty = true;
  }
  function blink() {
    if (game.phase !== 'roll' || (game.closing && game.eyes !== 1)) return;
    inputs.clear();
    if (game.closing) sound.chord([440, 587, 880]);
    else sound.note(392, .74, .06, 0, 147);
    game.blink();
    update();
    dirty = true;
  }
  function toggleSound() {
    sound.toggle();
    el('audio').setAttribute('aria-pressed', sound.enabled);
  }

  el('jump').disabled = false;
  words(el('jump').querySelector('span'), 'Jump into the pool');
  el('jump').onclick = () => jump();
  el('again').onclick = () => jump(game.tide);
  el('tide').onclick = () => jump(!game.tide);
  el('eye').onclick = blink;
  el('restart').onclick = restart;
  el('audio').onclick = toggleSound;
  el('skip').onclick = () => {
    game.skip();
    update();
    dirty = true;
  };
  canvas.onclick = () => {
    if (game.phase === 'pool') jump();
    else if (game.eyes === 1) blink();
  };

  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (book.open && active()) {
      if (event.code === 'KeyP') book.close();
      else if (event.code === 'KeyR') restart();
      return;
    }
    if (paused()) return;
    if (event.code === 'KeyM') toggleSound();
    else if (event.code === 'KeyR') restart();
    else if ((event.code === 'Escape' || event.code === 'KeyP') && active()) {
      event.preventDefault();
      showBook();
    } else if (event.code === 'KeyB') blink();
    else if (event.code === 'Space' || event.code === 'Enter') {
      if (event.target.matches('button:focus-visible, a:focus-visible')) return;
      event.preventDefault();
      if (!active()) jump(game.tide);
      else if (game.diving) el('skip').click();
      else blink();
    }
  });

  function freeze() {
    inputs.clear();
    previous = 0;
    sound.pause(paused());
  }
  function blur() {
    if (active() && !paused()) showBook();
    freeze();
  }
  const observer = new MutationObserver(freeze);
  for (const dialog of dialogs) observer.observe(dialog, { attributeFilter: ['open'] });
  window.addEventListener('blur', blur);
  document.addEventListener('visibilitychange', freeze);
  new ResizeObserver(() => {
    scene.resize();
    inputs.clear();
    draw();
  }).observe(canvas);
  motion.onchange = () => { dirty = true; };

  function advance(dt) {
    const direction = steeringNow() ? inputs.read(dt) : 0;
    const { phase, age, impact } = game;
    const points = game.picked.length;
    bank += dt;
    while (bank >= STEP) {
      game.tick(direction, motion.matches);
      bank -= STEP;
    }
    if (phase === 'jump' && age < SPLASH && game.age >= SPLASH) {
      sound.splash();
      pulse(25);
    }
    if (phase === 'fall' && age < LAND && game.age >= LAND) {
      sound.note(128, .51, .22, 0, 34);
      pulse(31);
    }
    if (game.picked.length > points) {
      sound.chord([[440, 660], [587, 880], [740, 1109]][points]);
      pulse(17);
    } else if (impact !== game.impact) {
      sound.note(131, .18, .062);
      pulse(8);
    }
    update();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (paused()) return;
    const delta = previous ? now - previous : 0;
    if (!dirty && previous && delta < (active() ? 1000 / 90 : 32)) return;
    previous = now;
    const dt = Math.min(.1, delta * .001);
    if (motion.matches && !active() && !dirty) return;
    time += dt;
    advance(dt);
    draw();
    dirty = false;
  }
  requestAnimationFrame(frame);
}
