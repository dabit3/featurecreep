import { Shift, shifts, jewels, pryTime } from './shift.js';
import { Desk, art, loadDesk } from './desk.js';
import { controls } from './controls.js';
import { breakroom } from './audio.js';

const numerals = ['I', 'II', 'III'];
const briefs = ['Flexible fillings. Start with one ring.', 'More mess. Save the dry layers for last.', 'Strict order. Rush and watch your hands.'];
const pad = n => String(n).padStart(2, '0');

function instruction(g) {
  if (g.phase === 'won') return 'You may now chew.';
  if (g.phase === 'time') return 'HR is here. Where’s lunch?';
  if (g.phase === 'quit') return 'CLAP!';
  if (g.prying) return 'Careful! That’s a company ring.';
  if (g.refused) return 'Not with the ' + g.rings.at(-1) + ' on! Remove rings down to one.';
  if (g.phase === 'approved') return g.held ? 'Release now! Don’t clap!' : 'Approved! Tap again to do it.';
  if (g.phase === 'making') {
    if (g.step.id === 'jar') return 'I’ll hold it. You twist.';
    if (g.step.id === 'knife') return 'I’ll steady it. You slice.';
    return g.step.messy ? 'Fine. I’ll help.' : 'Good. Now do the work.';
  }
  if (!g.available(g.step)) return 'First: ' + g.next.action.toLowerCase() + '.';
  if (g.phase === 'signing' && g.held) return 'Release on green to avoid a clap!';
  if (g.tooFancy && g.step.messy) return 'Messy job! Take me down to one ring.';
  if (g.phase === 'signing') return g.rings.length ? 'One moment. Signing…' : 'I sign faster with a ring. Try one!';
  if (!g.started) return 'Give me a ring. Then tap the pink slip.';
  if (!g.rings.length) return 'A ring cuts my signing time to 2.6s.';
  if (g.tooFancy) return 'Fast signatures. No dirty work.';
  if (!g.done.length) return 'Hold the slip. Release on green!';
  if (g.step.messy) return g.step.id === 'knife' ? 'One last cut. I’ll hold it steady.' : 'Messy job. One ring is fine.';
  return 'Clean job. More rings, faster stamps!';
}

function submitLabel(g) {
  if (g.prying) return 'Prying off…';
  if (g.refused) return 'Remove a ring';
  if (g.phase === 'approved') return g.held ? 'Release now!' : 'Do it!';
  if (g.phase === 'making') return 'On it…';
  if (g.phase === 'signing') return g.held ? 'Rushing…' : 'Signing…';
  if (!g.available(g.step)) return 'Request ' + g.next.label;
  return 'Request approval';
}

