import { LIMIT, Service } from './service.js';
import { Table, loadMap } from './table.js';
import { Carriage } from './sound.js';

const pad = n => String(n).padStart(2, '0');
const plural = (n, label) => n + ' ' + label + (n === 1 ? '' : 's');
const seconds = t => t.toFixed(t < LIMIT && t >= LIMIT - .05 ? 2 : 1);

function orders(s) {
  const { phase, iced } = s;
  if (phase === 'fold') {
    return ['Drag the red tab to the ring', iced ? 'Icing spilled! Finish the fold.' : 'Fold slowly or spill the birthday cake.', 'Hold to fold'];
  }
  if (phase === 'latch') {
    return iced ? ['Cake on the tracks!', 'Less grip. Brake earlier this time.', 'Iced rails']
      : ['Tracks joined', 'The signal will turn green.', 'Departing'];
  }
  if (phase === 'unload' || phase === 'turn') {
    return [plural(s.stop.passengers, 'passenger') + ' home!', 'Via ' + s.stop.via + '.', 'Ticket punched'];
  }
  if (phase === 'reverse') return ['Missed the stop', 'Backing up. Brake on green.', 'Reversing'];
  if (s.braking) {
    if (!s.speed) return ['Stopped short', 'Let go to roll again.', 'Release'];
    return ['Hold the crease', 'Keep pressing until the train stops.', 'Braking…'];
  }
  if (s.ready) return ['Brake now!', 'Hold the map to crease it.', 'Hold to brake'];
  if (s.progress > s.zone.to) return ['Past the signal', 'The train will back up.', 'Hold to brake'];
  return ['Wait for green', iced ? 'Iced rails. Brake earlier.' : 'Then hold the map to brake.', 'Hold to brake'];
}

function ticket(list, s) {
  list.replaceChildren(...s.itinerary.map((stop, i) => {
    const item = document.createElement('li');
    const punch = s.punches[i];
    item.className = punch ? 'rail-punched' : 'rail-missed';
    const name = document.createElement('strong');
    name.textContent = stop.station;
    if (punch) {
      const time = document.createElement('time');
      time.textContent = seconds(punch.time) + ' s';
      name.prepend(time);
    }
    const via = document.createElement('span');
    via.textContent = punch ? 'Via ' + punch.via : 'Not reached';
    const events = document.createElement('small');
    if (punch) {
      const notes = [punch.passengers + ' home', plural(punch.creases, 'crease')];
      if (punch.iced) notes.push('cake spill');
      if (punch.misses) notes.push(plural(punch.misses, 'reversal'));
      events.textContent = notes.join(' · ');
    }
    item.append(name, via, events);
    return item;
  }));
}

