import { Service, hasPlate, shifts } from './service.js';
import { Scene, loadArt } from './scene.js';
import { sushiBar } from './sound.js';

const keys = {
  arrowright: 'hop', d: 'hop', ' ': 'hop',
  arrowleft: 'back', a: 'back', q: 'back',
  arrowup: 'up', w: 'up', z: 'up',
  arrowdown: 'down', s: 'down',
};
const misses = {
  far: 'One plate at a time. Tap a neighbor.',
  gap: 'Gap in the belt! Switch lanes first.',
  edge: 'No room yet. Let the belt move.',
  here: 'Hop to a neighboring plate.',
};

function advice(game) {
  const { phase, shoes, column, lane, shift } = game;
  if (phase === 'lost') return 'Off the belt! Keep hopping right.';
  if (phase === 'served') return 'Served to Table ' + shoes.table + '! Wait for 7 before jumping back.';
  if (phase === 'escaped') return shift === shifts.length - 1
    ? 'Three shifts, three escapes. Back to the river!' : 'Out the red door! A faster belt awaits.';
  if (game.order) return shoes.table === 7 ? 'Table Seven! Enjoy the ride.' : 'Order up for Table ' + shoes.table + '!';
  if (phase === 'ready') return shift ? 'Switch lanes at gaps. Jump back when the shoes point to 7.'
    : 'Hop right. Revisit a blue ring only when the shoes point to 7.';
  if (shoes.table === 7) return 'Table Seven! Jump to a blue ring now!';
  if (!hasPlate(shift, column + 1, lane)) return 'Gap ahead! Switch lanes to keep going.';
  if (game.x < 1.32) return 'Keep hopping right! Don’t slide off the belt.';
  if (shoes.table === 6) return 'Seven is next. Keep a blue ring close.';
  return 'Stay on fresh plates until the shoes point to 7.';
}

