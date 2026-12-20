import { approaches, glideHeight, goals, percentage, room, runwayDistance, stoppingDistance } from './flight.js';
import { artUrl } from './scene.js';

export function guidance(s) {
  if (s.result === 'landed') return ['Stopped', 'Welcome to Mars.', 'go'];
  if (s.result === 'cooked') return ['100%', 'Mars reloaded.', 'warn'];
  if (s.result) return ['Out of runway', ''];
  if (s.contact) {
    if (!s.locked) return ['Hold Brake', 'The bar stopped. You’re still rolling!', 'warn'];
    if (s.skid) return ['Hard landing', 'Stay on the brakes.', 'warn'];
    return ['Braking', 'Keep holding until you stop.', 'lock'];
  }
  if (s.locked) return ['Load frozen', 'Keep holding to land and stop.', 'lock'];
  if (s.load >= 99) return ['Brake now!', 'Hold to freeze the bar at 99%.', 'go'];
  const projected = glideHeight(s);
  if (s.entry || projected < -6) return ['Hold Lift', 'Stay up while the runway grows.'];
  if (s.height < 5 && s.vertical < 0) return ['Flare', 'Tap Lift to soften the landing.'];
  // Leave the last two metres to the flare, except in the surging storm.
  if (projected < (s.strip.id === 'tharsis' ? 0 : -2)) {
    return ['Tap Lift', 'Stay just above the strip until 99%.'];
  }
  if (projected > 6) return ['Descend', 'Let go of Lift. Get low before 99%.', 'warn'];
  return ['Glide in', 'Release Lift. Hold Brake at 99%.', 'go'];
}

function text(el, label) {
  if (el.textContent !== label) el.textContent = label;
}

export function brakingMargin(s) {
  // Only the wheels can use this stopping distance. In flight the Skiff
  // will still travel forward before the tyres grip.
  if (!s.contact || s.result) return '';
  return room(s) >= stoppingDistance(s) ? 'Enough runway to stop.' : 'Not enough runway to stop.';
}

export function instruments(root) {
  const el = id => root.querySelector('#rw-' + id);
  const status = el('state'), display = el('cockpit'), percent = el('percent');
  const alt = el('alt'), speed = el('speed'), call = el('call'), advice = el('advice');
  const pedal = el('pedal'), lift = el('lift'), brake = el('brake');
  const guide = call.parentNode, sink = el('sink'), roll = el('roll');
  const remaining = el('remaining'), margin = el('margin');
  return s => {
    text(alt, String(Math.ceil(s.height)));
    text(speed, String(Math.ceil(s.speed)));
    text(sink, s.contact ? 'On deck' : (s.vertical > 0 ? '↑ ' : '↓ ') + Math.abs(s.vertical).toFixed(1) + ' m/s');
    text(roll, 'Stop ' + Math.ceil(stoppingDistance(s)) + ' m');
    text(remaining, 'Runway remaining: ' + runwayDistance(room(s)));
    text(margin, brakingMargin(s));
    text(percent, percentage(s.load));
    const pinned = s.contact || s.locked;
    text(status, s.load === 100 ? 'Mars loaded' : s.contact ? 'Load at touchdown'
      : s.locked ? 'Mars frozen' : 'Mars loading');
    display.classList.toggle('rw-pinned', s.locked || s.result === 'landed');
    display.classList.toggle('rw-critical', !!(s.contact && !s.locked) || (!pinned && s.load >= 99));
    text(pedal, s.contact ? 'Hold to stop' : 'Freeze load');
    lift.disabled = !!s.contact;
    lift.ariaPressed = String(s.lifting);
    brake.ariaPressed = String(s.locked);
    const [title, note, tone = ''] = guidance(s);
    text(call, title);
    text(advice, note);
    if (guide.dataset.tone !== tone) guide.dataset.tone = tone;
  };
}

