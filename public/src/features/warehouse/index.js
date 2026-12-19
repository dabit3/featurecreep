import { Shift } from './shift.js';
import { createCopilot } from './copilot.js';
import { createWorkcell } from './workcell.js';

const names = { clamp: 'Clamp', vacuum: 'Vacuum' };
const motion = {
  seek: 'Reaching', lowerPick: 'Lowering', grip: 'Gripping', lift: 'Lifting',
  swing: 'Routing', lower: 'Lowering', open: 'Releasing', dispatch: 'Dispatched', feed: 'Incoming',
};
const bestKey = 'featurecreep.nightShift.best';
const twoDigits = n => String(n).padStart(2, '0');

function cue(shift) {
  const { phase, job, partner, tool } = shift;
  if (shift.idle) {
    if (job.tool !== tool) return ['Fit ' + job.tool, 'This load needs the ' + job.tool + ' tool.'];
    return ['Lift at ' + (job.from + 1), shift.started ? 'Pick up the marked case.' : 'First lift starts the clock.'];
  }
  if (phase === 'carry') {
    if (!shift.scanned) return ['Inspect', 'Read the shipping label.'];
    return ['Move to ' + (job.to + 1), 'Bay ' + (job.to + 1) + ' cleared' + (partner === 'off' ? '.' : ' by Devin.')];
  }
  if (phase === 'align') {
    return partner === 'relay' ? ['Relay active', 'Devin is timing the release.', true]
      : ['Release', 'Release on mint for a clean handoff.'];
  }
  if (phase === 'dispatch' || phase === 'feed') {
    return [motion[phase], shift.precise ? '+3 tasks · Clean handoff' : '+2 tasks · Crew aligned the case', true];
  }
  return [motion[phase], phase === 'lift' && partner !== 'off' ? 'Devin is scanning the case.' : '', true];
}

