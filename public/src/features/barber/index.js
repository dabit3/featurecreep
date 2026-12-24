import { activate, wireControls } from './controls.js';
import { animals } from './garden.js';
import { clockTime, morningLength, Morning } from './morning.js';
import { artwork, Courtyard } from './paint.js';
import { GardenSound } from './sound.js';

const sheets = {
  help: ['How to play', '', 'Back to the garden'],
  pause: ['Morning paused', 'The sun will wait for you.', 'Resume'],
  burned: ['Caught in sunlight', 'Your shears left the cool shadow. Try this animal again before noon.', 'Retry animal'],
  stranded: ['A bridge is gone', 'You cut off a branch. Restore the bridge and trim its outer tips first.', 'Undo snip'],
  noon: ['High noon', 'The last patch of shade has vanished underfoot.', 'Try again'],
  won: ['A garden in bloom', '', 'Play again'],
};
const initial = 'Snip the gold buds in the shadow. Start at the outer tips.';

export async function mountBarber(section) {
  const $ = name => section.querySelector(name);
  const field = $('.sb-field');
  const canvas = $('canvas');
  const dialog = $('#sb-dialog');
  const history = document.querySelector('#history-dialog');
  const games = document.querySelector('#games-menu');
  const court = new Courtyard(canvas, await artwork());
  const sound = new GardenSound();
  const game = new Morning(event);
  const external = () => history.open || games.open || document.hidden;
  const blocked = () => external() || dialog.open;
  const focusPlay = () => field.focus({ preventScroll: true });
  const input = wireControls(field, game, court, { run, menu: () => dialog.open, external, blocked, note });
  const buttons = new Map();
  const clock = $('.sb-clock');
  const time = $('#sb-time');
  const tip = $('#sb-note');
  const arc = $('.sb-court');
  const buds = $('.sb-buds');
  const stamps = [...section.querySelectorAll('.sb-stamps li')];
  let panel = null;
  let restoreField = false;
  let hint = false;
  let advice = '';
  let adviceUntil = 0;
  let last = performance.now();
  let lastDraw = 0;
  let lastHover;
  let dirty = true;
  let reveal = 0;

  function event(type, bud) {
    court.effect(type, bud);
    sound.play(type);
    if (type === 'edge') note('Sunlight! Turn back into the shadow.');
    if (type === 'approach') note('Moving to the nearest bud. Snip again to cut.');
    if (type === 'undo') note('Shade restored. Trim the farthest tip first.');
    if (['cut', 'next', 'complete'].includes(type)) advice = '';
    if (['complete', 'burn', 'stranded', 'bell'].includes(type)) input.reset();
    if (type === 'complete' || type === 'stranded') reveal = court.motion.matches ? 0 : .65;
    if (type !== 'edge' && type !== 'approach') refresh();
  }

  function note(message) {
    advice = message;
    adviceUntil = performance.now() + 3000;
  }

  function show(kind, fromPlay = true) {
    input.reset();
    panel = kind;
    restoreField = fromPlay;
    const [heading, message, label] = sheets[kind];
    $('#sb-heading').textContent = heading;
    $('#sb-message').textContent = kind === 'won' ?
      'Fox, swan and elephant, all shaped by ' + clockTime(game.elapsed) + ' AM.' : message;
    $('#sb-guide').hidden = kind !== 'help';
    $('#sb-return').textContent = label;
    $('#sb-again').hidden = !['pause', 'burned', 'stranded'].includes(kind);
    if (kind === 'help' || kind === 'pause') sound.quiet(true);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  function close() {
    panel = null;
    dialog.close();
    if (restoreField) focusPlay();
    last = performance.now();
    sound.quiet(external());
  }

  function resume() {
    const result = panel;
    close();
    if (result === 'stranded') game.undo();
    if (result === 'burned') {
      game.load(game.stage);
      advice = '';
      court.flashes = [];
    }
    if (result === 'noon' || result === 'won') restart();
    refresh();
  }

  function restart() {
    if (dialog.open) close();
    game.restart();
    advice = '';
    hint = false;
    reveal = 0;
    input.reset();
    court.flashes = [];
    refresh();
  }

  function run(action, fromPlay) {
    if (external()) return;
    if (panel) {
      if (action === 'restart') restart();
      else if (action === panel || (panel === 'stranded' && action === 'undo')) resume();
      else if (action === 'sound') toggleSound();
      return;
    }
    if (action === 'help' || action === 'pause') return show(action, fromPlay);
    if (fromPlay) focusPlay();
    if (action === 'snip') {
      input.steering.clear();
      game.snip();
    }
    if (action === 'undo') game.undo();
    if (action === 'restart') restart();
    if (action === 'hint') {
      hint = !hint;
      advice = '';
      refresh();
    }
    if (action === 'sound') toggleSound();
  }

  function toggleSound() {
    sound.toggle();
    if (blocked()) sound.quiet(true);
    $('#sb-sound').setAttribute('aria-pressed', String(sound.enabled));
  }

  for (const name of ['snip', 'undo', 'restart', 'hint', 'help', 'pause', 'sound']) {
    activate($('#sb-' + name), pointer => run(name, pointer));
  }
  activate($('#sb-return'), resume);
  activate($('#sb-again'), restart);
  dialog.addEventListener('cancel', e => {
    e.preventDefault();
    if (['help', 'pause'].includes(panel)) close();
  });

  function pauseExternal() {
    input.reset();
    sound.quiet(blocked());
    last = performance.now();
  }
  for (const [sheet, trigger] of [[history, document.querySelector('#history-trigger')], [games, $('.games-button')]]) {
    let pointer = false;
    trigger.addEventListener('click', e => {
      pointer = e.detail !== 0;
      pauseExternal();
    });
    sheet.addEventListener('close', () => {
      pauseExternal();
      if (pointer && !blocked()) focusPlay();
    });
  }
  document.addEventListener('visibilitychange', pauseExternal);

  function refresh() {
    const { animal, stage, removed, shade, phase } = game;
    dirty = true;
    buds.hidden = phase === 'noon';
    $('#sb-animal').textContent = animal.name;
    $('#sb-cuts').textContent = removed.size + ' / ' + animal.buds.length + ' snips';
    $('#sb-match').textContent = game.match + '% match';
    $('.sb-track i').style.width = game.match + '%';
    stamps.forEach((stamp, i) => {
      stamp.classList.toggle('sb-done', i < stage || (i === stage && game.match === 100));
      if (i === stage) stamp.setAttribute('aria-current', 'step');
      else stamp.removeAttribute('aria-current');
    });
    $('#sb-undo').disabled = !game.history.length || phase === 'noon' || phase === 'won';
    $('#sb-snip').disabled = $('#sb-hint').disabled = !game.active;
    $('#sb-hint').setAttribute('aria-pressed', String(hint));
    $('.sb-celebrate').hidden = phase !== 'shaped';
    $('.sb-celebrate').textContent = animal.name + ' · 100%';
    for (const [bud, button] of buttons) {
      if (shade.buds.includes(bud)) continue;
      if (button === document.activeElement) focusPlay();
      button.remove();
      buttons.delete(bud);
    }
    for (const bud of shade.buds) {
      if (!buttons.has(bud)) {
        const button = document.createElement('button');
        button.className = 'sb-bud';
        button.addEventListener('click', e => {
          if (!e.detail && !blocked()) game.aim(bud);
        });
        buttons.set(bud, button);
        buds.append(button);
      }
      const button = buttons.get(bud);
      button.classList.toggle('sb-tip', game.tip(bud));
      button.setAttribute('aria-label', 'Snip ' + (game.tip(bud) ? 'outer tip ' : 'bridge ') + (bud.id + 1));
    }
  }

  function resize() {
    court.resize();
    buds.style.setProperty('--bud', court.size + 'px');
    court.draw(game, 0, hint, input.hover);
    position();
  }

  function position() {
    const suggested = hint && game.hint();
    for (const [bud, button] of buttons) {
      const p = court.cast(bud);
      button.style.translate = p.x + 'px ' + p.y + 'px';
      button.classList.toggle('sb-advice', suggested === bud);
      button.classList.toggle('sb-hover', input.hover === bud || game.target === bud);
    }
  }

  function frame(now) {
    const dt = Math.max(0, (now - last) / 1000);
    last = now;
    if (!blocked()) {
      reveal = Math.max(0, reveal - dt);
      const previous = game.player;
      game.tick(dt, ...input.steering.vector);
      const day = game.elapsed / morningLength;
      const label = clockTime(game.elapsed);
      if (time.textContent !== label) {
        time.textContent = label;
        $('#sb-period').textContent = day === 1 ? 'PM' : 'AM';
        clock.style.setProperty('--day', day * 100 + '%');
        clock.classList.toggle('sb-late', day >= .8);
        arc.style.setProperty('--beam', day * 40 + '%');
      }
      const message = game.phase === 'shaped' ? 'Next: ' + animals[game.stage + 1].name :
        advice && now < adviceUntil ? advice :
        hint ? 'Follow the dotted path to the glowing tip.' :
        day >= .8 ? 'Almost noon! Cut the solid gold tips first.' :
        game.removed.size ? 'Stay in shade. Hollow rings support other buds.' : initial;
      if (tip.textContent !== message) tip.textContent = message;
      // The sun travels only a few pixels a second. Keep full frame rate for
      // the cutter and its sparks without repainting an idle courtyard.
      if (dirty || previous !== game.player || game.heat || court.flashes.length ||
          input.hover !== lastHover || (game.elapsed && (day > .95 || now - lastDraw >= 80))) {
        court.draw(game, dt, hint, input.hover);
        position();
        lastDraw = now;
        lastHover = input.hover;
        dirty = false;
      }
      if (!reveal && Object.hasOwn(sheets, game.phase)) show(game.phase);
    }
    requestAnimationFrame(frame);
  }

  refresh();
  resize();
  new ResizeObserver(resize).observe(field);
  requestAnimationFrame(frame);
}
