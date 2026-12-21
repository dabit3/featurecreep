import { GOALS, ROUNDS, Shootout, clamp, heldTravel } from './match.js';
import { loadArt, Pitch, sight } from './pitch.js';
import { Terrace } from './sound.js';

const movement = {
  a: ['left', -1], d: ['left', 1], arrowleft: ['right', -1], arrowright: ['right', 1],
};
const dives = { arrowleft: -1, a: -1, arrowdown: 0, s: 0, arrowright: 1, d: 1 };
const laneName = lane => ['Left', 'Stay', 'Right'][lane + 1];
const results = {
  save: ['Saved!', 'Your turn to shoot'],
  late: ['Too late', 'Dive earlier on a wide goal'],
  conceded: ['Conceded', 'They found the net'],
  goal: ['Goal!', 'Past the keeper'],
  blocked: ['Stopped', 'Their keeper got a glove on it'],
  frame: ['Off the frame', 'Just inches away'],
  wide: ['Missed', 'Outside the posts'],
};

function prompt(m) {
  switch (m.phase) {
    case 'set': return ['Set the posts', m.posts.width < 3
      ? 'Tight squeeze. Widen for a clear shot.' : 'Narrow to save. Widen to score.'];
    case 'signal': return ['Other end', 'Their keeper copies your ' + m.goal.width.toFixed(2) + ' m goal'];
    case 'read': return m.choice === null
      ? [m.lane === 0 ? 'Stay put' : 'Dive ' + laneName(m.lane), 'Tap the orange target or choose below']
      : ['Committed', laneName(m.choice)];
    case 'aim':
      if (m.posts.width >= 3) return ['Your kick', 'Shoot when the sight turns lime'];
      return ['Your kick', m.round === ROUNDS
        ? 'Tight angle. Take your last shot.' : 'No gap? Shoot, then widen next round.'];
    case 'run': return ['Run-up', 'Shot locked'];
    case 'flight': return [m.defending ? 'Their kick' : 'Your kick', ''];
    case 'result': return results[m.outcome];
    default: return ['', ''];
  }
}

