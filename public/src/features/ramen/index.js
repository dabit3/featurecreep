import { bowls, duration, Rescue } from './bowl.js';
import { loadArt, createScene } from './scene.js';
import { controls } from './controls.js';
import { kitchen } from './audio.js';

const numbers = ['I', 'II', 'III'];
const clock = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');

export async function mountRamen(section) {
  const get = id => section.querySelector('#ramen-' + id);
  const canvas = get('water'), serve = get('serve'), picker = get('picker');
  const slots = [...get('slots').children];
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const select = get('select'), how = get('how');
  const dialogs = [select, how, history, games];
  const modal = () => dialogs.some(d => d.open);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = kitchen();
  const art = await loadArt();
  const draw = createScene(canvas, art);
  const flights = new Set();
  let game, t = 0, last, effects, route, nextGuide, finish, noteUntil;
  let guided = false;
  const input = controls(section, {
    launch, shortcut, modal,
    aim(x, y) {
      if (x === null) game.target = null;
      else game.aim(x, y);
    },
  });

  function frozen() {
    return document.hidden || modal() || game.phase === 'paused';
  }

  function hold() {
    const stopped = frozen();
    last = performance.now();
    section.toggleAttribute('data-frozen', stopped);
    if (stopped) {
      input.clear();
      game.target = null;
    }
    audio.pause(stopped);
    for (const flight of flights) stopped ? flight.pause() : flight.play();
  }

  function note(text, seconds = 1.6) {
    if (get('note').textContent !== text) get('note').textContent = text;
    noteUntil = t + seconds;
  }

  function updateClock() {
    const seconds = Math.ceil(duration - game.time);
    const meter = get('time');
    const text = clock(seconds);
    if (meter.firstChild.data !== text) {
      meter.firstChild.data = text;
      meter.classList.toggle('ramen-urgent', seconds <= 15);
    }
  }

  function display() {
    const phase = game.phase;
    const live = phase === 'playing', paused = phase === 'paused', won = phase === 'won';
    const result = get('result');
    section.dataset.phase = phase;
    get('pause').hidden = !(live || paused);
    get('pause').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    get('pause').title = (paused ? 'Resume' : 'Pause') + ' (P)';
    get('guide').hidden = !(live || paused);
    get('retry').hidden = !live;
    get('hud').hidden = !(live || paused || won);
    get('again').hidden = !(won || paused);
    get('again').textContent = won && game.level === bowls.length - 1 ? 'Back to bowl I' : 'Retry bowl';
    result.hidden = phase === 'ready' || live;
    const next = won && game.level < bowls.length - 1;
    serve.querySelector('span').textContent = phase === 'ready' ? 'Start rowing' : paused ? 'Resume' :
      next ? 'Next bowl' : won ? 'Row again' : 'Try again';
    if (won) {
      result.querySelector('h2').textContent = next ? 'All aboard!' : 'Ramen royalty!';
      result.querySelector('p').textContent = '4 / 4 rescued · ' + game.time.toFixed(1) + ' seconds';
    } else if (phase === 'plated') {
      result.querySelector('h2').textContent = 'Plated as garnish';
      result.querySelector('p').textContent = (game.trapped ? 'Boxed in!' : 'Time’s up!') + ' ' + game.saved + ' / 4 rescued.';
    } else if (paused) {
      result.querySelector('h2').textContent = 'Paused';
      result.querySelector('p').textContent = 'The broth can wait.';
    }
    hold();
    updateClock();
  }

  function reset(level) {
    input.clear();
    audio.silence();
    for (const flight of flights) flight.cancel();
    flights.clear();
    game = new Rescue(level);
    effects = [];
    route = [];
    finish = nextGuide = 0;
    note('');
    get('stock').src = picker.querySelector('img').src = art[game.bowl.art].src;
    get('name').textContent = game.bowl.name;
    get('number').textContent = 'Bowl ' + numbers[level];
    get('score').textContent = '0 / 4';
    get('you').style.left = game.boat.x / 10 + '%';
    get('you').style.top = (game.boat.y - 85) / 10 + '%';
    slots.forEach(slot => slot.replaceChildren());
    [...get('options').children].forEach((button, i) => button.setAttribute('aria-pressed', i === level));
    display();
  }

  function launch() {
    if (frozen()) return false;
    if (game.phase === 'ready') {
      game.start();
      display();
      input.focus();
      note(section.hasAttribute('data-touch') ? 'Tap or drag to row' : 'Row toward a dumpling', 3);
    }
    return game.phase === 'playing';
  }

  function retry() {
    reset(game.level);
    launch();
  }

  function pause() {
    if (game.phase === 'paused') game.phase = 'playing';
    else if (game.phase === 'playing') game.phase = 'paused';
    else return;
    display();
    input.focus();
  }

  function order() {
    if (game.phase === 'ready') launch();
    else if (game.phase === 'paused') pause();
    else if (game.phase === 'won' && game.level < bowls.length - 1) {
      reset(game.level + 1);
      launch();
    } else if (game.phase !== 'playing') retry();
  }

  function hint() {
    guided = !guided;
    nextGuide = 0;
    route = [];
    get('guide').setAttribute('aria-pressed', guided);
    note(guided ? 'Follow the green dots' : 'Route hint off');
  }

  function shortcut(key) {
    switch (key) {
      case 'm': get('sound').click(); break;
      case 'h': how.open ? how.close() : get('help').click(); break;
      case 'g': if (!get('guide').hidden) hint(); break;
      case 'r': retry(); break;
      case 'escape':
      case 'p': pause(); break;
      default: game.phase === 'playing' ? pause() : order();
    }
  }

  function rescue(event) {
    const slot = slots[event.count - 1];
    const image = art['dumpling-' + event.id].cloneNode();
    image.alt = '';
    slot.replaceChildren(image);
    get('score').textContent = event.count + ' / 4';
    note(['', 'One safe!', 'Halfway there!', 'One to go!', 'All four safe!'][event.count]);
    nextGuide = 0;
    if (reduced.matches) return;
    const board = canvas.getBoundingClientRect(), dest = image.getBoundingClientRect();
    const x = board.x + board.width * event.x / 1000, y = board.y + board.height * event.y / 1000;
    const dx = x - dest.x - dest.width / 2, dy = y - dest.y - dest.height / 2;
    const size = board.width * 0.116, scale = size / dest.width;
    const flight = image.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
      { transform: `translate(${dx}px, ${dy - size * 0.42}px) scale(${scale * 1.36}) rotate(-9deg)`, offset: 0.34 },
      { transform: 'none' },
    ], { duration: 685, easing: 'cubic-bezier(.25,.65,.52,1)' });
    flights.add(flight);
    flight.onfinish = flight.oncancel = () => flights.delete(flight);
  }

  function react(event) {
    audio.sound(event, !reduced.matches);
    if (['scoop', 'stroke', 'bump'].includes(event.type)) effects.push({ ...event, start: t });
    if (event.type === 'scoop') rescue(event);
    if (event.type === 'bump') {
      note({ rim: 'Bowl edge!', topping: 'Row around the topping!', jelly: 'Jelly wall! Turn away.' }[event.kind]);
    }
  }

  function frame(now) {
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    if (!frozen()) {
      t += dt;
      if (game.phase === 'playing') {
        const events = game.advance(dt, input.read());
        if (game.phase !== 'playing') {
          finish = t;
          input.clear();
          route = [];
          display();
          serve.focus({ preventScroll: true });
        }
        events.forEach(react);
        updateClock();
        if (guided && game.phase === 'playing' && t >= nextGuide) {
          route = game.guide();
          nextGuide = t + 0.24;
          if (!route.length) note('No route? Retry the bowl.');
        }
        if (t >= noteUntil) {
          note(guided ? 'Follow the green dots' : game.time >= 45 ? 'Hurry, they’re sinking!' : 'Avoid your jelly wake', 1);
        }
      }
      effects = effects.filter(e => t - e.start < 1);
    }
    draw({ game, t, effects, route, motion: !reduced.matches, finishAge: t - finish });
    requestAnimationFrame(frame);
  }

  for (const [i, bowl] of bowls.entries()) {
    const button = document.createElement('button');
    const name = document.createElement('strong'), detail = document.createElement('span');
    const image = art[bowl.art].cloneNode();
    image.alt = '';
    name.textContent = bowl.name;
    detail.textContent = ['I · Open broth', 'II · Dodge the toppings', 'III · Thread the gaps'][i];
    button.append(image, name, detail);
    button.addEventListener('click', () => {
      select.close();
      if (game.level !== i) reset(i);
    });
    get('options').append(button);
  }
  for (const [trigger, dialog] of [
    [get('help'), how], [picker, select],
    [document.querySelector('#history-trigger'), history], [section.querySelector('.games-button'), games],
  ]) {
    let pointer = false;
    trigger.addEventListener('click', e => {
      pointer = input.pointer(e);
      if (!dialog.open) dialog.showModal();
    });
    dialog.addEventListener('close', () => {
      if (!modal() && pointer && game.phase === 'playing') input.focus();
      else if (!modal() && !pointer) trigger.focus({ preventScroll: true });
    });
    new MutationObserver(hold).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  for (const dialog of [select, how]) {
    dialog.querySelector('.ramen-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) dialog.close();
    });
  }
  get('sound').addEventListener('click', e => {
    get('sound').setAttribute('aria-pressed', audio.toggle());
    if (input.pointer(e)) input.focus();
  });
  get('guide').addEventListener('click', e => {
    hint();
    if (input.pointer(e)) input.focus();
  });
  get('pause').addEventListener('click', pause);
  get('retry').addEventListener('click', retry);
  get('again').addEventListener('click', () => {
    if (game.phase === 'won' && game.level === bowls.length - 1) reset(0);
    else retry();
  });
  serve.addEventListener('click', order);
  const leave = () => {
    input.clear();
    if (game.phase === 'playing' && !modal()) pause();
    else hold();
  };
  document.addEventListener('visibilitychange', () => document.hidden ? leave() : hold());
  window.addEventListener('blur', leave);
  section.toggleAttribute('data-touch', navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches);
  reset(0);
  for (const button of [serve, picker, get('help'), get('sound')]) button.disabled = false;
  requestAnimationFrame(frame);
}
