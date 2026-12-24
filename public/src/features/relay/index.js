import { Radio } from './audio.js';
import { activate, controls } from './controls.js';
import { Flight, missions, radii, wrap } from './flight.js';
import { loadArt, Scope } from './scope.js';

const pad = n => String(n).padStart(2, '0');
const clock = seconds => pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60);
const names = ['Earth', '01', '02', '03', '04', 'Lander'];
const headings = { help: 'How to play', pause: 'Flight paused', mission: 'Select mission' };

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function report(flight, links, preview, hinted) {
  if (flight.state === 'won') return ['ok', flight.index === missions.length - 1
    ? 'Transmission complete · Final lander rescued' : 'Handshake complete · Lander rescued'];
  if (flight.state === 'lost') return ['warn', 'Oxygen depleted · Alignment lost'];
  if (flight.hold) return ['ok', 'Transmitting · Hold for ' + flight.mission.hold + ' s'];
  const gap = links.findIndex(link => link.reason);
  if (gap >= 0) {
    const label = names[gap] + ' → ' + names[gap + 1];
    if (flight.nextLock > flight.time) {
      return ['hint', label + ' · Orbit aligns in ~' + Math.ceil(flight.nextLock - flight.time) + ' s'];
    }
    const cause = links[gap].reason === 'Range' ? 'Out of range' : 'Moon in the way';
    return ['warn', label + ' · ' + cause + (hinted ? ' · Undo to re-aim' : '')];
  }
  if (links.length < flight.beacons.length) return ['', 'Inserting beacon ' + pad(links.length + 1) + '…'];
  if (!flight.canLaunch) return ['', 'Acquiring lander…'];
  if (!preview.arc) return ['warn', 'No overlap · Wait or re-aim 03'];
  if (preview.reason) return ['warn', preview.reason === 'Range'
    ? 'Too far · Aim inside the mint arc' : 'Moon blocks this shot · Aim closer'];
  if (preview.downlink?.reason) return ['warn', 'Lander out of reach · Aim inside the mint arc'];
  if (hinted) return ['hint', 'Suggested orbit · Launch now'];
  if (!links.length) return ['', flight.state === 'ready'
    ? 'Drag to aim · Launch starts the clock' : 'Aim 01 within reach of Earth'];
  if (links.length === 3) return ['ok', 'Lander in reach · Launch 04'];
  return ['ok', names[links.length] + ' locked · Aim ' + names[links.length + 1] + ' along the mint arc'];
}