export function logbook(strip, local, save = false) {
  const key = 'runway:' + strip.id;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Number.isFinite(saved?.best) && Array.isArray(saved.marks)) {
      local = {
        best: Math.max(local.best, saved.best),
        marks: goals.map((_, i) => !!(local.marks[i] || saved.marks[i])),
      };
    }
    if (save) localStorage.setItem(key, JSON.stringify(local));
  } catch { /* Private browsing: keep flight marks for this visit. */ }
  return local;
}

export function routeList(list, onPick) {
  const logs = approaches.map(() => ({ best: 0, marks: [] }));
  function saved(i) {
    logs[i] = logbook(approaches[i], logs[i]);
    return logs[i];
  }
  const rows = approaches.map((strip, i) => {
    const button = document.createElement('button');
    button.style.setProperty('--vista', `url("${artUrl(strip.id)}")`);
    const name = document.createElement('b');
    name.textContent = strip.name;
    const best = document.createElement('small');
    const conditions = document.createElement('span');
    conditions.textContent = strip.conditions;
    button.append(name, best, conditions);
    button.addEventListener('click', () => onPick(i));
    list.append(button);
    return { button, best };
  });
  return {
    saved,
    save(i, value) {
      logs[i] = logbook(approaches[i], value, true);
    },
    show(current) {
      rows.forEach(({ button, best }, i) => {
        const log = saved(i);
        best.textContent = log.best ? `${percentage(log.best)}% · ${log.marks.filter(Boolean).length}/3` : 'Unflown';
        button.setAttribute('aria-pressed', String(current === i));
      });
    },
  };
}

function drawTrace(el, s) {
  const x = load => 400 * (load - s.strip.start) / (100 - s.strip.start);
  const y = height => 58 - height;
  text(el('origin'), s.strip.start + '%');
  el('zone').setAttribute('x', x(99));
  el('zone').setAttribute('width', 400 - x(99));
  el('path').setAttribute('d', 'M' + s.trace.map(([load, height]) => x(load) + ',' + y(height)).join(' '));
  el('deck').setAttribute('d', 'M0,60H' + x(s.load));
  el('pin').setAttribute('cx', x(s.load));
  el('pin').setAttribute('cy', y(s.height));
}

export function report(dialog, s, best, earned) {
  const win = s.result === 'landed';
  const el = id => dialog.querySelector('#rw-' + id);
  const percent = percentage(s.load) + '%';
  const record = win && s.load > best ? ' · New best' : '';
  text(el('log'), `${s.strip.name} / ${percent}${record}`);
  drawTrace(el, s);
  dialog.classList.toggle('rw-loss', !win);
  el('next').hidden = !win;
  el('marks').hidden = !win;
  if (win) {
    text(el('verdict'), s.load >= 99 ? '99% club' : 'Touchdown');
    const hint = s.contact.sink > 6 ? ' Tap Lift just before touchdown to cut the skid.' : '';
    text(el('instruction'), `Stopped with ${room(s).toFixed(1)} m to spare. Touchdown: ${s.contact.sink.toFixed(1)} m/s down.` + hint);
    el('marks').replaceChildren(...goals.map((label, i) => {
      const item = document.createElement('li');
      item.textContent = label;
      if (earned[i]) item.className = 'rw-earned';
      item.setAttribute('aria-label', label + (earned[i] ? ', earned' : ', not earned'));
      return item;
    }));
  } else if (s.result === 'cooked') {
    text(el('verdict'), 'Cooked!');
    text(el('instruction'), 'Mars hit 100% with you still in the air. Get low sooner, then hold Brake at 99% to freeze the load.');
  } else {
    text(el('verdict'), 'Out of runway');
    const short = Math.ceil(s.contact.stop - s.contact.room);
    if (short > 0) {
      const hint = s.contact.frozen && s.load >= 96
        ? 'Get lower before you freeze the bar. Every second in the air costs runway.'
        : 'Use Lift to stay up longer. The bar stops growing when your wheels touch.';
      text(el('instruction'), `You needed ${short} m more runway. ` + hint);
    } else {
      text(el('instruction'), 'You had enough pavement. Hold Brake as the wheels touch and keep it down until you stop.');
    }
  }
}
