import { Shuffle, kitchens, nearList, warningTime } from './shuffle.js';
import { loadKitchen } from './kitchen.js';
import { loadCat } from './cat.js';
import { Board } from './board.js';
import { Controls, toolbarTaps } from './controls.js';
import { KitchenSound } from './sound.js';

const hints = ['Drag A up to spell JAM', 'Drag A up to spell PASTA', 'Drag O up to start FLOUR'];

export async function mountFridge(root) {
  const get = name => root.querySelector('#fms-' + name);
  const canvas = get('board');
  const menu = get('menu');
  const ticket = get('ticket');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const [art, cat] = await Promise.all([loadKitchen(), loadCat()]);
  const board = new Board(canvas, get('still'), get('cat'), art, cat);
  const sound = new KitchenSound();
  const controls = new Controls(canvas, board, command, speak);
  const tip = get('tip').firstChild;
  const timer = get('clock');
  const clock = timer.firstChild;
  const watch = get('watch');
  document.querySelector('#history-trigger').setAttribute('aria-label', 'Game History');
  const dialogs = [menu, document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  let game, paused, last, message, expires, resultAt, warned;

  function speak(text) {
    get('live').textContent = text;
  }

  function describeBoard() {
    const lines = game.kitchen.layout.map((row, y) =>
      'Row ' + (y + 1) + ': ' + [...row].map((_, x) =>
        game.at(x, y)?.letter || (game.fixed(x, y) ? 'fixed' : 'blank')).join(', '));
    const items = game.kitchen.words.filter(word => !game.checked.has(word));
    return [game.kitchen.name, game.hearts + ' hearts', 'To find: ' + items.join(', '), ...lines].join('. ');
  }

  function tell(text, span = 1.4) {
    message = text;
    expires = board.time + span;
    speak(text);
  }

  function react(event, info) {
    board.react(event, info);
    sound.play(event, info);
    if (root.dataset.phase !== game.phase) root.dataset.phase = game.phase;
    switch (event) {
      case 'check':
        tell(info.word + ' checked off!');
        break;
      case 'pack':
        tell(info.word + ' packed');
        break;
      case 'strike':
        warned = false;
        if (controls.drag) controls.drop();
        tell(info.hit ? 'Clip slipped! ' + game.hearts + ' left' : info.target.letter + ' batted away!');
        break;
      case 'lost':
      case 'won': {
        const won = game.phase === 'won';
        controls.clear();
        get('headline').textContent = won ? 'List complete!' : 'List knocked off!';
        get('result').textContent = game.checked.size + ' of 5  ·  ' + game.time.toFixed(1) + 's';
        get('again').textContent = won ? 'Play again' : 'Retry';
        get('next').hidden = !won;
        get('next').textContent = game.index === kitchens.length - 1 ? 'Choose a list' : 'Next list';
        get('pause').disabled = true;
        resultAt = board.time + (controls.reduced ? 0 : won ? .35 : .69);
        speak(get('headline').textContent + ' ' + get('result').textContent);
        break;
      }
    }
    if (['slide', 'strike', 'check', 'pack'].includes(event)) get('map').textContent = describeBoard();
  }

  function positionResult() {
    const { w, h, portrait, title, point, dx } = board.frame;
    root.toggleAttribute('data-portrait', portrait);
    const space = point({ x: 0, y: 0 }).x - dx * .5;
    const beside = !portrait && space > 205 && h > 295;
    const above = portrait && w > 355 && h > 656;
    ticket.style.width = beside ? Math.min(310, space - 32) + 'px' : above ? '44%' : '';
    ticket.style.left = beside ? space / 2 + 'px' : above ? title[0] + 'px' : '';
    ticket.style.top = beside ? '69%' : above ? '16%' : '';
  }

  function start(index) {
    controls.clear();
    resultAt = Infinity;
    warned = false;
    expires = 0;
    ticket.hidden = true;
    get('pause').disabled = false;
    game = new Shuffle(index, react);
    board.reset(game);
    positionResult();
    root.dataset.phase = game.phase;
    root.dataset.kitchen = index;
    get('number').textContent = index + 1;
    get('name').textContent = game.kitchen.name;
    get('map').textContent = describeBoard();
    speak(game.kitchen.name + '. ' + hints[index]);
    updateWatch();
    board.render(0, controls);
    last = performance.now();
  }

  function updateWatch() {
    const playing = game.phase === 'playing';
    const urgent = playing && game.remaining <= warningTime;
    const target = game.target;
    const high = nearList(game.bait.x, game.bait.y);
    let text;
    if (game.phase === 'ready') text = hints[game.index];
    else if (game.finished) text = game.phase === 'won' ? 'All five checked off!' : 'Marmalade wins!';
    else if (urgent) {
      text = target ? 'Pounce on ' + target.letter + '!' : game.leap ? 'Pounce on list!' :
        high ? 'Slide X down!' : 'Tap X to lure her!';
      if (!warned) {
        speak(text);
        warned = true;
      }
    } else if (board.time < expires) text = message;
    else if (target) text = 'Watching ' + target.letter;
    else if (high) text = 'Move X down for bait';
    else text = game.checked.size ? 'Tap a word to pack it' : 'Tap X for bait';
    if (tip.data !== text) tip.data = text;
    if (timer.hidden === playing) timer.hidden = !playing;
    if (playing) {
      const value = game.remaining.toFixed(1) + 's';
      if (clock.data !== value) clock.data = value;
    }
    watch.classList.toggle('fms-warn', urgent);
  }

  function freeze() {
    paused = dialogs.some(dialog => dialog.open) || document.hidden;
    controls.clear();
    sound.pause(paused);
    last = performance.now();
  }

  function show(page) {
    const heading = { guide: 'How to play', options: 'Shopping lists', break: 'Paused' };
    for (const name of Object.keys(heading)) get(name).hidden = page !== name;
    get('heading').textContent = heading[page];
    get('progress').textContent = game.kitchen.name + '  ·  ' + game.checked.size + ' of 5 checked';
    get('back').textContent = page === 'break' ? 'Resume' : page === 'options' ? 'Cancel' : 'Got it';
    for (const [i, button] of [...get('options').children].entries()) {
      if (i === game.index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    menu.dataset.page = page;
    if (!menu.open) menu.showModal();
    (page === 'break' ? get('back') : get('close')).focus();
    menu.scrollTop = 0;
  }

  function command(key) {
    switch (key) {
      case 'l': show('options'); break;
      case 'h': show('guide'); break;
      case 'escape':
      case 'p': if (!game.finished) show('break'); break;
      case 'm':
        sound.toggle();
        get('sound').setAttribute('aria-pressed', String(sound.enabled));
        break;
      case 'q': speak(describeBoard()); break;
      case 'r':
        start(game.index);
        canvas.focus({ preventScroll: true });
        break;
    }
  }

  const observer = new MutationObserver(freeze);
  for (const dialog of dialogs) observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  document.addEventListener('visibilitychange', freeze);
  window.addEventListener('blur', () => {
    controls.clear();
    if (game.phase === 'playing' && !dialogs.some(dialog => dialog.open)) show('break');
  });
  toolbarTaps(root.querySelector('.fms-top'));
  for (const [button, key] of Object.entries({ lists: 'l', sound: 'm', pause: 'p', help: 'h' })) {
    get(button).addEventListener('click', () => command(key));
  }
  for (const button of ['back', 'close']) get(button).addEventListener('click', () => menu.close());
  menu.addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    // Closing on keydown removes [open] before the event reaches the board.
    if (['p', 'h', 'l', 'r'].includes(key)) e.stopPropagation();
    if (key === 'p' && menu.dataset.page === 'break') menu.close();
    if (key === 'h' && menu.dataset.page === 'guide') menu.close();
    if (key === 'l' && menu.dataset.page === 'options') menu.close();
    if (key === 'r' && menu.dataset.page === 'break') get('restart').click();
  });
  menu.addEventListener('close', () => {
    if (!game.finished && !dialogs.some(dialog => dialog.open)) canvas.focus({ preventScroll: true });
  });
  get('switch').addEventListener('click', () => show('options'));
  get('restart').addEventListener('click', () => {
    menu.close();
    start(game.index);
  });
  get('again').addEventListener('click', () => command('r'));
  get('next').addEventListener('click', () => {
    if (game.index === kitchens.length - 1) show('options');
    else {
      start(game.index + 1);
      canvas.focus({ preventScroll: true });
    }
  });
  kitchens.forEach((kitchen, index) => {
    const button = document.createElement('button');
    const caption = document.createElement('small');
    button.textContent = (index + 1) + '  ·  ' + kitchen.name;
    caption.textContent = kitchen.words.join(' · ') + '  /  ' + kitchen.interval + 's';
    button.append(caption);
    button.addEventListener('click', () => {
      menu.close();
      start(index);
    });
    get('options').append(button);
  });
  controls.reduced = get('motion').checked = media.matches;
  media.addEventListener('change', () => { controls.reduced = get('motion').checked = media.matches; });
  get('motion').addEventListener('change', () => { controls.reduced = get('motion').checked; });
  start(0);
  freeze();
  new ResizeObserver(() => {
    controls.clear();
    board.resize();
    positionResult();
    board.render(0, controls);
  }).observe(canvas);

  function draw(now) {
    requestAnimationFrame(draw);
    if (paused) return;
    const elapsed = Math.min(.25, Math.max(0, (now - last) / 1000));
    last = now;
    controls.update(elapsed);
    game.advance(elapsed);
    board.render(elapsed, controls);
    updateWatch();
    if (game.finished && ticket.hidden && board.time >= resultAt) {
      ticket.hidden = false;
      (game.phase === 'won' ? get('next') : get('again')).focus({ preventScroll: true });
    }
  }
  requestAnimationFrame(draw);
}
