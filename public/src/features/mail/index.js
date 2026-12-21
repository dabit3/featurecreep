import { loadArt } from './art.js';
import { hitTest, targets } from './layout.js';
import { painter } from './paint.js';
import { command, firstRoute, MailRun, names, shuffleRoute, voyage } from './run.js';
import { sound } from './sound.js';

const address = box => String.fromCharCode(65 + box);
const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const put = (node, msg) => {
  if (node.textContent !== msg) node.textContent = msg;
};

export async function mountMail(root) {
  const el = id => root.querySelector('#mail-' + id);
  const board = el('targets');
  const sheet = el('card');
  const menus = [document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const audio = sound();
  const timer = el('clock').querySelector('b');
  const line = el('beat').querySelector('i');
  const ring = el('ring');
  let enabled = false;
  let view, game, scene, slots, selected, down, drag, frame, card;
  let last = 0;
  let leave = 0;
  let until = 0;
  let notice = '';
  let alert = false;

  const elsewhere = () => menus.some(d => d.open);
  const frozen = () => sheet.open || elsewhere() || document.hidden;
  const playing = () => game && !game.result && !frozen();

  for (let i = 0; i < 17; i++) {
    const dot = document.createElement('i');
    dot.style.setProperty('--x', (i * 43.7) % 100 + '%');
    dot.style.setProperty('--d', (i * 7 % 24 + 6) + 'px');
    dot.style.setProperty('--duration', (i % 7 + 7) + 's');
    dot.style.setProperty('--delay', -i * 1.7 + 's');
    el('cover').append(dot);
  }
  el('launch').append(el('tools'));

  function describeTargets() {
    for (const { kind, i, node } of slots) {
      if (kind === 'arm') {
        const arm = game.arms[i];
        const letter = game.letter(i);
        const status = letter === null ? arm.state : (letter === 8 ? 'resignation' : names[letter]) + ' letter';
        const hook = arm.partner !== null ? ', hooked to arm ' + (arm.partner + 1) : '';
        node.dataset.state = arm.state;
        node.setAttribute('aria-label', 'Arm ' + (i + 1) + ', ' + status + hook);
        node.setAttribute('aria-pressed', selected === i ? 'true' : 'false');
      } else {
        node.setAttribute('aria-label', 'Box ' + address(i) + ', ' + names[i]);
      }
    }
  }

  function placeTargets() {
    const final = game.signed !== null;
    slots = targets(scene, final);
    board.replaceChildren(...slots.map(slot => {
      const { kind, x, y, i, size } = slot;
      const node = document.createElement('button');
      node.dataset[kind] = kind === 'arm' ? i + 1 : address(i);
      Object.assign(node.style, { width: size + 'px', height: size + 'px', left: x + 'px', top: y + 'px' });
      node.addEventListener('click', e => {
        if (e.detail === 0) activate(slot);
      });
      slot.node = node;
      return node;
    }));
    describeTargets();
  }

  function message(msg, duration, urgent = false) {
    notice = msg;
    alert = urgent;
    until = game.time + duration;
  }

  function hint() {
    if (game.result) return game.result === 'won' ? 'Nine letters away! Goodbye, Arm 8!' : 'The mail boat has sailed!';
    if (game.signing) return 'Arm 8 is writing you a letter…';
    if (game.signed !== null) return game.arms[7].partner === null
      ? 'Arm 8 → gold quill box (I).'
      : 'Tap Arm 8 to unhook its letter.';
    if (game.time < until) return notice;
    const id = drag?.id ?? selected;
    if (id !== null) {
      const letter = game.letter(id);
      return letter === null ? 'Pick a second arm to hook for one note.' :
        names[letter] + ' seal · Match the box or pick an arm to hook.';
    }
    if (game.posted === 8 && game.turn === null) return 'Tide turning soon! Get ready to hook pairs.';
    if (game.turn !== null) {
      if (game.arms.some(a => a.state === 'posted' && a.partner === null)) {
        return 'Hook two arms before the note to keep their mail!';
      }
      return game.posted > game.safe ? 'Hooked mail gets stamped on the next note.' :
        'Post a letter, then hook its arm to any other arm.';
    }
    if (game.posted > 0 && game.note === 0) return 'Watch the arms repeat each move on the note.';
    return touch.matches ? 'Drag a bubble to the box with the same seal.' :
      'Match each seal. Drag a bubble or press 1–8 then A–H.';
  }

  function event(e) {
    view.event(e, game.time, drag);
    audio.play(e);
    switch (e.type) {
      case 'note':
        if (!e.reverse && game.posted) message('The arms repeat! Keep matching seals.', 1.13);
        break;
      case 'turn':
        message('Hook pairs now or they’ll take mail back!', 3, true);
        break;
      case 'remove':
        message('Mail pulled back! Repost, then hook pairs.', 1.65, true);
        break;
      case 'hook':
        message('Arms ' + (e.id + 1) + ' + ' + (e.other + 1) + ' skip the next note.', 1.3);
        break;
      case 'unhook':
        message('Arms unhooked.', .8);
        break;
      case 'miss':
        message('Wrong box! Look for the ' + names[e.letter].toLowerCase() + ' seal.', 1.3, true);
        break;
      case 'sign':
        clearInput();
        placeTargets();
        break;
      case 'won':
      case 'lost':
        clearInput();
        break;
    }
  }

  function render() {
    view.draw(game, selected, drag, leave, motion.matches);
    const seconds = Math.ceil(voyage - game.time);
    put(timer, clock(seconds));
    el('clock').classList.toggle('urgent', seconds <= 10);
    put(el('posted'), String(game.posted));
    put(el('stamps'), game.turn === null ? 'Posted' : (game.safe + Number(game.result === 'won')) + ' stamped');
    const reverse = game.turn !== null;
    put(el('flow'), reverse ? '← Ebb tide' : 'Flood tide →');
    el('tide').classList.toggle('ebb', reverse);
    el('tide').classList.toggle('chime', game.note > 0 && game.time - game.lastBeat < .35);
    const progress = Math.min(1, game.progress);
    line.style.transform = 'scaleX(' + progress + ')';
    ring.style.strokeDashoffset = String(1 - progress);
    const urgent = (game.time < until && alert) || game.result === 'lost';
    el('hint').classList.toggle('alert', urgent);
    put(el('hint'), hint());
  }

  function advance() {
    const now = performance.now();
    const dt = (now - last) / 1000;
    last = now;
    const note = game.note;
    const signing = game.signing;
    if (game.result) leave += dt;
    else game.step(dt);
    if (game.note !== note || game.signing !== signing) describeTargets();
  }

  function animate() {
    if (!game || frozen()) return;
    advance();
    render();
    if (game.result && leave > (motion.matches ? .6 : 2.07)) {
      show(game.result);
      return;
    }
    frame = requestAnimationFrame(animate);
  }

  function clearInput() {
    selected = down = drag = null;
    delete board.dataset.dragging;
  }

  function freeze() {
    cancelAnimationFrame(frame);
    clearInput();
    audio.stop();
    if (game) {
      describeTargets();
      render();
    }
  }

  function resume() {
    cancelAnimationFrame(frame);
    if (frozen()) return;
    if (enabled) audio.start();
    if (game) {
      last = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  function resize() {
    if (!game) return;
    clearInput();
    scene = view.resize();
    for (const key of ['sea', 'foot', 'hint']) root.style.setProperty('--' + key, scene[key] + 'px');
    placeTargets();
    render();
  }

  function start(route) {
    if (!view) return;
    if (sheet.open) sheet.close();
    audio.stop();
    root.dataset.screen = 'play';
    root.append(el('tools'));
    el('playfield').hidden = el('pause').hidden = false;
    game = new MailRun(route, event);
    leave = until = 0;
    view.clear();
    resize();
    board.focus({ preventScroll: true });
    resume();
  }

  function home() {
    if (sheet.open) sheet.close();
    freeze();
    game = null;
    root.dataset.screen = 'title';
    el('playfield').hidden = el('pause').hidden = true;
    el('launch').append(el('tools'));
    el('start').focus({ preventScroll: true });
  }

  function show(type) {
    if (game?.result && type !== game.result) return;
    freeze();
    card = type;
    const guide = card === 'guide';
    const pause = card === 'pause';
    const won = card === 'won';
    const result = won || card === 'lost';
    put(el('heading'), { guide: 'How to play', pause: 'On a break', won: 'All nine delivered!', lost: 'Missed the boat!' }[card]);
    put(el('report'), pause ? 'The tide and the clock are paused.' :
      won ? 'With ' + clock(Math.ceil(voyage - game.time)) + ' to spare, your eighth arm left a note.' :
        result ? game.posted + ' of 9 posted. Hook a pair through one ebb note to get their mail stamped.' : '');
    el('guide').hidden = !guide;
    el('report').hidden = guide;
    el('resignation').hidden = !won;
    el('rules').hidden = !pause;
    el('reset').hidden = !pause;
    el('home').hidden = guide;
    put(el('main'), guide ? 'Got it' : pause ? 'Resume' : won ? 'Play again' : 'Retry');
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
    if (!guide || sheet.scrollHeight <= sheet.clientHeight) el('main').focus({ preventScroll: true });
    else el('heading').focus({ preventScroll: true });
  }

  let fromPause = false;
  function guide() {
    fromPause = sheet.open && card === 'pause';
    show('guide');
  }
  function close() {
    if (card === 'guide' && fromPause) return show('pause');
    if (game?.result) return home();
    sheet.close();
    if (game) board.focus({ preventScroll: true });
    resume();
  }

  function activate(slot, from) {
    if (!playing() || !slot) return;
    advance();
    if (!playing()) return;
    const { kind, i } = slot;
    if (from !== undefined) selected = from;
    until = 0;
    if (kind === 'arm') {
      if (game.arms[i].partner !== null) {
        game.unhook(i);
        selected = null;
      } else if (selected === null) selected = i;
      else {
        if (i !== selected) game.hook(selected, i);
        selected = null;
      }
    } else if (selected === null) {
      message('Pick a letter first, then its mailbox.', 1.15);
    } else if (game.letter(selected) === null) {
      message('That arm is empty. Hook it to another arm.', 1.4);
      selected = null;
    } else {
      game.post(selected, i);
      selected = null;
    }
    describeTargets();
  }

  function pointer(event) {
    const rect = board.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  board.addEventListener('pointerdown', e => {
    if (!playing() || down || e.button !== 0) return;
    e.preventDefault();
    const { x, y } = pointer(e);
    const slot = hitTest(slots, x, y);
    if (!slot) { clearInput(); describeTargets(); return; }
    board.setPointerCapture(e.pointerId);
    down = { slot, x, y, pointerId: e.pointerId };
  });
  board.addEventListener('pointermove', e => {
    if (down?.pointerId !== e.pointerId || down.slot.kind !== 'arm') return;
    const id = down.slot.i;
    if (game.arms[id].partner !== null) return;
    const { x, y } = pointer(e);
    if (!drag && Math.hypot(x - down.x, y - down.y) < 7) return;
    board.dataset.dragging = '';
    selected = null;
    drag = { x, y, id };
  });
  board.addEventListener('pointerup', e => {
    if (down?.pointerId !== e.pointerId) return;
    const { x, y } = pointer(e);
    const slot = hitTest(slots, x, y);
    const source = down.slot;
    if (source === slot && !drag) activate(slot);
    else if (source.kind === 'arm' && source !== slot && game.arms[source.i].partner === null) {
      activate(slot, source.i);
    }
    down = drag = null;
    delete board.dataset.dragging;
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    board.addEventListener(type, e => {
      if (down?.pointerId === e.pointerId) { clearInput(); describeTargets(); }
    });
  }

  function toggle() {
    enabled = !enabled && audio.start();
    if (enabled) audio.play({ type: 'hook' });
    else audio.stop();
    el('sound').setAttribute('aria-pressed', String(enabled));
    el('sound').title = enabled ? 'Mute (M)' : 'Turn sound on (M)';
  }
  el('sound').addEventListener('click', toggle);
  el('help').addEventListener('click', guide);
  el('rules').addEventListener('click', guide);
  el('start').addEventListener('click', () => start(firstRoute));
  el('pause').addEventListener('click', () => { if (playing()) show('pause'); });
  el('reset').addEventListener('click', () => start(game.route));
  el('home').addEventListener('click', home);
  el('main').addEventListener('click', () => {
    if (game?.result) start(card === 'won' ? shuffleRoute() : game.route);
    else close();
  });
  sheet.addEventListener('cancel', e => { e.preventDefault(); close(); });
  window.addEventListener('keydown', e => {
    if (elsewhere() || e.defaultPrevented) return;
    const input = command(e);
    if (!input) return;
    const { key, arm, box } = input;
    if (key === 'r' && game) return start(game.route);
    if (sheet.open) {
      if (key === 'p' && card === 'pause' || key === '?' && card === 'guide') close();
      return;
    }
    if (key === 'm') return toggle();
    if (game?.result) return;
    if (key === '?') return guide();
    if (!game && (key === ' ' || key === 'enter') && !e.target.closest?.('a, button')) {
      e.preventDefault();
      start(firstRoute);
    }
    if (!playing()) return;
    if (key === 'escape' || key === 'p') { e.preventDefault(); show('pause'); }
    if (!down && (arm !== undefined || box !== undefined)) {
      e.preventDefault();
      activate(slots.find(s => s.kind === 'arm' ? s.i === arm : s.i === box));
    }
  });
  const watch = new MutationObserver(() => elsewhere() ? freeze() : resume());
  for (const menu of menus) watch.observe(menu, { attributes: true, attributeFilter: ['open'] });
  function suspend() {
    if (game && !game.result && !sheet.open && !elsewhere()) show('pause');
  }
  window.addEventListener('blur', suspend);
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { suspend(); freeze(); }
    else resume();
  });
  view = painter(el('harbor'), await loadArt());
  el('start').disabled = false;
}
