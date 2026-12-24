import { Heist, exit, wings, sounds } from './heist.js';
import { createScore } from './score.js';
import { artUrl, createMuseum } from './museum.js';

const moves = {
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
};

function write(node, value) {
  if (!node.firstChild) node.append(document.createTextNode(value));
  else if (node.firstChild.data !== value) node.firstChild.data = value;
}

function hint(game) {
  const { items, slots, armed, player } = game;
  const slot = sound => ['slot' + slots.indexOf(sound), 'Select ' + sound + ' in your satchel.'];
  if (game.phase === 'alert') return ['', game.failure.sound + '! ' + game.failure.who + ' on the way.'];
  if (game.carrying) return ['exit', 'Take the sleeping diamond to the exit.'];
  if (game.sleeping && !armed) return ['diamond', 'Tap the sleeping diamond to take it.'];
  if (player.sound && !armed) return ['shoes', 'Peel ' + player.sound + ' off your shoes.'];
  if (armed === 'Squeak') return ['statue', 'Plant Squeak on the marble statue.'];
  if (armed === 'Purr' && items.alarm) return ['alarm', 'Swap Purr for the alarm’s Wail.'];
  if (armed === 'Footstep' && items.muse) return ['muse', 'Plant Footstep on the far statue.'];
  if (armed === 'Lullaby') {
    if (items.muse && slots.includes('Footstep')) return slot('Footstep');
    return ['diamond', 'Trade Lullaby to the humming diamond.'];
  }
  if (armed) return ['slot' + game.selected, 'Tap ' + armed + ' again to put it away.'];
  if (slots.includes('Squeak')) return slot('Squeak');
  let needed = 'Lullaby';
  if (items.alarm && items.alarm.sound !== 'Purr') needed = 'Purr';
  if (slots.includes(needed)) return slot(needed);
  if (slots.every(Boolean)) return ['', 'Satchel full. Stick a sound on a quiet object.'];
  const source = game.objects.find(o => o.sound === needed);
  return source ? [source.id, 'Peel ' + needed + ' from the ' + source.name + '.'] : ['', 'Find the diamond, then escape.'];
}

