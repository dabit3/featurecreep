import { chapters } from './chapters.js';
import { Leaf, WIDTH, HEIGHT, BOX, CLIP, CLIP_PAD, BLEED_PAD, FLIP_TIME, mirror, onPaper } from './leaf.js';
import { loadArt, makeIllustrator } from './illustrate.js';
import { createSound } from './sound.js';

const directions = {
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
};
const front = ['Front', 'Back'];
const coordinates = p => 'x ' + Math.round(p.x) + ', y ' + Math.round(p.y);
const dimensions = (box, pad = 0) => (box.w + 2 * pad) + ' by ' + (box.h + 2 * pad);
const clock = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');

export async function mountHighlighter(section) {
  const get = name => section.querySelector('#hmz-' + name);
  const canvas = get('paper'), dialog = get('dialog');
  const games = document.querySelector('#games-menu');
  const history = document.querySelector('#history-dialog');
  const historyTrigger = document.querySelector('#history-trigger');
  historyTrigger.setAttribute('aria-label', 'Game History');
  const fold = section.querySelector('.hmz-fold');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const art = await loadArt();
  const book = makeIllustrator(canvas, art);
  const sound = createSound();
  const held = new Map();
  let game, mode, pointer, point, peekPress, peekLatch, keyboard, pointerHistory;
  let time = 0, previous = performance.now(), notice, lastSecond, lastClip = -1;
  let dirty = true, lastDraw = 0, celebrateUntil = 0, nextStep = 0;

  function reduced() { return get('reduce').checked; }
  function motion(value) {
    get('reduce').checked = value;
    section.toggleAttribute('data-reduce', value);
    dirty = true;
  }
  motion(media.matches);
  media.addEventListener('change', () => motion(media.matches));
  get('reduce').addEventListener('change', () => motion(reduced()));

  function message(text, tone = '') {
    if (get('message').textContent !== text) get('message').firstChild.data = text;
    if (get('message').dataset.tone !== tone) get('message').dataset.tone = tone;
  }

  function inform(text, warn = false, duration = 2.4) {
    notice = { text, warn, until: time + duration };
    dirty = true;
  }

  function guide() {
    const soaked = game.facts.find(f => f.soaked);
    if (game.finished) return message(game.phase === 'won' ? 'Every fact checked. Nicely read!' : 'A new leaf is waiting.');
    if (game.turn) return message('Through the margin…');
    if (peek()) return message(front[1 - game.side] + ' in the light · Keep bright ink off the pink boxes.');
    if (notice?.warn && notice.until > time) return message(notice.text, 'warn');
    const preview = point && game.preview(point);
    if (preview?.risk) return message('Bright ink will hide fact ' + preview.risk.id + ' · Switch to Soft!', 'warn');
    if (preview?.block) return message('Brass clip · Draw around it.', 'warn');
    if (game.clear) return message('All three found! Flip to the ' + front[1 - game.side].toLowerCase() + '.');
    if (notice && notice.until > time) return message(notice.text);
    if (soaked) return message('Fact ' + soaked.id + ' is soaked · Blot to read it.', 'warn');
    if (game.bright && game.facts.some(f => f.side !== game.side && !f.collected)) {
      return message('Bright ink bleeds · Avoid the pink boxes.', 'warn');
    }
    if (game.phase === 'ready') return message('Draw from Pip or tap a fact to start.');
    if (!game.route.length) return message('Tap ahead or draw a new trail from Pip.');
    message(game.bright ? 'Pip loves bright ink!' : 'Soft ink keeps the other side safe.');
  }

  function flipLabel() {
    const ready = game.clear && !game.finished && game.count < 6;
    section.toggleAttribute('data-clear', ready);
    get('flip-label').firstChild.data = ready ? 'Flip to ' + front[1 - game.side] : 'Flip page';
  }

  function describeAim() {
    const text = front[game.side] + '. Pen at ' + coordinates(point ?? game.tip) +
      '. Pip at ' + coordinates(game.worm) + '.';
    if (get('aim').textContent !== text) get('aim').textContent = text;
  }

  function describeMap() {
    const facts = game.facts.filter(f => f.side === game.side).map(f =>
      'Fact ' + f.id + ' at ' + coordinates(f) + (f.soaked ? ', soaked.' : f.collected ? ', checked.' : '.'));
    const clips = game.clips[game.side].map(c =>
      coordinates(c) + ', ' + Math.round(c.angle * 180 / Math.PI) + ' degrees.');
    const risks = game.facts.filter(f => f.side !== game.side && !f.collected && !f.soaked)
      .map(f => 'Fact ' + f.id + ' at ' + coordinates(mirror(f)) + '.');
    get('map').textContent = [
      'From top left, x increases right to ' + WIDTH + ', y down to ' + HEIGHT + '.',
      'Fact centers, boxes ' + dimensions(BOX) + '.', ...facts,
      'Clip centers, avoid ' + dimensions(CLIP, CLIP_PAD) + ' rotated clockwise:', ...clips,
      ...(risks.length ? ['Bright ink risks on the reverse, avoid ' + dimensions(BOX, BLEED_PAD) +
        ' centered at:', ...risks] : []),
    ].join(' ');
  }

  function progress() {
    describeMap();
    get('count').firstChild.data = game.count + ' / 6';
    for (const fact of game.facts) {
      const stamp = get('stamps').children[fact.id - 1];
      stamp.className = fact.collected ? 'hmz-checked' : fact.soaked ? 'hmz-wet' : '';
      stamp.firstChild.data = fact.collected ? '✓' : fact.id;
    }
    get('blot').setAttribute('aria-disabled', !game.facts.some(f => f.soaked));
    section.dataset.facts = game.count;
    flipLabel();
  }

  function updateClock() {
    const second = Math.ceil(game.seconds);
    if (second === lastSecond) return;
    lastSecond = second;
    get('time').firstChild.data = clock(second);
    section.style.setProperty('--elapsed', (game.chapter.seconds - second) * 6 + 'deg');
    const urgent = second <= 10 && game.phase !== 'won';
    section.toggleAttribute('data-urgent', urgent);
    if (urgent) {
      if (second > 0) sound.play('tick');
      section.style.setProperty('--reach', (10 - second) * 6 + '%');
      section.style.setProperty('--lift', 1 + .16 * (10 - second));
    }
  }

  function page() {
    section.dataset.side = game.side;
    get('letter').firstChild.data = game.side ? 'B' : 'A';
    get('side').firstChild.data = front[game.side];
    get('folio').firstChild.data = game.index * 2 + game.side + 1;
    progress();
    book.stamp(null);
    point = null;
    notice = null;
    describeAim();
  }

  function release() {
    if (pointer != null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    held.clear();
    pointer = point = peekPress = null;
    peekLatch = keyboard = false;
    showPeek();
    dirty = true;
  }

  function finish(won) {
    release();
    section.dataset.phase = game.phase;
    if (won) {
      section.removeAttribute('data-urgent');
      celebrateUntil = time + .85;
    }
    get('reaction').src = won ? art.cheer.src : art.worm.src;
    get('result').textContent = won ? 'Six for six!' : 'Page turned!';
    get('score').textContent = won
      ? 'All 6 facts · ' + clock(Math.ceil(game.seconds)) + ' to spare'
      : game.count + ' of 6 facts found';
    get('next').hidden = !won;
    get('next').textContent = game.index === chapters.length - 1 ? 'Chapter I' : 'Next chapter';
    get('again').textContent = won ? 'Read again' : 'Try again';
    get('again').classList.toggle('hmz-primary', !won);
    get('outcome').hidden = false;
    get('pause').disabled = true;
    (won ? get('next') : get('again')).focus({ preventScroll: true });
  }

  function event(name, data) {
    dirty = true;
    sound.play(name, data);
    switch (name) {
      case 'stroke':
        if (section.dataset.phase !== game.phase) section.dataset.phase = game.phase;
        break;
      case 'fact':
        progress();
        book.stamp(data, time);
        if (!game.clear) inform('✓ ' + data.lines.join(' '), false, 1.55);
        else notice = null;
        break;
      case 'soak': case 'blocked':
        progress();
        inform('Fact ' + data.id + ' soaked on the ' + front[data.side].toLowerCase() + ' · Blot to read it!', true);
        break;
      case 'blot':
        progress();
        book.blot();
        inform('Stains lifted · 5 seconds spent');
        break;
      case 'clip':
        if (time - lastClip > .8) {
          inform('Brass clip · Draw around it.', true, 1.1);
          lastClip = time;
        }
        break;
      case 'flip': release(); break;
      case 'page': page(); break;
      case 'won': case 'lost': finish(name === 'won'); break;
    }
  }

  function ink(bright) {
    if (!game.available) return;
    game.bright = bright;
    get('soft').setAttribute('aria-pressed', !bright);
    get('bright').setAttribute('aria-pressed', bright);
    notice = null;
    dirty = true;
  }

  function reset(index) {
    game = new Leaf(index, event);
    sound.reset();
    release();
    section.dataset.phase = 'ready';
    section.dataset.chapter = index + 1;
    get('outcome').hidden = true;
    get('pause').disabled = false;
    section.removeAttribute('data-paused');
    get('subject').firstChild.data = game.chapter.name;
    get('roman').firstChild.data = 'Chapter ' + game.chapter.roman;
    [...get('chapters').children].forEach((button, i) => {
      if (i === index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    lastSecond = null;
    lastClip = -1;
    celebrateUntil = nextStep = 0;
    previous = performance.now();
    page();
    ink(false);
    updateClock();
    syncPause();
    render();
  }

  function syncPause() {
    const paused = document.hidden || dialog.open || history.open || games.open;
    if (paused === game.paused) return;
    previous = performance.now();
    release();
    game.paused = paused;
    section.toggleAttribute('data-paused', paused);
    sound.pause(paused);
    dirty = true;
  }

  function open(name) {
    if (dialog.open || (name === 'pause' && game.finished)) return;
    mode = name;
    get('instructions').hidden = name !== 'help';
    get('chapters').hidden = name !== 'chapters';
    get('heading').textContent = { help: 'How to play', chapters: 'Choose a chapter', pause: 'Paused' }[name];
    get('return').textContent = name === 'pause' ? 'Resume' : 'Back to the book';
    dialog.showModal();
    dialog.scrollTop = 0;
    syncPause();
  }

  for (const popup of [history, games, dialog]) {
    new MutationObserver(syncPause).observe(popup, { attributes: true, attributeFilter: ['open'] });
  }
  document.addEventListener('visibilitychange', syncPause);
  window.addEventListener('blur', release);
  historyTrigger.addEventListener('click', e => { pointerHistory = e.detail !== 0; });
  get('close').onclick = get('return').onclick = () => dialog.close();
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right ||
        e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
  });
  for (const [i, chapter] of chapters.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.append(chapter.roman + ' · ' + chapter.name);
    const limit = document.createElement('small');
    limit.textContent = chapter.seconds + 's';
    button.append(limit);
    button.onclick = () => {
      dialog.close();
      reset(i);
      canvas.focus({ preventScroll: true });
    };
    get('chapters').append(button);
  }

  const actions = {
    soft: () => { ink(false); sound.play('ink'); },
    bright: () => { ink(true); sound.play('ink'); },
    blot: () => game.blot(),
    flip: () => game.flip(reduced()),
    chapter: () => open('chapters'),
    help: () => open('help'),
    pause: () => open('pause'),
    sound: () => get('sound').setAttribute('aria-pressed', sound.toggle()),
    retry: () => reset(game.index),
    again: () => reset(game.index),
    next: () => reset((game.index + 1) % chapters.length),
  };

  // Chromium may suppress a click after a drag or a two-finger ink change.
  // Only the non-scrolling controls use touchend; dialogs keep native scrolling.
  for (const [name, action] of Object.entries(actions)) {
    const button = get(name);
    let touched = -Infinity;
    button.addEventListener('touchend', e => {
      const touch = e.changedTouches[0];
      if (button.disabled || !button.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
      e.preventDefault();
      touched = performance.now();
      action();
    }, { passive: false });
    button.addEventListener('click', e => {
      if (e.detail && performance.now() - touched < 500) return;
      action();
      if (e.detail && document.activeElement === button) button.blur();
    });
  }

  function peek() { return peekLatch || peekPress != null || [...held.values()].includes('e'); }
  function showPeek() {
    const visible = peek();
    section.toggleAttribute('data-peek', visible);
    get('peek').setAttribute('aria-pressed', visible);
    dirty = true;
  }
  const light = get('peek');
  document.addEventListener('pointerdown', () => section.toggleAttribute('data-pointer', true));
  light.addEventListener('pointerdown', e => {
    if (!game.available || e.button !== 0) return;
    light.setPointerCapture(e.pointerId);
    peekPress = { id: e.pointerId, start: performance.now() };
    showPeek();
  });
  light.addEventListener('pointerup', e => {
    if (peekPress?.id !== e.pointerId) return;
    peekLatch = performance.now() - peekPress.start < 320 && !peekLatch;
    peekPress = null;
    showPeek();
    light.blur();
  });
  light.addEventListener('lostpointercapture', e => {
    if (peekPress?.id === e.pointerId) { peekPress = null; showPeek(); }
  });
  light.addEventListener('click', e => {
    if (!e.detail && game.available) { peekLatch = !peekLatch; showPeek(); }
  });

  function position(e) {
    const rect = canvas.getBoundingClientRect();
    return onPaper({ x: (e.clientX - rect.left) / rect.width * WIDTH,
      y: (e.clientY - rect.top) / rect.height * HEIGHT });
  }
  canvas.addEventListener('focus', describeAim);
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !game.available || pointer != null) return;
    e.preventDefault();
    pointer = e.pointerId;
    keyboard = false;
    canvas.setPointerCapture(pointer);
    canvas.focus({ preventScroll: true });
    point = position(e);
    game.draw(point, true);
    dirty = true;
  });
  canvas.addEventListener('pointermove', e => {
    if (!game.available || (pointer != null && pointer !== e.pointerId)) return;
    if (pointer == null && (held.size || e.pointerType === 'touch')) return;
    keyboard = false;
    point = position(e);
    if (pointer != null) game.draw(point);
    dirty = true;
  });
  function lift(e) {
    if (e.pointerId !== pointer) return;
    if (e.type === 'pointerup') game.draw(position(e));
    point = pointer = null;
    describeAim();
    dirty = true;
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, lift);
  canvas.addEventListener('pointerleave', () => {
    if (pointer == null && !keyboard) { point = null; dirty = true; }
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  const shortcuts = { 1: 'soft', 2: 'bright', b: 'blot', f: 'flip', c: 'chapter',
    p: 'pause', r: 'retry', m: 'sound', h: 'help' };
  const identity = e => e.code || e.key.toLowerCase();
  window.addEventListener('keydown', e => {
    if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
    const key = e.key.toLowerCase();
    if (key === 'tab') {
      pointerHistory = false;
      section.removeAttribute('data-pointer');
    }
    if (e.repeat && (key === ' ' || key === 'enter')) { e.preventDefault(); return; }
    if (history.open || games.open) return;
    if (dialog.open) {
      if (!e.repeat && shortcuts[key] === mode) { e.preventDefault(); dialog.close(); }
      return;
    }
    if (Object.hasOwn(shortcuts, key)) {
      e.preventDefault();
      if (!e.repeat) actions[shortcuts[key]]();
      return;
    }
    if (!game.available || (key !== 'e' && key !== ' ' && !Object.hasOwn(directions, key))) return;
    if (key === ' ' && e.target.closest?.('button, a, input') &&
        !(e.target === historyTrigger && pointerHistory)) return;
    e.preventDefault();
    if (e.repeat || held.has(identity(e))) return;
    held.set(identity(e), key);
    if (key === 'e') { showPeek(); return; }
    if (pointer != null) return;
    section.removeAttribute('data-pointer');
    canvas.focus({ preventScroll: true });
    if (!keyboard) point = { ...game.tip };
    keyboard = true;
    if (key === ' ') game.draw(point, true);
    else steer(.035);
    dirty = true;
  });
  window.addEventListener('keyup', e => {
    if (held.delete(identity(e))) {
      showPeek();
      if (keyboard) describeAim();
    }
  });

  function steer(dt) {
    if (!keyboard || !game.available || !held.size) return;
    let dx = 0, dy = 0;
    for (const key of held.values()) {
      if (directions[key]) { dx += directions[key][0]; dy += directions[key][1]; }
    }
    const length = Math.hypot(dx, dy);
    if (!length) return;
    const speed = Math.min(.08, dt) * 275 / length;
    point = onPaper({ x: point.x + dx * speed, y: point.y + dy * speed });
    if ([...held.values()].includes(' ')) game.draw(point);
    dirty = true;
  }

  function render() {
    updateClock();
    guide();
    const turn = game.turn && !reduced();
    if (turn) {
      const t = game.turn.elapsed / FLIP_TIME;
      fold.style.transformOrigin = (game.turn.from ? t <= .5 : t > .5) ? 'left' : 'right';
      const width = Math.sin(Math.PI * t) ** 9;
      const tilt = 15 * Math.sin(Math.PI * 2 * t) * (game.turn.from ? -1 : 1);
      fold.style.transform = 'rotateY(' + tilt + 'deg) scaleX(' + width + ')';
      fold.style.opacity = '1';
    } else if (fold.style.opacity) {
      fold.style.opacity = '';
    }
    book.paint(game, { point, drawing: pointer != null || [...held.values()].includes(' '),
      peek: peek(), time, reduce: reduced() });
    dirty = false;
    lastDraw = time;
  }

  function frame(now) {
    const dt = Math.max(0, now - previous) / 1000;
    previous = now;
    if (!game.paused) {
      time += dt;
      const moving = game.route.length || game.turn;
      steer(dt);
      game.tick(dt);
      if (moving && !game.route.length && !game.turn) describeAim();
      if (game.route.length && time >= nextStep) {
        sound.play('wriggle');
        nextStep = time + (game.route[0].bright ? .52 : .76);
      }
      if (dirty || moving || (time < celebrateUntil && !reduced()) ||
          (!game.finished && time - lastDraw > (reduced() ? .2 : .04))) render();
    }
    requestAnimationFrame(frame);
  }
  reset(0);
  new ResizeObserver(() => { book.resize(); render(); }).observe(canvas);
  requestAnimationFrame(frame);
}
