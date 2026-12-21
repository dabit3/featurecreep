import { bridges, clamp, command, keyId, lip, minimum, Run } from './run.js';
import { createScene, loadArt } from './scene.js';
import { workshop } from './sound.js';

function drawGauge(canvas, brass, pressure, { low, high }) {
  const c = canvas.getContext('2d');
  const angle = p => (p * 2.3 - 205) * Math.PI / 180;
  c.clearRect(0, 0, 460, 460);
  c.drawImage(brass, 0, 0, 460, 460);
  c.save();
  c.translate(230, 230);
  c.beginPath();
  c.arc(0, 0, 129, angle(low), angle(high));
  c.lineWidth = 22;
  c.strokeStyle = '#56af9c';
  c.stroke();
  for (let p = 0; p <= 100; p += 2) {
    c.save();
    c.rotate(angle(p));
    const major = p % 10 === 0;
    c.fillStyle = '#392920';
    c.fillRect(major ? 105 : 120, -2, major ? 34 : 18, major ? 6 : 3);
    c.restore();
  }
  c.rotate(angle(pressure));
  c.beginPath();
  c.moveTo(139, 0);
  c.lineTo(-22, -9);
  c.lineTo(-22, 9);
  c.closePath();
  c.fillStyle = '#a92c17';
  c.fill();
  c.beginPath();
  c.arc(0, 0, 17, 0, Math.PI * 2);
  c.fillStyle = '#493220';
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = '#b98740';
  c.stroke();
  c.restore();
}

function instructions(g) {
  const p = g.pressure;
  if (g.elapsed < g.passUntil && !g.charged) {
    return ['Pump to ' + g.charge + ' psi', 'Clean pass!  ·  ' + g.cleared + ' of 3 bridges'];
  }
  if (!g.bridge) {
    if (p < 90) return ['Pump to 90 psi', 'Keep it full to launch!'];
    return ['Ready to launch', 'Keep 90 psi to the ramp'];
  }
  if (!g.charged) {
    const hint = g.cleared ? g.bridge.name + ' ahead'
      : g.spring ? 'Spring tide  ·  Tighter arches' : 'Each stroke raises the tide';
    return ['Pump to ' + g.charge + ' psi', hint];
  }
  if (p < minimum) return ['Too flat! Tap pump', 'Stay above 12 psi to roll'];
  if (g.goal.high < 100) {
    if (p > g.limit) return ['Vent to ' + g.limit + ' psi',
      g.jammed ? 'Wedged! Hold the valve open' : g.bridge.name + ' ahead'];
    return ['Let go and roll', 'Keep below ' + g.limit + ' psi until clear'];
  }
  return ['Let go and roll', g.bridge.name + '  ·  ' + g.limit + ' psi limit'];
}

