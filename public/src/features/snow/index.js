import { SnowGlobe, passes } from './globe.js';
import { loadArt } from './landscape.js';
import { createScene } from './scene.js';
import { createSound } from './sound.js';

function directions(g, touch) {
  const { phase, result, pass } = g;
  const drag = touch ? 'Drag the plow' : 'Drag or hold';
  if (result === 'won') {
    return [g.index === 2 ? 'All passes clear!' : 'Both buses home!',
      'Bridge intact · ' + g.cuts + ' cuts / par ' + pass.par, 'next'];
  }
  if (result === 'bridge') return ['Bridge down!', 'Undo and lift before crossing the striped bank.', 'undo'];
  if (result === 'buried') return ['Snowed in!', 'Undo. Flip only when the bus is sheltered or home.', 'undo'];
  if (result === 'missed') return ['Missed the stop!', 'Undo to try the horn again at the green lights.', 'undo'];
  if (phase === 'flip') return ['Snow in flight', 'The other village gets the snow you plowed.'];
  if (phase === 'held') return ['A little early', 'Honk to roll on. Look for the green bridge lights.', 'honk'];
  if (phase === 'brake') return ['Braking…', 'The bus is pulling into the shelter.'];
  if (phase === 'parked') return ['Safely sheltered', 'Flip the globe to bring Pine Ridge down.', 'flip'];
  if (phase === 'ready') return ['Road clear!', 'Honk to send the last bus home.', 'honk'];
  if (phase === 'home') return ['One bus home!', 'Flip back to collect the bus under the bridge.', 'flip'];
  if (phase === 'drive') {
    if (g.leg) return ['On the way!', 'The road home is clear.'];
    return g.canPark ? ['Honk now!', 'Stop under the bridge before you flip.', 'honk'] :
      ['Watch the lights', 'Honk when the bridge lights turn green.'];
  }
  if (!g.side) {
    if (g.raised) return ['Lower the blade', 'The plow can’t cut snow with its blade up.', 'blade'];
    return [g.leg ? 'Clear the way out' : 'Plow the road',
      touch ? 'Drag the red plow right along the lower road.' : 'Drag the red plow right or hold → to clear the road.'];
  }
  const key = g.returning ? 'right →' : 'left ←';
  if (g.pressure) return ['Stop! Lift now', 'Let go or the bridge will fall.', 'blade'];
  if (g.raised) {
    if (g.atBank) return ['Cross the bank', drag + ' ' + key + ' past the stripes.'];
    return ['Lower the blade', 'The bank is safe. Cut the next drift.', 'blade'];
  }
  if (g.atBank) return ['Lift the blade', 'Raise it before you cross the striped bank.', 'blade'];
  if (g.returning) return ['Packed snow', drag + ' right → to scrape the icy patch again.'];
  return ['Save the bridge', drag + ' left ←. Lift over each striped bank.'];
}

function stopLabel(g, side) {
  if (g.roads[side].home) return 'Home';
  if (!side && g.sheltered) return 'Sheltered';
  if (g.side !== side) return 'Waiting';
  return ({ drive: 'Rolling', brake: 'Braking', end: 'Stopped', held: 'Stopped' })[g.phase] || 'Waiting';
}

