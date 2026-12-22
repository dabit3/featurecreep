import { createBank } from './bank.js';
import { bells, firstCode, holdTime, newCode, reserve, rhythms, staff, stopCost, Treaty } from './protocol.js';
import { HotelSound } from './sound.js';

const guestKeys = 'qwe';
const dingKeys = 'asdf';
const floorKeys = '1234';

function instruction(g) {
  const guest = staff[g.guest];
  const travel = 'Both cars must reach the same floor.';
  const limit = g.previousLimit + ' → ' + g.limit + ' kg · Reserve 92 kg for diplomats.';
  switch (g.phase) {
    case 'lobby':
      if (g.lastTest) return [g.lastTest,
        g.limit < reserve + staff.page.cost ? 'No more safe tests. Board the diplomats.' :
          g.limit < guest.kg ? 'The Porter is too heavy now. Switch to the Page.' : limit];
      if (g.limit < guest.kg) return ['Overload risk', guest.kg + ' kg exceeds the ' + g.limit + ' kg limit.'];
      if (g.limit - guest.cost < reserve) return ['Not enough capacity', 'This trip would leave less than 92 kg.'];
      if (g.guest === 'clerk') return ['Test floor ' + g.floor, 'Send the Clerk in B. Listen for A’s reply.'];
      if (g.guest === 'porter') return ['Test two signals', 'The Porter rides A. His luggage rides B.'];
      return ['Test the ' + bells[g.signal].toLowerCase() + ' ding', 'Send the Page in A. Watch B’s floor.'];
    case 'boarding':
    case 'closing':
      return g.aboard ? ['Diplomats boarding', 'Translate three calls to seal the treaty.'] :
        [guest.name + ' boarding', 'Watch for the reply.'];
    case 'riding': return g.aboard ? ['In transit', travel] : ['Test in progress', 'Read the signals above the doors.'];
    case 'reading':
    case 'returning':
    case 'descending':
    case 'unloading': return [g.lastTest, limit];
    case 'answer':
      return [g.call.floor ? 'B calls floor ' + g.floor : 'A rings a ' + bells[g.signal].toLowerCase() + ' ding',
        g.call.floor ? 'Choose the matching ding in A.' : 'Choose the matching floor in B.'];
    case 'matched': return ['Both on floor ' + g.levels[0], g.stop === 2 ? 'Opening the doors together…' : 'Stand by for the next call.'];
    case 'split': return ['Cars split · ' + Math.ceil(g.duration - g.elapsed) + ' s',
      g.canBrake ? 'Hold the door brake to bring them together!' :
        g.braked ? 'The brake has already been used.' : 'Not enough capacity to brake.'];
    case 'correcting': return ['Doors secured', 'Moving the other car into position.'];
    case 'leaving': return ['Wrong floor', 'A diplomat is leaving the car.'];
    case 'opening': return ['Opening both cars', 'The delegates are still aboard.'];
  }
}