export async function mountRail(root) {
  const get = id => root.querySelector('#rail-' + id);
  const cover = get('cover'), board = get('board'), map = get('map'), run = get('run');
  const audio = get('audio'), pause = get('pause'), book = get('book');
  const hold = get('hold'), gauge = get('gauge'), message = get('orders');
  const name = get('name'), number = get('number'), time = get('time'), seats = get('seats');
  const result = get('ticket'), again = get('retry'), next = get('next');
  const sound = new Carriage();
  const arrows = new Set();
  let table, service, pointer, last, night = 1;
  const modals = [book, document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  const suspended = () => document.hidden || modals.some(dialog => dialog.open);
  const playing = () => service && !service.finished;

  function resetInput() {
    arrows.clear();
    pointer = null;
    service?.cancel();
    last = performance.now();
  }

  function updatePanel(s) {
    const remain = Math.ceil(LIMIT - s.elapsed - 1e-9);
    const clock = Math.floor(remain / 60) + ':' + pad(remain % 60);
    if (time.textContent !== clock) {
      time.textContent = clock;
      time.dataset.low = remain <= 10;
    }
    if (root.dataset.phase !== s.phase || name.textContent !== s.stop.station) {
      root.dataset.phase = s.phase;
      name.textContent = s.stop.station;
      number.textContent = 'Stop ' + (s.index + 1) + ' / 3';
      seats.textContent = s.home + ' / 6';
      gauge.hidden = s.phase !== 'ride' && s.phase !== 'reverse';
      hold.setAttribute('aria-disabled', s.phase !== 'ride' && s.phase !== 'fold');
      gauge.firstElementChild.style.left = s.zone.from / 1.15 * 100 + '%';
      gauge.firstElementChild.style.width = (s.zone.to - s.zone.from) / 1.15 * 100 + '%';
    }
    if (!gauge.hidden) gauge.lastElementChild.style.left = s.progress / 1.15 * 100 + '%';
    const [heading, detail, label] = orders(s);
    if (message.firstElementChild.textContent !== heading) message.firstElementChild.textContent = heading;
    if (message.lastElementChild.textContent !== detail) message.lastElementChild.textContent = detail;
    if (hold.firstElementChild.textContent !== label) hold.firstElementChild.textContent = label;
    const state = s.braking || s.assist ? 'down' : s.ready ? 'green' : 'up';
    if (hold.dataset.kind !== state) hold.dataset.kind = state;
  }

  function finish(s) {
    resetInput();
    root.dataset.phase = s.phase;
    run.hidden = pause.hidden = true;
    result.hidden = false;
    get('night').textContent = 'Night ' + pad(night);
    get('result').textContent = s.phase === 'won' ? 'Everyone home!' : 'Time’s up!';
    get('stats').textContent = s.home + ' of 6 home in ' + seconds(s.elapsed) + ' seconds';
    ticket(get('stops'), s);
    next.textContent = s.phase === 'won' ? 'Next night' : 'Try again';
    again.textContent = s.phase === 'won' ? 'Retry route' : 'Next night';
    get('result').focus({ preventScroll: true });
    result.scrollTop = 0;
  }

  function advance() {
    const now = performance.now();
    if (playing() && !suspended()) {
      service.advance((now - last) / 1000);
      if (service.finished) finish(service);
    }
    last = now;
  }

  function frame() {
    advance();
    if (!playing()) return;
    if (!suspended()) {
      updatePanel(service);
      table.draw(service, last);
      sound.follow(service);
    }
    requestAnimationFrame(frame);
  }

  function start(newNight = false) {
    if (!table) return;
    const running = playing();
    if (newNight) night++;
    resetInput();
    service = new Service(night, event => sound.cue(event));
    sound.lastRustle = 0;
    sound.chime(523);
    cover.hidden = result.hidden = true;
    run.hidden = pause.hidden = false;
    updatePanel(service);
    table.draw(service, performance.now());
    map.focus({ preventScroll: true });
    last = performance.now();
    if (!running) requestAnimationFrame(frame);
  }

  function guide(paused) {
    resetInput();
    get('how').textContent = paused ? 'Service paused' : 'How to play';
    get('return').textContent = playing() ? 'Resume' : 'Got it';
    get('reset').hidden = !playing();
    book.showModal();
    book.scrollTop = 0;
  }

  board.onclick = () => start();
  next.onclick = () => start(service.phase === 'won');
  again.onclick = () => start(service.phase !== 'won');
  pause.onclick = () => guide(true);
  get('guide').onclick = () => guide(false);
  get('return').onclick = () => book.close();
  get('reset').onclick = () => { book.close(); start(); };
  audio.onclick = () => {
    sound.toggle();
    audio.setAttribute('aria-pressed', sound.enabled);
    if (playing()) map.focus({ preventScroll: true });
  };
  const observer = new MutationObserver(resetInput);
  for (const dialog of modals) {
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', () => {
      if (playing() && !suspended()) map.focus({ preventScroll: true });
    });
  }
  window.addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', () => {
    resetInput();
    if (document.hidden && playing() && service.started && !modals.some(dialog => dialog.open)) guide(true);
  });

  function drag(event) {
    if (pointer?.id !== event.pointerId || !pointer.drag || service.phase !== 'fold') return;
    advance();
    if (!pointer) return;
    const p = table.point(event);
    service.pull({ x: p.x + pointer.x, y: p.y + pointer.y });
  }

  function down(event) {
    if (!playing() || pointer || event.button !== 0 || suspended()) return;
    advance();
    if (!playing() || !['fold', 'ride'].includes(service.phase)) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const drag = event.currentTarget === map && service.phase === 'fold';
    const p = table.point(event);
    pointer = { id: event.pointerId, drag, x: service.pin.x - p.x, y: service.pin.y - p.y };
    if (drag) service.pull(service.pin);
    else service.press(event.shiftKey);
  }

  function up(event) {
    if (pointer?.id !== event.pointerId) return;
    advance();
    if (event.type === 'pointerup') {
      drag(event);
      service.release();
    } else service.cancel();
    pointer = null;
  }

  for (const el of [map, hold]) {
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', drag);
    el.addEventListener('pointerup', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', event => event.preventDefault());
  }

  function steer(fast) {
    const p = table.direction(arrows.has('ArrowRight') - arrows.has('ArrowLeft'),
      arrows.has('ArrowDown') - arrows.has('ArrowUp'));
    service.steer(p.x, p.y, fast);
  }

  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || suspended()) return;
    const key = event.code;
    if (event.repeat) return;
    if (key === 'KeyM') { audio.click(); return; }
    if (key === 'Escape' && playing()) {
      event.preventDefault();
      guide(true);
      return;
    }
    if (key === 'KeyR' && service) { start(); return; }
    if (key === 'Space' && event.target !== hold && event.target.closest('button,a')) return;
    if (!playing()) {
      if (key === 'Space') {
        event.preventDefault();
        if (!cover.hidden) board.click();
        else next.click();
      }
      return;
    }
    if (key !== 'Space' && !key.startsWith('Arrow') && !(key === 'Enter' && event.target === hold)) return;
    event.preventDefault();
    advance();
    if (key.startsWith('Arrow')) {
      arrows.add(key);
      steer(event.shiftKey);
    } else service.press(event.shiftKey);
  });
  window.addEventListener('keyup', event => {
    if (!playing() || suspended()) return;
    advance();
    if (arrows.delete(event.code)) steer(event.shiftKey);
    if (event.code === 'Space' || event.code === 'Enter') service.release();
  });

  table = new Table(map, await loadMap());
  board.querySelector('span').textContent = 'All aboard';
  board.disabled = false;
}
