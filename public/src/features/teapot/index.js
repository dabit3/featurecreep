import { clamp, TOLL, Voyage } from './voyage.js';
import { artwork, Harbour } from './scene.js';
import { Kettle } from './kettle.js';

const write = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};

export async function mountTeapot(root) {
  const el = id => root.querySelector('#tl-' + id);
  const sea = el('sea'), log = el('log'), valves = el('valves');
  const buttons = [...valves.children];
  const history = document.getElementById('history-dialog');
  const games = document.getElementById('games-menu');
  const audio = new Kettle();
  const harbour = new Harbour(sea, await artwork());
  // Bind by the typed character, but match releases even if Shift changed it.
  const hands = new Map();
  const touch = matchMedia('(pointer: coarse)');
  let run, page, pointer, aim, last, frame, endAt, burst, overhead;
  let clock = 0;
  try {
    el('tide').hidden = localStorage.getItem('teapot-high-water') !== 'yes';
    audio.enabled = localStorage.getItem('teapot-sound') === 'yes';
  } catch {}
  el('sound').setAttribute('aria-pressed', String(audio.enabled));

  const playing = () => run && !run.result && !log.open && !history.open && !games.open;
  const open = () => !!(hands.size || pointer || burst > 0) && !run.ships[aim.target]?.docked;

  function stop() {
    cancelAnimationFrame(frame);
    pointer = null;
    burst = 0;
    hands.clear();
    audio.hush();
  }

  function resume() {
    if (log.open) log.close();
    page = null;
    sea.focus({ preventScroll: true });
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function size() {
    if (!run) return;
    const top = el('mast').getBoundingClientRect().bottom;
    const bottom = el('valves').getBoundingClientRect().top - 35;
    harbour.resize(top, bottom);
    harbour.draw(run, aim, open(), clock, endAt ? clock - endAt : 0);
  }

  function start(gale = false) {
    stop();
    audio.unlock();
    root.dataset.view = 'voyage';
    run = new Voyage(gale);
    aim = { target: 0 };
    endAt = null;
    overhead = null;
    hud();
    size();
    resume();
    audio.tone(260, 525, .35, .07);
  }

  function home() {
    stop();
    run = page = null;
    if (log.open) log.close();
    root.dataset.view = 'title';
    el('play').focus({ preventScroll: true });
  }

  function sheet(type) {
    stop();
    page = type;
    const guide = type === 'guide', pause = type === 'pause', safe = type === 'safe';
    const title = {
      guide: 'How to play', pause: 'Voyage paused', short: 'Short on sugar',
      wreck: 'On the rocks', safe: 'All ships in port',
    };
    const tide = run?.gale ? 'High tide' : 'Evening crossing';
    write(el('label'), guide ? 'Teapot Lighthouse' : safe ? tide + ' · ' + run.time.toFixed(1) + ' s' : tide);
    write(el('heading'), title[type]);
    el('lessons').hidden = !guide;
    el('keys').hidden = touch.matches;
    el('reason').hidden = guide;
    const failed = run?.failed;
    const reason = {
      pause: 'The tide is still. Switch ships before the sugar gets hot.',
      short: failed?.name + ' has just ' + failed?.whole + ' whole lumps. Each ship needs four. A melting lump can’t pay the toll.',
      wreck: 'The current swept ' + failed?.name + ' onto a reef. When you see “Reef!”, give that sail a burst of steam.',
      safe: 'Customs collected ' + run?.paid + ' whole lumps. ' + (run?.spare === 6
        ? 'Six to spare. Not one lost!' : run?.spare + ' to spare.'),
    };
    write(el('reason'), reason[type] || '');
    el('receipt').hidden = guide || pause;
    el('receipt').replaceChildren();
    if (run?.result) {
      for (const ship of run.ships) {
        const line = document.createElement('span');
        line.textContent = ship.name + '\n' + (ship.docked ? 'Paid ' + TOLL : ship.whole + ' whole');
        el('receipt').append(line);
      }
    }
    write(el('main'), guide && !run ? 'Got it' : guide || pause ? 'Resume' : safe ? 'Sail again' : 'Try again');
    el('back').hidden = !run;
    el('secondary').hidden = !(pause || safe || (run?.gale && !guide));
    write(el('secondary'), pause ? 'Retry' : run?.gale ? 'Evening crossing' : 'Play high tide');
    if (!log.open) log.showModal();
    log.scrollTop = 0;
  }

  function primary() {
    if (!run) home();
    else if (run.result) start(run.gale);
    else resume();
  }

  function mute() {
    audio.enabled = !audio.enabled;
    if (!audio.enabled) audio.hush();
    else audio.unlock();
    try { localStorage.setItem('teapot-sound', audio.enabled ? 'yes' : 'no'); } catch {}
    el('sound').setAttribute('aria-pressed', String(audio.enabled));
  }

  function hud() {
    const active = run.ships[aim.target];
    const blowing = open();
    const alarm = run.ships.find(s => s.danger && !s.docked);
    const paid = run.lastPaid;
    let hint;
    if (run.result === 'safe') hint = 'All three in port · ' + run.paid + ' whole lumps paid';
    else if (run.result === 'wreck') hint = run.failed.name + ' struck a reef.';
    else if (run.result === 'short') hint = run.failed.name + ' can’t pay the toll.';
    else if (blowing && active?.heat >= .82) hint = 'Switch now! ' + active.name + ' is ' + (active.heat >= 1 ? 'losing sugar.' : 'getting hot.');
    else if (alarm) hint = 'Reef! Send steam to ' + alarm.name + '.';
    else if (paid && run.time - paid.dockedAt < 1.35) hint = paid.name + ' paid four whole lumps.';
    else if (!run.started) hint = touch.matches ? 'Hold a ship or its valve. Switch every second.' :
      'Hold a ship or 1, 2, 3  ·  Switch every second';
    else if (run.gale) hint = 'High tide  ·  Keep all three sails full';
    else hint = touch.matches ? 'Drag between ships to keep the sugar cool.' :
      'Drag between ships  ·  ↑ ↓ aim  ·  Space for steam';
    write(el('hint'), hint);
    write(el('count'), run.paid / TOLL + ' / 3');
    for (const ship of run.ships) {
      const button = buttons[ship.index];
      const down = String(blowing && ship === active);
      if (button.getAttribute('aria-pressed') !== down) button.setAttribute('aria-pressed', down);
      if (button.disabled !== ship.docked) button.disabled = ship.docked;
      const heat = Math.ceil(clamp(ship.heat) * 100);
      if (Number(button.dataset.heat) !== heat) {
        button.dataset.heat = heat;
        button.style.setProperty('--heat', heat / 100);
        button.style.setProperty('--temp', heat >= 82 ? '#ff6857' : '#ffbd52');
      }
      write(button.querySelector('b'), ship.docked ? '✓' : String(ship.whole));
      const label = ship.name + (ship.docked ? ', paid' : ', ' + ship.whole + ' whole sugar lumps, hold to steam');
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    }
  }

  function tick(now) {
    const dt = clamp((now - last) / 1000, 0, .1);
    clock += dt;
    last = now;
    const blowing = open();
    const events = run.advance(dt, aim.target, blowing);
    burst = Math.max(0, burst - dt);
    for (const name of events) audio.event(name);
    if (run.result && !endAt) {
      endAt = clock;
      audio.event(run.result);
      if (run.result === 'safe') {
        el('tide').hidden = false;
        try { localStorage.setItem('teapot-high-water', 'yes'); } catch {}
      }
      hands.clear();
      pointer = null;
      burst = 0;
    }
    audio.update(run, blowing && run.ships[aim.target]);
    hud();
    const finishTime = endAt ? clock - endAt : 0;
    harbour.draw(run, aim, blowing, clock, finishTime);
    if (finishTime >= (run.result === 'safe' ? 1.75 : .95)) sheet(run.result);
    else frame = requestAnimationFrame(tick);
  }

  function aimAt(e) {
    if (pointer?.buttons) {
      const area = valves.getBoundingClientRect();
      const i = clamp(Math.floor((e.clientX - area.left) * 3 / area.width), 0, 2);
      aim = { target: i };
    } else {
      aim = harbour.aim(run.ships, e.clientX, e.clientY);
    }
  }

  for (const control of [sea, valves]) {
    control.addEventListener('pointerdown', e => {
      if (!playing() || e.button !== 0 || pointer) return;
      if (control === valves && !e.target.closest('button:enabled')) return;
      e.preventDefault();
      audio.unlock();
      control.setPointerCapture(e.pointerId);
      pointer = { id: e.pointerId, buttons: control === valves, start: run.time };
      aimAt(e);
      sea.focus({ preventScroll: true });
    });
    control.addEventListener('pointermove', e => {
      const hover = !pointer && !hands.size && !burst && control === sea && e.pointerType === 'mouse';
      if (playing() && (pointer?.id === e.pointerId || hover)) aimAt(e);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      control.addEventListener(event, e => {
        if (pointer?.id !== e.pointerId) return;
        if (event === 'pointerup') burst = Math.max(0, .28 - (run.time - pointer.start));
        pointer = null;
      });
    }
    control.addEventListener('contextmenu', e => e.preventDefault());
  }
  buttons.forEach((button, i) => button.addEventListener('click', e => {
    if (e.detail === 0 && playing()) {
      aim = { target: i };
      burst = .72;
    }
  }));

  function turn(step) {
    const eligible = run.ships.filter(s => !s.docked);
    const index = eligible.findIndex(s => s.index === aim.target);
    const next = index < 0 ? (step > 0 ? 0 : eligible.length - 1) : (index + step + eligible.length) % eligible.length;
    aim = { target: eligible[next].index };
  }

  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || history.open || games.open) return;
    const key = e.key.toLowerCase();
    if (e.repeat && hands.get(e.code || key) !== key) return;
    if (key === 'm') {
      mute();
      return;
    }
    if (key === 'r' && run && page !== 'guide') {
      start(run.gale);
      return;
    }
    if (log.open || run?.result) return;
    if (key === '?') {
      sheet('guide');
      return;
    }
    const focus = e.target.closest?.('button, a');
    if (!run) {
      if (!focus && (key === ' ' || key === 'enter')) {
        e.preventDefault();
        start();
      }
      return;
    }
    if (key === 'escape') sheet('pause');
    else if (key === 'arrowup' || key === 'arrowleft') turn(-1);
    else if (key === 'arrowdown' || key === 'arrowright') turn(1);
    else if (key === ' ' || /^[123]$/.test(key)) {
      if (key === ' ' && focus && !valves.contains(focus)) return;
      if (!e.repeat) {
        audio.unlock();
        if (key !== ' ') aim = { target: Number(key) - 1 };
        else if (focus) aim = { target: buttons.indexOf(focus) };
        else if (aim.target < 0 || run.ships[aim.target].docked) turn(1);
        hands.set(e.code || key, key);
      }
    } else return;
    e.preventDefault();
    if (!log.open) sea.focus({ preventScroll: true });
  });
  window.addEventListener('keyup', e => {
    if (!hands.delete(e.code || e.key.toLowerCase())) return;
    const ship = [...hands.values()].reverse().find(k => k !== ' ');
    if (ship) aim = { target: Number(ship) - 1 };
  });

  el('guide').onclick = () => { if (!run?.result) sheet('guide'); };
  el('pause').onclick = () => { if (playing()) sheet('pause'); };
  el('sound').onclick = mute;
  el('play').onclick = () => start();
  el('tide').onclick = () => start(true);
  el('main').onclick = primary;
  el('back').onclick = home;
  el('secondary').onclick = () => start(page === 'pause' ? run.gale : !run.gale);
  log.addEventListener('cancel', e => {
    e.preventDefault();
    if (run?.result) home();
    else primary();
  });
  window.addEventListener('resize', size);
  function pause() {
    if (!run || log.open) return;
    if (history.open || games.open) {
      stop();
      overhead = run.result || 'pause';
    } else if (!overhead) sheet(run.result || 'pause');
  }
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  for (const dialog of [history, games]) {
    new MutationObserver(() => {
      if (dialog.open) pause();
      else if (overhead) {
        sheet(overhead);
        overhead = null;
      }
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  write(el('play'), 'Light the kettle');
  el('play').disabled = false;
}
