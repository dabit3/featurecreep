import { Machine, cabinets, STEP } from './machine.js';
import { loadArt, stage } from './scene.js';
import { controls, tap } from './controls.js';
import { ArcadeAudio } from './sound.js';

const misses = {
  slip: ['It opened!', 'Wait for the gold flash, then hold Grab before you fall.'],
  spent: ['Slippery paw!', 'Let go sooner. Try the first swing to the right.'],
  short: ['Back in the pile!', 'Hold on longer. Swing right to carry past the rim.'],
  rim: ['Caught the rim!', 'Push right as you catch the claw. Ride the swing a little longer.'],
  late: ['A swing too late!', 'Let go earlier, while you’re still moving right.'],
  far: ['Off the glass!', 'Let the swing slow down a little before you let go.'],
};
const labels = cabinets.map((cabinet, index) => ['I', 'II', 'III'][index] + '. ' + cabinet.name);

export async function mountTeddy(root) {
  const get = name => root.querySelector('#lt-' + name);
  const dialog = get('dialog');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sound = new ArcadeAudio();
  const view = stage(get('glass'), await loadArt());
  const action = get('action');
  const actionText = action.querySelector('span').firstChild;
  const cabinetName = get('cabinet').querySelector('b').firstChild;
  const cue = get('cue').appendChild(document.createTextNode(''));
  const help = get('instructions');
  const note = get('note');
  const headline = get('headline').firstChild;
  const story = get('story').firstChild;
  const grip = get('grip');
  const ready = [headline.data, story.data];
  let m = new Machine();
  let phase, guide = true, clear = false;
  let push = 0, regrip = false, pointer;
  let clock = 0, accumulated = 0, last = 0, drawn = 0;
  let opener, restorePointer;
  let gripPercent = 100;
  const external = () => history.open || games.open;
  const blocked = () => document.hidden || dialog.open || external();

  function feedback() {
    if (phase !== m.phase) {
      phase = m.phase;
      root.dataset.phase = phase;
      sound.play(phase);
      if (!m.active) input.clear();
      get('swing').hidden = !m.active;
      get('cabinet').hidden = m.active;
      get('signal').hidden = !m.active;
      grip.hidden = phase !== 'swing';
      note.hidden = m.active;
      if (!m.active) {
        const win = ['Going home!', m.index === cabinets.length - 1 ?
          'One coin, three claws, a friend for life.' : 'She saved you a seat in Dad’s car.'];
        [headline.data, story.data] = phase === 'won' ? win : misses[m.reason] || ready;
        cue.data = headline.data + ' ' + story.data;
      }
    }
    const safe = phase === 'swing' && m.shot.hit === 'chute';
    if (safe !== clear) {
      clear = safe;
      root.toggleAttribute('data-clear', safe && guide);
      if (safe && guide) sound.play('clear');
    }
    let label, tip;
    switch (phase) {
      case 'ready': label = 'Play last coin'; break;
      case 'miss': label = 'Try again'; break;
      case 'won': label = m.index === cabinets.length - 1 ? 'Play again' : 'Next cabinet'; break;
      case 'lower':
      case 'lift':
        label = m.paw ? 'Hold tight' : 'Grab';
        tip = m.paw ? 'Keep holding!' : input.down() ? 'Let go · wait for gold' :
          phase === 'lower' ? 'Wait for the claw to open…' : 'Get ready to hold Grab!';
        break;
      case 'opening':
        label = m.paw ? 'Hold tight' : 'Hold Grab!';
        tip = m.paw ? 'Keep holding!' : input.down() ? 'Lift and grab again!' : 'Now! Hold with one paw!';
        break;
      case 'swing': {
        const percent = Math.ceil(m.grip * 100);
        if (gripPercent !== percent) {
          gripPercent = percent;
          grip.style.setProperty('--grip', percent + '%');
        }
        label = regrip ? 'Hold Grab' : clear && guide ? 'Let go!' : 'Hold tight';
        if (regrip) tip = 'Hold Grab to keep swinging';
        else if (clear && guide) tip = 'Let go now!';
        else if (m.speed < 0 && m.t > m.cabinet.carry * .75) tip = 'Pump left, then right';
        else if (pointer === 'mouse' && !push) tip = 'Hold & drag right to swing';
        else tip = guide ? 'Swing right · release on mint' : 'Swing right · release near the top';
        break;
      }
      case 'flight':
      case 'bounce':
      case 'drop':
        label = 'In the air';
        tip = phase === 'drop' ? 'Down the chute!' : m.reason === 'slip' ? 'The claw let go!' :
          phase === 'bounce' ? 'Bounce!' : 'Here goes…';
        break;
    }
    if (label !== actionText.data) actionText.data = label;
    if (tip && tip !== cue.data) cue.data = tip;
  }

  function draw() {
    feedback();
    view.draw(m, clock, guide, reduced.matches);
  }

  function fresh(index, start) {
    input.clear();
    sound.pause(true);
    sound.pause(blocked());
    regrip = false;
    accumulated = 0;
    last = 0;
    phase = undefined;
    m = new Machine(index);
    cabinetName.data = labels[index];
    get('cabinet').setAttribute('aria-label', labels[index] + ' · Choose cabinet');
    if (start) m.press();
    draw();
  }

  function press(type) {
    pointer = type;
    if (phase === 'miss') fresh(m.index, true);
    else if (phase === 'won') fresh((m.index + 1) % cabinets.length, false);
    else {
      regrip = false;
      m.press();
      draw();
    }
  }

  function freeze() {
    if (m.phase === 'swing') regrip = true;
    else m.paw = false;
    input.clear();
    sound.pause(true);
    last = 0;
    feedback();
  }

  function resume() {
    last = 0;
    sound.pause(blocked());
    if (restorePointer && !blocked()) input.focus();
    restorePointer = false;
    opener = null;
    draw();
  }

  function panel(name, fromPointer) {
    if (dialog.open) {
      dialog.close();
      return;
    }
    opener = name;
    restorePointer = fromPointer;
    freeze();
    get('heading').textContent = { help: 'How to play', pause: 'Time out', cabinet: 'Pick a cabinet' }[name];
    help.hidden = name !== 'help';
    get('choices').hidden = name !== 'cabinet';
    for (const choice of root.querySelectorAll('[data-cabinet]')) {
      if (Number(choice.dataset.cabinet) === m.index) choice.setAttribute('aria-current', 'true');
      else choice.removeAttribute('aria-current');
    }
    get('prompt').hidden = name !== 'pause';
    get('prompt').textContent = regrip ? 'Hold Grab again after resuming. Your paw is safe.' :
      m.active ? 'The claw can wait.' : 'Your seat is saved.';
    get('resume').textContent = name === 'pause' ? 'Resume' : 'Back to the game';
    dialog.showModal();
    get('resume').focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  function command(name, fromPointer) {
    if (external()) return;
    if (name === 'sound') {
      sound.toggle();
      get('sound').setAttribute('aria-pressed', String(sound.enabled));
    } else if (dialog.open) {
      if (name === opener || name === 'pause') dialog.close();
      return;
    } else if (name === 'guide') {
      guide = !guide;
      get('guide').setAttribute('aria-pressed', String(guide));
      root.toggleAttribute('data-clear', clear && guide);
      draw();
    } else if (name === 'retry') {
      input.focus();
      fresh(m.index, true);
    } else {
      panel(name, fromPointer);
      return;
    }
    if (fromPointer && !blocked()) input.focus();
  }

  const input = controls(get, {
    blocked, external, command, press,
    push: value => { push = value; },
    release() { m.release(); draw(); },
    running: () => m.active,
    latched: () => m.paw,
  });

  for (const name of ['sound', 'guide', 'help', 'pause', 'cabinet', 'retry']) {
    tap(get(name), pointer => command(name, pointer));
  }
  for (const button of [get('close'), get('resume')]) tap(button, () => dialog.close());
  for (const button of root.querySelectorAll('[data-cabinet]')) {
    tap(button, () => {
      restorePointer = true;
      fresh(Number(button.dataset.cabinet), false);
      dialog.close();
    });
  }
  for (const button of [root.querySelector('.games-button'), document.querySelector('#history-trigger')]) {
    tap(button, pointer => {
      restorePointer = pointer;
      freeze();
    });
  }
  for (const modal of [dialog, history, games]) modal.addEventListener('close', resume);
  function background() {
    if (m.active && !external() && !dialog.open) panel('pause', true);
    else if (document.hidden) freeze();
  }
  window.addEventListener('blur', background);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) background();
    else if (!blocked()) resume();
  });

  const resize = new ResizeObserver(() => {
    view.resize();
    draw();
  });
  resize.observe(get('glass'));
  reduced.addEventListener('change', draw);
  action.disabled = false;
  fresh(0, false);
  function frame(now) {
    requestAnimationFrame(frame);
    if (blocked() || regrip) return;
    if (!m.active && (reduced.matches || now - drawn < 1000 / 30)) {
      if (reduced.matches) last = now;
      return;
    }
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    last = drawn = now;
    clock += dt;
    accumulated += dt;
    while (accumulated >= STEP) {
      const swinging = m.phase === 'swing';
      const angle = m.angle;
      m.tick(push);
      if (phase !== m.phase) feedback();
      if (swinging && angle * m.angle < 0) sound.play('whoosh');
      accumulated -= STEP;
    }
    draw();
  }
  requestAnimationFrame(frame);
}
