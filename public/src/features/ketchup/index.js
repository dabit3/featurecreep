import { advance, newOrder, primed, strike, target } from './order.js';
import { dinerView } from './view.js';
import { DinerSounds } from './audio.js';
import { bindButton, bindSmack, physicalKey, shortcut } from './controls.js';

function read(key) {
  try { return JSON.parse(localStorage.getItem('ketchup-physics:' + key)); } catch { return null; }
}
function store(key, value) {
  try { localStorage.setItem('ketchup-physics:' + key, JSON.stringify(value)); } catch { /* session only */ }
}

const results = {
  wave: ['Ketchup Wave!', 'Whole Diner Drenched', 'Too much pressure. Let the bottle settle after a squirt.'],
  missed: ['Missed Dog', 'Order Sent Back', 'A bare dog got away. Wait for “Now!” to let loose.'],
  double: ['Double Squirt!', 'Order Sent Back', 'Two squirts on one dog. Save the next one for a bare dog.'],
  won: ['Order Up!', '6/6 Clean', ''],
};
const focus = element => element.focus({ preventScroll: true });
const label = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};

function cue(s) {
  if (s.phase === 'ready') return ['start', 'Smack me!', 'Tap twice to prime. Once more over a dog.'];
  if (results[s.phase]) return ['done', '', results[s.phase][0]];
  if (s.jets.length && !s.jets[0].delivered) return ['pour', 'Glug!', 'Here it comes…'];
  if (s.time - s.feedbackAt < .57 && !s.pressure) {
    return ['land', s.feedback, s.jets.length ? 'Let the bottle settle…' : 'Get ready for the next dog.'];
  }
  if (primed(s)) {
    const dog = target(s);
    if (dog && !dog.hits) return ['serve', 'Now!', 'One light smack! Aim for the center.'];
    return ['wait', 'Steady…', 'Wait for the next bare dog.'];
  }
  if (s.pressure) return ['more', 'Again!', 'One more tap to prime the bottle.'];
  return ['prime', 'Smack!', 'Tap twice to prime. Once more over a dog.'];
}