export function mountWarehouse() {
  const $ = selector => document.querySelector(selector);
  const panel = $('#warehouse'), rig = $('#shift-config'), games = $('#game-picker');
  const history = $('#history-dialog');
  const inDialog = () => rig.open || games.open || history.open;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const cell = createWorkcell($('#workcell'));
  const pins = [...panel.querySelectorAll('[data-bay]')];
  const action = $('#shift-action'), sync = $('#shift-sync'), sensors = $('#shift-sensors');
  const shift = new Shift(), copilot = createCopilot(shift);
  let status = '', warningTime = 0, warning = '', lastRead = 0;
  let context, soundOn = false;

  function sound(hz, end, length, volume = .04) {
    if (!soundOn) return;
    const source = context.createOscillator(), gain = context.createGain(), t = context.currentTime;
    source.type = 'triangle';
    source.frequency.setValueAtTime(hz, t);
    source.frequency.exponentialRampToValueAtTime(end, t + length);
    gain.gain.setValueAtTime(.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, t + length);
    source.connect(gain).connect(context.destination);
    source.start(t);
    source.stop(t + length);
  }

  function readSensors() {
    const t = shift.telemetry();
    $('#sensor-mode').textContent = t.mode;
    $('#sensor-point').textContent = t.tcp_m.map(n => n.toFixed(2)).join(' / ');
    $('#sensor-joints').textContent = t.joints_rad
      ? Object.values(t.joints_rad).map(angle => Math.round(angle * 180 / Math.PI)).join(' / ') : '—';
    $('#sensor-speed').textContent = t.velocity_m_s.toFixed(2) + ' m/s';
    $('#sensor-payload').textContent = t.payload_kg + ' kg';
    $('#sensor-grip').textContent = Math.round(t.gripper * 100) + '%';
    $('#sensor-call').textContent = shift.partner === 'off' ? 'Offline' : shift.lastTool || 'Standby';
  }

  function renderRig() {
    for (const button of rig.querySelectorAll('[data-partner], [data-tool]')) {
      const type = button.dataset.partner ? 'partner' : 'tool';
      button.setAttribute('aria-pressed', String(button.dataset[type] === shift[type]));
      button.disabled = !shift.idle || shift.stopped;
    }
    $('#rig-note').textContent = shift.idle && !shift.stopped
      ? shift.job.name + ' needs the ' + shift.job.tool + '.' : 'Refit between transfers with the line running.';
  }

  function toggleSound() {
    const button = $('#shift-sound');
    context ??= new AudioContext();
    soundOn = !soundOn;
    if (soundOn) {
      context.resume();
      sound(310, 620, .14);
    } else context.suspend();
    button.setAttribute('aria-pressed', String(soundOn));
    button.setAttribute('aria-label', soundOn ? 'Mute sound' : 'Enable sound');
  }

  function renderHud() {
    const { job, phase, stopped, complete, partner, tool } = shift;
    const remaining = Math.ceil(shift.seconds);
    const clock = Math.floor(remaining / 60) + ':' + twoDigits(remaining % 60);
    if ($('#shift-clock').textContent !== clock) $('#shift-clock').textContent = clock;
    sync.classList.toggle('locked', shift.locked);
    if (phase === 'align') sync.querySelector('b').style.left = shift.needle * 100 + '%';
    const next = [job.id, phase, tool, partner, stopped, warning, shift.scanned].join('/');
    if (status === next) return;
    status = next;
    $('#shift-title').textContent = shift.started ? job.name : 'Night shift';
    $('#shift-order-id').textContent = shift.started
      ? 'Order ' + twoDigits(job.id) + ' / ' + job.kg + ' kg' : 'After hours / AI operator';
    $('#shift-brief').textContent = shift.started
      ? 'Bay ' + (job.from + 1) + ' → ' + (job.to + 1) + ' · ' + names[job.tool]
      : 'Automate as many tasks as you can before dawn.';
    $('#shift-score').textContent = twoDigits(shift.tasks);
    $('#shift-pause').setAttribute('aria-pressed', String(stopped));
    $('#shift-pause').setAttribute('aria-label', stopped ? 'Resume shift' : 'Pause shift');
    $('#shift-pause').disabled = complete;
    $('#shift-telemetry').disabled = complete;
    if (complete && !sensors.hidden) telemetry();
    $('#shift-tool-name').textContent = names[tool];
    $('#shift-tool').disabled = !shift.idle;
    $('#shift-tool').classList.toggle('required', shift.idle && tool !== job.tool);
    $('#shift-link').textContent = partner === 'off' ? 'Solo' : 'Devin · MCP sim';
    $('#shift-break').hidden = !stopped;
    $('#shift-end').hidden = !complete;
    panel.classList.toggle('interrupted', stopped || complete);
    if (complete) {
      let best = shift.tasks;
      try {
        best = Math.max(best, Number(localStorage.getItem(bestKey)) || 0);
        localStorage.setItem(bestKey, String(best));
      } catch { /* Storage is optional. */ }
      $('#shift-total').textContent = shift.tasks + ' tasks automated';
      $('#shift-summary').textContent = shift.shipped + ' cases · ' + shift.mass + ' kg · ' + shift.perfect
        + ' clean handoffs · Best ' + best;
    }
    const [label, help, busy] = cue(shift);
    $('#shift-hint').textContent = warning || help;
    $('#shift-hint').classList.toggle('warning', !!warning);
    action.querySelector('span').textContent = label;
    action.disabled = !!busy;
    sync.hidden = phase !== 'align';
    sync.style.setProperty('--lock', 100 * shift.tolerance + '%');
    pins.forEach((button, i) => {
      const target = i === shift.target;
      button.classList.toggle('selected', target);
      button.classList.toggle('loaded', shift.holding);
      button.disabled = !(shift.idle || phase === 'carry' || (phase === 'align' && partner !== 'relay'));
      button.setAttribute('aria-label', 'Bay ' + (i + 1));
    });
    if (!sensors.hidden) readSensors();
  }

  function issue(name, value) {
    warning = shift.command(name, value) || '';
    warningTime = warning ? 1.8 : 0;
    if (warning) sound(140, 64, .23);
    else if (name === 'move') sound(92, 308, .55);
    else if (name === 'tool') sound(214, 97, .11);
    else sound(440, 620, .08);
    renderHud();
  }
  function chooseBay(i) {
    if (pins[i].disabled) return;
    if (shift.phase === 'align' && i === shift.target) issue('release');
    else if (shift.phase === 'carry' && !shift.scanned && i === shift.job.from) issue('inspect');
    else issue('move', i);
  }
  function swap() { issue('tool', shift.tool === 'clamp' ? 'vacuum' : 'clamp'); }
  function primary() {
    if (shift.stopped) issue('stop');
    else if (shift.complete) { shift.reset(); renderHud(); }
    else if (action.disabled) return;
    else if (shift.idle && shift.job.tool !== shift.tool) swap();
    else if (shift.phase === 'carry' && !shift.scanned) issue('inspect');
    else chooseBay(shift.target);
  }
  function configure() { renderRig(); rig.showModal(); }
  function telemetry() {
    if (shift.complete && sensors.hidden) return;
    sensors.hidden = !sensors.hidden;
    $('#shift-telemetry').setAttribute('aria-expanded', String(!sensors.hidden));
    readSensors();
  }
  function onKey(event) {
    if (inDialog() || event.ctrlKey || event.metaKey || event.altKey) return;
    const { code } = event;
    if (code === 'Space' && event.target.matches('button:focus-visible') && event.target !== action) return;
    const controls = {
      Escape: () => games.showModal(), KeyT: swap, KeyR: configure,
      KeyI: telemetry, KeyP: () => issue('stop'), Space: primary,
      Digit1: () => chooseBay(0), Digit2: () => chooseBay(1), Digit3: () => chooseBay(2),
    };
    if (controls[code]) {
      event.preventDefault();
      if (!event.repeat) controls[code]();
    }
  }

  $('#shift-games').addEventListener('click', () => games.showModal());
  $('#shift-sound').addEventListener('click', toggleSound);
  $('#shift-pause').addEventListener('click', () => issue('stop'));
  $('#shift-resume').addEventListener('click', () => issue('stop'));
  $('#shift-replay').addEventListener('click', primary);
  $('#shift-tool').addEventListener('click', swap);
  $('#shift-telemetry').addEventListener('click', telemetry);
  $('#shift-rig').addEventListener('click', configure);
  $('#rig-close').addEventListener('click', () => rig.close());
  $('#rig-done').addEventListener('click', () => rig.close());
  action.addEventListener('click', primary);
  pins.forEach((pin, i) => pin.addEventListener('click', () => chooseBay(i)));
  for (const button of rig.querySelectorAll('[data-partner], [data-tool]')) {
    button.addEventListener('click', () => {
      const type = button.dataset.partner ? 'partner' : 'tool';
      issue(type, button.dataset[type]);
      renderRig();
    });
  }

  let lastTime = performance.now();
  function frame(now) {
    const elapsed = Math.min(.25, (now - lastTime) / 1000);
    lastTime = now;
    const dt = inDialog() || shift.stopped || shift.complete || document.hidden ? 0 : elapsed;
    const previous = shift.phase;
    if (dt) {
      shift.step(dt);
      copilot();
      if (warningTime > 0 && (warningTime -= dt) <= 0) warning = '';
      if (previous !== shift.phase) {
        if (shift.phase === 'grip' || shift.phase === 'open') sound(145, 43, .2, .09);
        if (shift.phase === 'dispatch') sound(shift.precise ? 520 : 290, shift.precise ? 980 : 230, .42);
      }
    }
    cell.render(shift, dt, reduced.matches, pins);
    renderHud();
    lastRead += dt;
    if (!sensors.hidden && lastRead > .1) { readSensors(); lastRead = 0; }
    requestAnimationFrame(frame);
  }
  window.addEventListener('keydown', onKey);
  window.addEventListener('pageshow', event => {
    if (!event.persisted || !games.open) return;
    games.close();
    shift.reset();
    warning = '';
    if (!sensors.hidden) telemetry();
    renderHud();
  });
  document.addEventListener('visibilitychange', () => {
    lastTime = performance.now();
    if (soundOn) document.hidden ? context.suspend() : context.resume();
  });
  panel.hidden = false;
  renderHud();
  requestAnimationFrame(frame);
}