function write(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function instruments(root, brass) {
  const gauge = root.querySelector('#pmo-meter canvas');
  const psi = root.querySelector('#pmo-psi');
  const tide = root.querySelector('#pmo-tide');
  const level = root.querySelector('#pmo-level');
  const action = root.querySelector('#pmo-action');
  const hint = root.querySelector('#pmo-hint');
  const route = root.querySelector('#pmo-course');
  const stops = [...route.children];
  stops.forEach((node, i) => { node.style.left = (bridges[i]?.x ?? lip) / lip * 100 + '%'; });
  const buttons = root.querySelectorAll('[data-stroke]');
  let previous = '';
  let routePercent, tidePercent;
  return g => {
    const [order, note] = instructions(g);
    write(action, order);
    write(hint, note);
    const pressure = g.pressure > g.goal.high ? Math.ceil(g.pressure) : Math.floor(g.pressure);
    const key = [pressure, g.goal.low, g.goal.high].join();
    if (key !== previous) {
      write(psi, String(pressure));
      drawGauge(gauge, brass, pressure, g.goal);
      previous = key;
    }
    const rising = Math.floor(g.tide);
    if (tidePercent !== rising) {
      write(level, rising + '%');
      tide.style.setProperty('--tide', rising + '%');
      tide.classList.toggle('pmo-danger', rising >= 75);
      tidePercent = rising;
    }
    const progress = Math.floor(clamp(g.x / lip) * 100);
    if (progress !== routePercent) {
      route.style.setProperty('--travel', progress + '%');
      route.setAttribute('aria-valuenow', progress);
      stops.forEach((node, i) => node.classList.toggle('pmo-clear', i < g.cleared));
      routePercent = progress;
    }
    for (const button of buttons) {
      const pressed = button.dataset.stroke === 'pump' ? g.pumping && !g.venting : g.venting;
      if (button.getAttribute('aria-pressed') !== String(pressed)) button.setAttribute('aria-pressed', pressed);
    }
  };
}

export async function mountPuncture(root) {
  const get = id => root.querySelector('#pmo-' + id);
  const book = get('book');
  const canal = get('canal');
  const display = get('run');
  const end = get('end');
  const play = get('play');
  const sound = workshop();
  const held = new Map();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const external = [document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  const obscured = () => external.some(dialog => dialog.open);
  let run, scene, hud;
  let time = 0;
  let last = 0;
  let paused = false;
  let raf;

  function release(id) {
    const action = held.get(id);
    if (!action) return;
    held.delete(id);
    if (![...held.values()].includes(action)) run.release(action);
  }

  function releaseAll() {
    for (const id of held.keys()) release(id);
    sound.mix(null);
  }

  function page(name) {
    root.dataset.page = name;
    display.hidden = name !== 'run';
    end.hidden = name !== 'end';
  }

  function dismiss() {
    book.close();
    paused = false;
    last = 0;
    if (run) canal.focus({ preventScroll: true });
  }

  function start(spring = false) {
    releaseAll();
    sound.unlock();
    run = new Run(spring, sound.sound);
    page('run');
    dismiss();
    scene.resize();
    cancelAnimationFrame(raf);
    frame(performance.now());
  }

  function home() {
    releaseAll();
    run = null;
    cancelAnimationFrame(raf);
    dismiss();
    page('title');
    play.focus({ preventScroll: true });
  }

  function prepareResult() {
    releaseAll();
    display.hidden = true;
    const won = run.phase === 'won';
    const bestKey = 'punctured-moon:best:' + (run.spring ? 'spring' : 'normal');
    let result;
    if (won) {
      let best = run.elapsed;
      try {
        const previous = Number(localStorage.getItem(bestKey));
        if (previous > 0) best = Math.min(previous, run.elapsed);
        localStorage.setItem(bestKey, best);
      } catch { /* Storage is optional. */ }
      result = run.clean + '/3 clean arches  ·  ' + run.elapsed.toFixed(1) + 's  ·  Best ' + best.toFixed(1) + 's';
    } else {
      result = run.jammed ? 'Vent below the bridge limit to get unstuck.'
        : run.pressure < minimum ? 'Keep at least 12 psi to stay rolling.'
        : 'Let go between strokes to keep the tide down.';
    }
    write(end.querySelector('h2'), won ? 'Back in orbit!' : 'Your shop floated away!');
    write(end.querySelector('p'), result);
    write(get('again'), won ? 'Ride again' : 'Retry');
    write(get('mode'), run.spring ? 'Normal tide' : 'Spring tide');
    get('mode').hidden = !won && !run.spring;
    get('mode').title = run.spring ? 'Standard bridges and leak' : 'Faster flood, bigger leak and tighter arches';
  }

  function frame(now) {
    const dt = last ? clamp((now - last) / 1000, 0, .2) : 0;
    last = now;
    if (!paused) {
      time += dt;
      run.advance(dt);
      sound.mix(run);
      if (run.phase === 'won' || run.phase === 'lost') {
        // Commit the time at launch, even if R skips the flight.
        if (!display.hidden) prepareResult();
        if (end.hidden && run.finish > (run.phase === 'won' ? 1.9 : 3.1)) {
          page('end');
          get('again').focus({ preventScroll: true });
        }
      } else hud(run);
      scene.paint(run, reduced.matches ? 0 : time, reduced.matches);
    }
    raf = requestAnimationFrame(frame);
  }

  function openBook(guide) {
    releaseAll();
    paused = true;
    get('guide').hidden = get('close').hidden = !guide;
    get('break').hidden = guide;
    write(get('heading'), guide ? 'How to play' : 'Paused');
    if (!guide) write(get('break').querySelector('p'), (run.spring ? 'Spring tide' : 'Normal tide') +
      '  ·  ' + run.cleared + ' of 3 bridges crossed');
    if (!book.open) book.showModal();
    book.scrollTop = 0;
    get(guide ? 'close' : 'resume').focus({ preventScroll: true });
  }

  function closeGuide() {
    if (run && end.hidden && !get('guide').hidden) openBook(false);
    else dismiss();
  }

  function toggleSound() {
    get('sound').setAttribute('aria-pressed', sound.mute());
  }

  get('guide-link').onclick = get('help').onclick = get('rules').onclick = () => openBook(true);
  get('close').onclick = closeGuide;
  book.oncancel = event => { event.preventDefault(); closeGuide(); };
  get('sound').onclick = toggleSound;
  get('pause').onclick = () => openBook(false);
  get('resume').onclick = dismiss;
  get('restart').onclick = get('reset').onclick = get('again').onclick = () => start(run.spring);
  get('mode').onclick = () => start(!run.spring);
  root.querySelectorAll('.pmo-home').forEach(button => { button.onclick = home; });

  function background() {
    releaseAll();
    if (!run || !end.hidden || book.open) return;
    if (obscured()) paused = true;
    else openBook(false);
  }
  for (const dialog of external) {
    new MutationObserver(background).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  window.addEventListener('blur', background);
  document.addEventListener('visibilitychange', () => { if (document.hidden) background(); });

  function hold(id, action) {
    if (held.has(id) || book.open || obscured()) return;
    if (!run && action === 'pump' && scene) start();
    if (!run || display.hidden || paused) return;
    sound.unlock();
    held.set(id, action);
    run.press(action);
  }

  for (const button of root.querySelectorAll('[data-stroke]')) {
    button.onpointerdown = event => {
      if (event.button !== 0) return;
      event.preventDefault();
      canal.focus({ preventScroll: true });
      button.setPointerCapture(event.pointerId);
      hold(event.pointerId, button.dataset.stroke);
    };
    button.onlostpointercapture = button.onpointerup = button.onpointercancel =
      event => release(event.pointerId);
    button.oncontextmenu = event => event.preventDefault();
    button.onclick = event => {
      if (event.detail === 0) {
        hold('activate', button.dataset.stroke);
        release('activate');
      }
    };
  }

  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || obscured() || event.ctrlKey || event.metaKey || event.altKey) return;
    const button = event.key === ' ' && event.target.closest?.('button');
    const action = button ? button.dataset.stroke : command(event.key);
    if (!action) return;
    if (book.open && !['pause', 'sound', 'retry'].includes(action)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (action === 'sound') toggleSound();
    else if (action === 'guide') openBook(true);
    else if (action === 'pause') {
      if (book.open) closeGuide();
      else if (run && end.hidden) openBook(false);
    } else if (action === 'retry' && run) start(run.spring);
    else if (action === 'pump' || action === 'vent') hold(keyId(event), action);
  });
  window.addEventListener('keyup', event => release(keyId(event)));

  const art = await loadArt();
  scene = createScene(canal, art);
  hud = instruments(root, art.gauge);
  new ResizeObserver(() => {
    if (!run) return;
    scene.resize();
    scene.paint(run, reduced.matches ? 0 : time, reduced.matches);
  }).observe(canal);
  play.onclick = () => start();
  write(play.querySelector('span'), 'Play');
  play.disabled = false;
}
