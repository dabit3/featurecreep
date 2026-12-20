import { missions, newSignal, Rescue } from './rescue.js';
import { aimIn } from './flight.js';
import { loadArt } from './optics.js';
import { Scene, orbitMap } from './scene.js';
import { screen, panelContent } from './display.js';
import { Radio } from './radio.js';

const storageKey = 'featurecreep:outrun:best:1';
const directions = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];

function bestRuns() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Private browsing */ }
  return missions.map((_, i) => [1, 2, 3].includes(saved?.[i]) ? saved[i] : 0);
}

export async function mountOutrun(root) {
  const $ = selector => root.querySelector(selector);
  const title = $('#ot-title');
  const panel = $('#ot-panel');
  const board = $('#ot-board');
  const start = $('#ot-start');
  const pause = $('#ot-pause');
  const sound = $('#ot-sound');
  const radio = new Radio();
  const scores = bestRuns();
  const scene = new Scene($('#ot-space'), await loadArt());
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Set();
  let rescue = null;
  let field, arena, pointer, aim;
  let time = 0;
  let elapsed = 0;
  let jump = 0;
  let previous = 0;
  let dirty = true;
  let paused = false;

  function clearInput() {
    pointer = aim = null;
    keys.clear();
  }

  function measure() {
    dirty = true;
    if (!arena) return;
    const box = arena.getBoundingClientRect();
    const origin = scene.canvas.getBoundingClientRect();
    field = { x: box.left - origin.left, y: box.top - origin.top, w: box.width, h: box.height };
    if (rescue.stage === 'chart') {
      const positions = orbitMap(field, rescue.signal.present.length);
      arena.querySelectorAll('.ot-moon').forEach((button, i) => {
        const { x, y, diameter } = positions[i];
        button.style.left = x - field.x + 'px';
        button.style.top = y - field.y + 'px';
        button.style.width = diameter + 'px';
      });
    }
  }

  const resize = new ResizeObserver(entries => {
    if (entries.some(entry => entry.target === root)) scene.resize();
    measure();
  });
  resize.observe(root);

  function display() {
    clearInput();
    const stage = rescue?.stage ?? 'title';
    if (arena) resize.unobserve(arena);
    root.dataset.stage = stage;
    title.hidden = !!rescue;
    board.hidden = !rescue;
    pause.hidden = !rescue || ['rescued', 'lost'].includes(stage);
    board.innerHTML = rescue ? screen(rescue, scores) : '';
    arena = $('.ot-field');
    if (arena) resize.observe(arena);
    const completed = scores.filter(Boolean).length;
    start.textContent = completed && completed < scores.length ? 'Continue' : 'Start rescue';
    elapsed = 0;
    measure();
    if (rescue) board.focus({ preventScroll: true });
    if (stage === 'flight') instruments();
    else radio.engine(0);
  }

  function openPanel(page) {
    $('#ot-pages').innerHTML = panelContent(page, rescue, scores);
    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    panel.querySelector('[data-command], [data-mission]').focus({ preventScroll: true });
  }

  function suspend() {
    paused = document.hidden || !!document.querySelector('dialog[open]');
    radio.pause(paused);
    clearInput();
    previous = 0;
    dirty = true;
  }

  for (const dialog of [panel, document.querySelector('#games-menu'), document.querySelector('#history-dialog')]) {
    new MutationObserver(suspend).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  document.addEventListener('visibilitychange', suspend);
  window.addEventListener('blur', () => {
    clearInput();
    if (!paused && rescue?.stage === 'flight') openPanel('pause');
  });

  function begin(index) {
    panel.close();
    jump = 0;
    delete root.dataset.warp;
    rescue = new Rescue(newSignal(index));
    display();
    radio.ping(392);
  }

  function select(distance) {
    rescue.selected = distance;
    for (const button of board.querySelectorAll('[data-exit]')) {
      button.setAttribute('aria-pressed', Number(button.dataset.exit) === distance);
    }
    $('#ot-reading').textContent = 'See ' + distance + ' min ago';
    $('[data-command="jump"]').disabled = false;
    radio.ping(360 + distance * 9);
  }

  function choose(id) {
    rescue.choose(id);
    display();
    if (rescue.stage === 'flight') radio.chime();
    else radio.miss();
  }

  function command(action) {
    if (action === 'jump') {
      if (jump || !rescue || $('[data-command="jump"]')?.disabled) return;
      jump = .001;
      root.dataset.warp = '';
      radio.jump();
    } else if (action === 'home') {
      panel.close();
      rescue = null;
      jump = 0;
      delete root.dataset.warp;
      display();
      start.focus();
    } else if (action === 'close') {
      panel.close();
    } else if (action === 'restart') {
      begin(rescue.signal.index);
    } else if (action === 'retry') {
      rescue.startFlight();
      display();
    } else if (action === 'sound') {
      radio.toggle();
      sound.setAttribute('aria-pressed', radio.enabled);
    } else if (action === 'start') {
      begin(Math.max(0, scores.findIndex(score => !score)));
    } else if (['missions', 'pause', 'help'].includes(action)) {
      openPanel(action);
    }
  }

  root.addEventListener('click', event => {
    if (event.target === panel) {
      const bounds = panel.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) panel.close();
      return;
    }
    const button = event.target.closest('button');
    if (!button || button.disabled || (jump && board.contains(button))) return;
    radio.activate();
    const { exit, mission, moon, command: action } = button.dataset;
    if (exit !== undefined) select(Number(exit));
    else if (mission !== undefined) begin(Number(mission));
    else if (moon !== undefined) choose(Number(moon));
    else command(action || button.id.slice(3));
  });

  function point(event) {
    const { left, top } = scene.canvas.getBoundingClientRect();
    aim = aimIn(field, event.clientX - left, event.clientY - top);
  }
  board.addEventListener('pointerdown', event => {
    if (rescue?.stage !== 'flight' || !event.isPrimary || event.button !== 0 || paused) return;
    event.preventDefault();
    board.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    point(event);
  });
  root.addEventListener('pointermove', event => {
    if (!rescue && !reduced.matches) {
      scene.pan.x = (event.clientX / scene.w - .5) * 2;
      scene.pan.y = (event.clientY / scene.h - .5) * 2;
    } else if (pointer === event.pointerId) point(event);
  });
  board.addEventListener('lostpointercapture', () => { pointer = null; });

  document.addEventListener('keydown', event => {
    if (event.metaKey || event.altKey || event.ctrlKey || paused) return;
    const { code, target } = event;
    if (rescue?.stage === 'flight' && directions.includes(code)) {
      event.preventDefault();
      aim = null;
      keys.add(code);
      return;
    }
    if (event.repeat) return;
    if (code === 'Escape' && !pause.hidden) {
      event.preventDefault();
      openPanel('pause');
      return;
    }
    if (code === 'KeyM') {
      command('sound');
      return;
    }
    if (jump) return;
    if (!rescue) {
      if (code === 'Enter' && target === document.body) start.click();
      return;
    }
    if (code === 'KeyR') {
      if (rescue.stage === 'lost') command('retry');
      else command('restart');
      return;
    }
    const index = Number(event.key) - 1;
    const { exits, present } = rescue.signal;
    if (['search', 'track'].includes(rescue.stage)) {
      if (exits[index]) {
        radio.activate();
        select(exits[index]);
        board.focus();
        return;
      }
      if (code === 'ArrowLeft' || code === 'ArrowRight') {
        event.preventDefault();
        const pos = exits.indexOf(rescue.selected);
        const next = pos < 0 ? (code === 'ArrowRight' ? 0 : exits.length - 1)
          : (pos + (code === 'ArrowRight' ? 1 : -1) + exits.length) % exits.length;
        select(exits[next]);
        board.focus();
        return;
      }
    }
    if (rescue.stage === 'chart' && present[index] !== undefined && !rescue.ruledOut.has(present[index])) {
      choose(present[index]);
      return;
    }
    if ((code === 'Enter' || code === 'Space') && (target === board || target.matches('[data-exit][aria-pressed="true"]'))) {
      event.preventDefault();
      if (rescue.stage === 'lost' || rescue.stage === 'rescued') board.querySelector('.ot-primary')?.click();
      else $('[data-command="jump"]')?.click();
    }
  });
  document.addEventListener('keyup', event => keys.delete(event.code));

  function instruments() {
    const f = rescue.flight;
    const remaining = f.signal.course.length;
    const text = f.final ? 'Pilot located' : 'Beacons  ' + f.caught + ' / ' + remaining + '   ·   Misses  ' + f.missed + ' / 3';
    const instruction = f.towing ? 'Lifting pilot aboard' : f.final ? 'Hover over the pilot to lift them aboard'
      : f.flash < 0 ? 'Missed! Line up for another pass' : f.aligned ? 'Hold here until the ring arrives'
        : 'Steer into the beacon before time runs out';
    if ($('#ot-beacons').textContent !== text) $('#ot-beacons').textContent = text;
    if ($('#ot-guidance').textContent !== instruction) $('#ot-guidance').textContent = instruction;
    const bar = $('.ot-flight-time i');
    bar.style.transform = 'scaleX(' + (f.towing ? 1 : 1 - f.progress) + ')';
    bar.style.background = f.aligned ? 'var(--signal)' : 'var(--accent)';
  }

  function fly(dt) {
    scene.pace(dt);
    const down = (a, b) => Number(keys.has(a) || keys.has(b));
    const x = down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA');
    const y = down('ArrowDown', 'KeyS') - down('ArrowUp', 'KeyW');
    const { caught, missed, towing } = rescue.flight;
    rescue.step(dt, { x, y, aim });
    const f = rescue.flight;
    if (rescue.stage === 'rescued') {
      const { index } = rescue.signal;
      bestRuns().forEach((best, i) => { scores[i] = Math.max(best, scores[i]); });
      scores[index] = Math.max(rescue.score, scores[index]);
      try { localStorage.setItem(storageKey, JSON.stringify(scores)); } catch { /* Session only */ }
      radio.chime();
      display();
    } else if (rescue.stage === 'lost') {
      radio.miss();
      display();
    } else {
      if (f.caught > caught) radio.ping(1080);
      if (f.missed > missed) radio.miss();
      if (f.towing && !towing) radio.chime();
      radio.engine(.35 + .21 * Math.hypot(f.vx, f.vy));
      instruments();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const flying = rescue?.stage === 'flight';
    const still = reduced.matches || ['chart', 'lost', 'rescued'].includes(rescue?.stage);
    if (paused && dirty) {
      scene.draw(rescue, field, time, elapsed, jump, !reduced.matches);
      dirty = false;
    }
    if (paused || (still && !dirty && !flying && !jump)) {
      previous = now;
      return;
    }
    if (!dirty && !flying && !jump && elapsed > 2.5 && now - previous < 31) return;
    const dt = previous ? Math.min(.1, (now - previous) / 1000) : 0;
    previous = now;
    time += dt;
    elapsed += dt;
    if (jump) {
      const next = jump + dt / (reduced.matches ? .16 : .98);
      if (jump < .5 && next >= .5) {
        const errors = rescue.errors;
        rescue.jump();
        display();
        if (rescue.errors > errors) radio.miss();
        else radio.ping(960);
      }
      jump = next >= 1 ? 0 : next;
      if (!jump) delete root.dataset.warp;
    } else if (flying) fly(dt);
    scene.draw(rescue, field, time, elapsed, jump, !reduced.matches);
    dirty = false;
  }
  reduced.addEventListener('change', () => {
    scene.pan = { x: 0, y: 0 };
    dirty = true;
  });
  display();
  suspend();
  start.disabled = $('#ot-missions').disabled = false;
  requestAnimationFrame(frame);
}
