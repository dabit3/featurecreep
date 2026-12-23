import { ROOF, buildings, names, begin, move, solution, instruction, safe, total, won } from './tower.js';
import { controls } from './controls.js';
import { scenery } from './scene.js';
import { elevatorAudio } from './audio.js';

const openings = [
  'Get all five to the roof. Take the staircase from the lobby.',
  'Two windows, one cab. Which ledge needs to open first?',
  'Start on 5. A staircase can span one vanished floor.',
];

export function mountElevator(root) {
  const el = id => root.querySelector('#lb-' + id);
  const button = type => root.querySelector(`[data-lb="${type}"]`);
  const menu = el('menu');
  const sound = elevatorAudio();
  const scene = scenery(root, sound);
  const log = [];
  let state = begin();
  let selected, page;
  let busy = false;
  let revision = 0;
  const focus = () => el('tower').focus({ preventScroll: true });

  function highlight(action) {
    root.querySelector('.lb-cue')?.classList.remove('lb-cue');
    selected = action;
    if (!action) return;
    const current = '[data-current=true] ';
    const target = action.type === 'ride' ? `[data-stop="${action.floor}"]`
      : current + (action.type === 'take' ? `[data-slot="${action.slot}"]` : '.lb-gate');
    root.querySelector(target)?.classList.add('lb-cue');
  }

  function advice() {
    const { at, cargo, building, floors } = state;
    if (safe(state) === total) return 'Everyone is safe! Press 6 to join them on the roof.';
    if (!log.length) return openings[building];
    if (building === 0) {
      if (at === 1 && cargo === 'stairs') return 'Ride to 2. Each stop erases the floor you leave.';
      if (at === 3 && cargo === 'porter') return '“Where’s my mop?” Take the janitor to 5.';
      return instruction(state, solution(state)[0]);
    }
    if (floors[at].exit) return 'Use the ' + names[floors[at].exit].toLowerCase() + ' here before you leave.';
    if (cargo) return 'Choose the next stop. Floor ' + at + ' will vanish.';
    return 'Take one thing before this floor disappears.';
  }

  function update(message) {
    const { building, failure } = state;
    const complete = won(state) && !busy;
    const last = building === buildings.length - 1;
    const lost = Boolean(failure);
    root.dataset.phase = busy ? 'moving' : complete ? 'won' : lost ? 'stranded' : 'play';
    button('undo').disabled = !log.length;
    button('next').hidden = !complete;
    button('next').textContent = last ? 'Play again' : 'Next building';
    button('hint').disabled = Boolean(lost || complete || busy);
    el('building').textContent = 'Building ' + ['I', 'II', 'III'][building];
    el('name').textContent = complete ? last ? 'All three roofs reached!' : 'Everyone’s upstairs!'
      : lost ? 'Stranded!' : buildings[building].name.replace('Five-Story', 'Five‑Story');
    el('notice').textContent = complete ? `${total} safe in ${state.rides} rides. ${last ? 'The city is clear.' : 'Next stop: ' + buildings[building + 1].name + '.'}`
      : failure || message || advice();
  }

  function restore(snapshot) {
    revision++;
    scene.stop();
    sound.clear();
    busy = false;
    state = snapshot;
    highlight(null);
    scene.draw(state);
    update();
    focus();
  }

  function start(building) {
    log.length = 0;
    restore(begin(building));
  }

  async function act(action) {
    const next = move(state, action);
    if (!next) {
      if (action.type === 'place') update('Bring the ' + names[state.floors[state.at].exit].toLowerCase() + ' to this exit.');
      return;
    }
    const token = ++revision;
    const prev = state;
    log.push(prev);
    highlight(null);
    state = next;
    busy = action.type !== 'take';
    if (busy) update(action.type === 'ride'
      ? `Riding to ${state.at}. Floor ${prev.at} is about to disappear…`
      : prev.cargo === 'porter' ? 'A quick mop, a turn of the key…' : 'Everyone up!');
    await scene.perform(prev, next, action);
    if (token !== revision) return;
    if (busy) scene.draw(state);
    busy = false;
    if (won(state)) sound.play('win');
    else if (state.failure) sound.play('lost');
    update();
  }

  function suspend(paused) {
    scene.pause(paused);
    sound.pause(paused);
  }

  function show(kind) {
    page = kind;
    const reset = kind === 'reset', help = kind === 'help';
    el('heading').textContent = reset ? 'Back to the lobby?' : help ? 'How to play' : 'Lift paused';
    el('summary').hidden = help;
    el('summary').textContent = reset ? 'Return to Building I and start the rescue over?'
      : `${buildings[state.building].name} · ${safe(state)} of ${total} on the roof`;
    el('guide').hidden = !help;
    el('motion-label').hidden = reset;
    button('resume').textContent = reset ? 'Cancel' : help ? 'Back to the lift' : 'Resume';
    button('reset').textContent = reset ? 'Start over' : 'Reset game';
    if (!menu.open) menu.showModal();
    menu.scrollTop = 0;
    button('resume').focus({ preventScroll: true });
    suspend(true);
  }

  function select(floor) {
    highlight(null);
    if (!state.floors[floor]) return update('Floor ' + floor + ' has already vanished.');
    if (floor === state.at) return update('Already on floor ' + floor + '.');
    highlight({ type: 'ride', floor });
    update(`Floor ${floor} selected. Enter to ride. Floor ${state.at} will vanish.`);
  }

  function dispatch(action) {
    const { type } = action;
    if (menu.open) {
      if (type === 'reset' && page !== 'reset') return show('reset');
      if (type === 'resume' && page === 'reset') return show('pause');
      if (type !== 'reset' && type !== 'resume') return;
      menu.close();
      if (type === 'reset') start(0);
      focus();
      suspend(false);
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (type === 'away') {
      if (log.length && !won(state)) show('pause');
      return;
    }
    if (type === 'help' || type === 'pause') return show(type);
    focus();
    if (type === 'sound') {
      el('sound').setAttribute('aria-pressed', sound.toggle());
      return;
    }
    if (type === 'undo') {
      if (log.length) restore(log.pop());
      return;
    }
    if (type === 'retry') return start(state.building);
    if (busy || state.failure) return;
    if (won(state)) {
      if (type === 'next' || type === 'confirm') start((state.building + 1) % buildings.length);
      return;
    }
    const here = state.floors[state.at];
    if (type === 'hint') {
      const hint = solution(state)[0];
      sound.play('bell');
      highlight(hint);
      return update(instruction(state, hint));
    }
    if (type === 'select') return select(action.floor);
    if (type === 'up' || type === 'down') {
      let n = selected?.floor || state.at;
      do {
        n = (n + (type === 'up' ? 0 : ROOF - 2)) % ROOF + 1;
      } while (n === state.at || !state.floors[n]);
      return select(n);
    }
    if (type === 'confirm' && selected) return act(selected);
    if (type === 'confirm' && safe(state) === total) return act({ type: 'ride', floor: ROOF });
    if (type === 'first' || type === 'use' || type === 'confirm') {
      if (type !== 'first' && state.cargo && state.cargo === here.exit) return act({ type: 'place' });
      if (type === 'confirm' && state.cargo) return update('Pick a stop with 1–6 or ↑ ↓, then press Enter.');
      const available = item => item && item !== state.cargo;
      const slot = type === 'use' ? here.items.findLastIndex(available) : here.items.findIndex(available);
      if (slot !== -1) return act({ type: 'take', slot });
      return update(advice());
    }
    if (['ride', 'take', 'place'].includes(type)) act(action);
  }

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function reduce(value) {
    el('motion').checked = value;
    root.dataset.reduced = value;
    if (value) scene.stop();
  }
  motion.addEventListener('change', () => reduce(motion.matches));
  el('motion').addEventListener('change', () => reduce(el('motion').checked));
  reduce(motion.matches);
  controls(root, dispatch, suspend);
  scene.draw(state);
  update();
}