function touchControls(root, canvas, tap) {
  let touchClick = false;
  let lastTouch = -Infinity;
  function control(target) {
    if (root.contains(target)) return target === canvas ? canvas : target.closest('button');
    return target.closest('#history-trigger, #history-close');
  }
  document.addEventListener('touchend', event => {
    const target = control(event.target);
    if (!target || target.disabled) return;
    const touch = event.changedTouches[0];
    if (!target.contains(document.elementFromPoint(touch.clientX, touch.clientY))) return;
    event.preventDefault();
    lastTouch = performance.now();
    touchClick = true;
    if (target === canvas) tap(touch);
    else target.click();
    touchClick = false;
  }, { passive: false });
  document.addEventListener('click', event => {
    if (event.detail && performance.now() - lastTouch < 500 && control(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  return event => event && !event.detail && !touchClick;
}

function sticker() {
  const tag = document.createElement('span');
  tag.className = 'sth-sticker';
  tag.append(document.createElement('i'), document.createElement('span'));
  return tag;
}

export async function mountSoundThief(root) {
  const get = key => root.querySelector('#sth-' + key);
  const canvas = get('canvas');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const panel = get('dialog');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const shoes = get('shoes');
  const slots = [...get('slots').children];
  const action = get('action');
  const step = get('step');
  const cue = get('hint');
  const toast = get('toast');
  const alias = get('alias');
  const held = new Map();
  const score = createScore();
  const targets = new Map();
  const completed = new Set();
  let wing = 0;
  let game;
  let guide = true;
  let mode;
  let returnFocus;
  let lastTime = 0;
  let toastTime = 0;
  let lastGoal;
  const museum = await createMuseum(canvas, reduced);
  const focus = node => node.focus({ preventScroll: true });
  const blocked = () => panel.open || history.open || games.open || document.hidden;
  const running = () => game && !blocked();
  const byKeyboard = touchControls(root, canvas, tap);
  const nickname = () => alias.value.trim() || 'Echo';

  function resize() {
    if (!game) return;
    museum.resize();
    for (const [o, button] of targets) museum.place(button, o);
    museum.draw(game, 0);
  }
  new ResizeObserver(resize).observe(canvas);

  function transfer(from, to, sound) {
    if (!sound || reduced.matches) return;
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    const tag = sticker();
    tag.classList.add('sth-flight');
    tag.lastChild.textContent = sound;
    tag.style.setProperty('--tone', sounds[sound]);
    root.append(tag);
    const dx = b.left + b.width / 2 - a.left - a.width / 2;
    const dy = b.top + b.height / 2 - a.top - a.height / 2;
    tag.style.left = a.left + (a.width - tag.offsetWidth) / 2 + 'px';
    tag.style.top = a.top + (a.height - tag.offsetHeight) / 2 + 'px';
    const animation = tag.animate([
      { transform: 'scale(.8) rotate(-7deg)' },
      { transform: 'translate(' + (dx * .5 - 32) + 'px,' + (dy * .5 - 48) + 'px) scale(1.2) rotate(8deg)' },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.9)' },
    ], { duration: 440, easing: 'ease-in-out' });
    animation.onfinish = () => tag.remove();
  }

  function event(e) {
    if (e.type === 'ring') {
      museum.ring(e);
      score.play(e.sound, game.alias);
    } else if (e.type === 'trade') {
      const target = targets.get(e.object) || shoes;
      transfer(target, slots[e.slot], e.outgoing);
      transfer(slots[e.slot], target, e.incoming);
      score.play('peel');
      if (!e.incoming) score.play(e.outgoing, game.alias);
      toast.hidden = true;
    } else if (e.type === 'note') {
      write(toast, e.text);
      toast.hidden = false;
      toastTime = 2.1;
    } else if (e.type === 'select' && e.sound) {
      score.play(e.sound, game.alias);
    }
    if (e.type === 'trade' || e.type === 'select') inventory();
  }

  function target(o) {
    const button = document.createElement('button');
    button.className = 'sth-target';
    button.dataset.object = o.id;
    button.append(sticker());
    button.addEventListener('click', e => {
      if (!running()) return;
      if (!byKeyboard(e)) focus(canvas);
      game.walk(o, o, o.id === 'diamond' && !game.sleeping);
    });
    get('targets').append(button);
    targets.set(o, button);
  }

  function inventory() {
    const tone = (el, sound) => el.style.setProperty('--tone', sounds[sound] || '#c2d2ce');
    tone(shoes, game.player.sound);
    write(shoes.querySelector('strong'), game.player.sound || 'Silent');
    shoes.setAttribute('aria-label', 'Shoes: ' + game.action(game.player));
    write(get('count'), game.slots.filter(Boolean).length + ' / 3');
    slots.forEach((button, i) => {
      const sound = game.slots[i];
      tone(button, sound);
      button.dataset.empty = !sound;
      button.setAttribute('aria-pressed', game.selected === i || game.pocket === i);
      button.setAttribute('aria-label', 'Slot ' + (i + 1) + ': ' + (sound || 'Empty'));
      write(button.lastChild, sound || 'Empty');
    });
    for (const [o, button] of targets) {
      const name = o === exit ? 'EXIT' : o.id === 'diamond' && game.sleeping ? 'Take diamond' : o.sound || 'Quiet';
      if (o === exit) button.style.setProperty('--tone', game.carrying ? '#77ffe0' : '#ffe6a2');
      else tone(button, o.sound);
      button.querySelector('i').hidden = !o.sound;
      write(button.firstChild.lastChild, name);
      button.setAttribute('aria-label', o.name + ': ' + game.action(o, o.id === 'diamond' && !game.sleeping));
      button.title = o.name + ' · ' + name;
      button.hidden = o.id === 'diamond' && game.carrying;
      museum.place(button, o);
    }
    guidance();
  }

  function guidance() {
    const [id, text] = hint(game);
    const target = id === 'shoes' ? shoes : id.startsWith('slot') ? slots[+id.at(-1)] :
      targets.get(id === 'exit' ? exit : game.items[id]);
    lastGoal?.classList.remove('sth-focus');
    lastGoal = guide ? target : null;
    lastGoal?.classList.add('sth-focus');
    write(step, game.phase === 'alert' ? 'Lockdown' : game.carrying ? 'Getaway' : guide ? 'Next move' : 'Objective');
    write(cue, guide || game.phase === 'alert' ? text : game.carrying ? 'Find the exit.' : 'Steal the diamond.');
  }

  function updateAction() {
    const near = game.near();
    const inactive = !game.armed && !near.sound && near !== exit && near.id !== 'diamond';
    const disabled = inactive || game.phase !== 'playing';
    if (action.disabled !== disabled) action.disabled = disabled;
    write(action.lastChild, inactive ? 'Tap an exhibit' : game.action(near));
  }

  function refresh() {
    held.clear();
    lastTime = performance.now();
    score.pause(blocked());
    for (const el of root.querySelectorAll('.sth-flight')) el.remove();
  }

  function title(show) {
    root.dataset.phase = show ? 'title' : 'playing';
    get('title').hidden = !show;
    for (const key of ['play', 'guide', 'retry', 'wing', 'pause']) get(key).hidden = show;
    for (const label of root.querySelectorAll('.sth-wings')) {
      write(label.querySelector('small'), 'Wing ' + wings[wing].number);
      write(label.querySelector('span'), wings[wing].name);
    }
  }

  function start(index = wing) {
    if (panel.open) panel.close();
    wing = index;
    game = new Heist(index, nickname(), event);
    museum.clear();
    title(false);
    toast.hidden = true;
    get('targets').replaceChildren();
    targets.clear();
    for (const o of [...game.objects, exit]) target(o);
    museum.resize();
    inventory();
    updateAction();
    museum.draw(game, 0);
    refresh();
    focus(canvas);
  }

  function home() {
    panel.close();
    game = null;
    title(true);
    refresh();
    focus(get('start'));
  }

  function open(type, e) {
    mode = type;
    const won = type === 'won';
    const caught = type === 'caught';
    const choices = type === 'wings';
    const help = type === 'help';
    const next = (wing + 1) % wings.length;
    const destination = wings[next];
    const entries = {
      pause: ['Time out', 'Heist paused', 'Resume'],
      wings: ['Museum map', 'Choose a wing', ''],
      help: ['Field notes', 'How to play', 'Got it'],
      won: ['Clean getaway', 'Diamond stolen', next ? destination.name : 'Play again'],
      caught: ['Lockdown', 'Caught!', 'Retry heist'],
    };
    const [kicker, heading, primary] = entries[type];
    write(get('kicker'), kicker);
    write(get('heading'), heading);
    write(get('primary'), primary);
    get('manual').hidden = !help;
    get('choices').hidden = !choices;
    get('outcome').hidden = !won && !caught;
    get('primary').hidden = choices;
    get('home').hidden = !game || help;
    get('again').hidden = !won && type !== 'pause';
    get('close').hidden = won || caught;
    if (choices) {
      for (const [i, button] of [...get('choices').children].entries()) {
        button.setAttribute('aria-current', i === wing);
        write(button.lastChild, completed.has(i) ? 'Diamond stolen · Play again' : wings[i].brief);
      }
    }
    if (caught) {
      const { sound, source, who, advice } = game.failure;
      const object = game.items[source]?.name || source;
      write(get('message'), source === 'beam' ? who + ' spotted you in the flashlight beam.' :
        sound + ' from the ' + object + ' alerted ' + who + '.');
      write(get('advice'), advice);
    }
    if (won) {
      completed.add(wing);
      const inspections = game.frisked.size + ' ankle inspection' + (game.frisked.size === 1 ? '' : 's');
      const steps = game.noisySteps + ' noisy step' + (game.noisySteps === 1 ? '' : 's');
      write(get('message'), wings[wing].name + ' · ' + inspections + ' · ' + steps);
      write(get('advice'), completed.size === wings.length ? 'All three wings cleared. The only witness is a cat.' :
        next ? 'Next up: ' + destination.brief : 'Not a peep from the diamond.');
    }
    returnFocus = byKeyboard(e) ? e.currentTarget : game ? canvas : get('start');
    panel.showModal();
    refresh();
    focus(choices ? get('choices').children[wing] : help ? get('close') : get('primary'));
    panel.scrollTop = 0;
  }

  function close() {
    if (!panel.open || mode === 'won' || mode === 'caught') return;
    panel.close();
    if (game) game.alias = nickname();
    refresh();
    focus(returnFocus);
  }

  function toggleAudio() {
    get('sound').setAttribute('aria-pressed', score.toggle());
  }

  function toggleGuide() {
    guide = !guide;
    get('guide').setAttribute('aria-pressed', guide);
    guidance();
  }

  for (const [i, chapter] of wings.entries()) {
    const choice = document.createElement('button');
    choice.style.backgroundImage = 'linear-gradient(90deg,#021416fa,#0214167a),url("' + artUrl(chapter.room) + '")';
    const label = document.createElement('strong');
    label.textContent = chapter.number + ' · ' + chapter.name;
    choice.append(label, document.createElement('span'));
    choice.addEventListener('click', () => start(i));
    get('choices').append(choice);
  }
  for (const [id, type] of [['help', 'help'], ['pause', 'pause'], ['choose', 'wings'], ['wing', 'wings']]) {
    get(id).addEventListener('click', e => open(type, e));
  }
  for (const id of ['start', 'retry', 'again']) get(id).addEventListener('click', () => start());
  get('primary').addEventListener('click', () => {
    if (mode === 'won') start((wing + 1) % wings.length);
    else if (mode === 'caught') start();
    else close();
  });
  get('home').addEventListener('click', home);
  get('close').addEventListener('click', close);
  panel.addEventListener('cancel', e => { e.preventDefault(); close(); });
  panel.addEventListener('click', e => { if (e.target === panel) close(); });

  function bind(button, fn) {
    button.addEventListener('click', e => {
      fn();
      if (!byKeyboard(e) && game) focus(canvas);
    });
  }
  bind(get('sound'), toggleAudio);
  bind(get('guide'), toggleGuide);
  bind(shoes, () => game.interact(game.player));
  bind(action, () => game.interact());
  slots.forEach((button, i) => bind(button, () => game.select(i)));
  function tap(e) {
    if (!running()) return;
    focus(canvas);
    museum.hit(e, game);
  }
  canvas.addEventListener('click', tap);

  for (const [dialog, trigger] of [
    [history, document.querySelector('#history-trigger')], [games, root.querySelector('.games-button')],
  ]) {
    let keyboard;
    trigger.addEventListener('click', e => {
      keyboard = byKeyboard(e);
      refresh();
    });
    dialog.addEventListener('close', () => {
      refresh();
      focus(keyboard ? trigger : game ? canvas : get('start'));
    });
  }

  function suspend() {
    if (game && !panel.open && !history.open && !games.open && ['playing', 'alert'].includes(game.phase)) open('pause');
    else refresh();
  }
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : refresh());

  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.target === alias) return;
    const key = e.key.toLowerCase();
    const confirm = key === ' ' || key === 'enter';
    if (confirm && e.repeat) return e.preventDefault();
    if (history.open || games.open || document.hidden) return;
    if (confirm && e.target.closest('a, button, summary, video, input')) return;
    if (panel.open) {
      if (e.repeat) return;
      if ((key === 'p' && mode === 'pause') || (key === 'h' && mode === 'help')) close();
      if (key === 'r' && game) start();
      if (key === 'm') toggleAudio();
      return;
    }
    if (game && Object.hasOwn(moves, key)) {
      e.preventDefault();
      if (!e.repeat) {
        held.set(e.code || key, moves[key]);
        focus(canvas);
      }
      return;
    }
    if (!confirm && !['p', 'h', 'm', 'r', 'e', 'q', 'x', 'g', '1', '2', '3', 'escape'].includes(key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (key === 'm') toggleAudio();
    else if (key === 'h') open('help');
    else if (!game) {
      if (confirm) start();
    } else if (key === 'r') start();
    else if (key === 'p' || key === 'escape') open('pause');
    else if (key === 'g') toggleGuide();
    else {
      focus(canvas);
      if (confirm || key === 'e') game.interact();
      if (key === 'x') game.interact(game.near(), true);
      if (key === 'q') game.interact(game.player);
      if (/^[123]$/.test(key)) game.select(+key - 1);
    }
  });
  window.addEventListener('keyup', e => held.delete(e.code || e.key.toLowerCase()));

  function frame(now) {
    requestAnimationFrame(frame);
    if (!running()) return;
    const dt = Math.max(0, Math.min(.08, (now - lastTime) / 1000));
    lastTime = now;
    let dx = 0, dy = 0;
    for (const direction of held.values()) {
      dx += direction[0];
      dy += direction[1];
    }
    game.advance(dt, dx, dy);
    if (game.phase !== root.dataset.phase || (game.carrying && !targets.get(game.items.diamond).hidden)) {
      root.dataset.phase = game.phase;
      inventory();
      if (game.carrying && game.sleeping) score.play('Chime');
    }
    updateAction();
    museum.draw(game, dt);
    toastTime -= dt;
    if (toastTime <= 0 && !toast.hidden) toast.hidden = true;
    if (game.phase === 'caught' || game.phase === 'won') open(game.phase);
  }
  get('start').disabled = false;
  requestAnimationFrame(frame);
}