export async function mountManager(root) {
  const find = selector => root.querySelector(selector);
  const button = name => find('[data-lm="' + name + '"]');
  const office = find('.lm-office');
  const menu = find('#lm-menu');
  const note = find('.lm-note');
  const clock = find('.lm-clock strong');
  const slip = button('act');
  const meter = find('.lm-submit i');
  const vanity = find('.lm-vanity');
  const review = find('.lm-review');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const audio = breakroom();
  const desk = new Desk(find('canvas'), await loadDesk());
  let game = new Shift(0, audio.play), reduced = motion.matches;
  let time = 0, last = 0, lastDraw = 0, ended = 0, frame = 0, paused = false;

  const stations = Array.from({ length: 6 }, (_, i) => {
    const item = document.createElement('button');
    item.dataset.lm = 'station';
    item.dataset.index = i;
    item.innerHTML = '<img alt="" draggable="false"><b>' + (i + 1) + '</b><span></span>';
    find('.lm-stations').append(item);
    return item;
  });
  const tray = jewels.map(id => {
    const item = document.createElement('button');
    item.dataset.lm = 'ring';
    item.dataset.ring = id;
    item.innerHTML = '<img alt="" draggable="false">';
    find('.lm-tray').append(item);
    return item;
  });
  const choices = shifts.map((brief, i) => {
    const choice = document.createElement('button');
    choice.dataset.lm = 'choose';
    choice.dataset.index = i;
    const info = document.createElement('span');
    info.textContent = brief.seconds + 's · ' + briefs[i];
    choice.append('Shift ' + numerals[i] + ' · ' + brief.name, info);
    find('.lm-list').append(choice);
    return choice;
  });

  function refreshBrief() {
    for (const label of root.querySelectorAll('[data-lm="shifts"]:has(b)')) {
      label.querySelector('b').textContent = 'Shift ' + numerals[game.index];
      label.querySelector('span').textContent = game.brief.name;
    }
    choices.forEach((choice, i) => choice.setAttribute('aria-current', i === game.index));
  }

  function report() {
    const { phase, index, remaining, done, brief } = game;
    const won = phase === 'won', quit = phase === 'quit';
    const result = won ? 'Lunch approved!' : quit ? 'Both hands quit!' : 'Time’s up!';
    const detail = won ? brief.name + ' plated with ' + remaining.toFixed(1) + 's to spare.'
      : quit ? 'Two resignations, zero lunch. Release on green and skip the clap.'
      : done.length + '/' + brief.steps.length + ' complete. Try one ring, then hold and release on green.';
    review.querySelector('h2').textContent = result;
    review.querySelector('p').textContent = detail;
    review.querySelector('[data-lm="retry"]').hidden = !won;
    button('next').textContent = !won ? 'Retry shift' : index === shifts.length - 1 ? 'Back to title' : 'Next shift';
  }

  function refresh() {
    root.toggleAttribute('data-reduced', reduced);
    button('motion').setAttribute('aria-pressed', reduced);
    button('motion').querySelector('span').textContent = reduced ? 'On' : 'Off';
    if (office.hidden) return;
    const g = game;
    root.dataset.phase = g.phase;
    const text = instruction(g);
    if (note.textContent !== text) note.textContent = text;
    note.toggleAttribute('data-ready', g.phase === 'approved' && !g.refused && !g.prying);
    button('undo').disabled = !g.canUndo;
    find('.lm-tools').hidden = g.over;
    find('.lm-letters').hidden = g.phase !== 'quit';
    review.hidden = !g.over;
    slip.hidden = g.over;
    find('.lm-stamp').hidden = !['approved', 'making'].includes(g.phase);
    if (g.over) report();
    else {
      slip.dataset.state = g.prying ? 'prying' : g.refused ? 'refused' :
        g.phase === 'approved' && g.held ? 'release' : g.phase;
      slip.querySelector('b').textContent = pad(g.done.length + 1) + '/' + pad(g.brief.steps.length);
      slip.querySelector('strong').textContent = g.step.action;
      find('.lm-submit span').textContent = submitLabel(g);
      stations.forEach((item, i) => {
        const next = g.at(i);
        const step = next || g.done.findLast(s => s.station === i);
        item.disabled = !next;
        item.toggleAttribute('data-messy', next?.messy || false);
        item.setAttribute('aria-pressed', i === g.station);
        item.title = step.action + (step.messy ? ' · Messy: max one ring' : '');
        item.querySelector('span').textContent = step.label;
        const image = item.querySelector('img');
        const url = art(step.art);
        if (image.src !== url) image.src = url;
      });
    }
    tray.forEach((button, i) => {
      const id = jewels[i], worn = g.rings.includes(id);
      button.disabled = g.over || !!g.prying || g.phase === 'making';
      button.title = (worn ? 'Remove ' : 'Add ') + id + ' ring';
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', worn);
      const url = art((worn ? 'band-' : '') + id);
      if (button.firstChild.src !== url) button.firstChild.src = url;
    });
    vanity.toggleAttribute('data-fancy', g.tooFancy);
    vanity.querySelectorAll('i').forEach((bar, i) => bar.classList.toggle('lm-lit', i < g.rings.length));
    vanity.querySelector('strong').textContent = g.signTime + 's' + (g.tooFancy ? ' · Dry only' : ' / slip');
    draw();
  }

  function draw() {
    const seconds = Math.ceil(game.remaining);
    const face = '0:' + pad(seconds);
    if (clock.textContent !== face) clock.textContent = face;
    const bezel = clock.parentElement;
    if (bezel.dataset.seconds !== String(seconds)) {
      bezel.dataset.seconds = seconds;
      bezel.style.setProperty('--tick', -seconds * 6 + 'deg');
      bezel.toggleAttribute('data-late', seconds <= 10);
    }
    const progress = game.prying ? game.prying.elapsed / pryTime :
      game.phase === 'signing' ? game.progress : game.reach;
    meter.style.transform = 'scaleX(' + progress + ')';
    desk.draw(game, time, reduced, time - ended);
    lastDraw = time;
  }

  function sync() {
    const now = performance.now();
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    if (paused || office.hidden) return;
    time += dt;
    const { phase, prying, remaining } = game;
    game.advance(dt);
    if (!game.over && game.started && Math.ceil(game.remaining) !== Math.ceil(remaining)) audio.play('tick');
    if (game.phase === 'signing' && !game.prying && Math.floor(time * 2) !== Math.floor((time - dt) * 2)) {
      audio.play('scratch');
    }
    if (game.phase !== phase || prying !== game.prying) {
      if (game.over) ended = time;
      refresh();
    }
  }

  function tick() {
    sync();
    const active = game.held || game.prying || ['making', 'signing'].includes(game.phase) ||
      (game.phase === 'quit' && time - ended < 1.3);
    if (time - lastDraw >= (active ? .015 : reduced ? .2 : .05)) draw();
    frame = requestAnimationFrame(tick);
  }

  function suspend() {
    paused = document.hidden || !!document.querySelector('dialog[open]');
    cancelAnimationFrame(frame);
    if (paused) clear();
    else if (!office.hidden) {
      last = performance.now();
      refresh();
      frame = requestAnimationFrame(tick);
    }
  }

  function start(index, title = false) {
    clear();
    if (menu.open) menu.close();
    game = new Shift(index, audio.play);
    ended = time = 0;
    refreshBrief();
    office.hidden = title;
    find('.lm-cover').hidden = !title;
    root.toggleAttribute('data-playing', !title);
    if (!title) desk.resize();
    (title ? button('start') : office).focus({ preventScroll: true });
    suspend();
  }

  function show(panel) {
    const headings = { help: 'Employee handbook', shifts: 'Choose a shift', pause: 'On break' };
    find('#lm-heading').textContent = headings[panel];
    find('.lm-manual').hidden = panel !== 'help';
    find('.lm-list').hidden = panel !== 'shifts';
    find('.lm-break').hidden = panel !== 'pause';
    button('close').textContent = office.hidden ? 'Back' : 'Resume';
    if (!menu.open) menu.showModal();
    if (panel === 'shifts') choices[game.index].focus();
  }

  function act(action, value) {
    const wasOver = game.over;
    sync();
    if (game.over && !wasOver && action === 'act') return;
    if (action === 'close') return menu.close();
    if (action === 'motion') reduced = !reduced;
    if (action === 'sound') {
      try {
        button('sound').setAttribute('aria-pressed', audio.toggle());
      } catch {
        button('sound').disabled = true;
        button('sound').title = 'Audio unavailable';
      }
    }
    if (action === 'shifts' || action === 'help' || (action === 'pause' && !office.hidden)) return show(action);
    if (action === 'choose') return start(Number(value));
    if (action === 'reset') return start(0, true);
    if (action === 'retry' || action === 'start' || (office.hidden && action === 'act')) return start(game.index);
    if (office.hidden) return refresh();
    if (game.over) {
      if (action === 'next' || action === 'act') {
        if (game.phase !== 'won') return start(game.index);
        return game.index === shifts.length - 1 ? start(0, true) : start(game.index + 1);
      }
      return refresh();
    }
    if (action === 'select') game.select(value);
    if (action === 'left' || action === 'right') {
      const dir = action === 'left' ? -1 : 1;
      for (let i = 1; i <= 6; i++) {
        if (game.select((game.station + dir * i + 6) % 6)) break;
      }
    }
    if (action === 'ring') game.ring(value);
    if (action === 'add') game.ring(jewels.find(id => !game.rings.includes(id)));
    if (action === 'remove') game.ring(game.rings.at(-1));
    if (action === 'undo') game.undo();
    if (action === 'clap') {
      ended = time;
      game.finish('quit');
    }
    if (action === 'act') {
      if (value !== undefined && Number(value) !== game.station && !game.select(Number(value))) return;
      if (value === undefined && !game.available(game.step)) game.select(game.next.station);
      game.press();
    }
    if (action === 'release') game.release();
    if (action === 'cancel') game.cancelHold();
    refresh();
  }

  const clear = controls(root, desk, () => game, act);
  const observer = new MutationObserver(suspend);
  for (const dialog of [menu, document.querySelector('#games-menu'), document.querySelector('#history-dialog')]) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  document.addEventListener('visibilitychange', suspend);
  motion.addEventListener('change', event => { reduced = event.matches; refresh(); });
  new ResizeObserver(() => {
    if (office.hidden) return;
    desk.resize();
    draw();
  }).observe(desk.canvas);
  refreshBrief();
  refresh();
  button('start').disabled = false;
}
