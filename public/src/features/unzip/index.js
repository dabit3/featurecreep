import { Voyage, clamp, moons } from './voyage.js';
import { loadArt, makeScene } from './view.js';
import { makeSound } from './sound.js';

const nameFor = i => 'Moon 0' + (i + 1) + ' · ' + moons[i].name;
const saveKey = i => 'unzip-the-moon:' + i;
function bestSaved(i) {
  try { return clamp(Number(localStorage.getItem(saveKey(i))) || 0, 0, 100); }
  catch { return 0; }
}
const meters = n => (Math.floor(n * 10 + 1e-7) / 10).toFixed(1) + ' m';
const water = n => Math.floor(n) + '%';
const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };

function instructions(run) {
  if (run.phase === 'approach') {
    if (run.aligned) return ['Release now to hook the pull!', 'good'];
    if (run.offset < 0 && (run.drive || run.missed)) return ['Past the ring! Hold Reverse to fly back.', 'bad'];
    return ['Hold Fly. Release when your tug is inside the gold ring.'];
  }
  if (!run.afloat) return ['Losing water! Reverse to slow the spill.', 'bad'];
  if (run.phase === 'sailing') {
    if (!run.clear) return ['Mast too tall! Unzip more before it hits.', 'bad'];
    return ['Under sail. Keep the gap steady.', 'good'];
  }
  if (run.clear) return [run.drive ? 'Release now, then sail out!' : 'Mast clear! Sail out before the sea drains.', 'good'];
  if (run.turn < .04) return ['Hooked! Hold Unzip for a lap. Release in turquoise.'];
  return ['Open ' + meters(Math.ceil((run.moon.mast - run.gap) * 10) / 10) + ' more to clear the mast.'];
}

function dialPoint(t, r) {
  const angle = Math.PI * clamp(t / 1.2);
  return [150 - Math.cos(angle) * r, 149 - Math.sin(angle) * r];
}

function arc(start, end) {
  if (start >= end) return '';
  return 'M' + dialPoint(start, 113) + ' A113 113 0 0 1 ' + dialPoint(end, 113);
}