export async function mountDiner(root) {
  const get = id => root.querySelector('#kp-' + id);
  const scene = root.querySelector('.kp-scene');
  const stamps = [...root.querySelectorAll('.kp-stamps i')];
  const status = root.querySelector('.kp-reader');
  const guide = get('guide');
  const result = get('result');
  const external = [document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  const triggers = [document.querySelector('#history-trigger'), root.querySelector('.games-button')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const held = new Map();
  const view = await dinerView(scene);
  const sound = new DinerSounds();
  sound.on = read('sound') === true;
  const records = { classic: read('classic'), rush: read('rush') };
  let s = newOrder();
  let last = 0, clock = 0, finish = 0, painted = 0;
  let keyboard = false, restore = scene;

  const ended = () => Boolean(results[s.phase]);
  const blocked = () => document.hidden || external.some(dialog => dialog.open) || guide.open;
  const recordKey = () => s.rush ? 'rush' : 'classic';
  function best() {
    const record = records[recordKey()];
    const mode = s.rush ? 'Lunch rush' : 'Classic';
    return mode + (Number.isFinite(record?.time) ?
      ' bests · ' + record.score + ' pts · ' + record.time.toFixed(2) + 's' :
      ' · Finish an order to set a record.');
  }

  function soundLabel() {
    get('sound').setAttribute('aria-pressed', String(sound.on));
    get('sound').title = sound.on ? 'Mute sound (M)' : 'Turn sound on (M)';
  }

  function toggleSound() {
    sound.on = !sound.on;
    store('sound', sound.on);
    soundLabel();
    if (sound.on && !blocked()) {
      sound.unlock();
      sound.play('clean');
    } else sound.silence();
    if (!keyboard && !blocked() && !result.open) focus(scene);
  }

  function update() {
    const [kind, call, tip] = cue(s);
    const phase = blocked() ? 'paused' : s.phase;
    if (root.dataset.phase !== phase) root.dataset.phase = phase;
    if (root.dataset.cue !== kind) {
      root.dataset.cue = kind;
      label(get('action'), call);
      label(get('tip'), tip);
      if (call) label(status, call + ' ' + (kind === 'land' ? s.served + ' of 6 sauced.' : tip));
    }
    label(get('time'), s.time.toFixed(1) + 's');
    label(get('score'), String(s.score));
    label(get('count'), String(s.served));
    stamps.forEach((stamp, i) => stamp.classList.toggle('kp-inked', Boolean(s.dogs[i].hits)));
  }

  function paint() {
    view.draw(s, clock, reduced.matches, finish);
  }

  function release() {
    held.clear();
    get('smack').classList.remove('kp-down');
    get('hard').classList.remove('kp-down');
  }

  function suspend() {
    release();
    last = 0;
    if (blocked()) sound.silence();
    update();
  }

  function restart(rush = s.rush) {
    restore = scene;
    if (result.open) result.close();
    if (guide.open) guide.close();
    sound.silence();
    finish = 0;
    s = newOrder(rush);
    label(get('check-name'), rush ? 'Lunch rush' : 'Order № 117');
    suspend();
    paint();
    focus(scene);
  }

  function showGuide(help) {
    if (blocked() || result.open) return;
    restore = keyboard && document.activeElement !== document.body ? document.activeElement : scene;
    label(get('guide-title'), help ? 'How to play' : 'Order paused');
    label(get('back'), help ? 'Got it' : 'Resume');
    label(get('record'), best());
    get('rules').hidden = !help;
    guide.showModal();
    guide.scrollTop = 0;
    suspend();
  }

  function showResult() {
    const [title, reason, note] = results[s.phase];
    const stats = s.score + ' pts · ' + s.time.toFixed(2) + 's';
    label(get('result-title'), title);
    label(get('reason'), reason);
    label(get('breakdown'), note ? note + '\n' + s.served + '/6 · ' + stats : stats);
    label(get('best'), best());
    label(get('switch'), s.rush ? 'Play classic' : 'Try lunch rush · 35% faster');
    release();
    result.showModal();
    result.scrollTop = 0;
  }

  function onSignal(name) {
    sound.play(name, name === 'clean' ? 1 + s.served / 16 : 1);
    if (name === 'won') {
      const key = recordKey();
      const record = records[key];
      records[key] = {
        time: Math.min(s.time, record?.time || Infinity),
        score: Math.max(s.score, record?.score || 0),
      };
      store(key, records[key]);
    }
  }

  function smack(hard) {
    if (blocked() || ended()) return;
    if (!keyboard || !document.activeElement.matches('#kp-smack, #kp-hard')) focus(scene);
    sound.unlock();
    if (s.phase === 'ready') last = performance.now();
    const pitch = 1 + .43 * s.pressure;
    const response = strike(s, hard);
    sound.play(response, response === 'wave' ? 1 : pitch);
    update();
    paint();
  }

  bindSmack(scene, () => smack(false));
  bindSmack(get('smack'), () => smack(false));
  bindSmack(get('hard'), () => smack(true));
  bindButton(get('sound'), toggleSound);
  bindButton(get('help'), () => showGuide(true));
  bindButton(get('pause'), () => showGuide(false));
  bindButton(get('back'), () => guide.close());
  bindButton(get('switch'), () => restart(!s.rush));
  for (const id of ['again', 'retry', 'restart']) bindButton(get(id), () => restart());
  guide.addEventListener('close', () => {
    if (guide.open) return;
    suspend();
    if (!blocked() && !result.open) focus(restore);
  });
  result.addEventListener('cancel', event => {
    event.preventDefault();
    restart();
  });
  external.forEach((dialog, i) => {
    let keyboardOpen = false;
    triggers[i].addEventListener('click', event => { keyboardOpen = !event.detail; }, true);
    new MutationObserver(suspend).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    dialog.addEventListener('close', () => {
      if (!blocked() && !result.open) focus(keyboardOpen ? triggers[i] : scene);
    });
  });

  document.addEventListener('pointerdown', () => { keyboard = false; }, true);
  document.addEventListener('keydown', event => {
    keyboard = true;
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing || external.some(d => d.open)) return;
    const action = shortcut(event);
    if (!action) return;
    const id = physicalKey(event);
    if (event.repeat || held.has(id)) {
      event.preventDefault();
      return;
    }
    if (action === 'light' && event.target.closest?.('a,button') &&
        [' ', 'Enter', 'Spacebar'].includes(event.key)) return;
    if (event.key === 'Escape' && (guide.open || result.open)) return;
    event.preventDefault();
    held.set(id, action);
    if (action === 'restart') restart();
    else if (action === 'sound') toggleSound();
    else if (result.open) return;
    else if (action === 'pause' || action === 'help') {
      if (guide.open) guide.close();
      else showGuide(action === 'help');
    } else if (!blocked() && !ended()) {
      get(action === 'hard' ? 'hard' : 'smack').classList.add('kp-down');
      smack(action === 'hard');
    }
  });
  document.addEventListener('keyup', event => {
    const id = physicalKey(event);
    const action = held.get(id);
    held.delete(id);
    if ((action === 'light' || action === 'hard') && ![...held.values()].includes(action)) {
      get(action === 'hard' ? 'hard' : 'smack').classList.remove('kp-down');
    }
  });
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', suspend);
  new ResizeObserver(() => { view.resize(); paint(); }).observe(scene);
  reduced.addEventListener('change', paint);

  function frame(now) {
    requestAnimationFrame(frame);
    if (blocked() || result.open) return;
    if (s.phase === 'ready' && (reduced.matches || now - painted < 1000 / 30)) return;
    const dt = last ? Math.max(0, Math.min(.1, (now - last) / 1000)) : 0;
    painted = last = now;
    clock += dt;
    if (ended()) finish += dt;
    else if (s.phase === 'playing') {
      advance(s, dt, onSignal);
      update();
    }
    paint();
    const delay = s.phase === 'wave' && !reduced.matches ? 1.44 : .52;
    if (ended() && finish >= delay) showResult();
  }
  soundLabel();
  update();
  paint();
  root.removeAttribute('aria-busy');
  requestAnimationFrame(frame);
}
