import { Delivery, grade, routes, score } from './run.js';
import { createScene } from './scene.js';
import { radio } from './audio.js';

const saveName = 'featurecreep.delivery';
const minus = ['ArrowLeft', 'ArrowUp', 'a', 'w'];
const plus = ['ArrowRight', 'ArrowDown', 'd', 's'];

function record(index, points) {
  const key = saveName + '.' + index;
  try {
    const previous = Number(localStorage.getItem(key)) || 0;
    if (points > previous) localStorage.setItem(key, points);
    return Math.max(previous, points);
  } catch {
    return points;
  }
}

export async function mountDelivery(root) {
  const $ = id => root.querySelector('#dm-' + id);
  const canvas = $('space');
  const label = $('label');
  const squeeze = $('squeeze');
  const position = $('position');
  const path = position.parentElement;
  const meter = $('heat');
  const cue = $('cue');
  const sound = radio();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');
  const keys = new Set();
  const menus = document.querySelectorAll('dialog');
  const covered = () => document.querySelector('dialog[open]');
  let scene, index = 0, run, pointer, panel;
  let last = 0, accumulated = 0;

  function release() {
    pointer = null;
    keys.clear();
    squeeze.setAttribute('aria-pressed', 'false');
  }

  function show(name) {
    release();
    panel = name;
    const help = name === 'help';
    const result = name === 'result';
    const success = result && run.phase === 'delivered';
    $('id').textContent = help ? 'Handling notes' : 'Route 0' + (index + 1) + ' / ' + run.route.name;
    $('heading').textContent = help ? 'How to play' : result ? grade(run) : 'On hold';
    $('guide').hidden = !help;
    $('result').hidden = !result;
    $('close').hidden = result;
    $('retry').hidden = help || (result && !success);
    $('instructions').hidden = help || result;
    $('home').hidden = !run;
    if (success) $('go').textContent = index + 1 < routes.length ? 'Next delivery' : 'Start over';
    else $('go').textContent = help ? 'Got it' : result ? 'Try again' : 'Resume';
    if (!label.open) label.showModal();
    $('go').focus({ preventScroll: true });
  }

  function closePanel() {
    if (panel === 'help' && run) show('pause');
    else if (panel !== 'result') label.close();
  }

  function finish() {
    const success = run.phase === 'delivered';
    if (success) sound.play('delivered');
    $('note').textContent = success
      ? (index === routes.length - 1 ? 'All three routes complete. Mars arrived in one piece.' : 'One planet, signed for on the other side.')
      : run.crack === 'Overheated' ? 'Mars got too hot. Release between gaps to cool the crust.'
        : 'The third seal broke. Aim at the stamps and squeeze before the rocks.';
    $('intact').textContent = run.seals + ' / 3';
    $('stamps').textContent = run.stamps + ' / ' + run.gates.length;
    $('time').textContent = run.elapsed.toFixed(1) + 's';
    if (success) {
      const points = score(run);
      $('best').textContent = points + ' points · Best ' + record(index, points);
    }
    $('best').hidden = !success;
    show('result');
  }

  function start(i) {
    index = i;
    run = new Delivery(index);
    release();
    label.close();
    root.classList.add('dm-playing');
    $('cover').hidden = true;
    $('flight').hidden = $('pause').hidden = false;
    $('route').textContent = run.route.name;
    scene.resize(true);
    canvas.focus({ preventScroll: true });
    sound.play('start');
    last = 0;
    accumulated = 0;
    update();
  }

  function home() {
    release();
    label.close();
    run = null;
    root.classList.remove('dm-playing', 'dm-hot');
    $('cover').hidden = false;
    $('flight').hidden = $('pause').hidden = true;
    $('start').focus({ preventScroll: true });
    resize();
  }

  function pause() {
    if (run && !covered() && run.phase !== 'transit') show('pause');
  }

  function hint() {
    if (run.phase === 'ready') return 'Aim for the stamp. Hold to squeeze through.';
    if (run.phase === 'transit' || run.phase === 'delivered') return 'Through the wormhole!';
    if (run.flash > .19) return run.crack + ' · Seal broken';
    if (run.heat > .73) return 'Release to cool!';
    if (run.phase === 'dock') {
      if (!run.aligned) {
        const lower = run.mouth > run.lane;
        const arrow = scene.portrait ? (lower ? '→' : '←') : (lower ? '↓' : '↑');
        return 'Line up with the wormhole ' + arrow;
      }
      return run.fed > 0 ? 'Hold to push · ' + Math.floor(run.fed * 100) + '% through' : 'Hold to push Mars through!';
    }
    const gate = run.gates.find(g => g.at > run.distance - .18);
    if (!gate) return 'Line up with the wormhole';
    if (gate.at - run.distance < .43 && !gate.hit && !gate.stamped) {
      if (Math.abs(gate.lane - run.lane) > .1) return 'Aim for the gold stamp';
      if (run.radius > gate.gap) return 'Squeeze now!';
    }
    if (run.stamps && run.squeeze > .6 && gate.at - run.distance > .55) return 'Release to cool';
    return '';
  }

  function update() {
    const heat = Math.round(run.heat * 100);
    const progress = Math.round(run.progress * 100);
    if (meter.value !== heat) meter.value = heat;
    if (position.style.left !== progress + '%') {
      position.style.left = progress + '%';
      path.setAttribute('aria-valuenow', progress);
    }
    const count = run.stamps + ' / ' + run.gates.length;
    if ($('count').textContent !== count) $('count').textContent = count;
    const seals = $('seals');
    const intact = run.seals + ' of 3 seals intact';
    if (seals.getAttribute('aria-label') !== intact) {
      seals.setAttribute('aria-label', intact);
      [...seals.children].forEach((el, n) => el.classList.toggle('dm-lost', n >= run.seals));
    }
    const text = hint();
    if (text !== cue.textContent) cue.textContent = text;
    cue.classList.toggle('dm-warning', run.flash > .19 || run.heat > .73);
    root.classList.toggle('dm-hot', run.heat > .73);
  }

  $('how').onclick = $('instructions').onclick = () => show('help');
  $('close').onclick = closePanel;
  label.addEventListener('cancel', event => {
    event.preventDefault();
    closePanel();
  });
  $('sound').onclick = () => {
    $('sound').setAttribute('aria-pressed', sound.toggle());
    if (run) canvas.focus({ preventScroll: true });
  };
  $('pause').onclick = pause;
  $('go').onclick = () => {
    if (panel === 'result') start(run.seals ? (index + 1) % routes.length : index);
    else closePanel();
  };
  $('home').onclick = home;
  $('retry').onclick = () => start(index);
  $('start').onclick = () => start(0);

  scene = await createScene(canvas);
  function resize() {
    scene.resize(!!run);
    $('steer').textContent = (scene.portrait ? '↔' : '↕') + (coarse.matches ? ' Drag to steer' : ' Drag or arrows');
    scene.draw(run, 0, reduced.matches);
  }
  window.addEventListener('resize', () => {
    const portrait = scene.portrait;
    resize();
    if (portrait !== scene.portrait) release();
  });
  window.addEventListener('blur', () => { release(); pause(); });
  document.addEventListener('visibilitychange', () => {
    last = 0;
    if (document.hidden) pause();
  });
  for (const dialog of menus) {
    dialog.addEventListener('close', () => {
      if (run && !covered()) canvas.focus({ preventScroll: true });
    });
    new MutationObserver(() => {
      last = 0;
      release();
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }

  for (const el of [canvas, squeeze]) {
    el.addEventListener('pointerdown', event => {
      if (!run || pointer || covered() || event.button !== 0) return;
      event.preventDefault();
      el.setPointerCapture(event.pointerId);
      pointer = { id: event.pointerId, pos: scene.portrait ? event.clientX : event.clientY };
    });
    el.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer?.id) return;
      const pos = scene.portrait ? event.clientX : event.clientY;
      run.steer(run.target + (pos - pointer.pos) * 1.2 / scene.unit);
      pointer.pos = pos;
    });
    for (const type of ['pointercancel', 'lostpointercapture', 'pointerup']) {
      el.addEventListener(type, event => {
        if (event.pointerId === pointer?.id) pointer = null;
      });
    }
    el.addEventListener('contextmenu', event => { if (run) event.preventDefault(); });
  }

  window.addEventListener('keydown', event => {
    if (!run || event.ctrlKey || event.altKey || event.metaKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === 'r' && !event.repeat && (!covered() || (label.open && panel !== 'help'))) {
      start(index);
      return;
    }
    if (covered()) return;
    if (key === 'Escape' || key === 'p') {
      event.preventDefault();
      pause();
    } else if (minus.includes(key) || plus.includes(key) || key === ' ') {
      if (key === ' ' && event.target.closest('a,button') && event.target !== squeeze) return;
      event.preventDefault();
      keys.add(key);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    last = now;
    if (document.hidden || covered()) return;
    if (run) {
      const axis = Number(plus.some(k => keys.has(k))) - Number(minus.some(k => keys.has(k)));
      const held = !!pointer || keys.has(' ');
      if (String(held) !== squeeze.getAttribute('aria-pressed')) {
        squeeze.setAttribute('aria-pressed', held);
        sound.play(held ? 'press' : 'vent');
      }
      const { seals, stamps, heat, phase } = run;
      const step = 1 / 120;
      accumulated += dt;
      while (accumulated >= step) {
        run.step(step, axis, held);
        accumulated -= step;
      }
      if (run.seals < seals) {
        sound.play('crack');
        scene.sparkles(run, true);
      } else if (run.stamps > stamps) {
        sound.play('stamp');
        scene.sparkles(run, false);
      }
      if (run.heat > .73 && heat <= .73) sound.play('warning');
      if (run.phase !== phase) {
        if (run.phase === 'transit') sound.play('warp');
        if (run.phase === 'dock') sound.play('dock');
        if (run.phase === 'delivered' || run.phase === 'broken') finish();
      }
      update();
    }
    if (!reduced.matches || run || !dt) scene.draw(run, dt, reduced.matches);
  }

  resize();
  $('start').querySelector('span').textContent = 'Start delivery';
  $('start').disabled = false;
  requestAnimationFrame(frame);
}
