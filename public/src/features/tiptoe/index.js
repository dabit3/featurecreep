import { Pomander } from './game.js';
import { courses, foot, lengths, pose } from './physics.js';
import { controls } from './controls.js';
import { art, Diorama, gems, loadPieces } from './scene.js';
import { hearth } from './sound.js';

const numerals = ['I', 'II', 'III'];
const directions = [
  'Tap or drag the cloves. Go long over crumbs, short under silver.',
  'The same foot must clear a crumb and fit under silver a turn later.',
  'Three turns to the saucer. Watch the cloves above the orange, too.',
];

export async function mountTiptoe(root) {
  const find = selector => root.querySelector(selector);
  const button = name => find('[data-ot="' + name + '"]');
  const audio = hearth();
  const games = courses.map((_, i) => new Pomander(i, audio.play));
  const scene = new Diorama(find('canvas'), await loadPieces());
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const menu = find('#pom-menu');
  const rack = find('#pom-rack');
  const message = find('#pom-message');
  const roll = button('roll');
  let index = 0, game = games[0], reduced = motion.matches;
  let time = 0, last = 0, lastDraw = 0, frame = 0, paused = false, notice = '';

  const sliders = gems.map((color, i) => {
    const slider = document.createElement('button');
    slider.dataset.index = i;
    slider.setAttribute('role', 'slider');
    slider.setAttribute('aria-label', 'Clove ' + (i + 1));
    slider.setAttribute('aria-orientation', 'vertical');
    slider.setAttribute('aria-valuemin', '0');
    slider.setAttribute('aria-valuemax', '2');
    slider.style.setProperty('--gem', color);
    slider.innerHTML = '<i aria-hidden="true"><b>' + (i + 1) + '</b></i><span></span>';
    rack.append(slider);
    return slider;
  });

  const choices = courses.map((course, i) => {
    const choice = document.createElement('button');
    choice.dataset.ot = 'course';
    choice.dataset.index = i;
    choice.style.setProperty('--image', 'url("' + art(course.scene) + '")');
    choice.append(document.createElement('span'), course.name);
    find('#pom-courses').append(choice);
    return choice;
  });

  function status() {
    if (game.phase === 'won') {
      const count = game.rolls + (game.rolls === 1 ? ' roll' : ' rolls');
      return index < games.length - 1 ? 'On the saucer in ' + count + '! Ready for the next table?'
        : 'Home in ' + count + '! Grandma’s tea is served.';
    }
    if (game.phase === 'rolling') return 'Rolling to the saucer…';
    if (game.guide) {
      const { hit, index: i, value } = game.guide;
      const crumb = hit.obstacle.kind === 'crumb';
      const action = (crumb ? 'Pull ' : 'Push ') + (i + 1) + ' to ' + lengths[value] + '.';
      if (!game.hit) return 'Hint: ' + action + (crumb ? ' Lift the peel over the crumb.' : ' Slip under the ring.');
      return 'Clove ' + (hit.caught + 1) + (crumb ? ' caught on gingerbread. ' : ' hit the ring. ') + action;
    }
    return notice || directions[index];
  }

  function refresh() {
    const rolling = game.phase === 'rolling', won = game.phase === 'won';
    root.dataset.phase = game.phase;
    root.toggleAttribute('data-guide', !!game.guide);
    root.toggleAttribute('data-reduced', reduced);
    button('motion').setAttribute('aria-pressed', reduced);
    button('motion').querySelector('span').textContent = reduced ? 'On' : 'Off';
    const text = status();
    if (message.textContent !== text) message.textContent = text;
    button('undo').disabled = !game.history.length || rolling;
    button('hint').disabled = rolling || won;
    roll.querySelector('span').textContent = rolling ? 'Stop' : won ? index < games.length - 1 ? 'Next' : 'Again' : 'Roll';
    roll.querySelector('path').setAttribute('d', rolling ? 'M5 5h14v14H5Z' : 'M6 4 20 12 6 20Z');
    sliders.forEach((slider, i) => {
      const value = game.pins[i];
      slider.disabled = rolling || won;
      slider.style.setProperty('--length', value);
      slider.setAttribute('aria-valuenow', value);
      slider.setAttribute('aria-valuetext', lengths[value]);
      slider.querySelector('span').textContent = lengths[value];
      slider.classList.toggle('pom-active', !won && i === game.selected);
    });
    scene.draw(game, time, reduced);
  }

  function setCourse(i) {
    if (game.phase !== 'won') game.stop();
    index = i;
    game = games[i];
    notice = '';
    button('courses').querySelector('span').textContent = 'Course ' + numerals[i];
    button('courses').querySelector('strong').textContent = game.course.name;
    find('#pom-route').textContent = game.course.obstacles.map(o => {
      const kind = o.kind === 'crumb' ? (o.glazed ? 'Tall crumb' : 'Crumb') : (o.low ? 'Low ring' : 'Ring');
      return kind + ' at step ' + o.step + ', clove ' + (foot(o.step) + 1);
    }).join('. ') + '. Saucer at step ' + game.course.finish + '.';
    scene.measure(game.course);
  }

  function show(panel) {
    const headings = { courses: 'Choose a course', help: 'How to play', pause: 'Paused' };
    find('#pom-heading').textContent = headings[panel];
    for (const name in headings) find('#pom-' + name).hidden = panel !== name;
    button('resume').textContent = panel === 'pause' ? 'Resume' : 'Back to table';
    choices.forEach((choice, i) => {
      choice.setAttribute('aria-current', i === index ? 'true' : 'false');
      choice.querySelector('span').textContent = 'Course ' + numerals[i] +
        (games[i].phase === 'won' ? ' · Served' : i === index ? ' · At the table' : '');
    });
    if (!menu.open) menu.showModal();
    if (panel === 'courses') choices[index].focus();
  }

  function act(action, i, value) {
    if (['pause', 'help', 'courses'].includes(action)) return show(action);
    if (action === 'close' || action === 'resume') return menu.close();
    if (action === 'motion') reduced = !reduced;
    if (action === 'sound') {
      try {
        button('sound').setAttribute('aria-pressed', audio.toggle());
      } catch {
        button('sound').disabled = true;
        notice = 'Sound is unavailable in this browser.';
      }
    }
    if (action === 'course') {
      setCourse(i);
      menu.close();
    }
    if (action === 'reset' || action === 'retry') {
      notice = '';
      if (action === 'reset') game.reset();
      else game.stop();
      if (menu.open) menu.close();
    }
    if (action === 'roll') {
      notice = '';
      if (game.phase === 'rolling') game.stop();
      else if (game.phase === 'won') {
        if (index === games.length - 1) {
          courses.forEach((_, i) => { games[i] = new Pomander(i, audio.play); });
        }
        setCourse((index + 1) % games.length);
      } else game.roll();
    }
    if (game.phase !== 'rolling') {
      if (action === 'undo') {
        game.undo();
        notice = '';
      }
      if (game.phase !== 'won') {
        if (action === 'select') game.selected = i;
        if (action === 'left') game.selected = (game.selected + 5) % 6;
        if (action === 'right') game.selected = (game.selected + 1) % 6;
        if (action === 'longer' || action === 'shorter') {
          i = game.selected;
          value = game.pins[i] + (action === 'longer' ? 1 : -1);
          action = 'adjust';
        }
        if (action === 'adjust') {
          game.adjust(i, value);
          notice = '';
        }
        if (action === 'hint') notice = game.hint() ? '' : 'A clear path to the saucer. Roll!';
      }
    }
    refresh();
  }

  function tick(now) {
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    const previous = game.phase;
    const pivot = pose(game.pins, game.beat).pivot;
    time += dt;
    game.advance(dt);
    if (previous !== game.phase) refresh();
    else if (previous === 'rolling') {
      const step = pose(game.pins, game.beat).pivot;
      if (step !== pivot) sliders.forEach((slider, i) => slider.classList.toggle('pom-active', i === foot(step)));
      scene.draw(game, time, reduced);
    } else if (!reduced && now - lastDraw >= (previous === 'ready' ? 80 : 24)) {
      scene.draw(game, time, reduced);
      lastDraw = now;
    }
    last = now;
    frame = requestAnimationFrame(tick);
  }

  const cancel = controls(root, scene, () => game, act, refresh);
  function suspend() {
    const blocked = document.hidden || !!document.querySelector('dialog[open]');
    if (blocked === paused) return;
    paused = blocked;
    audio.pause(blocked);
    if (blocked) {
      cancel();
      cancelAnimationFrame(frame);
    } else {
      last = 0;
      frame = requestAnimationFrame(tick);
    }
  }
  const observer = new MutationObserver(suspend);
  for (const dialog of [menu, document.querySelector('#games-menu'), document.querySelector('#history-dialog')]) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  menu.addEventListener('click', event => {
    if (event.target !== menu) return;
    const b = menu.getBoundingClientRect();
    if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) menu.close();
  });
  document.addEventListener('visibilitychange', suspend);
  window.addEventListener('blur', cancel);
  motion.addEventListener('change', event => {
    reduced = event.matches;
    refresh();
  });
  function resize() {
    scene.measure(game.course);
    refresh();
  }
  setCourse(0);
  refresh();
  new ResizeObserver(resize).observe(scene.table);
  document.fonts.ready.then(resize);
  frame = requestAnimationFrame(tick);
  suspend();
}
