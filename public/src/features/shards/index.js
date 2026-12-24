import { FUSIONS, GRACE, Spire, ZENITH, clamp, names } from './spire.js';
import { Studio, loadArt } from './studio.js';
import { Harp } from './harp.js';
import { Controls } from './controls.js';

function read(key) {
  try { return localStorage.getItem('shards.' + key); } catch { return null; }
}

function save(key, value) {
  try { localStorage.setItem('shards.' + key, value); } catch { /* Private browsing */ }
}

function label(element, value) {
  if (element.textContent === String(value)) return;
  if (element.firstChild) element.firstChild.data = String(value);
  else element.textContent = value;
}

function angleText(degrees) {
  const direction = degrees < -.05 ? '← ' : degrees > .05 ? ' →' : '';
  const magnitude = Math.abs(degrees).toFixed(1) + '°';
  return degrees < 0 ? direction + magnitude : magnitude + direction;
}

// A second finger on a toolbar button during a drag may not synthesize a click.
function toolbar(button, callback) {
  button.addEventListener('touchend', event => {
    const { clientX, clientY } = event.changedTouches[0];
    if (!event.cancelable || !button.contains(document.elementFromPoint(clientX, clientY))) return;
    event.preventDefault();
    button.click();
  }, { passive: false });
  button.addEventListener('click', callback);
}

