import { advice, bail, createRace, forecast, HZ, LEAKS, plug, pressure, REGATTAS, step } from './race.js';
import { controls } from './controls.js';
import { createScene } from './scene.js';
import { createSound } from './sound.js';

// Keep live text nodes in place: replacing them invalidates :has() across every game.
function label(element, text) {
  if (!element.firstChild) element.append(document.createTextNode(''));
  element.firstChild.nodeValue = text;
}

export async function mountRegatta(root) {
  const find = selector => root.querySelector(selector);
  const sound = createSound();
  const audio = find('#rg-sound');
  const call = find('#rg-tide');
  const tip = find('#rg-tip');
  const lift = find('#rg-lift');
  const meter = find('.rg-meter');
  const progress = find('.rg-progress i');
  const result = find('#rg-finish');
  const deck = find('.rg-console');
  const announce = find('#rg-announce');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const still = find('#rg-still');
  still.checked = reduce.matches;
  reduce.addEventListener('change', () => { still.checked = reduce.matches; });
  const dialogs = [document.querySelector('#history-dialog'), document.querySelector('#games-menu'),
    ...root.querySelectorAll('dialog')];
  const isPaused = () => document.hidden || dialogs.some(dialog => dialog.open);
  let race = createRace();
  let lastFrame = 0;
  let clock = 0;
  let remainder = 0;
  const leaks = LEAKS.map((name, index) => {
    const number = index + 1;
    const button = document.createElement('button');
    button.className = 'rg-leak';
    button.hidden = true;
    button.append(document.createElement('b'), document.createElement('span'));
    button.firstChild.textContent = number;
    button.addEventListener('click', () => act(number));
    find('#rg-boat').append(button);
    return button;
  });
  const scene = await createScene(root, leaks);
  const input = controls(root, isPaused, act);
  const courses = REGATTAS.map(course => {
    const button = document.createElement('button');
    button.append(document.createElement('b'), document.createElement('span'));
    button.firstChild.textContent = course.number + '. ' + course.name;
    button.lastChild.textContent = course.description;
    button.addEventListener('click', () => {
      find('#rg-courses').close();
      if (race.course !== course) reset(course);
    });
    find('#rg-list').append(button);
    return button;
  });

  function reset(course) {
    input.release();
    race = createRace(course);
    lastFrame = 0;
    remainder = 0;
    root.dataset.course = course.number;
    courses.forEach((button, i) => button.setAttribute('aria-current', String(REGATTAS[i] === course)));
    find('[data-rg="courses"] span').textContent = course.number + '. ' + course.name;
    find('#rg-bail').disabled = false;
    find('#rg-hull').disabled = false;
    result.hidden = true;
    deck.style.visibility = '';
    announce.textContent = course.name + '. Ready. Bail or plug a leak to start.';
    updateHud();
    resize();
  }

  function updateHud() {
    const { thumb, surge, lap, mode, finished, speed, inflow } = race;
    sound.flow(mode === 'racing' ? inflow : 0);
    label(find('#rg-number'), lap);
    label(find('#rg-in'), inflow + '%/s');
    label(find('#rg-out'), speed + '%/s');
    label(find('#rg-speed'), (thumb ? 50 : 100) + '% speed');
    find('[data-rg="pause"]').disabled = finished;
    find('[data-rg="hint"]').disabled = finished;
    leaks.forEach((button, index) => {
      const n = index + 1;
      button.hidden = n > lap || mode === 'sunk';
      if (button.hidden) return;
      const active = thumb === n;
      const rate = pressure(race, n) + '%/s';
      button.disabled = finished;
      button.toggleAttribute('data-surge', n === surge);
      button.setAttribute('aria-pressed', String(active));
      label(button.lastChild, active ? 'Sealed' : rate);
      button.setAttribute('aria-label', 'Leak ' + n + ', ' + LEAKS[index] + ', ' + rate + (active ? ', sealed' : ''));
      button.title = (active ? 'Release' : 'Plug') + ' ' + LEAKS[index].toLowerCase() + ' leak (' + n + ') · ' + rate;
    });
    call.parentElement.toggleAttribute('data-plugging', !!thumb);
    if (mode === 'ready') {
      label(call, 'Five laps. Five leaks.');
      label(tip, 'Tap a leak to plug it. You’ll bail half as fast.');
    } else if (thumb) {
      label(call, surge === thumb ? '#' + thumb + ' sealed · ½ speed' :
        surge ? 'Surge at #' + surge + '!' : 'Calm water');
    } else {
      label(call, surge ? 'Surge at #' + surge + '!' : 'Calm water');
      label(tip, surge ? 'Plug the red leak to slow the flood.' : 'Bail at full speed until the next surge.');
    }
    if (mode === 'racing') {
      label(announce, 'Lap ' + lap + '. ' + call.textContent + '. Water ' + race.level +
        '%. Inflow ' + inflow + ' per second. Bail rate ' + speed + ' per second.');
    }
    updateLevel();
  }

  function updateLevel() {
    const { level } = race;
    label(find('#rg-water'), level + '%');
    meter.setAttribute('aria-valuenow', level);
    meter.firstElementChild.style.transform = 'scaleX(' + level / 100 + ')';
    find('.rg-gauge').toggleAttribute('data-danger', level >= 80);
    progress.style.transform = 'scaleX(' + race.fraction + ')';
  }

  function finish() {
    const won = race.mode === 'won';
    input.release();
    sound.play(race.mode);
    deck.style.visibility = 'hidden';
    find('#rg-hull').disabled = true;
    result.hidden = false;
    const heading = result.querySelector('h2');
    heading.textContent = won ? 'Regatta won!' : 'Boat sunk!';
    result.querySelector('p').textContent = (won ? '5 laps · ' + race.level + '% full' : '100% full on lap ' + race.lap) +
      ' · ' + race.scoops + ' scoops';
    result.querySelector('[data-rg="next"]').textContent = !won ? 'Strategy' :
      race.course === REGATTAS.at(-1) ? 'Regattas' : 'Next race';
    announce.textContent = heading.textContent + ' ' + result.querySelector('p').textContent;
    heading.focus({ preventScroll: true });
  }

  function act(action) {
    if (isPaused()) return;
    if (action === 'sound' && !audio.hidden) {
      const enabled = sound.toggle();
      sound.flow(race.mode === 'racing' ? race.inflow : 0);
      audio.setAttribute('aria-pressed', String(enabled));
      audio.setAttribute('aria-label', enabled ? 'Mute' : 'Unmute');
      audio.title = (enabled ? 'Mute' : 'Unmute') + ' (M)';
    } else if (action === 'retry') {
      reset(race.course);
    } else if (action === 'next') {
      const course = REGATTAS[REGATTAS.indexOf(race.course) + 1];
      if (race.mode === 'sunk') {
        find('#rg-hint p').textContent = 'The hull flooded on lap ' + race.lap +
          '. Plug the first leak as soon as you start, then keep holding Bail.';
        find('#rg-hint').showModal();
      } else if (course) reset(course);
      else find('#rg-courses').showModal();
    } else if (['help', 'pause', 'courses', 'hint'].includes(action)) {
      if (race.finished && (action === 'pause' || action === 'hint')) return;
      if (action === 'hint') find('#rg-hint p').textContent = advice(race) + ' ' + forecast(race);
      find('#rg-' + action).showModal();
    } else if (!race.finished) {
      const starting = race.mode === 'ready';
      if (action === 'bail') bail(race);
      else {
        const old = race.thumb;
        plug(race, action === 'lift' ? 0 : action);
        if (old === race.thumb) return;
        sound.play(race.thumb ? 'plug' : 'lift');
      }
      if (starting) {
        lastFrame = performance.now();
        sound.play('bell');
      }
      updateHud();
    }
  }

  for (const button of root.querySelectorAll('[data-rg]')) {
    button.addEventListener('click', () => {
      if (button.dataset.rg === 'close') button.closest('dialog').close();
      else act(button.dataset.rg);
    });
  }
  audio.addEventListener('click', () => act('sound'));
  lift.addEventListener('click', () => act('lift'));
  if (!window.AudioContext) audio.hidden = true;

  function pause() {
    lastFrame = 0;
    input.release();
    sound.pause(isPaused());
  }
  const observer = new MutationObserver(pause);
  for (const dialog of dialogs) observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', pause);

  function resize() {
    scene.resize();
    scene.draw(race, clock, still.checked);
  }
  const layout = new ResizeObserver(resize);
  layout.observe(root);
  layout.observe(find('.rg-rail'));
  layout.observe(deck);

  function advance(dt) {
    const { lap, scoops, surge, level, tick } = race;
    remainder += dt * HZ;
    while (remainder >= 1 && !race.finished) {
      step(race, input.held());
      remainder--;
    }
    if (race.finished) finish();
    else {
      if (lap !== race.lap) sound.play('bell');
      if (scoops !== race.scoops && race.lastVolume) sound.play('splash');
      if (race.water > 0 && race.inflow && Math.floor(tick / HZ) !== Math.floor(race.tick / HZ)) sound.play('glug');
    }
    if (race.finished || lap !== race.lap || surge !== race.surge) updateHud();
    else if (level !== race.level) updateLevel();
    else progress.style.transform = 'scaleX(' + race.fraction + ')';
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (isPaused()) return;
    if (lastFrame && race.mode !== 'racing' && now - lastFrame < 1000 / 30) return;
    const dt = lastFrame ? Math.max(0, Math.min(.25, (now - lastFrame) / 1000)) : 0;
    lastFrame = now;
    clock += dt;
    if (race.mode === 'racing') advance(dt);
    scene.draw(race, clock, still.checked);
  }

  reset(race.course);
  requestAnimationFrame(frame);
}
