import { Flight, HZ, TICKS, minimumCrew, yards } from './yard.js';
import { guidance, pad, receipt } from './dispatch.js';
import { Pilot } from './pilot.js';
import { loadArt } from './paint.js';
import { Scene } from './scene.js';
import { Sound } from './sound.js';

const storage = 'featurecreep.junkyard.grades';

export async function mountJunkyard(root) {
  const el = id => root.querySelector('#jy-' + id);
  const canvas = el('scene');
  const sheet = el('sheet');
  const sound = new Sound();
  const touch = matchMedia('(pointer: coarse)');
  const scene = new Scene(canvas, await loadArt(), el('top'), el('bottom'));
  const pilot = new Pilot(canvas, () => scene.view, () => playing() && flight);
  const buttons = ['go', 'undo', 'retry', 'help', 'speaker', 'home'];
  const clock = el('timer');
  const reel = el('reel').firstElementChild;
  const order = el('order');
  const loop = el('loop');
  const flash = el('splice');
  const grades = [];
  try {
    const saved = JSON.parse(localStorage.getItem(storage));
    for (const i of yards.keys()) if (['A', 'B', 'C'].includes(saved?.[i])) grades[i] = saved[i];
  } catch { /* Private windows can disable storage. */ }

  let yard = 0, flight, tapes = [], page;
  let last = 0, budget = 0, lastPaint = -Infinity;
  function playing() {
    return flight && !flight.won && !sheet.open && !document.hidden;
  }

  function set(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function instruments() {
    const left = TICKS - flight.tick;
    const deci = Math.ceil(left * 10 / HZ);
    const [headline, tip, ready] = guidance(flight, touch.matches);
    set(el('seconds'), pad(Math.floor(deci / 10)));
    set(el('decimal'), '.' + deci % 10);
    clock.classList.toggle('jy-last', left <= HZ * 5);
    reel.style.transform = 'scaleX(' + left / TICKS + ')';
    set(el('nuts'), String(flight.haul));
    set(order.firstElementChild, headline);
    set(order.lastElementChild, tip);
    loop.classList.toggle('jy-ready', Boolean(ready));
    if (flight.tick >= .65 * HZ) flash.hidden = true;
  }

  function redraw() {
    scene.paint(flight, pilot.target, performance.now() / 1000);
  }

  function reset() {
    scene.reset();
    pilot.clear();
    last = performance.now();
    budget = 0;
    flight = new Flight(yards[yard], tapes);
    set(el('number'), pad(tapes.length + 1));
    set(el('fleet'), tapes.length + (tapes.length === 1 ? ' ghost' : ' ghosts'));
    flash.hidden = true;
    instruments();
    redraw();
    canvas.focus({ preventScroll: true });
  }

  function launch(index) {
    sheet.close();
    sound.start();
    sound.play('launch');
    yard = index;
    tapes = [];
    root.classList.add('jy-in-shift');
    el('poster').hidden = el('head').hidden = true;
    el('instruments').hidden = false;
    set(el('id'), 'Yard ' + pad(yard + 1));
    set(el('name'), yards[yard].name);
    scene.resize();
    reset();
  }

  function splice() {
    if (!playing() || flight.tick < 6) return;
    tapes.push(flight.seal());
    sound.play('loop');
    reset();
    set(flash, '+1 ghost');
    flash.hidden = false;
  }

  function show(name, heading, stamp, primary, options = []) {
    sound.thrust(0);
    pilot.clear();
    page = name;
    set(el('heading'), heading);
    set(el('stamp'), stamp);
    for (const part of ['manual', 'list', 'report']) el(part).hidden = part !== name;
    el('close').hidden = name === 'report';
    el('actions').hidden = !primary;
    for (const id of buttons) el(id).hidden = id !== 'go' && !options.includes(id);
    set(el('go'), primary || '');
    if (!sheet.open) sheet.showModal();
    if (primary) el('go').focus({ preventScroll: true });
    sheet.scrollTop = 0;
  }

  function pause() {
    if (!flight || flight.won || sheet.open) return;
    const options = ['retry', 'help', 'speaker', 'home'];
    if (tapes.length) options.push('undo');
    show('pause', 'Shift paused', yards[yard].name + ' / Loop ' + pad(tapes.length + 1), 'Resume', options);
  }

  function resume() {
    sheet.close();
    last = performance.now();
    if (flight) canvas.focus({ preventScroll: true });
  }

  function back() {
    if (page === 'report') return;
    if (page === 'manual' && flight) {
      sheet.close();
      pause();
    } else resume();
  }

  function menu() {
    sheet.close();
    sound.thrust(0);
    flight = null;
    tapes = [];
    root.classList.remove('jy-in-shift');
    el('poster').hidden = el('head').hidden = false;
    el('instruments').hidden = true;
    scene.resize();
    redraw();
    el('launch').focus({ preventScroll: true });
  }

  function list() {
    const choices = el('list');
    choices.replaceChildren();
    yards.forEach((level, i) => {
      const item = document.createElement('button');
      item.dataset.no = pad(i + 1);
      const detail = minimumCrew(level) + ' loops' + (level.hot ? ' / 5s grip' : ' / steady grip');
      item.innerHTML = '<b>' + level.name + '</b><span>' + detail + '</span><em>' + (grades[i] || '–') + '</em>';
      item.onclick = () => launch(i);
      choices.append(item);
    });
    show('list', 'Choose yard', 'Work orders / Best grade');
  }

  function finish() {
    const { grade, report } = receipt(flight);
    if (!grades[yard] || grade < grades[yard]) {
      grades[yard] = grade;
      try { localStorage.setItem(storage, JSON.stringify(grades)); } catch { /* Scores remain in memory. */ }
    }
    set(el('grade'), grade);
    set(el('results'), report);
    sound.play('won');
    const lastYard = yard === yards.length - 1;
    show('report', 'Yard cleared', 'Dock receipt / ' + yards[yard].name,
      lastYard ? 'Choose yard' : 'Next yard', ['retry', 'home']);
  }

  function toggle() {
    sound.toggle();
    el('sound').setAttribute('aria-pressed', String(sound.enabled));
    set(el('speaker'), sound.enabled ? 'Sound on' : 'Sound off');
    if (playing()) canvas.focus({ preventScroll: true });
  }

  el('go').onclick = () => {
    if (page !== 'report') back();
    else if (yard < yards.length - 1) launch(yard + 1);
    else {
      menu();
      list();
    }
  };
  el('pause').onclick = pause;
  el('close').onclick = back;
  el('retry').onclick = () => launch(yard);
  el('undo').onclick = () => {
    tapes.pop();
    resume();
    reset();
  };
  el('home').onclick = menu;
  el('help').onclick = el('guide').onclick = () => show('manual', 'How to play', 'Tug 07 / Field guide', 'Got it');
  el('speaker').onclick = el('sound').onclick = toggle;
  el('yards').onclick = list;
  el('launch').onclick = () => launch(0);
  el('launch').disabled = false;
  set(el('launch').firstElementChild, 'Start shift');
  loop.onclick = splice;
  sheet.oncancel = event => {
    event.preventDefault();
    back();
  };
  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
    if (event.code === 'KeyM' && !event.repeat) toggle();
    if (!playing()) return;
    if (pilot.key(event.code)) {
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' && event.target.tagName === 'BUTTON') return;
    if (event.repeat) return;
    if (event.code === 'Space') {
      event.preventDefault();
      splice();
    } else if (event.code === 'Escape' || event.code === 'KeyP') pause();
    else if (event.code === 'KeyR') launch(yard);
  });
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  window.addEventListener('resize', () => {
    scene.resize();
    redraw();
  });
  scene.motion.addEventListener('change', redraw);

  function frame(now) {
    const elapsed = Math.min(.5, Math.max(0, (now - last) / 1000));
    last = now;
    if (playing()) {
      budget += elapsed * HZ;
      while (budget >= 1 && !flight.won) {
        budget--;
        const { x, y } = pilot.input(flight.ship);
        flight.step(x, y);
        for (const event of flight.events) {
          scene.effect(event, flight.tick);
          sound.play(event.type);
        }
        flight.events.length = 0;
        if (flight.tick === TICKS && !flight.won) splice();
        if (flight.tick >= TICKS - 5 * HZ && flight.tick % HZ === 0) sound.play('tick');
      }
      sound.thrust(flight.ship.thrust);
      instruments();
      scene.paint(flight, pilot.target, now / 1000);
      if (flight.won) finish();
    } else if (!flight && !scene.motion.matches && !document.querySelector('dialog[open]') && now - lastPaint >= 32) {
      scene.paint(null, null, now / 1000);
      lastPaint = now;
    }
    requestAnimationFrame(frame);
  }
  redraw();
  requestAnimationFrame(frame);
}
