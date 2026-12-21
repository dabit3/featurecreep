import { districts, distance, metres, Rescue, surfaces } from './route.js';
import { loadArt, Scene } from './scene.js';
import { drawSpool } from './tools.js';
import { Harbour } from './harbour.js';

const pad = n => String(n).padStart(2, '0');
const districtName = n => pad(n + 1) + ' · ' + districts[n].name;
const clock = n => '0:' + pad(Math.ceil(n));
const idleAim = () => ({ held: false, index: null, drag: null });

function write(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

export async function mountSpool(root) {
  const el = id => document.getElementById('os-' + id);
  const bay = el('bay'), sheet = el('sheet');
  const history = document.querySelector('#history-dialog');
  const reel = el('reel').getContext('2d');
  const sound = new Harbour();
  const [stock, after] = el('scale').children;
  const action = el('act'), label = action.querySelector('span');
  const keys = new Set();
  let run, scene, aim = idleAim(), pointer, page, last, frame;
  let index = 0, cleared = 0, finish = 0, advice = '', until = 0;
  let pulse, step, angle;
  try { cleared = Number(localStorage.getItem('spool-districts')) || 0; } catch {}

  function district(n) {
    index = (n + districts.length) % districts.length;
    write(el('name'), districtName(index));
    el('name').dataset.cleared = !!(cleared & (1 << index));
  }

  function stop() {
    cancelAnimationFrame(frame);
    keys.clear();
    pointer = null;
    aim.drag = null;
    sound.quiet();
  }

  function play() {
    if (sheet.open) sheet.close();
    page = null;
    sound.unlock();
    bay.focus({ preventScroll: true });
    last = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function start(n) {
    if (!scene) return;
    stop();
    district(n);
    root.dataset.view = 'play';
    run = new Rescue(index);
    finish = 0;
    step = run.travel;
    angle = null;
    until = 0;
    aim = idleAim();
    scene.resize();
    scene.draw(run, 0, aim);
    hud();
    play();
    sound.horn();
  }

  function home() {
    stop();
    run = null;
    page = null;
    root.dataset.view = 'home';
    sheet.close();
    district(index);
    el('start').focus({ preventScroll: true });
  }

  function open(type) {
    stop();
    page = type;
    const guide = type === 'guide';
    const safe = type === 'safe';
    const all = cleared === (1 << districts.length) - 1;
    const next = index + 1 < districts.length;
    const titles = {
      guide: 'How to play', pause: 'Needle at rest',
      drift: 'Adrift at sea', thread: 'Out of thread',
      safe: all ? 'The whole town is safe!' : 'Everyone made it!',
    };
    const captions = {
      guide: 'One Spool', pause: districtName(index),
      drift: districts[index].name, thread: districts[index].name,
      safe: districts[index].name + ' · ' + districts[index].people + ' rescued',
    };
    const primary = {
      guide: run ? 'Resume' : 'Got it', pause: 'Resume',
      drift: 'Try again', thread: 'Try again',
      safe: next ? 'Next · ' + districts[index + 1].name : 'Back to town',
    };
    const messages = {
      pause: 'The island is holding still. Pick up right where you left off.',
      drift: 'The town slipped out of reach. Try the higher ring for a shorter climb.',
      thread: 'The next edge is too far for what’s left on your spool. Try a cheaper seam or catch a ledge on its way in.',
      safe: run && 'You led the town to the lighthouse with ' + metres(run.thread) +
        ' of silk and ' + Math.ceil(run.remaining) + ' seconds to spare.',
    };
    write(el('caption'), captions[type]);
    write(el('heading'), titles[type]);
    write(el('message'), messages[type] || '');
    write(el('primary'), primary[type]);
    el('lesson').hidden = !guide;
    el('message').hidden = guide;
    el('home').hidden = !run || safe && !next;
    el('retry').hidden = !run || type === 'thread' || type === 'drift';
    sheet.showModal();
    sheet.scrollTop = 0;
    if (run?.result) sound.finish(safe);
  }

  function primary() {
    if (page === 'safe') {
      if (index + 1 === districts.length) home();
      else start(index + 1);
    } else if (run?.result) start(index);
    else if (run) play();
    else home();
  }

  function warn(text) {
    until = run.time + 1.6;
    advice = text;
  }

  function pick(i) {
    if (run.mode !== 'choose') return;
    const options = run.options;
    aim.index = i ?? options.reduce((best, pin, j) => pin.cost < options[best].cost ? j : best, 0);
    aim.held = true;
    until = 0;
    sound.pick();
  }

  function sew(i) {
    if (!run.stitch(i)) {
      aim.index = i;
      warn('Too far. Try a closer edge.');
      return;
    }
    aim = idleAim();
    until = 0;
    pulse = -1;
    sound.sew();
  }

  function act() {
    if (!run || run.result || page) return;
    if (run.mode === 'choose') {
      if (aim.held) sew(aim.index);
      else pick();
    } else if (run.mode === 'cross') run.auto = !run.auto;
  }

  function snip() {
    if (!run?.snip()) return;
    sound.snip();
    aim = idleAim();
    angle = null;
    warn('Thread rewound. Choose another edge.');
  }

  function hud() {
    const { mode, thread, district, seams, saved, remaining, auto } = run;
    const options = run.options;
    const pin = options[aim.index];
    const sewing = mode === 'sewing', choose = mode === 'choose';
    const cost = pin?.cost || 0;
    const left = thread - cost;
    const wall = seams.at(-1)?.kind === 'wall';
    const gaps = district.stages.length - seams.length - 1;
    const low = left < 0;
    write(el('length'), metres(thread));
    write(el('time'), clock(remaining));
    write(el('safe'), saved + ' / ' + district.people);
    el('time').classList.toggle('os-urgent', remaining <= 10 && !run.result);
    const quote = low ? metres(-left) + ' short' :
      pin ? metres(left) + ' after' :
      sewing ? 'Using ' + metres(seams.at(-1).cost) :
      gaps ? gaps + (gaps === 1 ? ' gap left' : ' gaps left') : 'Route complete';
    write(el('quote'), quote);
    stock.style.transform = 'scaleX(' + run.spool + ')';
    after.style.transform = 'scaleX(' + Math.max(0, left / district.thread) + ')';
    const turn = seams.length * 7 + (sewing ? (run.progress - 1) * 7 : 0);
    if (angle !== turn) {
      angle = turn;
      reel.clearRect(0, 0, 200, 220);
      reel.save();
      reel.translate(99, 109);
      reel.rotate(-.19 + (sewing ? .05 * Math.sin(turn * 5) : 0));
      drawSpool(reel, 182, run.spool, turn);
      reel.restore();
    }
    let order, tip, verb;
    if (choose) {
      const source = seams.length ? surfaces[seams.at(-1).kind].name : 'Rooftop';
      order = pin ? source + ' to ' + surfaces[pin.kind].name.toLowerCase() :
        !seams.length ? 'Stitch the rooftop' : gaps === 1 ? 'Sew to the pier' : 'Find the next edge';
      tip = !pin ? 'Drag red to gold, or tap both rings.' :
        low ? 'Wait for a closer swing.' :
        gaps > 1 && index > 0 ? metres(Math.floor(thread / gaps)) + ' per gap · time the swing.' :
        pin.kind === 'wall' ? (pin.depth > 100 ? 'Low ring · longer climb' : 'High ring · shorter climb') :
        options.length > 1 ? 'Watch the price as the ledges sway.' : 'One last stitch to the lighthouse.';
      verb = aim.held ? 'Sew ' + metres(cost) : 'Pick up needle';
    } else if (sewing) {
      order = run.progress < .62 ? 'Stitching the edges…' : 'Pulling tight!';
      tip = 'Folding ' + surfaces[seams.at(-1).kind].name.toLowerCase() + ' into place.';
    } else if (mode === 'cross') {
      order = wall ? 'Walk up the canyon' : gaps ? 'Cross the seam' : 'Lead them home';
      tip = run.canSnip ? 'Walk on, or snip to get the thread back.' :
        auto ? 'The town is following you.' : 'Keep walking to the far edge.';
      verb = auto ? 'Stop' : 'Walk seam';
    } else {
      order = run.result === 'safe' ? 'All ashore!' : 'Almost there…';
      tip = saved + ' of ' + district.people + ' at the lighthouse';
    }
    write(el('order'), order);
    write(el('tip'), run.time < until ? advice : tip);
    el('tip').classList.toggle('os-alert', low);
    el('snip').hidden = !run.canSnip;
    el('switch').hidden = !aim.held || options.length < 2;
    el('buttons').hidden = !verb;
    action.disabled = low && aim.held;
    write(label, verb || '');
  }

  function tick(now) {
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    if (!run || page || history.open) return;
    const direction = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const before = run.remaining;
    const events = run.advance(dt, direction);
    if (run.mode === 'sewing') {
      const beat = Math.min(9, Math.floor(run.progress * 9 / .69));
      if (beat !== pulse) {
        sound.puncture();
        pulse = beat;
      }
    }
    if (Math.abs(step - run.travel) >= 29) {
      const { points } = run.layout();
      const tile = points.find(p => p.s >= run.travel);
      sound.step(tile.kind);
      step = run.travel;
    }
    if (events.includes('cinch')) sound.cinch();
    if (events.includes('edge')) sound.bell(523);
    if (events.includes('safe')) sound.bell(392 + run.saved * 54);
    if (before > 10 && run.remaining <= 10) sound.horn();
    scene.draw(run, dt, aim);
    hud();
    if (run.result) {
      if (!finish) {
        finish = now + (run.result === 'safe' ? 1400 : 380);
        if (run.result === 'safe') {
          cleared |= 1 << index;
          try { localStorage.setItem('spool-districts', String(cleared)); } catch {}
        }
      }
      if (now >= finish) return open(run.result);
    }
    frame = requestAnimationFrame(tick);
  }

  const point = event => ({ x: event.clientX, y: event.clientY });
  bay.tabIndex = -1;
  bay.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !run || run.result) return;
    const start = point(event), hit = scene.hit(start);
    pointer = { start, hit, id: event.pointerId, mode: run.mode };
    bay.setPointerCapture(event.pointerId);
    if (hit === -1) pick();
  });
  bay.addEventListener('pointermove', event => {
    if (!event.isPrimary || !run || run.result) return;
    const pos = point(event), hit = scene.hit(pos);
    bay.dataset.hit = hit !== null || run.mode === 'cross';
    if (run.mode !== 'choose') return;
    if (hit !== null && hit >= 0 && aim.held) aim.index = hit;
    if (pointer?.hit === -1 && distance(pointer.start, pos) > 7) aim.drag = pos;
  });
  bay.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    const { mode, hit, start } = pointer;
    pointer = aim.drag = null;
    if (!run || run.result || run.mode !== mode) return;
    const end = point(event), pin = scene.hit(end);
    if (mode === 'cross' && distance(start, end) < 18) return act();
    if (pin === null || pin === -1 || mode !== 'choose') return;
    if (aim.held && (hit === -1 || hit === pin)) sew(pin);
    else pick(pin);
  });
  bay.addEventListener('pointercancel', () => { pointer = aim.drag = null; });
  el('prev').onclick = () => district(index - 1);
  el('next').onclick = () => district(index + 1);
  el('start').onclick = () => start(index);
  el('primary').onclick = primary;
  el('pause').onclick = () => open(run.result || 'pause');
  el('help').onclick = () => open(run?.result || 'guide');
  el('retry').onclick = () => start(index);
  el('home').onclick = home;
  el('sound').setAttribute('aria-pressed', sound.enabled);
  el('sound').onclick = () => {
    sound.toggle();
    el('sound').setAttribute('aria-pressed', sound.enabled);
  };
  el('switch').onclick = () => pick((aim.index + 1) % run.options.length);
  el('snip').onclick = snip;
  action.onclick = act;
  sheet.addEventListener('cancel', event => {
    event.preventDefault();
    if (run?.result) home();
    else primary();
  });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || history.open || document.querySelector('#games-menu').open) return;
    const key = event.code;
    const letter = event.key.toLowerCase();
    if (letter === 'r' && run && !event.repeat) return start(index);
    if (page) {
      if (letter === 'p' && page === 'pause' && !event.repeat) play();
      return;
    }
    if (letter === 'm' && !event.repeat) return el('sound').click();
    if (event.key === '?' && !event.repeat) return el('help').click();
    if (key === 'Space' && event.target.closest('button, a') && event.target.matches(':focus-visible') && event.target !== action) return;
    if (!run) {
      if (key === 'ArrowLeft' || key === 'ArrowRight') district(index + (key === 'ArrowRight' ? 1 : -1));
      if (key === 'Space' && !event.repeat) {
        event.preventDefault();
        start(index);
      }
      return;
    }
    if (run.result) return;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault();
      run.auto = false;
      keys.add(key);
    }
    if (key === 'Space') event.preventDefault();
    if (event.repeat) return;
    if (letter === 'p' || key === 'Escape') {
      event.preventDefault();
      open('pause');
    } else if (key === 'Space') act();
    else if (letter === 'x') snip();
    else if (key === 'ArrowUp' || key === 'ArrowDown') {
      event.preventDefault();
      const pins = run.options;
      if (pins.length) pick(pins.length === 1 || (pins[0].y < pins[1].y) === (key === 'ArrowUp') ? 0 : 1);
    }
  });
  document.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('resize', () => {
    if (!run) return;
    scene.resize();
    scene.draw(run, 0, aim);
  });
  window.addEventListener('blur', () => {
    if (run && !page && !history.open) open(run.result || 'pause');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && run && !page && !history.open) open(run.result || 'pause');
  });
  new MutationObserver(() => {
    if (!run || page) return;
    if (history.open) stop();
    else if (document.hidden) open(run.result || 'pause');
    else play();
  }).observe(history, { attributes: true, attributeFilter: ['open'] });
  district(0);
  scene = new Scene(bay, await loadArt());
  write(el('start').querySelector('span'), 'Start rescue');
  el('start').disabled = false;
}
