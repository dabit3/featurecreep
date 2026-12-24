import { Crossing, limit, shifts } from './crossing.js';
import { Glass, loadGlass } from './glass.js';
import { RainRadio } from './audio.js';
import { touchButtons, wiperControls } from './controls.js';

function clock(seconds) {
  return '0:' + String(Math.ceil(seconds)).padStart(2, '0');
}

function update(node, value) {
  if (!node.firstChild) node.append(document.createTextNode(value));
  else if (node.firstChild.data !== value) node.firstChild.data = value;
}

export async function mountWindshield(root) {
  const get = id => root.querySelector('#wf-' + id);
  const canvas = get('glass');
  const guide = get('guide');
  const chooser = get('shifts');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const radio = new RainRadio();
  const glass = new Glass(canvas, await loadGlass());
  const keyboard = touchButtons(root);
  const focus = node => node?.focus({ preventScroll: true });
  const blocked = () => history.open || games.open || guide.open || chooser.open || document.hidden;
  const playing = () => phase === 'play' && !blocked();
  const controls = wiperControls(root, glass, playing, () => run.position, shortcut, keyboard);
  const clockBox = root.querySelector('.wf-clock');
  const tank = root.querySelector('.wf-tank');
  const gauge = tank.querySelector('i');
  const marker = clockBox.querySelector('i');
  const time = get('time'), level = get('level'), landed = get('landed');
  const advice = get('advice'), flick = get('flick');
  let phase = 'title';
  let shift = 0;
  let run = new Crossing(shift, event);
  let hints = true;
  let message = '';
  let messageTone = '';
  let messageUntil = 0;
  let previous = 0;
  let elapsed = 0;
  let returnFocus;
  let resumeFocus;

  function event(type, n) {
    radio.play(type, n);
    if (type === 'flood' || type === 'spray') {
      glass.spray = { time: run.time, strength: n ?? 1.2 };
    }
    if (type === 'spray' || type === 'sweep') return;
    message = {
      warning: 'Pool rising! Flick or sweep now.',
      slip: 'Slipping! Stop to regain grip.',
      flood: 'Flood! Riders washed back.',
      land: n + ' safe! Keep the bridge dry.',
    }[type];
    messageTone = type === 'land' ? 'good' : 'warn';
    messageUntil = type === 'warning' ? 0 : run.time + 1.25;
    update(get('live'), message);
  }

  function instruments(brake = false) {
    update(time, clock(run.left));
    update(level, Math.floor(run.water * 100) + '%');
    update(landed, String(run.landed));
    marker.style.left = (run.time / limit * 95) + '%';
    gauge.style.transform = 'scaleX(' + run.water + ')';
    tank.toggleAttribute('data-alert', run.warning);
    clockBox.toggleAttribute('data-low', run.left <= 10);
    flick.toggleAttribute('data-ready', run.warning);
    let text = '', tone = '';
    if (run.wash || run.warning || run.sliding) {
      text = run.wash ? 'Flood! Riders washed back.' : run.sliding ? 'Slipping! Stop to grip.' : 'Pool rising! Flick or sweep now.';
      tone = 'warn';
    } else if (run.time < messageUntil) {
      text = message;
      tone = messageTone;
    } else if (brake && run.grip > 1 && !run.speed) {
      text = 'Braced · Release to sweep';
      tone = 'good';
    } else if (run.wind > .57) {
      text = 'Crosswind! Hold still for grip.';
    } else if (hints) {
      if (run.flick) text = 'Draining · Sweep right to re-dock';
      else if (!run.docked) text = run.time < 3 ? 'Drag or hold → to reach the mirror' : 'Sweep right → to dock at the mirror';
      else if (!run.dry) text = 'Stop to let them cross';
      else {
        text = 'Dry bridge · Flick before the pool fills';
        tone = 'good';
      }
    }
    if (advice.dataset.tone !== tone) advice.dataset.tone = tone;
    update(advice, text);
  }

  function tune() {
    radio.tune(!blocked() && phase !== 'paused', phase === 'play' ? run : null);
  }

  function refresh() {
    previous = performance.now();
    if (!playing()) controls.release();
    tune();
  }

  function resize() {
    glass.resize(phase === 'title', run.shift);
    glass.paint(run, phase === 'title', elapsed, reduced.matches);
  }

  function reset(next) {
    controls.release();
    run = new Crossing(shift, event);
    elapsed = messageUntil = 0;
    root.dataset.phase = phase = next;
    get('stop').hidden = true;
    update(get('live'), '');
    instruments();
    resize();
    refresh();
  }

  function start() {
    reset('play');
    focus(canvas);
  }

  function select(index) {
    shift = index;
    const { number, name } = shifts[index];
    update(get('select').querySelector('small'), 'Shift ' + number);
    update(get('select').querySelector('b'), name);
    for (const [i, button] of [...get('lines').children].entries()) {
      button.setAttribute('aria-pressed', String(index === i));
    }
  }

  function showCard(next, e) {
    resumeFocus = e && keyboard(e) ? e.currentTarget : canvas;
    root.dataset.phase = phase = next;
    const won = phase === 'won', late = phase === 'late';
    const last = shift === shifts.length - 1;
    const missed = run.bugs.length - run.landed;
    update(get('route'), 'Shift ' + run.shift.number + ' · ' + run.shift.name);
    update(get('heading'), won ? 'All five aboard!' : late ? 'Next stop: Suburbs' : 'Wipers on standby');
    update(get('summary'), won
      ? last ? 'Five tiny commuters beat the monsoon. Take the scenic route home.' : 'Five dry pairs of wings. Not a single change of bus.'
      : late ? missed + (missed === 1 ? ' bug is' : ' bugs are') + ' off to the suburbs. The 8:15 bus has very tiny briefcases.'
        : 'Clock stopped. The rain can wait.');
    update(get('score'), run.landed + '/5 safe');
    update(get('floods'), run.floods + (run.floods === 1 ? ' flood' : ' floods'));
    update(get('left'), clock(run.left) + ' left');
    update(get('primary'), won ? last ? 'First shift' : 'Next shift' : late ? 'Try again' : 'Resume');
    get('again').hidden = late;
    get('stop').hidden = false;
    get('stop').scrollTop = 0;
    focus(get('primary'));
    update(get('live'), get('heading').textContent + '. ' + get('score').textContent);
    refresh();
  }

  function resume() {
    get('stop').hidden = true;
    root.dataset.phase = phase = 'play';
    focus(resumeFocus);
    refresh();
  }

  function primary() {
    if (phase === 'paused') return resume();
    if (phase === 'won') select((shift + 1) % shifts.length);
    start();
  }

  function mainFocus() {
    return phase === 'play' ? canvas : phase === 'title' ? get('start') : get('primary');
  }

  function toggleAudio() {
    radio.toggle();
    get('sound').setAttribute('aria-pressed', String(!radio.muted));
    tune();
  }

  function toggleHints() {
    hints = !hints;
    get('hints').setAttribute('aria-pressed', String(hints));
    update(get('hints'), hints ? 'Hints on' : 'Hints off');
  }

  function dump() {
    if (!playing()) return;
    controls.clearTarget();
    run.dump();
  }

  function open(dialog, e) {
    returnFocus = e && keyboard(e) ? e.currentTarget : mainFocus();
    dialog.showModal();
    dialog.scrollTop = 0;
    focus(dialog === guide ? get('close') : get('lines').children[shift]);
    refresh();
  }

  for (const [dialog, trigger] of [
    [history, document.querySelector('#history-trigger')], [games, root.querySelector('.games-button')],
  ]) {
    let byKey;
    trigger.addEventListener('click', e => {
      byKey = keyboard(e);
      refresh();
    });
    dialog.addEventListener('close', () => {
      refresh();
      focus(byKey ? trigger : mainFocus());
    });
  }
  for (const dialog of [chooser, guide]) {
    dialog.addEventListener('close', () => {
      refresh();
      focus(returnFocus);
    });
  }
  shifts.forEach(({ number, name, forecast }, i) => {
    const button = document.createElement('button');
    for (const [tag, text] of [['span', number], ['b', name], ['small', forecast]]) {
      const node = document.createElement(tag);
      node.textContent = text;
      button.append(node);
    }
    button.addEventListener('click', () => {
      select(i);
      chooser.close();
      reset('title');
    });
    get('lines').append(button);
  });

  function shortcut(key, confirm) {
    if (games.open || history.open || chooser.open) return false;
    if (guide.open) {
      if (key === 'h') guide.close();
      else return false;
    } else if (key === 'm') toggleAudio();
    else if (key === 'h') open(guide);
    else if (key === 'g') toggleHints();
    else if (phase === 'title' && confirm) start();
    else if (phase === 'title') return false;
    else if (key === 'r') start();
    else if (phase === 'play' && key === 'w') dump();
    else if (phase === 'play' && (key === 'p' || key === 'escape')) showCard('paused');
    else if (phase === 'paused' && (key === 'p' || key === 'escape')) resume();
    else if (phase !== 'play' && confirm) primary();
    else return false;
    return true;
  }

  get('help').addEventListener('click', e => open(guide, e));
  get('select').addEventListener('click', e => open(chooser, e));
  get('close').addEventListener('click', () => guide.close());
  get('back').addEventListener('click', () => chooser.close());
  get('hints').addEventListener('click', toggleHints);
  get('sound').addEventListener('click', e => {
    toggleAudio();
    if (!keyboard(e)) focus(mainFocus());
  });
  get('pause').addEventListener('click', e => showCard('paused', e));
  get('primary').addEventListener('click', primary);
  get('home').addEventListener('click', () => {
    reset('title');
    focus(get('start'));
  });
  for (const id of ['start', 'again', 'retry']) get(id).addEventListener('click', start);
  flick.addEventListener('click', e => {
    dump();
    if (!keyboard(e)) focus(canvas);
  });
  function suspend() {
    if (phase === 'play' && !guide.open && !games.open && !history.open) showCard('paused');
    else refresh();
  }
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : refresh());
  window.addEventListener('resize', resize);
  reduced.addEventListener('change', resize);

  function frame(now) {
    requestAnimationFrame(frame);
    if (blocked() || phase === 'paused') return;
    if (phase !== 'play' && now - previous < 1000 / 30) return;
    const delta = Math.max(0, (now - previous) / 1000);
    previous = now;
    if (playing()) {
      const input = controls.read();
      run.advance(delta, input);
      elapsed = run.time;
      instruments(input.brake);
      if (run.result) showCard(run.result);
    } else {
      elapsed += delta;
    }
    tune();
    if (!reduced.matches || phase === 'play' || run.result) glass.paint(run, phase === 'title', elapsed, reduced.matches);
  }
  select(shift);
  reset('title');
  get('start').disabled = false;
  requestAnimationFrame(frame);
}