export async function mountSnow(section) {
  const get = id => section.querySelector('#sg-' + id);
  const canvas = get('world');
  const draw = createScene(canvas, await loadArt());
  const audio = createSound();
  const book = section.querySelector('dialog');
  const reduced = get('reduce');
  const touch = matchMedia('(pointer: coarse)');
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  reduced.checked = systemMotion.matches;
  systemMotion.addEventListener('change', () => { reduced.checked = systemMotion.matches; });
  const buttons = Object.fromEntries(['undo', 'retry', 'pause', 'help', 'sound', 'blade', 'flip', 'honk', 'next']
    .map(name => [name, get(name)]));
  const held = new Map();
  const best = [];
  let g = new SnowGlobe(0, audio.sound);
  let last = 0;
  let lastDraw = 0;
  let changed = true;
  let drag = null;
  let frozen = false;

  function show(text, element) {
    if (element.textContent !== text) element.textContent = text;
  }

  function refresh() {
    const [title, hint, cue] = directions(g, touch.matches);
    show(title, get('cue'));
    show(hint, get('hint'));
    show(g.pass.name, get('name'));
    show('Pass ' + (g.index + 1) + ' / ' + passes.length, get('pass'));
    const home = g.roads.filter(r => r.home).length;
    show(home + ' of 2 buses home', get('count'));
    show(home + '/2 home', get('progress'));
    for (const [side, stop] of [get('first'), get('second')].entries()) {
      stop.toggleAttribute('data-home', g.roads[side].home);
      stop.toggleAttribute('data-active', g.side === side);
      show(stopLabel(g, side), stop.querySelector('span'));
    }
    for (const [name, button] of Object.entries(buttons)) button.toggleAttribute('data-cue', cue === name);
    buttons.undo.disabled = !g.canUndo;
    buttons.flip.disabled = !g.canFlip;
    buttons.honk.disabled = Boolean(g.turn || g.result);
    buttons.blade.disabled = g.phase !== 'plow';
    const blade = g.raised ? 'Lower' : 'Lift blade';
    show(blade, buttons.blade.querySelector('span'));
    buttons.blade.setAttribute('aria-label', g.raised ? 'Lower blade' : blade);
    section.querySelector('.sg-actions').hidden = Boolean(g.result);
    buttons.next.hidden = g.result !== 'won';
    if (g.result === 'won') {
      best[g.index] = Math.min(g.cuts, best[g.index] ?? Infinity);
      show(g.index === 2 ? 'Play again' : 'Next pass', buttons.next);
    }
  }

  function release() {
    held.clear();
    drag = null;
    g.stop();
  }

  function begin(index) {
    release();
    g = new SnowGlobe(index, audio.sound);
    changed = true;
    if (book.open) book.close();
  }

  function pages(help) {
    show(help ? 'How to play' : 'Paused', get('heading'));
    get('guide').hidden = !help;
    get('trip').hidden = help;
    if (!help) {
      section.querySelector('.sg-passes').replaceChildren(...passes.map((pass, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = (i + 1) + '. ' + pass.name + (best[i] ? ' · Best ' + best[i] : ' · Par ' + pass.par);
        button.onclick = () => begin(i);
        return button;
      }));
    }
    book.showModal();
  }

  function action(name) {
    if (frozen) return;
    changed = true;
    switch (name) {
      case 'help': return pages(true);
      case 'pause': return pages(false);
      case 'undo': release(); g.undo(); break;
      case 'retry': begin(g.index); break;
      case 'honk': g.honk(); break;
      case 'blade':
        g.lift();
        // A raised blade stops at the next drift even if the key is still down.
        if (!g.raised && held.size) steer();
        break;
      case 'flip': g.flip(reduced.checked); break;
      case 'sound': buttons.sound.setAttribute('aria-pressed', audio.toggle()); break;
      case 'next': if (g.result === 'won') begin((g.index + 1) % passes.length); break;
    }
    refresh();
  }

  for (const [name, button] of Object.entries(buttons)) {
    button.addEventListener('click', e => {
      if (e.detail) button.blur();
      action(name);
    });
    // Chrome can drop the synthesized click right after a plow drag.
    button.addEventListener('touchend', e => {
      if (!e.cancelable || e.touches.length || e.changedTouches.length !== 1 || button.disabled) return;
      const { clientX, clientY } = e.changedTouches[0];
      if (!button.contains(document.elementFromPoint(clientX, clientY))) return;
      e.preventDefault();
      action(name);
    }, { passive: false });
  }
  get('reset').onclick = () => {
    best.length = 0;
    begin(0);
  };
  book.addEventListener('click', e => {
    if (e.target !== book) return;
    const b = book.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) book.close();
  });

  // A pointer-opened dialog must give Space back to the horn. Native Tab/Space
  // users keep the original trigger, even if Escape changes focus-visible.
  const modals = [book, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  function sync() {
    frozen = document.hidden || modals.some(dialog => dialog.open);
    if (frozen) {
      release();
      audio.silence();
    }
    last = 0;
    changed = true;
  }
  for (const dialog of modals) {
    new MutationObserver(sync).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  for (const [trigger, dialog] of [[section.querySelector('.games-button'), modals[1]],
    [document.querySelector('#history-trigger'), modals[2]]]) {
    let pointer = false;
    trigger.addEventListener('click', e => { pointer = e.detail > 0; }, true);
    dialog.addEventListener('close', () => { if (pointer) trigger.blur(); });
  }
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('blur', release);
  sync();

  function steer() {
    const dir = [...held.values()].at(-1);
    if (dir) g.aim((g.side ? -dir : dir) > 0 ? 838 : 0);
    else g.stop();
    changed = true;
  }

  function point(e) {
    const box = canvas.getBoundingClientRect();
    const x = (e.clientX - box.left) * 1000 / box.width;
    return [g.side ? 1000 - x : x, (e.clientY - box.top) * 1000 / box.height];
  }

  canvas.addEventListener('pointerdown', e => {
    if (frozen || drag || e.button !== 0 || g.phase !== 'plow') return;
    const [x, y] = point(e);
    if (y < 468) return;
    held.clear();
    const onPlow = x > g.blade - 111 && x < g.blade + 16 && Math.abs(y - 690) < 107;
    drag = { id: e.pointerId, offset: onPlow ? g.blade - x : 0 };
    canvas.setPointerCapture(e.pointerId);
    g.aim(x + drag.offset);
    changed = true;
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === drag?.id) {
      g.aim(point(e)[0] + drag.offset);
      changed = true;
    }
  });
  canvas.addEventListener('pointerup', e => {
    if (e.pointerId === drag?.id) {
      g.aim(point(e)[0] + drag.offset);
      drag = null;
    }
  });
  canvas.addEventListener('lostpointercapture', e => { if (e.pointerId === drag?.id) release(); });

  const moves = new Map([['arrowright', 1], ['d', 1], ['arrowleft', -1], ['a', -1]]);
  const shortcuts = new Map(Object.entries({
    ' ': 'honk', h: 'honk', f: 'flip', l: 'blade', z: 'undo', r: 'retry',
    p: 'pause', escape: 'pause', m: 'sound', '?': 'help', enter: 'next',
  }));
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const key = e.key.toLowerCase();
    if (book.open && (key === 'p' || key === '?') && !e.repeat) {
      e.preventDefault();
      book.close();
      return;
    }
    if (frozen || ((key === ' ' || key === 'enter') && e.target.closest('a, button, input'))) return;
    if (!moves.has(key) && !shortcuts.has(key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (moves.has(key)) {
      drag = null;
      held.set(e.code || key, moves.get(key));
      steer();
    } else action(shortcuts.get(key));
  });
  window.addEventListener('keyup', e => {
    if (held.delete(e.code || e.key.toLowerCase())) steer();
  });

  function frame(now) {
    requestAnimationFrame(frame);
    if (frozen) return;
    const live = g.moving || g.turn || g.phase === 'drive' || g.phase === 'brake' ||
      (g.result === 'bridge' && g.elapsed < .5);
    if (!live && !changed && now - lastDraw < (reduced.checked ? 200 : 32)) return;
    const dt = last ? Math.min(.12, (now - last) / 1000) : 0;
    last = lastDraw = now;
    const phase = g.phase;
    const canPark = g.canPark;
    const bank = g.atBank;
    const warning = !!g.pressure;
    const returning = g.returning;
    g.step(dt, reduced.checked);
    if (g.pressure && !drag && !held.size) g.stop();
    if (changed || phase !== g.phase || canPark !== g.canPark || bank !== g.atBank ||
        warning !== !!g.pressure || returning !== g.returning) refresh();
    if (g.phase !== 'plow') release();
    audio.update(g);
    draw(g, reduced.checked);
    changed = false;
  }
  requestAnimationFrame(frame);
  canvas.setAttribute('aria-busy', 'false');
}
