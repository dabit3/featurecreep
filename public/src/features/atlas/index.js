import {
  towns, start, party, edible, underground, left, neighbors, outcome, rating,
  advance, nameAt, route, links, bite,
} from './towns.js';
import { clamp, mix, projectTown, selectDirection, pick } from './projection.js';
import { loadModels } from './miniatures.js';
import { diorama } from './diorama.js';
import { bindControls } from './controls.js';
import { gelateriaSound } from './audio.js';

const opening = [
  'Tap the glowing stop. Save a scoop for the party!',
  'Cross before you carve. Keep a scoop for the party.',
  'Find the back stairs. Leave a scoop for the party.',
];

const scoops = count => count + (count === 1 ? ' scoop' : ' scoops');

function directions(state, eat, target) {
  if (eat) {
    if (target === null) return 'Eat a scoop to trade its streets for tunnels.';
    if (!edible(state, target)) return 'Choose an intact scoop you’re not standing on.';
    const exits = links(bite(state, target)).filter(pair => pair.includes(target))
      .map(([a, b]) => nameAt(state, a === target ? b : a));
    return exits.length ? 'Below: ' + exits.join(' · ') : 'No open passage below this scoop yet.';
  }
  if (target !== null && neighbors(state).includes(target)) {
    return 'Walk to ' + nameAt(state, target) + (underground(state, target) ? ' tunnel.' : '.');
  }
  if (!state.eaten && state.at === 0) return opening[towns.indexOf(state.town)];
  if (neighbors(state).includes(party(state))) return 'The party is in sight. Tap the pavilion!';
  if (underground(state, state.at)) return 'Follow the caramel paths to the next stop.';
  if (route(state).action.type === 'eat') return 'No street to the party? Try the spoon.';
  return 'Follow the glowing stops or dig a tunnel.';
}