export async function mountPenalties(root) {
  const el = id => root.querySelector('#pen-' + id);
  const canvas = el('pitch');
  const sheet = el('sheet');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const sound = new Terrace();
  const held = new Map();
  const nudgeButtons = [...root.querySelectorAll('[data-post]')];
  const laneButtons = [...root.querySelectorAll('[data-lane]')];
  const otherMenu = () => history.open || games.open;
  const frozen = () => !m || m.finished || sheet.open || otherMenu() || document.hidden;
  let m, pitch, art, drag, lastFrame, frameId;
  let moved = -100, rattle = -100;
  let modal = null;

  function display(id, value) {
    const label = el(id);
    if (label.textContent !== String(value)) label.textContent = value;
  }

  function soundButton() {
    const button = el('audio');
    button.setAttribute('aria-pressed', String(sound.enabled));
    button.querySelector('span').textContent = sound.enabled ? 'Sound on' : 'Sound off';
  }

  function toggleSound() {
    sound.toggle();
    soundButton();
    sound.play('signal', m ? m.posts.frequency : 220);
    if (m) canvas.focus({ preventScroll: true });
  }

  function release(id) {
    const hold = held.get(id);
    held.delete(id);
    if (hold && ![...held.values()].some(entry => entry.button === hold.button)) {
      hold.button.classList.remove('pen-down');
    }
  }

  function clear() {
    for (const id of held.keys()) release(id);
    drag = null;
    canvas.style.cursor = '';
  }

  function slide(side, value) {
    const last = m.goal[side];
    m.slide(side, value);
    if (last === m.goal[side]) return;
    moved = m.time;
    if (m.time - rattle > .103) {
      rattle = m.time;
      sound.play('slide');
    }
  }

  function hold(id, button) {
    if (frozen() || m.phase !== 'set' || held.has(id)) return;
    const side = button.dataset.post;
    const direction = Number(button.dataset.nudge);
    held.set(id, { side, direction, button, start: m.time });
    button.classList.add('pen-down');
    slide(side, m.goal[side] + .12 * direction);
  }

  function meter() {
    const goal = m.phase === 'signal' ? m.echo : m.posts;
    display('width', goal.width.toFixed(2) + ' m');
    display('pitch-note', '♫ ' + m.posts.note);
    const left = clamp(pitch.v.x(goal.center), 78, pitch.v.w - 78) + 'px';
    if (el('meter').style.left !== left) el('meter').style.left = left;
  }

  function update() {
    root.dataset.phase = m.phase;
    const [title, detail] = prompt(m);
    display('phase', title);
    display('instruction', detail);
    display('round', m.round);
    display('saves', m.saves);
    display('goals', m.goals);
    display('quota', m.goals >= GOALS ? '✓' : '/' + GOALS);
    display('live', 'Round ' + m.round + '. ' + title + '. ' + detail);
    root.toggleAttribute('data-bad', m.phase === 'result' && !['save', 'goal'].includes(m.outcome));
    el('adjust').hidden = m.phase !== 'set';
    el('defend').hidden = m.phase !== 'read' && !(m.defending && m.phase === 'flight');
    el('shoot').hidden = m.phase !== 'aim';
    for (const button of laneButtons) {
      button.classList.toggle('pen-down', m.choice === Number(button.dataset.lane));
    }
    for (let i = 0; i < ROUNDS; i++) {
      el('gloves').children[i].className = m.saves > i ? 'pen-good' : '';
      el('balls').children[i].className = i >= m.scores.length ? '' : m.scores[i] ? 'pen-good' : 'pen-miss';
    }
    meter();
  }

  function draw() {
    pitch.draw(m, drag?.side, moved);
    if (m.phase === 'set' || m.phase === 'signal') {
      meter();
      const next = prompt(m)[1];
      display('instruction', next);
    }
    if (m.phase === 'aim') el('strike').toggleAttribute('data-clear', m.aim.verdict === 'goal');
  }

  function resize() {
    if (!m) return;
    clear();
    pitch.resize();
    root.style.setProperty('--meter-y', Math.round(pitch.v.top - pitch.v.goalHeight * .084) + 'px');
    meter();
    draw();
  }

  function loop(now) {
    frameId = null;
    if (frozen()) return;
    const dt = clamp((now - lastFrame) / 1000, 0, .075);
    lastFrame = now;
    for (const { side, direction, start } of held.values()) {
      const travel = heldTravel(m.time - start, dt);
      if (travel) slide(side, m.goal[side] + travel * direction);
    }
    const phase = m.phase;
    m.tick(dt);
    if (phase !== m.phase) {
      clear();
      update();
      if (m.phase === 'read') sound.play('whistle');
      if (m.phase === 'flight') sound.play('strike');
      if (m.phase === 'result') {
        sound.play(m.outcome);
        sound.play(['save', 'goal'].includes(m.outcome) ? 'roar' : 'groan');
      }
      if (m.finished) {
        sound.play('whistle');
        openSheet('full');
        return;
      }
    }
    draw();
    frameId = requestAnimationFrame(loop);
  }

  function resume() {
    if (frozen()) return;
    canvas.focus({ preventScroll: true });
    lastFrame = performance.now();
    if (frameId == null) frameId = requestAnimationFrame(loop);
  }

  function closeSheet() {
    modal = null;
    sheet.close();
    resume();
  }

  function start() {
    if (!art) return;
    clear();
    moved = rattle = -100;
    sound.start();
    soundButton();
    sound.reset();
    sound.play('whistle');
    m = new Shootout();
    root.dataset.screen = 'play';
    for (const id of ['photo', 'cover']) el(id).hidden = true;
    for (const id of ['pitch', 'score', 'meter', 'controls', 'help', 'pause']) el(id).hidden = false;
    pitch ||= new Pitch(canvas, art);
    resize();
    update();
    closeSheet();
  }

  function title() {
    clear();
    sound.reset();
    m = null;
    root.dataset.screen = 'title';
    for (const id of ['photo', 'cover']) el(id).hidden = false;
    for (const id of ['pitch', 'score', 'meter', 'controls', 'help', 'pause']) el(id).hidden = true;
    closeSheet();
    el('start').focus({ preventScroll: true });
  }

  function openSheet(type) {
    clear();
    modal = type;
    const rules = type === 'rules';
    const full = type === 'full';
    const conceded = full && m.saves < ROUNDS;
    if (!full) sound.reset();
    el('rules').hidden = !rules;
    el('summary').hidden = rules;
    display('kicker', rules ? 'Match guide' : full ? 'Full time' : 'Time out');
    display('sheet-title', rules ? 'How to play' : !full ? 'Paused' : m.won ? 'You win!' : conceded ? 'They scored' : 'Not enough goals');
    if (!rules) {
      const score = m.saves + ' of ' + ROUNDS + ' saves · ' + m.goals + ' ' + (m.goals === 1 ? 'goal' : 'goals');
      const tip = m.won ? ' You held a clean sheet!' : conceded
        ? ' Narrow the goal or commit earlier.' : ' Widen the posts to score ' + GOALS + '.';
      display('summary', score + (full ? '.' + tip : ' so far.'));
    }
    display('primary', full ? m.won ? 'Play again' : 'Retry' : m ? 'Resume' : 'Kick off');
    display('secondary', full || !m ? 'Back to title' : 'Restart');
    el('primary').disabled = !art;
    if (!sheet.open) sheet.showModal();
    el('rules').scrollTop = 0;
    sheet.scrollTop = 0;
  }

  function pause() {
    if (m && !m.finished && !sheet.open && !otherMenu()) openSheet('pause');
  }

  function action() {
    if (frozen()) return;
    if (m.phase === 'set') {
      clear();
      m.lock();
      sound.play('signal', m.goal.frequency);
    } else if (m.phase === 'aim') m.shoot();
    else return;
    canvas.focus({ preventScroll: true });
    update();
    draw();
  }

  function dive(side) {
    if (frozen()) return;
    m.dive(side);
    update();
  }

  function nearest(x, y) {
    const v = pitch.v;
    if (y < v.top - 17 || y > v.base + 29 || Math.abs(x - v.w / 2) > v.span / 2 + 28) return;
    return x < v.x(m.goal.center) ? 'left' : 'right';
  }

  canvas.addEventListener('pointerdown', e => {
    if (frozen() || e.button !== 0) return;
    const v = pitch.v;
    if (m.phase === 'set' && !drag) {
      const side = nearest(e.clientX, e.clientY);
      if (!side) return;
      const offset = e.clientX - v.x(m.goal[side]);
      drag = { side, id: e.pointerId, offset: Math.abs(offset) < 26 ? offset : 0 };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
      if (!drag.offset) slide(side, (e.clientX - v.w / 2) / v.unit);
    } else if (m.defending && (m.phase === 'read' || m.phase === 'flight')) {
      const { x, y, radius } = sight(v, m.target);
      const near = Math.hypot(e.clientX - x, e.clientY - y) < Math.max(30, radius * 1.7);
      const dx = (e.clientX - v.x(m.goal.center)) / v.unit;
      dive(near ? m.lane : Math.abs(dx) < .85 ? 0 : Math.sign(dx));
    } else if (m.phase === 'aim') action();
  });

  canvas.addEventListener('pointermove', e => {
    if (frozen() || m.phase !== 'set') return;
    if (!drag) canvas.style.cursor = nearest(e.clientX, e.clientY) ? 'ew-resize' : '';
    if (drag?.id !== e.pointerId) return;
    const v = pitch.v;
    slide(drag.side, (e.clientX - drag.offset - v.w / 2) / v.unit);
  });

  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(event, e => {
      if (drag?.id === e.pointerId) {
        drag = null;
        canvas.style.cursor = '';
      }
      release(e.pointerId);
    });
  }

  for (const button of nudgeButtons) {
    button.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      hold(e.pointerId, button);
    });
    button.addEventListener('click', e => {
      if (e.detail || frozen()) return;
      hold('click', button);
      release('click');
    });
  }
  // Take timed shots on first contact, not when the finger leaves the screen.
  function timedPress(button, press) {
    button.addEventListener('pointerdown', e => {
      if (e.button === 0) press();
    });
    button.addEventListener('click', e => {
      if (!e.detail) press();
    });
  }
  for (const button of laneButtons) timedPress(button, () => dive(Number(button.dataset.lane)));
  for (const id of ['gloves', 'balls']) {
    for (let i = 0; i < ROUNDS; i++) el(id).append(document.createElement('i'));
  }
  el('lock').addEventListener('click', action);
  timedPress(el('strike'), action);
  for (const id of ['help', 'guide']) el(id).addEventListener('click', () => openSheet('rules'));
  el('start').addEventListener('click', start);
  el('pause').addEventListener('click', pause);
  el('audio').addEventListener('click', toggleSound);
  el('primary').addEventListener('click', () => m && !m.finished ? closeSheet() : start());
  el('secondary').addEventListener('click', () => m && !m.finished ? start() : title());
  sheet.addEventListener('cancel', e => {
    e.preventDefault();
    if (modal === 'full') title();
    else closeSheet();
  });

  window.addEventListener('keydown', e => {
    if (otherMenu() || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented) return;
    const key = e.key.toLowerCase();
    if ((key === ' ' || key === 'enter') && e.target.closest?.('button, a')) return;
    if (key === 'm' && !sheet.open) {
      if (!e.repeat) toggleSound();
      return;
    }
    if (key === 'r' && m) {
      if (!e.repeat) start();
      return;
    }
    if (sheet.open) {
      if (!e.repeat && ((key === 'p' && modal === 'pause') || (key === '?' && modal === 'rules'))) closeSheet();
      return;
    }
    if (key === '?' && !e.repeat) return openSheet('rules');
    if (key === 'p' || key === 'escape') {
      if (!e.repeat && m) {
        e.preventDefault();
        pause();
      }
      return;
    }
    if (key === ' ' || key === 'enter') {
      e.preventDefault();
      if (!e.repeat) m ? action() : start();
      return;
    }
    if (frozen()) return;
    if (m.phase === 'set' && Object.hasOwn(movement, key)) {
      e.preventDefault();
      if (e.repeat) return;
      const [side, direction] = movement[key];
      hold(e.code || key, nudgeButtons.find(b => b.dataset.post === side && Number(b.dataset.nudge) === direction));
    } else if (m.defending && Object.hasOwn(dives, key)) {
      e.preventDefault();
      if (!e.repeat) dive(dives[key]);
    }
  });
  window.addEventListener('keyup', e => release(e.code || e.key.toLowerCase()));
  window.addEventListener('resize', resize);
  window.addEventListener('blur', () => { clear(); pause(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else resume();
  });
  const menus = new MutationObserver(() => {
    clear();
    sound.reset();
    if (!otherMenu()) resume();
  });
  for (const menu of [games, history]) menus.observe(menu, { attributes: true, attributeFilter: ['open'] });
  soundButton();
  art = await loadArt();
  el('start').disabled = false;
  el('primary').disabled = false;
}
