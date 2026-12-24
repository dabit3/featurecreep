import { CameraAudio } from './audio.js';
import { controls, taps } from './controls.js';
import { cameraArt, Film } from './film.js';
import { Panorama, cue, dash, shoots, verdict } from './scan.js';

const headings = { place: 'Photo shoots', pause: 'Scan paused', help: 'How to play' };
const key = shoot => 'panorama-dachshund:' + shoot.art;
function bestLength(shoot) {
  try { return Number(localStorage.getItem(key(shoot))) || 0; }
  catch { return 0; }
}

export async function mountPanorama(root) {
  const get = name => document.getElementById('pd-' + name);
  const games = document.getElementById('games-menu');
  const history = document.getElementById('history-dialog');
  const dialog = get('dialog');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const external = () => games.open || history.open || document.hidden;
  const blocked = () => external() || dialog.open;
  const art = await cameraArt();
  const film = new Film(get, art);
  const audio = new CameraAudio();
  const best = shoots.map(bestLength);
  // Replacing a meter's child each frame invalidates the collection's
  // body:has() selectors. Keep the text nodes in place throughout a scan.
  const lengthText = get('length').firstChild;
  const legsText = get('legs').firstChild;
  const noseText = get('nose').firstChild;
  let index = 0;
  let shot;
  let last;
  let mode;
  let speed = 0;
  let guide = true;
  let panel;
  let backToFinder = false;
  const running = () => mode === 'scanning';
  const input = controls(get, { change, run, running, external });

  function setMode(next) {
    mode = next;
    root.dataset.mode = mode;
    get('pause').disabled = !running();
    film.layout(next);
  }

  function updateBest() {
    get('best').textContent = best[index] ? best[index] + ' cm' : '—';
  }

  function reset(newIndex, ready) {
    input.clear();
    audio.silence(blocked());
    index = newIndex;
    shot = new Panorama(shoots[index], art.poses);
    root.removeAttribute('data-win');
    get('retry').classList.remove('pd-gold');
    get('location').textContent = shot.shoot.name;
    get('goal').textContent = 'Goal: ' + shot.shoot.goal + '+ cm';
    get('target').textContent = '/ ' + shot.shoot.goal;
    updateBest();
    film.reset(index, shot);
    setMode(ready ? 'ready' : 'scanning');
    if (ready) {
      film.postcard();
      film.idle(0);
    } else {
      paint();
      audio.shutter();
    }
    last = performance.now();
  }

  function finish() {
    setMode('result');
    input.clear();
    root.dataset.win = String(shot.won);
    get('next').hidden = !shot.won || index === shoots.length - 1;
    get('retry').classList.toggle('pd-gold', get('next').hidden);
    const [title, advice] = verdict(shot);
    get('result').textContent = title;
    get('advice').textContent = advice;
    get('caption').textContent = shot.shoot.name + ' · ' + shot.length + ' cm';
    if (shot.complete && shot.length > best[index]) {
      best[index] = shot.length;
      try { localStorage.setItem(key(shot.shoot), String(shot.length)); }
      catch { /* Private browsing still keeps the session record. */ }
      updateBest();
    }
    audio.develop(shot.won);
  }

  function paint() {
    film.develop(shot);
    const message = guide ? cue(shot, speed)
      : (shot.pace === dash ? 'Fast pan' : shot.shoot.pan + ' pan');
    const call = get('call');
    if (message !== call.textContent) call.textContent = message;
    call.classList.toggle('pd-urgent', message.includes('!') && !shot.nose);
    root.classList.toggle('pd-fast', shot.pace === dash);
    const legs = shot.legs.length;
    const length = String(shot.length);
    if (lengthText.data !== length) lengthText.data = length;
    if (legsText.data !== String(legs)) legsText.data = legs;
    const nose = shot.nose ? 'In!' : shot.done ? 'Cut' : '—';
    if (noseText.data !== nose) noseText.data = nose;
    get('nose').classList.toggle('pd-ok', shot.nose);
    get('legs').classList.toggle('pd-ok', legs === 4);
    get('length').classList.toggle('pd-ok', shot.length >= shot.shoot.goal);
  }

  function tick(now) {
    if (running() && !blocked() && last !== null) {
      // Don't let a stalled tab skip an entire reaction window.
      shot.advance(Math.min(120, Math.max(0, now - last)) / 1000, speed, film.expose);
      if (shot.done) finish();
      else audio.sweep(shot);
      paint();
    }
    last = now;
  }

  // Expose up to the input edge at the old speed, even between two frames.
  function change(value) {
    if (value === speed) return;
    if (running()) tick(performance.now());
    speed = running() ? value : 0;
  }

  function suspend() {
    last = null;
    input.clear();
    audio.silence(blocked());
  }

  function open(kind, pointer) {
    panel = kind;
    backToFinder = pointer;
    get('heading').textContent = headings[kind];
    get('manual').hidden = kind !== 'help';
    get('rest').hidden = kind !== 'pause';
    get('options').hidden = kind !== 'place';
    get('resume').textContent = running() ? 'Resume' : 'Back to camera';
    if (kind === 'place') {
      [...get('options').children].forEach((button, i) => {
        button.setAttribute('aria-current', String(i === index));
        button.querySelector('small').textContent = shoots[i].pan + ' · ' + shoots[i].goal + ' cm' +
          (best[i] ? ' · Best ' + best[i] : '');
      });
    }
    dialog.showModal();
    suspend();
  }

  function run(action, pointer) {
    if (external()) return;
    if (dialog.open) {
      if (panel === action) return dialog.close();
      if (action !== 'retry' && action !== 'sound') return;
      if (action === 'retry') dialog.close();
    }
    if (action === 'pause' && !running()) return;
    if (Object.hasOwn(headings, action)) return open(action, pointer);
    if (action === 'start' && running()) return;
    if (action === 'guide') {
      guide = !guide;
      get('guide').setAttribute('aria-pressed', String(guide));
      root.classList.toggle('pd-unassisted', !guide);
    } else if (action === 'sound') {
      audio.toggle();
      get('sound').setAttribute('aria-pressed', String(audio.enabled));
    } else if (action === 'save') {
      film.save(shot.shoot);
    } else {
      reset(action === 'next' ? index + 1 : index, false);
      input.focus();
    }
    if (pointer && !dialog.open) input.focus();
  }

  for (const name of ['guide', 'help', 'sound', 'pause', 'place', 'start', 'retry', 'save', 'next']) {
    taps(get(name), pointer => run(name, pointer));
  }
  for (const [i, shoot] of shoots.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    const thumb = art.places[i].cloneNode();
    thumb.alt = '';
    const label = document.createElement('span');
    label.append(shoot.name, document.createElement('small'));
    button.append(thumb, label);
    taps(button, () => {
      dialog.close();
      reset(i, true);
      input.focus();
    });
    get('options').append(button);
  }
  taps(get('close'), () => dialog.close());
  taps(get('resume'), () => dialog.close());
  dialog.addEventListener('close', () => {
    suspend();
    if (backToFinder && !blocked()) input.focus();
  });
  for (const [button, menu] of [[root.querySelector('.games-button'), games],
    [document.getElementById('history-trigger'), history]]) {
    let fromPointer;
    taps(button, pointer => { fromPointer = pointer; });
    button.addEventListener('click', suspend);
    menu.addEventListener('close', () => {
      suspend();
      if (fromPointer && !blocked()) input.focus();
    });
  }
  document.addEventListener('visibilitychange', suspend);
  window.addEventListener('blur', () => {
    if (running() && !blocked()) open('pause', true);
    else suspend();
  });
  new ResizeObserver(() => {
    film.layout(mode);
    if (mode !== 'ready') paint();
  }).observe(get('finder'));
  motion.addEventListener('change', () => {
    if (mode === 'ready') film.idle(0);
  });

  function frame() {
    const now = performance.now();
    if (running() && !blocked()) tick(now);
    if (mode === 'ready' && !blocked() && !motion.matches) film.idle(now / 1000);
    requestAnimationFrame(frame);
  }
  reset(0, true);
  get('start').disabled = false;
  requestAnimationFrame(frame);
}
