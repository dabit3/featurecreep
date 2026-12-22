import { Tuesday, orders, step } from './tuesday.js';
import { Studio, loadArt } from './studio.js';
import { createSound } from './sound.js';

const failures = {
  wilted: ['Flowers wilted', 'Mist near 50% dew. Dry stems stop growing.'],
  overbaked: ['Cake overbaked', 'It rose before the gold window. Give the florist more time.'],
  early: ['Flowers opened early', 'Slide 12 right to give the baker more time.'],
  closed: ['Buds still closed', 'Slide 12 left and keep the flowers watered.'],
  under: ['Cake under-risen', 'Slide 12 right. Leave the oven time to reheat.'],
};

function guidance(game) {
  const { dew, rise, bloom, temperature, order, count, cakeAt, time, lastMist } = game;
  if (cakeAt !== null) return ['Cake ready!', 'Slide left for the last petals.'];
  if (count) return ['Flowers opening!', 'Slide right to finish the cake.'];
  if (temperature < 123) return ['Oven too cold', 'Let it reheat before misting again.'];
  if (dew <= .5) return ['Mist the flowers', 'Heat dries out the buds. One spritz will revive them.'];
  if (time - lastMist < 1.1) return ['Fresh dew', 'The oven cooled by 22°C. Let it warm back up.'];
  if (rise - bloom > .026) return ['Cake ahead', 'Slide 12 left to give the florist more time.'];
  if (bloom - rise > .026) return ['Flowers ahead', 'Slide 12 right to give the baker more time.'];
  if (game.inWindow) return ['Finish together!', 'Open all 12 within ' + order.sync + 's of the cake.'];
  return ['In step', 'Follow the gold marks. Mist near 50% dew.'];
}

function timeShare(hours) {
  const minutes = Math.round(hours % 1 * 60);
  return Math.floor(hours) + 'h' + (minutes ? ' ' + minutes + 'm' : '');
}

function syncLabel(order) {
  return 'Final ' + order.window + 's · ±' + order.sync + 's';
}

function set(el, value) {
  if (!el.firstChild) el.append(document.createTextNode(value));
  else if (el.firstChild.data !== value) el.firstChild.data = value;
}

