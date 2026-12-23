import { available, belt, hz, radians, sectors, speed } from './flight.js';
import { keyboard } from './keys.js';
import { Mission } from './mission.js';
import { helmet } from './sound.js';
import { cockpit, loadArt } from './view.js';

const failures = {
  drift: ['Lost in orbit', 'Keep your suit inside the dotted sector boundary.'],
  impact: ['Debris strike', 'Cross a sweep after its metal edge passes.'],
  hull: ['Hull strike', 'Aim for the striped yellow handle, not the hatch.'],
  fast: ['Too fast to grab', 'Throw toward the airlock to slow down before contact.'],
  empty: ['Empty belt', 'No tools left for a correction. Save one for braking.'],
};

const number = i => String(i + 1).padStart(2, '0');

export async function mountRescue(root) {
  const find = selector => root.querySelector(selector);
  const button = action => find('[data-rr="' + action + '"]');
  const title = find('.eva-title');
  const play = find('.eva-play');
  const canvas = find('canvas');
  const sheet = find('#eva-sheet');
  const result = find('.eva-result');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const keys = keyboard();
  const sound = helmet();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const caught = new Set();
  let mission, view, drag, lastPing, previous, shown, suspended, focusByKey;
  let fractional = 0, clock = 0;
  let lastDraw = -Infinity;
  let reduced = motion.matches;
  root.toggleAttribute('data-reduced', reduced);
  motion.addEventListener('change', () => {
    reduced = motion.matches;
    root.toggleAttribute('data-reduced', reduced);
    lastDraw = -Infinity;
  });

  function labels() {
    const { state, sector, moving, slot } = mission;
    const left = belt.length - state.spent.length;
    const done = !!state.outcome;
    const indicator = find('#eva-speed');
    indicator.textContent = speed(state).toFixed(2);
    indicator.classList.toggle('eva-fast', speed(state) > sector.limit);
    find('#eva-counter').textContent = left + '/6';
    find('#eva-mode').textContent = done ? 'End' : suspended ? 'Paused' : moving ? 'Drift' : 'Aim';
    find('#eva-call').textContent = done ? (state.outcome === 'caught' ? 'Grip secured.' : 'Signal lost.')
      : suspended ? 'Flight paused. Resume when ready.' : mission.message();
    const coast = button('coast');
    coast.textContent = suspended ? 'Resume' : moving ? 'Hold' : 'Coast';
    coast.disabled = done || (!suspended && !state.spent.length);
    button('pause').disabled = done;
    button('flip').disabled = done || slot < 0;
    button('throw').disabled = done || slot < 0 || suspended;
    button('throw').textContent = moving ? 'Aim' : 'Throw';
    button('throw').title = moving ? 'Hold to aim (Space or Enter)' : 'Throw (Space or Enter)';
    button('hint').disabled = done;
    for (const undo of root.querySelectorAll('[data-rr="undo"]')) undo.disabled = !state.spent.length;
    slots.forEach((node, i) => {
      const spent = !available(state, i);
      node.disabled = spent || done;
      node.setAttribute('aria-pressed', String(!done && !spent && !moving && slot === i));
      node.querySelector('small').textContent = spent ? 'Spent' : belt[i].mass + ' kg';
      node.querySelector('i').hidden = spent;
    });
    lastDraw = -Infinity;
  }

  function clearInput() {
    keys.clear();
    drag = null;
  }

  function begin(level) {
    if (!view) return;
    clearInput();
    if (sheet.open) sheet.close();
    title.hidden = true;
    play.hidden = button('pause').hidden = false;
    result.hidden = true;
    root.setAttribute('data-flight', '');
    mission = new Mission(level);
    suspended = false;
    previous = null;
    fractional = 0;
    lastPing = -hz;
    find('.eva-flightbar strong').textContent = mission.sector.name;
    find('.eva-flightbar button span').textContent = number(level);
    find('#eva-limit').textContent = mission.sector.limit.toFixed(2);
    labels();
    view.resize();
    sound.play('comms');
    canvas.focus({ preventScroll: true });
  }

  function finish() {
    const { outcome, spent, level } = mission.state;
    const win = outcome === 'caught';
    const final = level === sectors.length - 1;
    if (win) caught.add(level);
    clearInput();
    sound.play(win ? 'caught' : 'fail');
    result.querySelector('.eva-kicker span').textContent = 'Sector ' + number(level) + ' / ' + mission.sector.name;
    result.querySelector('h2').textContent = win ? 'Handle secured' : failures[outcome][0];
    result.querySelector('p').textContent = win ?
      speed(mission.state).toFixed(2) + ' m/s at capture · ' + spent.length + (spent.length === 1 ? ' throw' : ' throws') +
      (caught.size === sectors.length ? ' · All sectors clear' : '') : failures[outcome][1];
    result.querySelector('[data-rr=undo]').hidden = win;
    button('next').hidden = !win;
    button('next').textContent = final ? 'Sectors' : 'Next sector';
    shown = clock + (reduced ? 0 : win ? .85 : .35);
  }

  function modal(kind) {
    clearInput();
    const paused = kind === 'pause';
    const list = kind === 'sectors';
    const heading = paused ? 'Flight paused' : list ? 'Start a sector' : 'How to play';
    const body = list ? `<div class="eva-list">${sectors.map((sector, i) =>
      `<button data-rr="level" data-level="${i}" aria-pressed="${i === mission?.state.level}">
        <b>${number(i)}</b> ${sector.name}
        <small>${caught.has(i) ? 'Secured' : '≤ ' + sector.limit.toFixed(2) + ' m/s'}</small>
      </button>`).join('')}</div>`
      : paused ? `<p>${mission.sector.name} · ${belt.length - mission.state.spent.length} tools left.</p>
        <div class="eva-row"><button class="eva-primary" data-rr="resume">Resume</button>
        <button data-rr="retry">Retry</button><button data-rr="pause-help">Help</button></div>`
      : `<p>Throw gear along the <span style="color:var(--amber)">orange arrow</span>. Your suit kicks the opposite way.
        A heavier tool gives a stronger kick. The <b>blue dots</b> predict your course; a cross warns of danger.</p>
        <p>Drag in space and release to throw, or tap to aim and press <b>Throw</b>.
        Select a tool or press <b>Hold</b> to stop time. Use <b>Coast</b> to drift without a throw.</p>
        <p>Only the spinning metal can hit you, not its sweep. Enter the yellow ring at or below grab speed.
        Brake by throwing ahead. <b>Hint</b> lines up a route and holds at each turn. You make the throws.</p>
        <p><kbd>1–6</kbd> Tool · <kbd>← → / A D</kbd> Aim · <kbd>F</kbd> Flip · <kbd>Space / Enter</kbd> Throw
        · <kbd>C</kbd> Coast / hold · <kbd>U</kbd> Undo · <kbd>R</kbd> Retry · <kbd>H</kbd> Hint · <kbd>P</kbd> Pause</p>
        <div class="eva-row"><button class="eva-primary" data-rr="close">Got it</button></div>`;
    sheet.innerHTML = `<button data-rr="close" aria-label="Close">×</button>
      <div class="eva-kicker"><i></i>Recoil Rescue</div><h2 id="eva-sheet-name">${heading}</h2>${body}
      ${list ? '' : '<button data-rr="motion" aria-pressed="' + reduced + '">Reduced motion: ' + (reduced ? 'on' : 'off') + '</button>'}
      ${mission ? '<button data-rr="reset">Reset to title</button>' : ''}`;
    sheet.dataset.page = kind;
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
    sheet.querySelector('.eva-primary, [data-rr=level]').focus({ preventScroll: true });
  }

  function toggleSound() {
    const on = sound.toggle();
    const name = on ? 'Mute' : 'Unmute';
    button('sound').setAttribute('aria-pressed', String(on));
    button('sound').setAttribute('aria-label', name);
    button('sound').querySelector('span').textContent = name;
  }

  function action(command, node) {
    if (typeof command === 'number' && (!mission || !available(mission.state, command))) return;
    drag = null;
    if (command === 'sound') return toggleSound();
    if (command === 'motion') {
      reduced = !reduced;
      root.toggleAttribute('data-reduced', reduced);
      node.setAttribute('aria-pressed', String(reduced));
      node.textContent = 'Reduced motion: ' + (reduced ? 'on' : 'off');
      lastDraw = -Infinity;
      return;
    }
    if (command === 'start') return begin(0);
    if (command === 'level') return begin(Number(node.dataset.level));
    if (['sectors', 'help', 'pause-help'].includes(command)) return modal(command);
    if (command === 'resume' || command === 'close') {
      if (sheet.dataset.page === 'pause-help') return modal('pause');
      if (command === 'resume') suspended = false;
      sheet.close();
      if (mission) labels();
      return;
    }
    if (!mission) return;
    const { state, angle, slot } = mission;
    if (command === 'reset') {
      sheet.close();
      mission = null;
      root.removeAttribute('data-flight');
      play.hidden = button('pause').hidden = true;
      title.hidden = false;
      button('start').focus();
      return;
    }
    if (command === 'retry') return begin(state.level);
    if (command === 'next' && state.outcome === 'caught') {
      if (state.level + 1 === sectors.length) return modal('sectors');
      return begin(state.level + 1);
    }
    if (command === 'pause' && !suspended && !state.outcome) return modal('pause');
    if (suspended && ['pause', 'coast', 'throw'].includes(command)) {
      suspended = false;
    } else {
      suspended = false;
      if (command === 'undo' && state.spent.length) {
        mission.undo();
        result.hidden = true;
        lastPing = -hz;
        sound.play('select');
      } else if (state.outcome) return;
      else if (typeof command === 'number') {
        mission.aim(command, angle);
        sound.play('select');
      } else if (command === 'hint') {
        mission.hint();
        sound.play('comms');
      } else if (command === 'coast') {
        if (mission.moving) mission.hold();
        else mission.coast();
      } else if (command === 'throw') {
        if (mission.moving) mission.hold();
        else if (mission.canThrow) {
          mission.fire();
          sound.play('throw', belt[slot].kick);
        }
      } else if (command === 'flip') mission.aim(slot, angle + Math.PI);
      else if (command === 'left' || command === 'right') mission.aim(slot, angle + keys.direction() * radians);
    }
    labels();
    canvas.focus({ preventScroll: true });
  }

  const slots = belt.map((tool, i) => {
    const node = document.createElement('button');
    node.className = 'eva-slot';
    node.dataset.rr = String(i);
    node.title = tool.name + ' · ' + tool.mass + ' kg · ' + tool.kick.toFixed(1) + ' m/s kick (' + (i + 1) + ')';
    node.style.setProperty('--kick', tool.kick / belt[0].kick * 100 + '%');
    node.innerHTML = `<kbd>${i + 1}</kbd><img alt=""><i></i><span>${tool.name}</span><small></small>`;
    find('.eva-belt').append(node);
    return node;
  });

  function activate(node) {
    if (node.disabled) return;
    const command = node.dataset.rr;
    action(/^\d$/.test(command) ? Number(command) : command, node);
  }
  root.addEventListener('click', event => {
    const node = event.target.closest('[data-rr]');
    if (node) activate(node);
    else if (event.target === sheet) {
      const box = sheet.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) action('close');
    }
  });
  sheet.addEventListener('cancel', event => {
    event.preventDefault();
    action('close');
  });
  // A second finger on the deck during an aim doesn't always dispatch a click.
  root.addEventListener('touchend', event => {
    const node = event.target.closest('[data-rr]');
    if (!node || !event.cancelable) return;
    const point = event.changedTouches[0];
    if (node.contains(document.elementFromPoint(point.clientX, point.clientY))) {
      event.preventDefault();
      activate(node);
    }
  }, { passive: false });

  function aimAt(event) {
    const angle = view.pointer(event, mission.state);
    if (angle !== null) mission.aim(mission.slot, angle);
    labels();
  }
  canvas.addEventListener('pointerdown', event => {
    if (!mission || mission.state.outcome || mission.slot < 0 || !event.isPrimary || event.button !== 0) return;
    suspended = false;
    keys.clear();
    mission.hold();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, id: event.pointerId };
    aimAt(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (drag?.id === event.pointerId) aimAt(event);
  });
  canvas.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
    const fire = distance > 8 && view.pointer(event, mission.state) !== null;
    aimAt(event);
    drag = null;
    if (fire) action('throw');
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });

  function suspend() {
    clearInput();
    if (!mission || mission.state.outcome || sheet.open) return;
    suspended = true;
    labels();
  }
  function blocked() {
    return document.hidden || games.open || history.open || sheet.open;
  }
  for (const dialog of [games, history]) {
    const trigger = dialog === games ? find('.games-button') : document.querySelector('#history-trigger');
    trigger.addEventListener('click', event => {
      focusByKey = !event.detail;
      suspend();
    });
    dialog.addEventListener('close', () => {
      if (!focusByKey && mission) canvas.focus({ preventScroll: true });
    });
  }
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  document.addEventListener('keyup', event => keys.release(event));
  document.addEventListener('keydown', event => {
    if (sheet.open && sheet.dataset.page === 'pause' && event.key.toLowerCase() === 'p' && !event.repeat) {
      event.preventDefault();
      return action('resume');
    }
    if (blocked()) return;
    if ((event.key === ' ' || event.key === 'Enter') && event.target.closest('a,button')) return;
    const command = keys.press(event);
    if (command === null) return;
    event.preventDefault();
    if (command === 'repeat') return;
    if (command === 'throw' && !mission) return begin(0);
    if (command === 'throw' && mission?.state.outcome && !result.hidden) {
      return action(mission.state.outcome === 'caught' ? 'next' : 'retry');
    }
    action(command);
  });

  function draw() {
    view.draw({ state: mission.state, angle: mission.angle, slot: mission.slot, aiming: mission.canThrow,
      end: mission.end, time: clock, reduced });
  }

  function frame(now) {
    const dt = previous ? Math.min((now - previous) / 1000, .1) : 0;
    previous = now;
    requestAnimationFrame(frame);
    if (!mission || blocked() || suspended) return;
    clock += dt;
    const { state } = mission;
    if (mission.moving) {
      fractional += dt * hz;
      const ticks = Math.floor(fractional);
      fractional -= ticks;
      mission.fly(ticks);
      if (state.clearance < 44 && state.tick - lastPing > hz * .85 && !state.outcome) {
        sound.play('near');
        lastPing = state.tick;
      }
      if (state.outcome) finish();
      if (!mission.moving) labels();
    } else if (mission.canThrow && keys.direction()) {
      mission.aim(mission.slot, mission.angle + keys.direction() * radians * 72 * dt);
      labels();
    }
    if (mission.moving || lastDraw === -Infinity || (!reduced && now - lastDraw >= 32)) {
      draw();
      lastDraw = now;
    }
    if (state.outcome && result.hidden && clock >= shown) {
      result.hidden = false;
      result.focus({ preventScroll: true });
    }
  }

  button('start').disabled = true;
  button('sectors').disabled = true;
  const images = await loadArt();
  view = cockpit(canvas, images);
  slots.forEach((node, i) => { node.querySelector('img').src = images[belt[i].image].src; });
  button('start').disabled = false;
  button('sectors').disabled = false;
  new ResizeObserver(() => {
    view.resize();
    if (mission) draw();
  }).observe(canvas);
  root.dataset.ready = '';
  requestAnimationFrame(frame);
}
