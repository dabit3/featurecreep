import { advance, mergeScores, outcome, rooms, route, start, surface, version } from './rooms.js';
import { createScene, loadArt } from './scene.js';
import { chimes } from './audio.js';

const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const directions = {
  ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
  d: [1, 0], a: [-1, 0], w: [0, 1], s: [0, -1],
};
const saveName = 'featurecreep.rewind.best';
function readScores(current = []) {
  try {
    return mergeScores(current, JSON.parse(localStorage.getItem(saveName)));
  } catch {
    return current;
  }
}

export async function mountRewind(root) {
  const $ = id => root.querySelector('#rr-' + id);
  const canvas = $('scene');
  const book = $('book');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = chimes();
  let scores = readScores();
  const par = rooms.map(room => route(room, start(room)).length);
  const unlocked = () => rooms.findIndex((_, i) => !scores[i]);
  let room, index, state, scene, motion, hover, hint, message;
  let queue = [];
  let trail = [];
  let last = 0;

  function page(name, folio, title) {
    $('folio').textContent = folio;
    $('page-title').textContent = title;
    for (const id of ['help', 'rooms', 'result']) $(id).hidden = id !== name;
    $('title').hidden = !state;
    $('close').hidden = name === 'result';
    book.showModal();
    if (name === 'result') $('next').focus();
  }
  function showRooms() {
    $('rooms').replaceChildren(...rooms.map((r, i) => {
      const button = document.createElement('button');
      const label = document.createElement('small');
      button.textContent = numerals[i] + ' · ' + r.name;
      button.disabled = unlocked() >= 0 && i > unlocked();
      label.textContent = button.disabled ? 'Locked' : scores[i] ? 'Best ' + scores[i] + ' / ' + par[i] : 'Enter';
      button.append(label);
      button.onclick = () => enter(i);
      return button;
    }));
    page('rooms', 'The archive', 'Choose a room');
  }
  function title() {
    book.close();
    state = motion = hover = hint = null;
    root.classList.remove('rr-playing', 'rr-empty');
    $('cover').hidden = false;
    $('play').hidden = true;
    $('select').hidden = !scores[0];
    $('begin').querySelector('span').textContent = unlocked() > 0 ? 'Continue' : 'Enter room';
    canvas.style.cursor = '';
  }
  function enter(i) {
    book.close();
    index = i;
    room = rooms[i];
    state = start(room);
    motion = hover = hint = message = null;
    trail = [];
    queue = [];
    root.classList.add('rr-playing');
    $('cover').hidden = true;
    $('play').hidden = false;
    $('index').textContent = 'Room ' + numerals[index] + ' / VI';
    $('name').textContent = room.name;
    update();
    canvas.focus({ preventScroll: true });
    sound.play('click');
  }
  function update() {
    const status = outcome(room, state);
    root.classList.toggle('rr-empty', status === 'empty');
    $('void').hidden = status !== 'empty';
    $('cast').disabled = !state.rev || status === 'won';
    $('undo').disabled = !trail.length;
    $('version').textContent = version(state.rev);
    $('keys').hidden = !room.keys.length;
    $('keys').textContent = 'Sun keys · ' + state.keys.length + ' / ' + room.keys.length;
    let tip = room.lesson;
    if (status === 'lost') tip = 'That bridge is gone. Undo to get your footing back.';
    else if (!route(room, state)) tip = 'The way is gone. Undo a step or reset the room.';
    else if (state.at === 'E' && status !== 'won') tip = 'The arch needs every sun key.';
    else if (room.nodes.get(state.at).built === state.rev) tip = 'This bridge vanishes next. Step onto stone before rewinding.';
    else if (index === 0 && state.rev === 2) tip = 'The path is clear. Tap the arch or walk with the arrows.';
    else if (index === 1 && state.at === 'A' && state.rev === 4) tip = 'Safe on stone. Rewind to clear the next wall.';
    $('tip').textContent = message || tip;
  }
  function win() {
    sound.play('clear');
    scores = readScores(scores);
    scores[index] = Math.min(scores[index] ?? Infinity, state.moves);
    try { localStorage.setItem(saveName, JSON.stringify(scores)); } catch { /* Private browsing. */ }
    const end = index === rooms.length - 1;
    $('score').textContent = state.moves + ' moves · ' + (state.moves === par[index] ? 'Shortest route' : 'Shortest route: ' + par[index]);
    $('next').textContent = end ? 'All rooms' : 'Next room';
    page('result', end ? 'Six rooms restored' : 'Room ' + numerals[index] + ' · ' + room.name,
      end ? 'The archive is open' : 'Room restored');
  }
  function step(action) {
    if (!state || motion || !action) return;
    hint = message = hover = null;
    const from = state;
    if (action === 'undo') {
      if (!trail.length) return;
      state = trail.pop();
    } else {
      state = advance(room, from, action);
      if (state === from) return;
      trail.push(from);
    }
    const cast = state.rev !== from.rev;
    motion = { from, progress: 0, duration: reduced.matches ? 50 : cast ? 900 : 390 };
    sound.play(cast ? 'wind' : 'step');
    if (cast && !reduced.matches) {
      root.querySelector('.rr-dial').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }],
        { duration: 730, easing: 'cubic-bezier(.3,0,.15,1)' });
    }
    $('version').textContent = version(state.rev);
    if (cast) $('tip').textContent = (state.rev < from.rev ? 'Rewinding to ' : 'Restoring ') + version(state.rev) + '…';
  }
  function command(action) {
    if (!state || motion || outcome(room, state) === 'won') return;
    queue = [];
    step(action);
  }
  function walk(node) {
    if (!node || motion || !state) return;
    const type = surface(node, state.rev);
    const actions = route(room, state, node.id);
    hint = null;
    if (actions?.length) {
      queue = actions;
      step(queue.shift());
    } else {
      message = type === 'wall' ? 'Wall added in ' + version(node.wall) + '. Use Rewind to remove it.'
        : node.id === state.at ? null : 'No open path from here. Try a hint.';
      update();
    }
  }
  function suggest() {
    if (!state || motion || !state.rev) return;
    const actions = route(room, state);
    if (!actions?.length) {
      message = 'Undo until the way opens again, or reset this room.';
    } else if (actions[0] === 'rewind') {
      message = 'Rewind once here, to ' + version(state.rev - 1) + '.';
    } else {
      hint = actions[0];
      message = 'Walk to the gold ring.';
    }
    update();
  }
  function tick(now) {
    requestAnimationFrame(tick);
    const paused = document.hidden || document.querySelector('dialog[open]');
    const elapsed = Math.min(now - last, 100);
    if (paused || (!motion && elapsed < (reduced.matches ? 90 : 32))) {
      if (paused) last = now;
      return;
    }
    last = now;
    if (motion) {
      motion.progress += elapsed / motion.duration;
      if (motion.progress >= 1) {
        if (motion.from.keys.length < state.keys.length) sound.play('key');
        motion = null;
        update();
        if (outcome(room, state) === 'won') win();
        else if (queue.length) step(queue.shift());
      }
    }
    scene.draw(room, state, motion, hover, hint, now);
  }

  $('guide').onclick = () => page('help', 'Rewind the Room', 'How to play');
  $('sound').onclick = () => $('sound').setAttribute('aria-pressed', sound.toggle());
  $('close').onclick = () => book.close();
  $('title').onclick = title;
  $('index').onclick = $('select').onclick = showRooms;
  $('begin').onclick = () => enter(Math.max(0, unlocked()));
  $('reset').onclick = $('retry').onclick = $('restore').onclick = () => enter(index);
  $('next').onclick = () => index < rooms.length - 1 ? enter(index + 1) : showRooms();
  $('undo').onclick = $('undo-void').onclick = () => command('undo');
  $('cast').onclick = () => command('rewind');
  $('hint').onclick = suggest;
  root.addEventListener('click', e => {
    if (state && e.detail && !document.querySelector('dialog[open]')) canvas.focus({ preventScroll: true });
  });
  book.oncancel = event => { if (!$('result').hidden) event.preventDefault(); };
  book.onclose = () => {
    if (state && outcome(room, state) === 'won' && !book.open) title();
  };
  canvas.addEventListener('pointermove', e => {
    if (!state || e.pointerType === 'touch') return;
    hover = scene.hit(e.clientX, e.clientY)?.id;
    canvas.style.cursor = hover ? 'pointer' : '';
  });
  canvas.addEventListener('pointerleave', () => { hover = null; });
  canvas.addEventListener('click', e => { if (state) walk(scene.hit(e.clientX, e.clientY)); });
  document.addEventListener('keydown', e => {
    if (!state || document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === ' ' && e.target.closest('button, a')) return;
    if (key === 'Escape') { showRooms(); return; }
    if (motion || (!state.rev && key !== 'r' && key !== 'z')) return;
    if (Object.hasOwn(directions, key)) {
      const [dx, dy] = directions[key];
      const at = room.nodes.get(state.at);
      const next = at.links.map(id => room.nodes.get(id)).find(n => n.x === at.x + dx / 2 && n.y === at.y + dy / 2);
      if (next) walk(next);
    } else if (!e.repeat && key === ' ') command('rewind');
    else if (!e.repeat && key === 'z') command('undo');
    else if (!e.repeat && key === 'r') enter(index);
    else if (!e.repeat && key === 'h') suggest();
    else return;
    e.preventDefault();
  });
  scene = createScene(canvas, await loadArt(), reduced.matches);
  window.addEventListener('resize', scene.size);
  title();
  $('begin').disabled = false;
  requestAnimationFrame(tick);
}