export async function mountTuesday(root) {
  const el = name => root.querySelector('#st-' + name);
  const canvas = el('studio'), clock = el('clock'), noon = el('noon');
  const meter = [el('sponge'), el('petals')];
  const counts = [el('rise'), el('bloom')];
  const temp = el('temp'), dew = el('dew'), count = el('count');
  const baker = temp.closest('.st-meter'), florist = dew.closest('.st-meter');
  const action = el('action'), pause = el('pause'), sound = el('sound');
  const cue = el('cue'), tip = el('tip'), time = el('time'), timeline = el('timeline');
  const book = el('book'), guide = el('guide'), list = el('orders');
  const still = el('still'), prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
  const dialogs = [book, document.querySelector('#games-menu'), document.querySelector('#history-dialog')];
  const blocked = () => document.hidden || dialogs.some(dialog => dialog.open);
  const focus = () => canvas.focus({ preventScroll: true });
  const studio = new Studio(canvas, await loadArt());
  const audio = createSound();
  let game, state, enabled = false;
  let last = 0, remainder = 0, phase = 0, celebration = 0;
  let pressedIn, resultTimer;

  function paint() {
    studio.draw(game, still.checked ? 0 : phase, celebration, still.checked);
  }

  function divide(hours) {
    const previous = game.hours;
    game.split(hours);
    noon.value = game.hours;
    if (game.hours !== previous && enabled) {
      audio.unlock();
      audio.slide(game.hours);
    }
    clock.style.setProperty('--split', (game.hours - 2) * 12.5 + '%');
    const bake = timeShare(game.hours), grow = timeShare(12 - game.hours);
    set(el('left'), bake);
    set(el('right'), grow);
    noon.setAttribute('aria-valuetext', bake + ' for baking, ' + grow + ' for flowers');
  }

  function update() {
    const { rise, bloom, temperature, order, result } = game;
    const running = state === 'running', paused = state === 'paused';
    const pace = Math.min(1, game.pace) * 100 + '%';
    meter.forEach((bar, i) => {
      const level = i ? bloom : rise;
      bar.style.transform = 'scaleX(' + level + ')';
      bar.nextElementSibling.style.left = pace;
      set(counts[i], Math.floor(level * 100) + '%');
    });
    const celsius = Math.round(temperature);
    if (temp.textContent !== celsius + '°C') {
      set(temp, celsius + '°C');
      if (enabled && running) audio.heat(celsius);
    }
    set(dew, Math.ceil(game.dew * 100) + '%');
    set(count, game.count + '/12');
    baker.toggleAttribute('data-warning', temperature < 130);
    florist.toggleAttribute('data-warning', game.dew <= .5);
    timeline.lastElementChild.style.width = game.time / order.duration * 100 + '%';
    set(time, (Math.ceil(game.left * 10) / 10).toFixed(1) + 's');
    let line = ['Open all 12 flowers as the cake stops rising.',
      'Slide 12 to share time. Mist revives flowers but cools the oven.'];
    if (result === 'win') {
      line = ['Perfect Tuesday!', 'All 12 within ' + game.gap.toFixed(2) + 's of the cake · ' + order.sync + 's allowed'];
    } else if (result) line = failures[result];
    else if (running) line = guidance(game);
    else if (paused) line = ['Tuesday on hold', 'Finish both in the final ' + order.window + 's, within ' + order.sync + 's of each other.'];
    set(cue, line[0]);
    set(tip, line[1]);
  }

  function show(next) {
    state = next;
    const running = next === 'running', paused = next === 'paused';
    const win = game.result === 'win';
    // A last spritz must not dismiss the result as Mist changes to Next or Retry.
    clearTimeout(resultTimer);
    action.disabled = next === 'ended';
    if (action.disabled) {
      resultTimer = setTimeout(() => { action.disabled = false; }, win ? 900 : 300);
    }
    root.toggleAttribute('data-running', running);
    root.toggleAttribute('data-play', running || paused);
    noon.disabled = paused || !!game.result;
    pause.disabled = !running && !paused;
    pause.toggleAttribute('data-paused', paused);
    pause.ariaLabel = paused ? 'Resume' : 'Pause';
    pause.title = pause.ariaLabel + ' (P)';
    time.hidden = timeline.hidden = !running && !paused;
    el('shade').hidden = !paused;
    set(el('label'), running ? 'Mist' : paused ? 'Resume' : win ?
      (game.index < orders.length - 1 ? 'Next wedding' : 'Play again') : game.result ? 'Retry' : 'Start Tuesday');
    update();
    paint();
  }

  function reset(index = game.index) {
    audio.hush();
    game = new Tuesday(index);
    const order = game.order;
    remainder = celebration = 0;
    divide(game.hours);
    set(el('number'), 'Wedding 0' + (index + 1) + ' / 0' + orders.length);
    set(el('couple'), order.couple);
    set(el('bake'), order.cake);
    set(el('variety'), order.flower);
    set(el('sync'), syncLabel(order));
    set(el('goal'), 'You have ' + order.duration + ' seconds. Finish in the last ' + order.window +
      's with all 12 flowers opening within ' + order.sync + 's of the cake’s final rise.');
    timeline.firstElementChild.style.width = order.window / order.duration * 100 + '%';
    Array.from(list.children).forEach((button, i) => {
      if (i === index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
    show('ready');
  }

  function start() {
    if (blocked()) return;
    if (game.result === 'win') {
      reset((game.index + 1) % orders.length);
      focus();
      return;
    }
    if (game.result) reset();
    focus();
    if (enabled) {
      audio.unlock();
      audio.oven();
    }
    last = performance.now();
    show('running');
  }

  function suspend() {
    audio.hush();
    if (state === 'running') show('paused');
  }

  function mist() {
    if (state !== 'running' || blocked() || !game.mist()) return;
    if (enabled) audio.mist();
    update();
    paint();
  }

  function act() {
    if (action.disabled) return;
    if (state === 'running') mist();
    else start();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const playing = state === 'running';
    if (state === 'paused' || blocked() || (!playing && still.checked)) return;
    if (!playing && now - last < 1000 / (game.result === 'win' && celebration < 7 ? 60 : 24)) return;
    const elapsed = Math.max(0, Math.min(.25, (now - last) / 1000));
    last = now;
    phase += elapsed;
    if (playing) {
      remainder += elapsed;
      while (remainder >= step && !game.result) {
        const count = game.count, cake = game.cakeAt, inWindow = game.inWindow;
        game.tick();
        remainder -= step;
        if (enabled) {
          if (game.count !== count) audio.bloom(game.count);
          if ((!inWindow && game.inWindow) || game.cakeAt !== cake) audio.bell();
        }
      }
      if (game.result) {
        if (still.checked) celebration = 8;
        audio.hush();
        if (enabled) {
          audio.unlock();
          audio.finish(game.result === 'win');
        }
        show('ended');
        return;
      }
      update();
    } else if (game.result) celebration += elapsed;
    paint();
  }

  function panel(choose) {
    list.hidden = !choose;
    guide.hidden = choose;
    set(el('heading'), choose ? 'Wedding orders' : 'How to play');
    book.showModal();
  }
  orders.forEach((order, i) => {
    const button = document.createElement('button');
    const title = document.createElement('strong');
    title.textContent = order.couple;
    const recipe = document.createElement('span');
    recipe.textContent = (i + 2) + '-tier ' + order.cake.toLowerCase() + ' · ' + order.flower;
    button.append(title, recipe, order.duration + 's day · ' + syncLabel(order));
    button.onclick = () => { book.close(); reset(i); };
    list.append(button);
  });
  el('order').onclick = () => panel(true);
  el('help').onclick = () => panel(false);
  el('close').onclick = () => book.close();
  el('reset').onclick = () => reset();
  book.addEventListener('click', e => {
    if (e.target !== book) return;
    const r = book.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) book.close();
  });

  sound.disabled = !audio.available;
  sound.onclick = () => {
    if (sound.disabled) return;
    enabled = !enabled;
    sound.ariaPressed = String(enabled);
    if (enabled) {
      audio.unlock();
      audio.bell();
      if (state === 'running') audio.oven();
    } else audio.hush();
  };
  still.checked = prefersStill.matches;
  still.onchange = () => {
    root.toggleAttribute('data-still', still.checked);
    if (game.result && still.checked) celebration = 8;
    paint();
  };
  prefersStill.addEventListener('change', e => { still.checked = e.matches; still.onchange(); });
  noon.oninput = () => divide(noon.valueAsNumber);
  pause.onclick = () => state === 'running' ? suspend() : start();
  action.onpointerdown = () => { pressedIn = action.disabled ? null : state; };
  action.onclick = e => {
    if (!e.detail || pressedIn === state) act();
  };
  canvas.addEventListener('click', e => {
    if (studio.onFlowers(e.clientX, e.clientY)) mist();
  });
  canvas.addEventListener('pointermove', e => {
    canvas.style.cursor = state === 'running' && studio.onFlowers(e.clientX, e.clientY) ? 'pointer' : '';
  });

  // A pointer-opened drawer should return Space to play. A keyboard-opened
  // one must keep the native focus that the drawer restores on close.
  function pointerFocus(e) {
    if (!e.detail || !e.target.closest('button') || book.contains(e.target)) return;
    const dialog = dialogs.find(item => item.open);
    if (dialog) dialog.addEventListener('close', focus, { once: true });
    else focus();
  }
  root.addEventListener('click', pointerFocus);
  document.querySelector('#history-trigger').addEventListener('click', pointerFocus);
  for (const dialog of dialogs) {
    new MutationObserver(() => { if (dialog.open) suspend(); })
      .observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  root.addEventListener('pointerdown', () => root.removeAttribute('data-tab'), true);
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || blocked() || e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    if (key === 'tab') root.toggleAttribute('data-tab', true);
    const activate = key === ' ' || key === 'enter';
    if (activate && e.target.closest?.('button,a,input:not([type=range])')) {
      if (e.repeat) e.preventDefault();
      return;
    }
    const right = key === 'arrowright' || key === 'd';
    const slide = right || key === 'arrowleft' || key === 'a';
    if (!activate && !slide && !['r', 'm', '?', 'p', 'escape'].includes(key)) return;
    e.preventDefault();
    if (slide) {
      if (!noon.disabled) divide(game.hours + (right ? .25 : -.25));
    } else if (!e.repeat) {
      if (activate) act();
      else if (key === 'r') { reset(); start(); }
      else if (key === 'm') sound.onclick();
      else if (key === '?') panel(false);
      else if (!pause.disabled) pause.onclick();
    }
  });

  function resize() {
    studio.resize();
    paint();
  }
  new ResizeObserver(resize).observe(canvas);
  root.toggleAttribute('data-still', still.checked);
  reset(0);
  resize();
  requestAnimationFrame(frame);
}