export async function mountAtlas(root) {
  const find = selector => root.querySelector(selector);
  const button = act => find('[data-act="' + act + '"]');
  const pressed = (act, value) => button(act).setAttribute('aria-pressed', String(value));
  const canvas = find('canvas'), dialog = find('dialog');
  const motionCheck = find('#ia-motion'), system = matchMedia('(prefers-reduced-motion: reduce)');
  motionCheck.checked = system.matches;
  const models = await loadModels();
  const draw = diorama(canvas, find('#ia-town'), models);
  const audio = gelateriaSound();
  const paths = towns.map(town => [start(town)]);
  let index = 0, state = paths[0][0];
  let eat = false, selected = null, hover = null, hint = false, notice = '';
  let yaw = 0, tilt = 0, turnTo = 0, tiltTo = 0, view;
  let suspended = true, lastFrame = 0, frame = 0, tick = 0, motion = null, wonAt = null;
  const reduced = () => motionCheck.checked;
  const aim = () => selected ?? hover;

  let { width, height } = canvas.getBoundingClientRect();
  function project() {
    view = projectTown(state, width, height, yaw, tilt);
  }
  function request() {
    if (!frame && !suspended) frame = requestAnimationFrame(paint);
  }
  function paint(now) {
    frame = 0;
    const dt = lastFrame ? Math.min(80, now - lastFrame) : 0;
    lastFrame = now;
    if (!reduced()) tick += dt;
    if (turnTo !== yaw || tiltTo !== tilt) {
      const ease = reduced() ? 1 : 1 - Math.exp(-dt / 94);
      const approach = (a, b) => Math.abs(a - b) < .0008 ? b : mix(a, b, ease);
      yaw = approach(yaw, turnTo);
      tilt = approach(tilt, tiltTo);
      project();
    }
    if (motion) {
      motion.t = (tick - motion.start) / (motion.type === 'eat' ? 610 : 490);
      if (motion.t >= 1 || reduced()) {
        motion = null;
        refresh();
      }
    }
    if (width < 1 || height < 1) return;
    draw(view, state, { tick, motion, target: aim(), eat, hint, wonAt });
    if (!reduced()) request();
  }

  function feedback() {
    const result = outcome(state);
    const count = left(state);
    let text = notice;
    if (result) text = result === 'won' ? 'Birthday delivery complete!' : 'Undo the last bite or retry this town.';
    else if (!text) text = directions(state, eat, aim());
    if (find('#ia-note').textContent !== text) find('#ia-note').textContent = text;
    const options = eat ? view.nodes.filter(n => edible(state, n.i)).map(n => n.i) : neighbors(state);
    const choices = options.map(i => nameAt(state, i)).join(', ');
    canvas.setAttribute('aria-label', state.town.name + '. At ' + nameAt(state, state.at) +
      '. ' + scoops(count) + ' left. ' + (eat ? 'Spoon: ' : 'Walk: ') + choices +
      (aim() === null ? '' : '. Selected: ' + nameAt(state, aim())));
    canvas.classList.toggle('ia-aim', hover !== null);
    request();
  }
  function refresh() {
    const count = left(state), result = outcome(state);
    find('#ia-name').textContent = state.town.name;
    for (const tab of root.querySelectorAll('[data-town]')) {
      tab.setAttribute('aria-pressed', String(Number(tab.dataset.town) === index));
    }
    find('#ia-left').textContent = scoops(count) + ' left';
    const flavors = find('#ia-flavors');
    if (flavors.children.length !== state.town.flavors.length) {
      flavors.replaceChildren(...state.town.flavors.map(flavor => {
        const icon = models[flavor.toLowerCase()].cloneNode();
        icon.alt = '';
        icon.title = flavor;
        return icon;
      }));
    }
    state.town.flavors.forEach((_, i) => {
      flavors.children[i].classList.toggle('ia-missing', underground(state, i));
    });
    pressed('eat', eat);
    pressed('walk', !eat);
    pressed('tilt', tiltTo > .5);
    button('undo').disabled = paths[index].length <= 1;
    for (const name of ['walk', 'eat', 'hint']) button(name).disabled = !!result;
    find('.ia-slip').hidden = !result || !!motion;
    if (result) {
      const won = result === 'won', stars = rating(state);
      find('#ia-result').textContent = won ? 'Buon compleanno!' : result === 'empty' ? 'All gone!' : 'Stranded!';
      find('#ia-reason').textContent = won
        ? '★'.repeat(stars) + '☆'.repeat(3 - stars) + ' · ' + scoops(count) + ' saved'
        : result === 'empty' ? 'The party needs at least one scoop.' : 'That bite cut off the last route to the party.';
      button('next').textContent = won ? index === towns.length - 1 ? 'Play again' : 'Next town' : 'Undo last bite';
    }
    feedback();
  }
  function clearAim() {
    selected = hover = null;
    hint = eat = false;
    notice = '';
  }
  function restore(resetCamera = false) {
    state = paths[index].at(-1);
    clearAim();
    motion = wonAt = null;
    if (resetCamera) yaw = turnTo = tilt = tiltTo = 0;
    project();
    refresh();
  }
  function go(to) {
    if (to === null || outcome(state)) return;
    const type = eat ? 'eat' : 'walk';
    const next = advance(state, { type, to });
    if (next === state) {
      notice = to === state.at ? 'You’re standing here. Walk to another stop first.'
        : eat ? 'Only intact scoops can be eaten.' : 'No direct path. Tap a glowing stop or use Spoon.';
      feedback();
      return;
    }
    motion = reduced() ? null : { type, to, from: state.at, start: tick, t: 0 };
    if (eat) audio.carve();
    else audio.steps(underground(state, state.at) || underground(state, to));
    paths[index].push(next);
    state = next;
    clearAim();
    if (outcome(state) === 'won') {
      audio.birthday();
      if (!reduced()) wonAt = tick;
    }
    project();
    refresh();
  }
  function mode(value) {
    if (outcome(state)) return;
    clearAim();
    eat = value;
    if (eat) audio.clink();
    refresh();
  }
  function menu(help) {
    find('#ia-heading').textContent = help ? 'How to play' : 'Intermission';
    find('#ia-guide').hidden = !help;
    dialog.showModal();
  }
  function rotate(delta) {
    turnTo += delta * Math.PI / 4;
    hover = null;
    feedback();
  }
  const actions = {
    hover(pos) {
      const to = pos && !outcome(state) ? pick(view, pos.x, pos.y) : null;
      if (to === hover) return;
      hover = to;
      if (to !== null && !hint) {
        selected = null;
        notice = '';
      }
      feedback();
    },
    tap(pos) { go(pick(view, pos.x, pos.y)); },
    drag(dx, dy) {
      if (view.scale <= 0) return;
      yaw = turnTo = yaw + dx * 2 / view.scale;
      const tilted = tiltTo > .5;
      tilt = tiltTo = clamp(tilt - dy * 2 / view.scale);
      if (hover !== null) actions.hover(null);
      if (tilted !== (tiltTo > .5)) pressed('tilt', tiltTo > .5);
      project();
      request();
    },
    left() { rotate(-1); },
    right() { rotate(1); },
    tilt() {
      tiltTo = tiltTo > .5 ? 0 : 1;
      pressed('tilt', tiltTo > .5);
      request();
    },
    aim(dx, dy) {
      if (outcome(state)) return;
      const choices = eat ? view.nodes.filter(n => edible(state, n.i)).map(n => n.i) : neighbors(state);
      if (!choices.length) {
        notice = 'No connected stop. Use Spoon to open a route.';
        feedback();
        return;
      }
      selected = selectDirection(view, selected ?? state.at, choices, dx, dy);
      hint = false;
      notice = '';
      feedback();
    },
    confirm() {
      if (outcome(state)) return actions.next();
      if (aim() !== null) return go(aim());
      const exits = neighbors(state);
      if (!eat && exits.length === 1) go(exits[0]);
      else actions.aim(1, 0);
    },
    walk() { mode(false); },
    eat() { mode(!eat); },
    spoon() {
      if (eat && aim() !== null) go(aim());
      else {
        const target = aim();
        mode(!eat);
        if (eat && edible(state, target)) {
          selected = target;
          feedback();
        }
      }
    },
    back() {
      if (eat || aim() !== null) mode(false);
      else menu(false);
    },
    hint() {
      const action = route(state)?.action;
      if (!action) return;
      clearAim();
      hint = true;
      selected = action.to;
      eat = action.type === 'eat';
      notice = (eat ? 'Eat ' : 'Walk to ') + nameAt(state, selected) + '. Tap or press Enter.';
      refresh();
    },
    undo() {
      if (paths[index].length > 1) paths[index].pop();
      restore();
    },
    retry() {
      paths[index] = [start(towns[index])];
      restore(true);
    },
    town(number) {
      index = Number(number);
      restore(true);
    },
    next() {
      if (outcome(state) !== 'won') actions.undo();
      else if (index === towns.length - 1) actions.reset();
      else actions.town(index + 1);
    },
    reset() {
      for (const [i, town] of towns.entries()) paths[i] = [start(town)];
      actions.town(0);
      dialog.close();
    },
    help() { menu(true); },
    pause() { menu(false); },
    resume() { dialog.close(); },
    audio() {
      const enabled = audio.toggle();
      pressed('audio', enabled === true);
      if (enabled === null) {
        notice = 'Sound is unavailable on this device.';
        feedback();
      }
    },
    suspend(value) {
      suspended = value;
      audio.suspend(value);
      lastFrame = 0;
      if (suspended) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else request();
    },
  };
  system.addEventListener('change', () => { motionCheck.checked = system.matches; request(); });
  motionCheck.addEventListener('change', () => { wonAt = null; request(); });
  new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
    project();
    request();
  }).observe(canvas);
  restore(true);
  bindControls(root, actions);
}
