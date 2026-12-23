import { crankKeys } from './keys.js';
import { plazaSound } from './sound.js';
import { clamp, clock, createRun, cue, play, signs, squares, step, turn } from './square.js';
import { drawSquare, hitSign, loadArt } from './view.js';

const labels = { ready: 'Play', running: 'Pause', paused: 'Resume', noon: 'Try again', puddle: 'Try again' };
const flags = { paused: 'Paused', noon: 'High noon!', puddle: 'Puddled!', safe: 'Delivered!' };
const editable = run => run.phase === 'ready' || run.phase === 'running';
const degrees = a => (Math.round(a) > 0 ? '+' : '') + Math.round(a) + '°';
const set = (node, value) => {
  if (node.textContent !== value) node.textContent = value;
};

export async function mountShade(root) {
  const find = selector => root.querySelector(selector);
  const button = name => find('[data-sc="' + name + '"]');
  const canvas = find('canvas');
  const levels = find('select');
  const help = find('#shade-help');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const gears = [...root.querySelectorAll('.shade-gear')];
  const ranges = gears.map(gear => gear.querySelector('input'));
  const message = find('#shade-status');
  const detail = find('#shade-tip');
  const meter = find('meter');
  const remaining = find('.shade-snow strong');
  const time = find('.shade-clock strong');
  const flag = find('.shade-flag');
  const keys = crankKeys();
  const sound = plazaSound();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const view = drawSquare(canvas, await loadArt());
  let run, drag, link, previous, lastDraw, lastStep, arrival, elapsed, pools;
  let dirty = true;
  let hints = false;
  let reduced = motion.matches;

  function clearInput() {
    keys.clear();
    drag = null;
    if (link) {
      link = null;
      updateGears();
    }
  }

  function updateGears() {
    const [, target, angle] = cue(run);
    gears.forEach((gear, i) => {
      const value = Math.round(run.angles[i]);
      ranges[i].value = value;
      ranges[i].setAttribute('aria-valuetext', degrees(value));
      ranges[i].disabled = !editable(run);
      set(gear.querySelector('output'), degrees(value));
      gear.style.setProperty('--turn', value * 2.4 + 'deg');
      gear.style.setProperty('--target', 50 + angle + '%');
      gear.toggleAttribute('data-selected', i === run.selected);
      gear.toggleAttribute('data-linked', i === link?.next);
      gear.toggleAttribute('data-target', hints && editable(run) && i === target);
    });
    dirty = true;
  }

  function advice({ hot, stitches }) {
    const { phase, angles, snow } = run;
    if (phase === 'safe') return ['Safe in Ice House Alley!', clock(run) + ' · ' + Math.ceil(snow * 100) + '% snow left'];
    if (phase === 'puddle') return ['All the snow melted.', 'Shade the path ahead of him.'];
    if (phase === 'noon') return ['The noon bell rang.', 'Fewer sunny gaps mean a faster trip.'];
    if (phase === 'paused') return ['The sun is on hold.', 'Resume when you’re ready.'];
    if (hints) {
      const [, i, angle] = cue(run);
      const close = Math.abs(angles[i] - angle) <= 4;
      const move = (i + 1) + ' · ' + signs[i] + ' to ' + degrees(angle);
      return [move, close ? (phase === 'ready' ? 'Press Play and follow the next tip.' : 'Hold it there. Watch for the next turn.')
        : (angles[i] < angle ? 'Turn right' : 'Turn left') + ' to the mint mark.'];
    }
    if (phase === 'ready') {
      if (hot) return ['Drag signs to make shade.', 'Each turn pulls the next sign back.'];
      return ['Start shaded. Press Play!', 'Keep the path ahead in shadow.'];
    }
    if (hot) return ['Melting in sunlight!', 'Bring shade to his feet.'];
    return ['In the shade', stitches + ' / 2 seams stitched · Watch the sun.'];
  }

  function draw() {
    const coverage = view.paint(run, reduced ? 0 : elapsed, arrival, pools, reduced, link);
    const [title, tip] = advice(coverage);
    set(message, title);
    set(detail, tip);
    const snow = Math.ceil(run.snow * 100);
    const warning = coverage.hot && run.phase === 'running';
    root.toggleAttribute('data-hot', warning);
    if (meter.value !== snow) meter.value = snow;
    set(remaining, snow + '%');
    set(time, clock(run));
    const hide = !flags[run.phase] || (run.phase === 'safe' && arrival < 1);
    if (flag.hidden !== hide) flag.hidden = hide;
    if (!flag.hidden) set(flag, flags[run.phase]);
    dirty = false;
  }

  function phaseChanged() {
    clearInput();
    previous = null;
    const { phase, level } = run;
    root.dataset.phase = phase;
    sound.ambient(phase === 'running');
    if (phase === 'safe') {
      sound.bell();
      if (reduced) arrival = 1;
    }
    const more = level < squares.length - 1;
    set(find('[data-sc="play"] span'), labels[phase] ?? (more ? 'Next square' : 'Play again'));
    button('hint').disabled = !!flags[phase] && phase !== 'paused';
    updateGears();
    draw();
  }

  function reset(level) {
    run = createRun(level);
    levels.selectedIndex = level;
    set(find('.shade-square span'), 'Square ' + ['I', 'II', 'III'][level]);
    lastStep = -1;
    arrival = elapsed = 0;
    pools = [];
    phaseChanged();
  }

  function pause() {
    clearInput();
    if (run.phase !== 'running') return;
    play(run);
    phaseChanged();
  }

  function changeMotion(value) {
    reduced = value;
    root.toggleAttribute('data-reduced', value);
    button('motion').setAttribute('aria-pressed', String(value));
    set(button('motion'), 'Reduced motion: ' + (value ? 'on' : 'off'));
    if (value && run.phase === 'safe') arrival = 1;
    dirty = true;
  }

  function action(name) {
    clearInput();
    switch (name) {
      case 'help':
        pause();
        help.showModal();
        break;
      case 'close':
        help.close();
        break;
      case 'sound': {
        const on = sound.toggle();
        sound.ambient(run.phase === 'running');
        button('sound').setAttribute('aria-pressed', String(on));
        button('sound').setAttribute('aria-label', on ? 'Mute' : 'Unmute');
        set(find('[data-sc="sound"] span'), on ? 'Mute' : 'Unmute');
        break;
      }
      case 'motion':
        changeMotion(!reduced);
        break;
      case 'hint':
        hints = !hints;
        button('hint').setAttribute('aria-pressed', String(hints));
        updateGears();
        break;
      case 'retry':
        reset(run.level);
        break;
      case 'play':
        if (run.phase === 'safe') reset((run.level + 1) % squares.length);
        else if (run.phase === 'noon' || run.phase === 'puddle') reset(run.level);
        else {
          play(run);
          phaseChanged();
        }
        break;
    }
  }

  function rotate(i, angle) {
    const next = (i + 1) % 3;
    const before = run.angles[next];
    const delta = turn(run, i, angle);
    if (!delta) return;
    run.selected = i;
    link = before === run.angles[next] ? null : {
      next, direction: Math.sign(delta), until: performance.now() + 750,
    };
    sound.crank();
    updateGears();
  }

  function select(i) {
    if (!editable(run)) return;
    link = null;
    run.selected = i;
    updateGears();
  }

  const focusBoard = () => canvas.focus({ preventScroll: true });
  function grab(event, i) {
    if (i < 0 || drag || !editable(run) || event.button !== 0) return;
    event.preventDefault();
    keys.clear();
    focusBoard();
    select(i);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag = { i, pointer: event.pointerId, x: event.clientX, angle: run.angles[i] };
  }
  canvas.addEventListener('pointerdown', event => grab(event, hitSign(canvas, event)));
  canvas.addEventListener('pointermove', event => {
    canvas.style.cursor = drag ? 'grabbing' : hitSign(canvas, event) < 0 ? 'default' : 'grab';
  });
  gears.forEach((gear, i) => {
    gear.addEventListener('pointerdown', event => {
      if (event.target === ranges[i]) select(i);
      else grab(event, i);
    });
    ranges[i].addEventListener('focus', () => select(i));
    ranges[i].addEventListener('input', () => rotate(i, ranges[i].valueAsNumber));
  });
  root.addEventListener('pointermove', event => {
    if (drag?.pointer !== event.pointerId) return;
    const span = clamp(canvas.clientWidth * .28, 105, 280);
    rotate(drag.i, Math.round(drag.angle + 100 * (event.clientX - drag.x) / span));
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    root.addEventListener(type, event => {
      if (drag?.pointer === event.pointerId) drag = null;
    });
  }

  levels.addEventListener('change', () => {
    reset(levels.selectedIndex);
    focusBoard();
  });
  const command = event => event.target.closest('button[data-sc]');
  let touchButton, touchTime;
  root.addEventListener('click', event => {
    const node = command(event);
    if (!node || node.disabled) return;
    if (node === touchButton && event.detail && event.timeStamp - touchTime < 500 &&
        (event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents)) return;
    action(node.dataset.sc);
    if (event.detail && !help.open && node.dataset.sc !== 'close') focusBoard();
  });
  // A second finger can finish a tap without firing a compatibility click.
  root.addEventListener('touchend', event => {
    const node = command(event);
    if (!node || node.disabled || !event.cancelable) return;
    const { clientX, clientY } = event.changedTouches[0];
    if (!node.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    touchButton = node;
    touchTime = event.timeStamp;
    action(node.dataset.sc);
    if (!help.open && node.dataset.sc !== 'close') focusBoard();
  }, { passive: false });

  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || history.open || games.open || help.open ||
        event.target === levels || event.defaultPrevented) return;
    const key = event.key.toLowerCase();
    if (key === ' ' && event.target.closest?.('a,button')) return;
    const turnBy = keys.press(event);
    if (turnBy !== undefined) {
      event.preventDefault();
      if (!editable(run)) keys.clear();
      else if (turnBy) rotate(run.selected, run.angles[run.selected] + turnBy);
      return;
    }
    const index = ['1', '2', '3'].indexOf(key);
    const name = { ' ': 'play', p: 'play', r: 'retry', '?': 'help' }[key];
    if (!name && index < 0) return;
    event.preventDefault();
    if (event.repeat) return;
    if (index >= 0) {
      clearInput();
      select(index);
      focusBoard();
    } else if (name !== 'play' || editable(run) || run.phase === 'paused') action(name);
  });
  window.addEventListener('keyup', event => keys.release(event));
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  for (const dialog of [history, games]) {
    const trigger = dialog === history ? document.querySelector('#history-trigger') : find('.games-button');
    let byKeyboard;
    trigger.addEventListener('click', event => {
      byKeyboard = !event.detail;
      pause();
    });
    dialog.addEventListener('close', () => {
      if (!byKeyboard) focusBoard();
    });
  }
  motion.addEventListener('change', () => changeMotion(motion.matches));
  new ResizeObserver(() => {
    view.resize();
    dirty = true;
  }).observe(canvas);

  function frame(now) {
    const dt = previous == null ? 0 : Math.min(.25, (now - previous) / 1000);
    previous = now;
    const change = keys.advance(dt);
    if (change) rotate(run.selected, run.angles[run.selected] + change);
    if (link && now >= link.until) {
      link = null;
      updateGears();
    }
    if (run.phase === 'running') {
      const hint = cue(run);
      const before = run.snow;
      for (let left = dt; left > 0; left -= 1 / 120) step(run, Math.min(left, 1 / 120));
      const hot = before > run.snow;
      const stride = Math.floor(run.x / 20.5);
      if (lastStep !== stride) {
        sound.tread(hot);
        lastStep = stride;
      }
      if (hot && !reduced && (!pools.length || run.time - pools.at(-1).time > .46)) {
        pools.push({ time: run.time, x: run.x });
      }
      if (pools.length && run.time - pools[0].time > 3) pools.shift();
      if (cue(run) !== hint) updateGears();
      elapsed += dt;
      dirty = true;
      if (run.phase !== 'running') phaseChanged();
    } else if (run.phase === 'safe' && arrival < 1) {
      arrival = Math.min(1, arrival + dt / .88);
      dirty = true;
    } else if (run.phase === 'ready' && !reduced && !help.open && !history.open && !games.open) {
      elapsed += dt;
      if (now - lastDraw > 65) dirty = true;
    }
    if (dirty) {
      draw();
      lastDraw = now;
    }
    requestAnimationFrame(frame);
  }

  reset(0);
  changeMotion(reduced);
  button('play').disabled = false;
  requestAnimationFrame(frame);
}