export async function mountRelay(root) {
  const get = id => root.querySelector('#rl-' + id);
  const canvas = get('map');
  const scope = new Scope(canvas, await loadArt());
  const radio = new Radio();
  const panel = get('panel');
  const games = document.querySelector('#games-menu');
  const history = document.querySelector('#history-dialog');
  const external = () => games.open || history.open || document.hidden;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clockFace = get('clock');
  const oxygen = get('oxygen');
  const status = get('report');
  const next = get('next');
  const count = get('count');
  const chain = [...get('chain').querySelectorAll('i')];
  const phase = get('phase');
  const altitude = get('altitude');
  const progress = get('progress');
  const launch = get('launch');
  const undo = get('undo');
  const hint = get('hint');
  const buttonText = launch.querySelector('span');
  const cards = get('missions');
  const objective = get('objective');
  const instructions = [...objective.childNodes];
  let flight;
  let sheet = '';
  let returnToMap = false;
  let hinted = false;
  let previousLocks = 0;
  let previousArrivals = 0;
  let lastTime = performance.now();
  let lastPaint = 0;
  let dirty = true;

  const input = controls(canvas, {
    run, external, panel: () => panel.open,
    aim(event) {
      if (!flight.canLaunch) return;
      const { x, y } = scope.aim(event);
      if (Math.hypot(x, y) < .15) return;
      hinted = false;
      flight.aim(x, y);
      dirty = true;
    },
    adjust(angle, height) {
      hinted = false;
      flight.adjust(angle, height);
      dirty = true;
    },
  });

  function reset(index) {
    input.clear();
    radio.stop();
    flight = new Flight(index);
    previousArrivals = previousLocks = 0;
    hinted = false;
    get('site').textContent = flight.mission.name;
    get('number').textContent = pad(index + 1);
    get('mission').setAttribute('aria-label', 'Select mission: ' + flight.mission.name);
    get('briefing').textContent = flight.mission.name + ' · ' + flight.mission.seconds + ' s of oxygen · '
      + (flight.mission.direction > 0 ? 'Clockwise' : 'Counterclockwise') + ' · Hold ' + flight.mission.hold + ' s';
    objective.replaceChildren(...instructions);
    lastTime = performance.now();
    dirty = true;
  }

  function suspend() {
    input.clear();
    lastTime = performance.now();
    radio.silence(external() || panel.open);
    dirty = true;
  }

  function show(kind, fromMap) {
    returnToMap = fromMap;
    sheet = kind;
    get('heading').textContent = headings[kind];
    get('guide').hidden = kind !== 'help';
    get('frozen').hidden = kind !== 'pause';
    cards.hidden = kind !== 'mission';
    Array.from(cards.children).forEach((button, i) => {
      if (i === flight.index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    get('back').textContent = kind === 'pause' ? 'Resume' : 'Back to flight';
    panel.showModal();
    panel.scrollTop = 0;
    suspend();
  }

  function close() {
    sheet = '';
    panel.close();
    suspend();
    if (returnToMap) input.focus();
  }

  function run(action, fromMap) {
    if (external()) return;
    if (panel.open) {
      if (sheet === action) return close();
      if (action === 'retry') close();
      else if (action !== 'sound') return;
    }
    if (action in headings) return show(action, fromMap);
    if (fromMap && !panel.open) input.focus();
    dirty = true;
    if (action === 'sound') {
      radio.toggle();
      get('sound').setAttribute('aria-pressed', String(radio.enabled));
      return;
    }
    input.clear();
    hinted = action === 'hint';
    if (hinted) flight.hint();
    if (action === 'retry') reset(flight.index);
    if (action === 'undo' && flight.undo()) radio.tone(540, 260, .2, .18);
    if (action === 'launch') {
      if (flight.over) reset(flight.state === 'won' ? (flight.index + 1) % missions.length : flight.index);
      else {
        if (flight.state === 'ready') lastTime = performance.now();
        if (flight.launch()) radio.launch();
      }
    }
  }

  for (const name of ['help', 'sound', 'pause', 'mission', 'hint', 'undo', 'retry', 'launch']) {
    activate(get(name), pointer => run(name, pointer));
  }
  for (const [index, mission] of missions.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    const meta = document.createElement('small');
    meta.textContent = mission.seconds + ' s · ' + mission.hold + ' s lock';
    button.append(pad(index + 1) + ' ' + mission.name, meta);
    activate(button, () => {
      close();
      reset(index);
      input.focus();
    });
    cards.append(button);
  }
  activate(get('back'), close);
  activate(get('close'), close);
  panel.addEventListener('cancel', event => { event.preventDefault(); close(); });
  for (const [trigger, dialog] of [[root.querySelector('.games-button'), games], [document.querySelector('#history-trigger'), history]]) {
    let pointer;
    trigger.addEventListener('click', event => {
      pointer = event.detail !== 0;
      suspend();
    });
    dialog.addEventListener('close', () => {
      suspend();
      // Shared dialogs restore their trigger. Keep keyboard users there,
      // but do not let a mouse-opened menu steal the next Space launch.
      if (pointer && !external() && !panel.open) input.focus();
    });
  }
  document.addEventListener('visibilitychange', suspend);
  motion.addEventListener('change', () => { dirty = true; });
  new ResizeObserver(() => {
    scope.resize();
    dirty = true;
  }).observe(canvas);

  function paint(now) {
    const links = flight.links();
    const preview = flight.canLaunch ? flight.preview() : null;
    const gap = links.findIndex(link => link.reason);
    const locks = gap < 0 ? links.length : gap;
    const arrivals = Math.min(4, links.length);
    if (arrivals > previousArrivals && locks <= previousLocks) radio.tone(850, 1320, .16, .12);
    for (let i = previousLocks; i < locks; i++) radio.lock(i);
    previousLocks = locks;
    previousArrivals = arrivals;
    if (root.dataset.state !== flight.state) {
      root.dataset.state = flight.state;
      if (flight.state === 'won') {
        radio.rescue();
        objective.textContent = 'Rescue confirmed. All four relays held the beam for ' + flight.mission.hold
          + ' seconds, with ' + Math.ceil(flight.remaining) + ' seconds of oxygen to spare.';
      } else if (flight.state === 'lost') {
        radio.tone(220, 76, 1, .36);
        objective.textContent = 'Oxygen depleted. The crater rotated out of alignment before the handshake could finish. Retry the mission.';
      }
    }
    scope.draw(flight, links, preview, motion.matches ? 0 : now / 1000);
    setText(clockFace, clock(Math.ceil(flight.remaining)));
    oxygen.style.transform = 'scaleX(' + (flight.remaining / flight.mission.seconds) + ')';
    root.toggleAttribute('data-low', flight.remaining <= 10 && flight.state !== 'won');
    setText(count, locks + ' / 5');
    chain.forEach((bar, i) => {
      const state = i < locks ? 'live' : !links[i] ? '' : links[i].reason ? 'broken' : 'ready';
      if (state !== bar.dataset.hop) bar.dataset.hop = state;
    });
    setText(next, pad(Math.min(4, flight.beacons.length + 1)));
    const last = flight.beacons.at(-1);
    const orbit = flight.canLaunch || !last ? flight : last;
    const degrees = orbit === flight ? flight.phase : flight.angle(last, flight.time);
    setText(phase, String(wrap(Math.round(degrees))).padStart(3, '0') + '°');
    setText(altitude, Math.round((radii[orbit.track] - 1) * 1737) + ' km');
    const [tone, message] = report(flight, links, preview, hinted);
    if (status.dataset.tone !== tone) status.dataset.tone = tone;
    setText(status, message);
    progress.hidden = !flight.hold;
    progress.firstElementChild.style.transform = 'scaleX(' + (flight.hold / flight.mission.hold) + ')';
    undo.disabled = !flight.beacons.length || flight.over;
    hint.disabled = flight.over || (!flight.canLaunch && (gap < 0 || flight.nextLock > flight.time));
    launch.disabled = !flight.canLaunch && !flight.over;
    setText(buttonText, flight.state === 'won' ? flight.index === missions.length - 1 ? 'Play again' : 'Next mission'
      : flight.state === 'lost' ? 'Try again' : flight.canLaunch ? 'Launch' : 'In orbit');
    dirty = false;
    lastPaint = now;
  }

  function frame(now) {
    const dt = Math.max(0, (now - lastTime) / 1000);
    lastTime = now;
    if (!external() && !panel.open) {
      input.update(dt);
      if (flight.state === 'active') {
        const before = Math.ceil(flight.remaining);
        flight.advance(dt);
        const after = Math.ceil(flight.remaining);
        if (after < before && after <= 10 && !flight.over) radio.tone(165, 120, .32, .32);
        dirty = true;
      }
    }
    if (dirty || (!motion.matches && !flight.over && !external() && !panel.open && now - lastPaint >= 33)) paint(now);
    requestAnimationFrame(frame);
  }
  reset(0);
  paint(performance.now());
  requestAnimationFrame(frame);
}