export async function mountUnzip(root) {
  const $ = id => root.querySelector('#um-' + id);
  const art = await loadArt();
  const canvas = $('sea');
  const draw = makeScene(canvas, art);
  const sound = makeSound();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const records = moons.map((_, i) => bestSaved(i));
  const dialogs = [$('book'), $('harbor'), $('log'), document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const blocked = () => document.hidden || dialogs.some(d => d.open);
  let run, input, last = 0, time = 0, frame, shown;

  $('ticks').setAttribute('d', Array.from({ length: 49 }, (_, i) =>
    'M' + dialPoint(i / 40, 125) + 'L' + dialPoint(i / 40, i % 4 ? 121 : 113)).join(' '));

  function display() {
    shown = root.dataset.phase = run.phase;
    const title = shown === 'title';
    $('home').hidden = !title;
    $('bridge').hidden = !run.running;
    $('pause').hidden = !run.running;
    $('outcome').hidden = title || run.running;
    $('chart').hidden = !records.some(Boolean);
    if (title) return;
    const { vessel, mast, reserve } = run.moon;
    if (run.running) {
      const approach = shown === 'approach';
      write($('moon'), nameFor(run.index));
      write($('heading'), approach ? 'Hook the pull' : shown === 'sailing' ? 'Sailing out' : 'Open the seam');
      write($('mast'), vessel + ' · ' + mast + ' m');
      write($('reserve'), 'Keep ' + reserve + '% or more');
      $('glass').lastElementChild.style.left = reserve + '%';
      write($('fly').firstElementChild, approach ? 'Fly' : 'Unzip');
      $('sail').disabled = shown !== 'tow';
      return;
    }
    const won = shown === 'escaped';
    const lastMoon = run.index === moons.length - 1;
    const result = $('outcome');
    const saved = water(run.water);
    write(result.querySelector('.um-legend'), nameFor(run.index));
    if (won) {
      records[run.index] = Math.max(records[run.index], bestSaved(run.index));
      const best = run.water > records[run.index];
      if (best) {
        records[run.index] = run.water;
        try { localStorage.setItem(saveKey(run.index), String(run.water)); } catch { /* Private tab */ }
      }
      write(result.querySelector('h2'), lastMoon ? 'Fleet freed!' : 'Clear sailing!');
      const margin = run.gap - mast;
      const clearance = margin < .1 ? 'by a whisker' : 'with ' + meters(margin) + ' to spare';
      write(result.querySelector('p'), 'The ' + vessel.toLowerCase() + ' sailed free ' + clearance + '.');
      write(result.querySelector('strong'), saved + ' sea saved · ' + (best ? 'Personal best' : 'Best ' + water(records[run.index])));
    } else {
      const dry = shown === 'drained';
      write(result.querySelector('h2'), dry ? 'Sea drained' : 'Mast caught');
      write(result.querySelector('p'), dry ? 'The boat ran aground. Make a tighter cut and sail sooner.' :
        'The mast hit the teeth. Open to ' + mast + ' m before sailing out.');
      write(result.querySelector('strong'), 'Gap ' + meters(run.gap) + ' · ' + saved + ' sea left');
    }
    write($('next'), won ? lastMoon ? 'Moon chart' : 'Next moon' : 'Retry');
    write($('again'), won ? 'Try a tighter cut' : 'Return to title');
  }

  function gauges() {
    if (!run.running) return;
    const { gain, mast } = run.moon;
    const [hint, tone = ''] = instructions(run);
    write($('hint'), hint);
    if ($('hint').dataset.tone !== tone) $('hint').dataset.tone = tone;
    $('bridge').dataset.clear = String(run.clear);
    $('bridge').dataset.low = String(!run.afloat);
    write($('gap'), meters(run.gap));
    write($('water'), water(run.water));
    $('glass').firstElementChild.style.width = run.water + '%';
    $('green').setAttribute('d', arc(mast / gain, run.limit));
    $('danger').setAttribute('d', arc(run.limit, 1.2));
    $('needle').setAttribute('transform', 'rotate(' + (run.turn * 150) + ' 150 149)');
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, .1) : 0;
    last = now;
    if (!reduced.matches) time += dt;
    if (run.running) {
      const { turn, phase, clear } = run;
      run.step(dt);
      sound.update(run, turn, phase, clear);
      if (run.phase !== shown) {
        input = null;
        $('fly').dataset.down = $('back').dataset.down = 'false';
        display();
      }
      gauges();
    } else if (run.phase === 'escaped' && run.elapsed < 1.3) {
      run.step(dt);
    }
    draw(run, time);
    if (run.running || (run.phase === 'escaped' && run.elapsed < 1.3) || !reduced.matches) {
      frame = requestAnimationFrame(tick);
    }
  }

  function refresh() {
    cancelAnimationFrame(frame);
    last = 0;
    sound.silence();
    const paused = blocked();
    run.pause(paused);
    input = null;
    $('fly').dataset.down = $('back').dataset.down = 'false';
    if (!paused) frame = requestAnimationFrame(tick);
  }

  function title() {
    run = new Voyage();
    run.phase = 'title';
    run.turn = 1.04;
    run.angle = 1.09;
    run.water = 75;
    display();
    refresh();
  }

  function start(index = 0) {
    run = new Voyage(index);
    display();
    refresh();
    gauges();
  }

  function chart() {
    $('list').replaceChildren(...moons.map((moon, i) => {
      records[i] = Math.max(records[i], bestSaved(i));
      const button = document.createElement('button');
      const score = document.createElement('small');
      button.disabled = i > 0 && !records[i - 1];
      score.textContent = records[i] ? water(records[i]) + ' saved' : button.disabled ? 'Locked' : 'Open';
      const globe = art[moon.name.toLowerCase()].cloneNode();
      globe.alt = '';
      button.append(globe, moon.name + ' · ' + moon.vessel, score);
      button.onclick = () => { $('log').close(); start(i); };
      return button;
    }));
    $('log').showModal();
  }

  function next() {
    if (run.phase === 'escaped') {
      if (run.index === moons.length - 1) chart();
      else start(run.index + 1);
    } else start(run.index);
  }

  function begin(id, direction) {
    if (input != null || blocked() || !run.running) return;
    input = id;
    run.steer(direction);
    $(direction > 0 ? 'fly' : 'back').dataset.down = 'true';
  }
  function end(id, cancelled = false) {
    if (input !== id) return;
    input = null;
    $('fly').dataset.down = $('back').dataset.down = 'false';
    if (cancelled) run.pause(false);
    else run.steer(0);
    if (shown !== run.phase) {
      sound.update(run, run.turn, shown, run.clear);
      display();
    }
  }

  function sail() {
    if (run.phase !== 'tow') return;
    end(input);
    run.launch();
    sound.update(run, run.turn, 'tow', run.clear);
    display();
  }

  for (const [button, direction] of [[$('fly'), 1], [$('back'), -1], [canvas, 1]]) {
    // A held control can disappear under a finger. Don't synthesize a tap on the result beneath it.
    button.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || input != null) return;
      if (run.phase === 'title') { start(); return; }
      button.setPointerCapture(event.pointerId);
      begin(event.pointerId, direction);
    });
    button.addEventListener('pointerup', e => end(e.pointerId));
    button.addEventListener('lostpointercapture', e => end(e.pointerId, true));
    button.addEventListener('contextmenu', e => e.preventDefault());
  }
  $('start').disabled = false;
  write($('start').querySelector('span'), 'Launch tug');
  $('start').onclick = () => start();
  $('chart').onclick = chart;
  $('next').onclick = next;
  $('again').onclick = () => run.phase === 'escaped' ? start(run.index) : title();
  $('sail').onclick = sail;
  $('help').onclick = () => $('book').showModal();
  $('pause').onclick = () => $('harbor').showModal();
  $('sound').onclick = () => $('sound').setAttribute('aria-pressed', sound.toggle());
  $('resume').onclick = () => $('harbor').close();
  $('retry').onclick = () => { $('harbor').close(); start(run.index); };
  $('exit').onclick = () => { $('harbor').close(); title(); };
  for (const dialog of [$('book'), $('log')]) {
    dialog.querySelector('.um-close').onclick = () => dialog.close();
  }
  const observer = new MutationObserver(refresh);
  for (const dialog of dialogs) observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('blur', () => { if (!blocked() && run.running) $('harbor').showModal(); });
  new ResizeObserver(() => draw(run, time, true)).observe(canvas);
  window.addEventListener('keydown', event => {
    if (blocked() || event.altKey || event.ctrlKey || event.metaKey) return;
    const code = event.code;
    const fly = ['Space', 'ArrowRight', 'KeyD'].includes(code);
    const back = ['ArrowLeft', 'KeyA'].includes(code);
    if (['Space', 'Enter'].includes(code) && event.target.matches('button:focus-visible, a:focus-visible')
      && ![$('fly'), $('back')].includes(event.target)) return;
    if (fly || back || code === 'Enter') event.preventDefault();
    if (event.repeat) return;
    if (code === 'KeyM') $('sound').click();
    else if (event.key === '?') $('help').click();
    else if (code === 'KeyR' && run.phase !== 'title') start(run.index);
    else if ((code === 'Escape' || code === 'KeyP') && run.running) {
      event.preventDefault();
      $('pause').click();
    }
    else if (code === 'Space' || code === 'Enter') {
      if (run.phase === 'title') start();
      else if (!run.running) next();
      else if (code === 'Enter') sail();
      else begin(code, event.target === $('back') ? -1 : 1);
    } else if (fly || back) begin(code, back ? -1 : 1);
  });
  window.addEventListener('keyup', e => end(e.code));
  title();
}
