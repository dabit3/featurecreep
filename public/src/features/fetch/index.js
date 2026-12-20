import { Flight, ROUND, clamp } from './flight.js';
import { Scene, loadArt } from './scene.js';
import { Sound } from './sound.js';

const steering = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 };

export async function mountFetch(root) {
  const el = id => root.querySelector('#af-' + id);
  const canvas = el('scene');
  const card = el('card');
  const touch = matchMedia('(pointer: coarse)');
  const sound = new Sound();
  const pressed = new Set();
  const scene = new Scene(canvas, await loadArt());
  const timer = el('clock');
  const count = el('count');
  const fake = el('fake');
  const hint = el('hint');
  let flight, frame, previous, finished;
  let pointer = null;

  function playing() {
    return flight && !flight.result && !card.open && !document.hidden;
  }

  function set(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function updateHud() {
    const deci = Math.ceil(flight.left * 10);
    set(timer.querySelector('span'), String(Math.floor(deci / 10)));
    set(timer.querySelector('small'), '.' + deci % 10);
    timer.classList.toggle('af-last', deci <= 100);
    timer.style.setProperty('--left', deci / (ROUND * 10));
    set(count.firstElementChild, String(flight.hits));
    set(count.lastElementChild, flight.hits === 1 ? 'Bounce' : 'Bounces');
    set(el('pace').firstElementChild, flight.speed.toFixed(2) + '×');
    fake.disabled = flight.used || !!flight.result;
    set(fake.querySelector('span'), flight.used ? 'Throw used' : 'Fake throw');
    let tip = '';
    if (flight.stage === 'fake') tip = 'He fell for it!';
    else if (flight.hits < 1 && flight.stage !== 'miss') {
      if (flight.aligned) tip = 'Hold there to bounce!';
      else tip = touch.matches ? 'Tap or drag to the gold ring' : 'Click or steer to the ring  ← →';
    } else if (flight.hits === 1 && flight.stage === 'away') tip = 'Center hits buy more time';
    set(hint, tip);
  }

  function clearInput() {
    pressed.clear();
    pointer = null;
    if (flight) {
      flight.vx = flight.direction = 0;
      flight.target = null;
    }
  }

  function home() {
    cancelAnimationFrame(frame);
    clearInput();
    flight = null;
    card.close();
    root.classList.remove('af-active');
    el('game').hidden = true;
    el('poster').hidden = el('head').hidden = el('cover').hidden = false;
    el('play').focus({ preventScroll: true });
  }

  function show(page) {
    cancelAnimationFrame(frame);
    clearInput();
    const result = page === 'won' || page === 'lost';
    el('rules').hidden = result;
    el('score').hidden = !result;
    el('back').hidden = page === 'help';
    el('close').hidden = result;
    card.dataset.page = page;
    el('heading').textContent = {
      help: 'How to play', pause: 'Time out!', won: 'Dinos saved!', lost: 'Good boy. Bad timing.',
    }[page];
    if (result) {
      el('summary').textContent = page === 'won'
        ? 'Extinction canceled. Buddy wants another round.'
        : 'Chicxulub hit Earth. The dinosaurs had a good run.';
      el('time').textContent = (Math.floor(flight.elapsed * 10) / 10).toFixed(1) + 's';
      el('bounces').textContent = flight.hits;
      el('perfect').textContent = flight.perfect;
      el('tip').textContent = page === 'won'
        ? flight.used ? 'That decoy was worth five whole seconds.' : 'And you still had your fake throw.'
        : flight.used ? 'Aim for the center to send the rock farther.'
          : 'About to miss? A fake throw buys you five seconds.';
    } else {
      el('steer').textContent = touch.matches ? 'Tap or drag to steer.' : 'Click, drag or use ← → or A / D to steer.';
      el('lure').textContent = touch.matches ? 'Tap Fake throw' : 'Hit Space or click Fake throw';
    }
    el('go').textContent = result ? 'Play again' : flight ? 'Resume' : 'Play';
    card.showModal();
    card.scrollTop = 0;
  }

  function tick(now) {
    if (card.open || !flight) return;
    const dt = Math.max(0, (now - previous) / 1000);
    previous = now;
    if (!flight.result) {
      flight.step(dt);
      for (const event of flight.events) {
        sound.play(event.name);
        scene.react(event, flight.elapsed);
      }
      flight.events.length = 0;
      updateHud();
      if (flight.result) finished = now;
    }
    scene.draw(flight, flight.result ? (now - finished) / 1000 : 0);
    if (flight.result && now - finished >= (scene.reduced ? 200 : 950)) {
      show(flight.result);
    } else {
      frame = requestAnimationFrame(tick);
    }
  }

  function go() {
    card.close();
    if (!flight || flight.result) {
      flight = new Flight();
      finished = 0;
      scene.reset();
      root.classList.add('af-active');
      el('poster').hidden = el('head').hidden = el('cover').hidden = true;
      el('game').hidden = false;
      sound.play('play');
    }
    canvas.focus({ preventScroll: true });
    previous = performance.now();
    scene.resize();
    tick(previous);
  }

  function pause() {
    if (flight && !flight.result && !card.open) show('pause');
  }

  function dismiss() {
    if (card.dataset.page === 'pause') go();
    else home();
  }

  function toggleSound() {
    sound.toggle();
    el('audio').setAttribute('aria-pressed', sound.enabled);
    if (playing()) canvas.focus({ preventScroll: true });
  }

  function feint() {
    if (playing() && flight.fake()) {
      canvas.focus({ preventScroll: true });
      updateHud();
    }
  }

  function aim(event) {
    if (!playing() || event.pointerId !== pointer) return;
    pressed.clear();
    flight.direction = 0;
    flight.target = clamp(scene.toLane(event.clientX), .08, .92);
  }

  canvas.addEventListener('pointerdown', event => {
    if (!playing() || pointer !== null || event.button !== 0) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    aim(event);
  });
  canvas.addEventListener('pointermove', aim);
  canvas.addEventListener('lostpointercapture', event => {
    if (pointer === event.pointerId) pointer = null;
  });
  canvas.addEventListener('contextmenu', event => event.preventDefault());

  function steer() {
    if (!playing()) return;
    flight.direction = Math.sign([...pressed].reduce((sum, key) => sum + steering[key], 0));
  }

  window.addEventListener('keydown', event => {
    const { code, target, altKey, metaKey, ctrlKey, repeat } = event;
    if (altKey || metaKey || ctrlKey || document.querySelector('dialog[open]')) return;
    if (code === 'KeyM' && !repeat) toggleSound();
    if (!playing()) return;
    if (Object.hasOwn(steering, code)) {
      event.preventDefault();
      pressed.add(code);
      flight.target = null;
      steer();
    } else if (!repeat && (code === 'KeyP' || code === 'Escape')) {
      event.preventDefault();
      pause();
    } else if (code === 'KeyF' || (code === 'Space' && !target.closest('button'))) {
      event.preventDefault();
      if (!repeat) feint();
    }
  });
  window.addEventListener('keyup', event => {
    if (pressed.delete(event.code)) steer();
  });
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('resize', () => {
    if (flight) {
      scene.resize();
      scene.draw(flight);
    }
  });
  card.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  el('audio').addEventListener('click', toggleSound);
  el('help').addEventListener('click', () => show('help'));
  el('pause').addEventListener('click', pause);
  el('close').addEventListener('click', dismiss);
  el('back').addEventListener('click', home);
  el('go').addEventListener('click', go);
  el('play').addEventListener('click', go);
  fake.addEventListener('click', feint);
  el('play').disabled = false;
  set(el('play').querySelector('span'), 'Play');
}
