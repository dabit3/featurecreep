import { arrows, move, start, solve } from './rules.js';
import { decks } from './decks.js';
import { board, arrow } from './board.js';
import { binding } from './keys.js';
import { baySound } from './audio.js';

const lost = {
  fell: ['Bot lost', 'Jump over chutes. Stay inside the rails.'],
  empty: ['Rack empty', 'No buttons left. Try another route.'],
  loop: ['Stuck in orbit', 'These pads launch the robot in a loop.'],
};
const drops = {
  chute: 'The key will drop down the chute.',
  edge: 'The key will fall off the deck.',
  pod: 'The pod will deflect this key.',
  occupied: 'The old pad stays. This key will bounce off.',
};

export function mountGlue(root) {
  const get = id => root.querySelector('#tg-' + id);
  const dialog = get('dialog');
  const shared = [document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  const paused = () => document.hidden || dialog.open || shared.some(d => d.open);
  const sound = baySound();
  const view = board(get, sound);
  const past = [];
  const cleared = new Set();
  let level, state, moving, hinted, focusBefore;

  function pauseChange() {
    const stopped = paused();
    root.classList.toggle('tg-frozen', stopped);
    view.freeze(stopped);
    if (stopped) sound.silence();
  }
  const observer = new MutationObserver(pauseChange);
  for (const d of [...shared, dialog]) observer.observe(d, { attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', pauseChange);

  function open(mode) {
    focusBefore = document.activeElement;
    dialog.dataset.mode = mode;
    get('heading').textContent = { help: 'How to play', pause: 'Paused', decks: 'Choose deck' }[mode];
    get('instructions').hidden = mode !== 'help';
    get('list').hidden = mode !== 'decks';
    get('tip').hidden = mode !== 'pause';
    get('tip').textContent = state.deck.name + ' · ' + state.deck.tip;
    get('close').textContent = mode === 'pause' ? 'Resume' : 'Back to deck';
    if (mode === 'decks') {
      deckButtons.forEach((button, i) => {
        button.setAttribute('aria-current', String(i === level));
        button.lastChild.textContent = cleared.has(i) ? 'Clear' : 'Par ' + decks[i].par;
      });
    }
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  dialog.addEventListener('close', () => {
    if (!paused()) focusBefore?.focus({ preventScroll: true });
  });
  get('close').onclick = () => dialog.close();
  const deckButtons = decks.map((deck, i) => {
    const button = document.createElement('button');
    button.append('0' + (i + 1) + '   ' + deck.name, document.createElement('span'));
    button.onclick = () => {
      dialog.close();
      if (i !== level) load(i);
    };
    get('list').append(button);
    return button;
  });

  function message(text) {
    get('message').textContent = text;
  }

  function preview(slot = hinted) {
    if (moving || state.status !== 'playing') return;
    const turn = move(state, slot);
    view.shadow(turn);
    keys.forEach((key, i) => key.classList.toggle('tg-preview', i === slot));
    if (turn?.next.status === 'fell') message('Watch out! The robot will fall.');
    else if (slot != null && slot === hinted) message('Try key ' + (slot + 1) + ' · ' + arrows[slot].name);
    else if (turn?.route.length > 1) {
      const jump = turn.route.length === 2 ? 'Launch two tiles' : 'Chain ' + (turn.route.length - 1) + ' launches';
      message(jump + (turn.next.status === 'escaped' ? ' into the pod!' : '.'));
    }
    else if (turn?.discard) message(drops[turn.discard]);
    else if (turn) message('Step one tile. The key lands on its shadow.');
    else if (level === 0 && past.length) message('Land on a fallen key to launch two tiles.');
    else message(state.deck.tip);
  }

  function controls() {
    keys.forEach((key, i) => {
      key.disabled = !(state.available & (1 << i));
      key.classList.remove('tg-preview', 'tg-snapping');
      key.classList.toggle('tg-hinted', i === hinted);
    });
    get('left').textContent = 8 - past.length;
    get('moves').textContent = past.length;
    get('undo').disabled = !past.length;
    get('hint').disabled = moving || state.status !== 'playing';
    root.classList.toggle('tg-moving', moving);
  }

  function display() {
    moving = false;
    view.draw(state);
    controls();
    const done = state.status !== 'playing';
    get('result').hidden = !done;
    get('rack').hidden = done;
    if (!done) {
      preview();
      return;
    }
    const win = state.status === 'escaped';
    if (win) cleared.add(level);
    const last = level === decks.length - 1;
    const [title, detail] = win
      ? [cleared.size === decks.length ? 'All decks clear!' : 'Pod reached!',
        past.length + ' moves · ' + (past.length === state.deck.par ? 'Perfect route' : 'Par ' + state.deck.par)]
      : lost[state.status];
    get('result').classList.toggle('tg-win', win);
    get('title').textContent = title;
    get('verdict').textContent = win ? 'Deck 0' + (level + 1) + ' clear' : 'Try again';
    get('reason').textContent = detail;
    get('next').textContent = win ? last ? 'First deck' : 'Next deck' : 'Undo move';
    message(win ? cleared.size + ' of ' + decks.length + ' decks cleared' : 'Undo the last step or reset the deck.');
    if (!paused() && document.activeElement === document.body) get('next').focus({ preventScroll: true });
  }

  function restore(snapshot) {
    view.cancel();
    sound.silence();
    hinted = null;
    state = snapshot;
    display();
  }

  function load(i) {
    level = i;
    past.length = 0;
    get('number').lastChild.textContent = '0' + (i + 1);
    get('name').textContent = decks[i].name;
    get('par').textContent = decks[i].par;
    restore(start(decks[i]));
  }

  async function press(slot) {
    if (moving || paused()) return;
    const turn = move(state, slot);
    if (!turn) return;
    const before = state;
    hinted = null;
    moving = true;
    past.push(before);
    state = turn.next;
    view.shadow(turn);
    controls();
    message(turn.route.length > 1 ? 'Launch!' : drops[turn.discard] || 'Key released');
    try {
      await view.play(turn, before.robot, keys[slot]);
    } catch (error) {
      if (error.name === 'AbortError') return;
      console.error(error);
    }
    display();
  }

  function action(id) {
    if (paused()) return;
    if (typeof id === 'number') return press(id);
    if (id === 'undo' && past.length) restore(past.pop());
    if (id === 'reset') load(level);
    if (id === 'next') {
      if (state.status === 'escaped') load((level + 1) % decks.length);
      else action('undo');
    }
    if (id === 'hint' && !get('hint').disabled) {
      hinted = solve(state)?.[0];
      controls();
      preview();
      if (hinted == null) message('No route left. Undo a step, then try Hint again.');
    }
    if (id === 'sound') {
      const enabled = sound.toggle();
      const button = get('sound');
      button.setAttribute('aria-pressed', String(enabled));
      button.ariaLabel = enabled ? 'Mute' : 'Unmute';
      button.title = button.ariaLabel + ' (M)';
    }
    if (['help', 'pause', 'decks'].includes(id)) open(id);
  }

  // An in-bounds touch can lose its native click after a second finger lands.
  function bind(button, id) {
    let touchTime = -Infinity;
    button.addEventListener('touchend', event => {
      const { clientX, clientY } = event.changedTouches[0];
      event.preventDefault();
      touchTime = event.timeStamp;
      if (!button.disabled && button.contains(document.elementFromPoint(clientX, clientY))) action(id);
      else preview();
    }, { passive: false });
    button.addEventListener('click', event => {
      if (event.detail && event.timeStamp - touchTime < 500 && event.sourceCapabilities?.firesTouchEvents) return;
      action(id);
    });
  }

  const keys = arrows.map(({ name }, i) => {
    const key = document.createElement('button');
    key.className = 'tg-key';
    key.ariaLabel = (i + 1) + ' · ' + name;
    key.innerHTML = `<span>${arrow(i)}<b>${i + 1}</b></span>`;
    get('rack').append(key);
    bind(key, i);
    for (const e of ['focus', 'pointerdown']) {
      key.addEventListener(e, () => { if (!key.disabled && !paused()) preview(i); });
    }
    // A stationary cursor above Next deck shouldn't aim a newly revealed key.
    key.addEventListener('pointermove', e => {
      if (key.disabled || paused() || moving) return;
      const inside = key.contains(document.elementFromPoint(e.clientX, e.clientY));
      if (inside !== key.classList.contains('tg-preview')) preview(inside ? i : null);
    });
    for (const e of ['blur', 'pointerleave', 'pointercancel']) key.addEventListener(e, () => preview());
    return key;
  });
  for (const id of ['undo', 'reset', 'hint', 'help', 'decks', 'sound', 'pause', 'next']) bind(get(id), id);

  document.addEventListener('keydown', event => {
    if (shared.some(d => d.open) || document.hidden || event.defaultPrevented) return;
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      return;
    }
    const id = binding(event);
    if (id == null || (dialog.open && dialog.dataset.mode !== id)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (dialog.open) dialog.close();
    else action(id);
  });
  load(0);
  pauseChange();
}