export async function mountTreaty(root) {
  const el = id => root.querySelector('#et-' + id);
  const history = document.getElementById('history-dialog');
  const picker = document.getElementById('games-menu');
  const rest = el('rest');
  const help = el('help');
  const dialogs = [history, picker, rest, help];
  const blocked = () => document.hidden || dialogs.some(d => d.open);
  const sound = new HotelSound();
  const bank = await createBank(el('cars'));
  const held = new Set();
  let game;
  let code = firstCode;
  let frame = 0;
  let stamp = 0;
  const guests = [...el('guests').children];
  const orders = el('orders').querySelector('ol');
  const send = el('send');
  const brake = el('brake');
  const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
  const click = (name, fn) => el(name).addEventListener('click', fn);
  function options(car, row, keys) {
    const group = el(row).querySelector('[role=group]');
    return [...keys].map((key, i) => {
      const button = document.createElement('button');
      button.title = key.toUpperCase();
      button.setAttribute('aria-keyshortcuts', key);
      const name = document.createElement('span');
      if (car === 'A') {
        const rhythm = document.createElement('i');
        rhythm.setAttribute('aria-hidden', 'true');
        for (const _ of rhythms[i]) rhythm.append(document.createElement('i'));
        button.append(rhythm);
        name.textContent = bells[i];
      } else {
        name.textContent = String(i + 1);
      }
      button.append(name, document.createElement('small'));
      button.addEventListener('click', () => act(key));
      group.append(button);
      return button;
    });
  }
  const buttonsA = options('A', 'bells', dingKeys);
  const buttonsB = options('B', 'floors', floorKeys);
  guests.forEach((b, i) => {
    b.title = staff[b.dataset.guest].name + ' (' + guestKeys[i].toUpperCase() + ')';
    b.addEventListener('click', () => act(guestKeys[i]));
  });

  function result() {
    const won = game.phase === 'won';
    const floor = game.levels[0];
    el('outcome').textContent = won ? 'Treaty sealed' : game.failure.title;
    el('reason').textContent = won ?
      'Both doors opened on floor ' + floor + ' with the diplomats still inside.' : game.failure.reason;
    el('tally').textContent = game.trips + (game.trips === 1 ? ' test' : ' tests') + ' · ' + game.limit + ' kg left' +
      (game.braked ? ' · Brake used' : '');
    el('again').textContent = won ? 'New treaty' : 'Retry';
  }

  function update() {
    const g = game;
    const lobby = g.phase === 'lobby';
    const answer = g.phase === 'answer';
    const split = g.phase === 'split';
    root.dataset.view = g.phase;
    el('desk').hidden = g.done;
    el('result').hidden = !g.done;
    el('pause').disabled = g.done;
    el('readout').textContent = 'Car A: ' + (g.levels[0] || 'Lobby') + '. Car B: ' +
      (g.levels[1] || 'Lobby') + '. Limit: ' + g.limit + ' kg.';
    if (g.done) return result();
    const [message, hint] = instruction(g);
    el('status').textContent = message;
    el('hint').textContent = hint;
    for (const [i, li] of [...orders.children].entries()) {
      const finished = i < g.stop || (i === g.stop && ['matched', 'opening'].includes(g.phase));
      li.classList.toggle('et-met', finished);
      if (g.aboard && !finished && i === g.stop) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    }
    el('guests').hidden = g.aboard;
    el('delegates').hidden = !g.aboard;
    el('replay').disabled = el('notes').disabled = !answer;
    pressed(el('notes'), g.showNotes);
    for (const b of guests) {
      b.disabled = !lobby;
      pressed(b, g.guest === b.dataset.guest);
    }
    const show = !g.aboard || g.showNotes;
    for (const [i, b] of buttonsA.entries()) {
      b.disabled = !g.accepts('A');
      pressed(b, i === g.signal && (g.aboard || staff[g.guest].cars.includes('A')));
      b.lastChild.textContent = show && g.notes[i] ? ' → ' + g.notes[i] : '';
    }
    for (const [i, b] of buttonsB.entries()) {
      b.disabled = !g.accepts('B');
      pressed(b, i + 1 === g.floor && (g.aboard || staff[g.guest].cars.includes('B')));
      b.lastChild.textContent = show && g.notes.includes(i + 1) ? bells[g.notes.indexOf(i + 1)] : '';
    }
    el('board').hidden = g.aboard;
    el('board').disabled = !lobby;
    send.hidden = split;
    send.disabled = !g.canSend;
    const passenger = staff[g.guest];
    send.firstChild.textContent = g.aboard ? 'Send both' : 'Send ' + passenger.name;
    send.lastChild.textContent = '−' + (g.aboard ? stopCost : passenger.cost) + ' kg';
    send.classList.toggle('et-unsafe', !g.aboard && lobby &&
      (passenger.kg > g.limit || g.limit - passenger.cost < reserve));
    brake.hidden = !split;
    brake.disabled = !g.canBrake;
    el('reserve').hidden = !g.aboard;
    el('reserve').textContent = g.braked ? 'Brake used' :
      g.canBrake ? 'Brake ready · −6 kg' : 'Brake unavailable';
  }

  function request() {
    if (!frame && game && !blocked()) frame = requestAnimationFrame(animate);
  }

  function animate(now) {
    frame = 0;
    if (!game || blocked()) return;
    const phase = game.phase;
    const seconds = Math.ceil(game.duration - game.elapsed);
    if (stamp) game.step(Math.max(0, Math.min(.1, (now - stamp) / 1000)));
    stamp = now;
    if (phase !== game.phase) held.clear();
    if (phase !== game.phase || (game.phase === 'split' && seconds !== Math.ceil(game.duration - game.elapsed))) update();
    if (game.phase === 'split') brake.style.setProperty('--held', 100 * game.hold / holdTime + '%');
    bank.draw(game);
    const last = Math.max(game.changedAt, game.chime?.at ?? -2, game.lamp?.at ?? -2);
    const celebrating = game.phase === 'won' && !bank.reduce.matches && game.elapsed < 2.7;
    if (Number.isFinite(game.duration) || game.time - last < 1.6 || celebrating) request();
    else stamp = 0;
  }

  function start(shuffle = false) {
    if (shuffle) code = newCode(code);
    held.clear();
    stamp = 0;
    sound.clear();
    game = new Treaty(code, (type, value) => sound.play(type, value));
    orders.replaceChildren(...game.calls.map(call => {
      const li = document.createElement('li');
      li.textContent = call.floor ? 'Floor ' + call.floor : bells[call.signal];
      return li;
    }));
    el('foyer').hidden = true;
    el('hall').hidden = false;
    sound.play('switch');
    update();
    bank.resize();
    request();
  }

  function home() {
    if (game.phase === 'won') code = newCode(code);
    game = null;
    sound.clear();
    root.dataset.view = 'title';
    el('hall').hidden = true;
    el('foyer').hidden = false;
  }

  function act(key) {
    if (blocked()) return;
    if (key === 'm') return pressed(el('sound'), sound.toggle());
    if (key === '?') return help.showModal();
    if (!game || game.done) {
      if (key === ' ' || key === 'enter') start(game?.phase === 'won');
      else if (game && key === 'r') start();
      return;
    }
    if (key === 'p' || key === 'escape') return rest.showModal();
    if (key === 'r') return start();
    if (guestKeys.includes(key)) game.chooseGuest(guests[guestKeys.indexOf(key)].dataset.guest);
    else if (dingKeys.includes(key)) game.choose('A', dingKeys.indexOf(key));
    else if (floorKeys.includes(key)) game.choose('B', floorKeys.indexOf(key));
    else if (key === 'b') game.board();
    else if (key === ' ') game.send();
    else if (key === 'c') game.replay();
    else if (key === 'n' && game.phase === 'answer') game.showNotes = !game.showNotes;
    update();
    request();
  }

  click('sound', () => act('m'));
  click('info', () => act('?'));
  click('guide', () => act('?'));
  click('close', () => help.close());
  click('play', () => start());
  click('pause', () => act('p'));
  click('resume', () => rest.close());
  click('reset', () => start());
  click('restart', () => { rest.close(); start(); });
  click('leave', () => { rest.close(); home(); });
  click('send', () => act(' '));
  click('board', () => act('b'));
  click('notes', () => act('n'));
  click('replay', () => act('c'));
  click('again', () => start(game.phase === 'won'));
  click('home', home);

  function hold(id) {
    if (blocked() || game?.phase !== 'split' || !game.canBrake) return;
    held.add(id);
    game.brake(true);
  }

  function release(id) {
    if (held.delete(id) && !held.size) game?.brake(false);
  }

  brake.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    brake.setPointerCapture(e.pointerId);
    hold(e.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    brake.addEventListener(type, e => release(e.pointerId));
  }
  brake.addEventListener('contextmenu', e => e.preventDefault());

  // Remember how a dialog opened: Escape can change :focus-visible on close.
  function pointerFocus(e) {
    const b = e.target.closest('button');
    if (!b || !e.detail || b.closest('dialog')) return;
    const dialog = dialogs.find(d => d.open);
    if (dialog) dialog.addEventListener('close', () => b.blur(), { once: true });
    else b.blur();
  }
  root.addEventListener('click', pointerFocus);
  document.getElementById('history-trigger').addEventListener('click', pointerFocus);

  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || history.open || picker.open) return;
    const key = e.key.toLowerCase();
    if (rest.open || help.open) {
      if (e.repeat) return;
      if (key === 'p' && rest.open) rest.close();
      if (key === 'r' && rest.open) { rest.close(); start(); }
      if (key === '?' && help.open) help.close();
      return;
    }
    const activate = key === ' ' || key === 'enter';
    if (activate && e.target.closest?.('a,button') && e.target !== brake) return;
    if (!activate && !['escape', 'p', 'm', '?', 'r', 'h', 'c', 'n', 'b',
      ...guestKeys, ...dingKeys, ...floorKeys].includes(key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (key === 'h' || activate && e.target === brake) hold(e.code || key);
    else act(key);
  });
  window.addEventListener('keyup', e => release(e.code || e.key.toLowerCase()));

  function suspend() {
    held.clear();
    game?.brake(false);
    stamp = 0;
    sound.pause(blocked());
    request();
  }
  function interrupt() {
    if (game && !game.done && !dialogs.some(d => d.open)) rest.showModal();
    suspend();
  }
  window.addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', () => document.hidden ? interrupt() : suspend());
  for (const dialog of dialogs) {
    new MutationObserver(suspend).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  new ResizeObserver(() => { if (game) { bank.resize(); request(); } }).observe(el('bank'));
  bank.reduce.addEventListener('change', request);
  document.fonts.ready.then(request);
  el('play').disabled = false;
}