export async function mountShards(root) {
  const el = Object.fromEntries([...root.querySelectorAll('[id^="prsm-"]')].map(node => [node.id.slice(5), node]));
  const dialogs = [el.guide, document.querySelector('#history-dialog'), document.querySelector('#games-menu')];
  const blocked = () => document.hidden || dialogs.some(dialog => dialog.open);
  const studio = new Studio(el.studio, await loadArt());
  const harp = new Harp();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const format = new Intl.NumberFormat('en-US');
  let sound = read('sound') === 'on';
  let best = 0;
  let game = new Spire(onEvent);
  let phase = 'ready';
  let warningAt = 0, collapseTime = 0, messageUntil = 0, blockedUntil = 0;
  let lastFrame = performance.now();
  const playing = () => phase === 'playing' && !blocked() ? game : null;
  const controls = new Controls(root, studio, act, playing, blocked);

  function resize() {
    studio.resize(root.clientWidth, root.clientHeight, el.field.getBoundingClientRect());
    studio.draw(game, phase, 0, reduced.matches);
  }

  function updateAudio() {
    label(el.audio, sound ? 'Sound on' : 'Sound off');
    el.mute.setAttribute('aria-label', sound ? 'Turn sound off' : 'Turn sound on');
    el.mute.setAttribute('aria-pressed', String(sound));
    el.mute.title = el.mute.getAttribute('aria-label') + ' (M)';
  }

  function hint() {
    const side = game.load > 0 ? 'left' : 'right';
    if (game.phase === 'won') return 'Zenith reached';
    if (game.phase === 'lost') return 'Balance lost';
    if (game.critical) return 'Drop ' + side + ' to recover · ' + (GRACE - game.strain).toFixed(1) + ' s';
    if (game.time < blockedUntil) return 'Lane blocked · Move earlier';
    if (game.danger) return 'Leaning ' + (side === 'left' ? 'right' : 'left') + ' · Drop ' + side;
    if (game.settling > 0) return 'Holding steady…';
    if (game.time < messageUntil) return 'Rebalanced  +200';
    if (game.fusing > 0) return 'Chain reaction';
    if (game.endless) return 'Endless · Peak ' + game.peak + ' m';
    if (game.altitude >= ZENITH) return 'Match colors · ' + (FUSIONS - game.merges) + ' more to win';
    if (!game.turns) return 'Drop cyan on cyan to merge';
    if (game.turns <= 2) return 'Merge on the high side to shift the pull';
    return 'Reach ' + ZENITH + ' m with ' + FUSIONS + ' merges';
  }

  function hud() {
    best = Math.max(best, Number(read('best')) || 0);
    if (game.score > best) {
      best = game.score;
      save('best', best);
    }
    label(el.altitude, game.altitude);
    label(el.merges, game.merges);
    label(el.points, format.format(game.score));
    label(el.best, format.format(best));
    label(el.angle, angleText(game.gravity));
    el.needle.style.transform = 'rotate(' + (-game.gravity * 3.6) + 'deg)';
    el.load.style.left = clamp(50 + game.load * 41, 1, 99) + '%';
    root.dataset.stress = game.critical ? 'red' : game.danger ? 'amber' : 'safe';
    label(el.condition, game.critical ? 'Critical' : game.danger ? 'Leaning' : 'Balanced');
    [...el.charges.children].forEach((node, i) => node.classList.toggle('lit', i < game.merges));
    el.target.hidden = el.charges.hidden = el.quota.hidden = game.endless;
    [el.next, el.later].forEach((canvas, index) => {
      const tier = game.queue[index];
      studio.preview(canvas, [tier]);
      canvas.setAttribute('aria-label', names[tier]);
    });
    label(el.hint, hint());
    announce();
  }

  function announce() {
    if (!game.piece) return;
    const { lane, tier } = game.piece;
    const top = game.columns[lane].at(-1);
    const base = top === undefined ? 'empty' : names[top] || 'tier ' + (top + 1);
    label(el.live, names[tier] + ' above ' + base + ', lane ' + (lane + 1) + '. ' +
      game.altitude + ' meters, ' + game.merges + ' merges. ' + hint());
  }

  function onEvent(event, data) {
    studio.effect(event, data);
    harp.play(event, data?.tier, game.gravity);
    if (event === 'saved') messageUntil = game.time + 1.3;
    if (event === 'warning') warningAt = game.time + .71;
    if (event === 'land') blockedUntil = 0;
    if (event === 'lost') {
      collapseTime = reduced.matches ? 0 : .96;
      setPhase('falling');
    }
    if (event === 'won') setPhase('won');
  }

  function summary() {
    const failed = phase === 'lost', won = phase === 'won';
    const side = game.load > 0 ? 'right' : 'left';
    label(el.result, failed ? 'Spire collapsed' : won ? 'Zenith reached' : 'Paused');
    label(el.cause, failed ? 'Too much weight on the ' + side + '. Drop ' +
      (side === 'right' ? 'left' : 'right') + ' when the beam tips.' :
      won ? 'Your spire held steady. Keep climbing in endless mode.' :
        game.endless ? 'Endless mode · Keep the beam balanced.' : 'Reach 24 m with 5 merges and a balanced tower.');
    label(el.record, 'Peak ' + game.peak + ' m  ·  ' + game.merges + ' merges\n' +
      'Score ' + format.format(game.score) + '  ·  Best ' + format.format(best));
    el.reset.hidden = failed;
    label(el.again, failed ? 'Try again' : won ? 'Keep climbing' : 'Resume');
    label(el.live, el.result.textContent + '. ' + el.cause.textContent + ' ' + el.record.textContent);
    if (!blocked()) el.result.focus({ preventScroll: true });
  }

  function setPhase(next) {
    controls.clear();
    phase = root.dataset.phase = next;
    const intro = phase === 'ready';
    const active = phase === 'playing' || phase === 'falling';
    el.launch.hidden = el.intro.hidden = !intro;
    el.summary.hidden = active || intro;
    el.hud.hidden = !active;
    el.pause.hidden = phase !== 'playing';
    if (!el.summary.hidden) summary();
    if (phase === 'playing') {
      if (sound) harp.enable();
      el.studio.focus({ preventScroll: true });
      hud();
    } else if (phase === 'paused') harp.quiet();
    lastFrame = performance.now();
    resize();
  }

  function start() {
    harp.quiet();
    studio.reset();
    game = new Spire(onEvent);
    messageUntil = warningAt = blockedUntil = 0;
    setPhase('playing');
    harp.glass(0);
  }

  function resume() {
    if (phase === 'paused' || phase === 'won') {
      game.continue();
      setPhase('playing');
      harp.glass(1);
    } else if (phase !== 'playing') start();
  }

  function pause() {
    if (phase === 'playing') setPhase('paused');
  }

  function interrupt() {
    controls.clear();
    harp.quiet();
    pause();
  }

  function act(action) {
    if (blocked()) return;
    if (action === 'mute') {
      sound = !sound;
      save('sound', sound ? 'on' : 'off');
      if (sound && phase !== 'paused') {
        harp.enable();
        harp.glass(0);
      } else harp.quiet();
      updateAudio();
    } else if (action === 'help') {
      el.guide.showModal();
    } else if (action === 'pause') {
      if (phase === 'paused') resume();
      else pause();
    } else if (phase !== 'playing') {
      if (action === 'drop' || action === 'enter') resume();
    } else if (action === 'drop' || action === 'enter') {
      game.drop();
      hud();
    } else if (action === 'left' || action === 'right') {
      game.move(action === 'left' ? -1 : 1);
      announce();
    } else if (action === 'blocked') blockedUntil = game.time + .7;
    else if (action === 'down') controls.soft = .12;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = clamp((now - lastFrame) / 1000, 0, .1);
    lastFrame = now;
    if (blocked() || phase === 'paused' || phase === 'lost' ||
      (phase === 'ready' && reduced.matches)) return;
    if (phase === 'playing') {
      const { turns, merges } = game;
      game.advance(dt, controls.tick(dt));
      if (game.turns !== turns || game.merges !== merges) hud();
      if (game.phase === 'playing' && game.critical && game.time >= warningAt) {
        harp.play('warning');
        warningAt = game.time + .71;
      }
      label(el.hint, hint());
    } else if (phase === 'falling') {
      collapseTime -= dt;
      if (collapseTime <= 0) setPhase('lost');
    }
    studio.draw(game, phase, dt, reduced.matches);
  }

  toolbar(el.mute, () => act('mute'));
  toolbar(el.help, () => act('help'));
  toolbar(el.pause, pause);
  el.learn.addEventListener('click', () => act('help'));
  el.close.addEventListener('click', () => el.guide.close());
  el.guide.addEventListener('click', event => {
    if (event.target !== el.guide) return;
    const { left, top, right, bottom } = el.guide.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) el.guide.close();
  });
  el.start.addEventListener('click', start);
  el.reset.addEventListener('click', start);
  el.again.addEventListener('click', resume);
  const observeDialog = new MutationObserver(() => { if (blocked()) interrupt(); });
  dialogs.forEach(dialog => observeDialog.observe(dialog, { attributes: true, attributeFilter: ['open'] }));
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt(); });
  window.addEventListener('blur', interrupt);
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  observer.observe(el.field);
  reduced.addEventListener('change', resize);
  studio.preview(el.tiers, [0, 1, 2, 3, 4]);
  updateAudio();
  setPhase('ready');
  el.start.disabled = false;
  requestAnimationFrame(frame);
}