export async function mountSeven(root) {
  const $ = selector => root.querySelector(selector);
  const canvas = $('#s7-belt');
  const scene = new Scene(canvas, await loadArt());
  const go = $('#s7-go');
  const undo = $('#s7-undo');
  const sound = $('#s7-sound');
  const dialog = $('#s7-dialog');
  const reduce = $('#s7-reduce');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const trigger = document.querySelector('#history-trigger');
  const audio = sushiBar();
  const shoes = $('.s7-pair');
  const timer = $('.s7-timer i');
  const tip = $('#s7-tip');
  let game = new Service();
  let clock = 0;
  let lastFrame, frame, pointer, pointerFocus, dash, notice, display;
  let noticeUntil = 0;
  sound.disabled = !window.AudioContext;
  reduce.checked = motion.matches;
  const blocked = () => dialog.open || history.open || games.open || document.hidden;

  function hud() {
    const { phase, shift, course } = game;
    const { table, progress } = game.shoes;
    const note = clock < noticeUntil ? notice : advice(game);
    const signature = [shift, phase, table, note, game.history.length].join('/');
    timer.style.transform = 'scaleX(' + (1 - progress) + ')';
    if (display === signature) return;
    display = signature;
    const won = phase === 'escaped';
    const failed = phase === 'served' || phase === 'lost' || (phase === 'ride' && table !== 7);
    const riding = phase === 'ride' && table === 7;
    const slip = $('#s7-slip');
    slip.hidden = !game.finished || (won && shift === shifts.length - 1);
    if (!slip.hidden) {
      slip.querySelector('span').textContent = phase === 'lost' ? 'Swept away' : 'Table ' + table;
      slip.querySelector('b').textContent = won ? 'Escaped' : phase === 'lost' ? 'Off belt' : 'Ordered';
    }
    $('#s7-course').textContent = 'Shift ' + (shift + 1) + ' / 3';
    $('#s7-name').textContent = won ? 'Escaped!' : course.name;
    $('.s7-shift').toggleAttribute('data-won', won);
    $('.s7-order').toggleAttribute('data-seven', table === 7);
    $('.s7-order small').textContent = won ? 'Escaped via' : 'Shoes point to';
    const label = 'Table ' + table;
    if ($('#s7-table').textContent !== label) $('#s7-table').textContent = label;
    if (tip.textContent !== note) tip.textContent = note;
    undo.disabled = !game.history.length;
    $('#s7-back').hidden = $('#s7-lane').hidden = failed || won || riding;
    go.disabled = riding;
    go.querySelector('span').textContent = failed ? 'Retry' : won ?
      shift === shifts.length - 1 ? 'Play again' : 'Next shift' : riding ? 'Escaping' : 'Hop';
    root.dataset.phase = phase;
    audio.belt(!blocked() && phase === 'swim');
  }

  function paint() {
    const angle = scene.draw(game, clock, reduce.checked);
    shoes.style.setProperty('--s7-toes', angle + 'rad');
    hud();
  }

  function stopInput() {
    pointer = dash = null;
  }

  function freeze() {
    cancelAnimationFrame(frame);
    lastFrame = undefined;
    stopInput();
    audio.belt(false);
  }

  function resume() {
    freeze();
    if (blocked()) return;
    audio.belt(game.phase === 'swim');
    paint();
    lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function tick(now) {
    if (blocked()) return;
    const dt = Math.max(0, (now - lastFrame) / 1000);
    if (game.active || dt >= 1 / 30) {
      lastFrame = now;
      clock += dt;
      const table = game.shoes.table;
      const ride = game.order?.elapsed ?? 0;
      const result = game.advance(dt);
      if (result) {
        noticeUntil = 0;
        audio.play(result);
      }
      if (game.shoes.table !== table) {
        audio.play('step');
        noticeUntil = 0;
        if (game.shoes.table === 7) dash = null;
      }
      if (game.order && game.shoes.table === 7) {
        if (ride < 1.35 && game.order.elapsed >= 1.35) audio.play('door');
        if (ride < 2.37 && game.order.elapsed >= 2.37) audio.play('river');
      }
      if (dash && game.phase === 'swim' && clock >= dash.next) {
        dash.next = clock + .54;
        jump('hop');
      }
      paint();
    }
    if (game.active || (game.phase === 'ready' && (!reduce.checked || noticeUntil > clock))) {
      frame = requestAnimationFrame(tick);
    }
  }

  function begin(shift) {
    game = new Service(shift);
    noticeUntil = 0;
    scene.resize(game);
    resume();
  }

  function rewind() {
    if (game.undo()) {
      noticeUntil = 0;
      resume();
    }
  }

  function jump(action) {
    const starting = game.phase === 'ready';
    const result = game.jump(action);
    if (result === 'busy') return;
    if (result === 'jump') {
      noticeUntil = 0;
      audio.play('jump');
    } else {
      notice = misses[result];
      noticeUntil = clock + .85;
    }
    if (starting) resume();
    else hud();
  }

  function primary() {
    if (game.phase === 'escaped') begin((game.shift + 1) % shifts.length);
    else if (game.finished || (game.phase === 'ride' && game.shoes.table !== 7)) begin(game.shift);
    else jump('hop');
  }

  function menu(help) {
    $('#s7-heading').textContent = help ? 'How to play' : 'Service paused';
    $('#s7-guide').hidden = !help;
    $('#s7-resume').textContent = help ? 'Got it' : 'Resume';
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function toggleSound() {
    if (sound.disabled) return;
    sound.setAttribute('aria-pressed', String(audio.toggle()));
    audio.belt(game.phase === 'swim');
  }

  $('#s7-help').onclick = () => menu(true);
  $('#s7-pause').onclick = () => menu(false);
  $('#s7-reset').onclick = () => { dialog.close(); begin(0); };
  $('#s7-close').onclick = $('#s7-resume').onclick = () => dialog.close();
  $('#s7-retry').onclick = () => begin(game.shift);
  $('#s7-back').onclick = () => jump('back');
  $('#s7-lane').onclick = () => jump('switch');
  undo.onclick = rewind;
  go.onclick = primary;
  sound.onclick = toggleSound;
  motion.onchange = () => { reduce.checked = motion.matches; resume(); };

  // Native dialogs restore focus. Keep keyboard activation on a tabbed-to
  // button, but let Space hop after a mouse-opened menu or History drawer.
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button && !button.closest('dialog') && (root.contains(button) || button === trigger)) {
      pointerFocus = event.detail ? button : null;
    }
  }, true);
  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (key === 'tab') pointerFocus = null;
    if (event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
    if (blocked()) {
      if (dialog.open && key === 'p' && !event.repeat) dialog.close();
      return;
    }
    if (key === ' ' && event.target.closest?.('a, button') && event.target !== pointerFocus) return;
    if (!Object.hasOwn(keys, key) && !['?', 'h', 'p', 'escape', 'u', 'r', 'm'].includes(key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (key === 'p' || key === 'escape') menu(false);
    else if (key === '?' || key === 'h') menu(true);
    else if (key === 'm') toggleSound();
    else if (key === 'u') rewind();
    else if (key === 'r') begin(event.shiftKey ? 0 : game.shift);
    else if (key === ' ' && (game.finished || game.phase === 'ride')) primary();
    else {
      jump(keys[key]);
      if (keys[key] === 'hop') dash = { code: event.code || key, next: clock + .54 };
    }
  });
  window.addEventListener('keyup', event => {
    if (dash?.code === (event.code || event.key.toLowerCase())) dash = null;
  });

  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    return scene.pick(game, event.clientX - rect.left, event.clientY - rect.top);
  }

  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button || blocked()) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, plate: pick(event) };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') canvas.style.cursor = pick(event) ? 'pointer' : 'default';
  });
  canvas.addEventListener('pointercancel', () => { pointer = null; });
  canvas.addEventListener('pointerup', event => {
    if (!pointer || pointer.id !== event.pointerId || blocked()) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    const plate = pointer.plate;
    pointer = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
      if (Math.abs(dx) > Math.abs(dy)) jump(dx > 0 ? 'hop' : 'back');
      else jump(dy > 0 ? 'down' : 'up');
    } else if (plate) jump(plate);
  });

  const modals = new MutationObserver(resume);
  for (const modal of [history, games, dialog]) modals.observe(modal, { attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('blur', () => {
    stopInput();
    if (!blocked() && game.active) menu(false);
  });
  new ResizeObserver(() => {
    scene.resize(game);
    resume();
  }).observe(canvas);
  begin(0);
  $('#s7-loading').hidden = true;
}
