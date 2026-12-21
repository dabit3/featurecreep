import { pieces, stages, Rescue, trace } from './mission.js';
import { Planet, loadArt } from './planet.js';

const kinds = Object.keys(pieces);
const number = i => String(i + 1).padStart(2, '0');
const storageKey = 'antipode-rescues';

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export async function mountAntipode(root) {
  const get = id => root.querySelector('#ap-' + id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const planet = new Planet(get('scene'), await loadArt());
  const manual = get('manual');
  const tank = get('tank');
  const notice = get('notice');
  let game, kind, aim, sockets;
  let sound, effect;
  let time = 0;
  let lastFrame = performance.now();
  let paused = false;
  let dirty = true;
  let rescued = 0;

  function readRescues() {
    try { rescued |= Number(localStorage.getItem(storageKey)); } catch {}
  }

  function chime(...tones) {
    if (!sound || sound.state === 'closed') return;
    tones.forEach((hz, i) => {
      const osc = sound.createOscillator();
      const gain = sound.createGain();
      const t = sound.currentTime + .072 * i;
      osc.type = i ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(.001, t);
      gain.gain.exponentialRampToValueAtTime(.13, t + .007);
      gain.gain.exponentialRampToValueAtTime(.001, t + .23);
      osc.connect(gain).connect(sound.destination);
      osc.start(t);
      osc.stop(t + .24);
    });
  }

  function toggleSound() {
    if (sound) {
      sound.close();
      sound = null;
    } else {
      sound = new AudioContext();
      chime(440, 660);
    }
    get('audio').setAttribute('aria-pressed', !!sound);
  }

  function cue() {
    const { phase, stage, slots, crew } = game;
    if (phase === 'won') return 'Both explorers are inside the pod.';
    if (phase === 'lost') return 'Edit your route or retry the same build.';
    if (phase === 'run') {
      if (game.wait > 0) return 'Quick! Fill socket ' + (crew[0].span + 1) + '.';
      if (crew[0].saved) return 'One safe. Waiting for the second climber…';
      return 'Crew moving. You can still build ahead.';
    }
    if (aim !== null) {
      const plan = game.preview(aim, kind);
      if (plan.error) return plan.error;
    }
    if (slots.every(Boolean)) return 'Launch to test the route. Hit O₂ for +3s.';
    if (game.level === 0) {
      if (!slots[0]) return 'Tap 1 to build stairs. Watch them flip below.';
      if (slots[0] !== 'stairs') return 'Try stairs at 1 to reach the blue O₂ ring.';
      return 'Build bridges at 2 and 3 to reach the pod.';
    }
    return stage.hint;
  }

  function air() {
    const low = game.air < 1.6;
    const value = game.air.toFixed(1) + 's';
    const readout = tank.querySelector('span');
    if (readout.textContent === value) return;
    readout.textContent = value;
    tank.toggleAttribute('data-low', low);
    tank.style.setProperty('--air', Math.min(100, game.air * 100 / game.stage.air) + '%');
  }

  function update(error = '') {
    const { phase, level, slots } = game;
    const won = phase === 'won', lost = phase === 'lost', running = phase === 'run';
    const last = level === stages.length - 1;
    root.dataset.phase = phase;
    get('pause').hidden = !running;
    get('send').disabled = false;
    get('send span').textContent = won ? (last ? 'Play again' : 'Next mission')
      : lost ? 'Retry' : running ? 'Recall crew' : 'Launch crew';
    get('undo').disabled = won || !game.history.length;
    get('clear').disabled = won || !slots.some(Boolean);
    notice.hidden = !lost && !won;
    if (lost || won) {
      notice.querySelector('strong').textContent = lost ? 'Rescue failed' : 'Crew rescued';
      notice.querySelector('span').textContent = lost ? game.reason
        : rescued === (1 << stages.length) - 1 ? 'All six missions complete!' : 'Two safe · ' + game.air.toFixed(1) + 's of air left';
    }
    parts.forEach((button, i) => {
      button.setAttribute('aria-pressed', kinds[i] === kind);
      button.disabled = won;
    });
    sockets.forEach((button, i) => {
      button.disabled = won || i < game.locked;
      button.toggleAttribute('data-aim', i === aim && !button.disabled);
      button.toggleAttribute('data-built', !!slots[i]);
      const label = 'Socket ' + (i + 1) + ': ' + (pieces[slots[i]]?.name || 'empty');
      button.setAttribute('aria-label', label);
    });
    get('cue').textContent = error || cue();
    get('cue').toggleAttribute('data-alert', !!error || game.wait > 0);
    air();
    dirty = true;
  }

  function target(i) {
    if (game.phase === 'won' || i === aim || i < game.locked) return;
    aim = i;
    update();
  }

  function choose(next) {
    if (game.phase === 'won') return;
    kind = next;
    if (aim === null) aim = nextGap();
    update();
    chime(380);
  }

  function nextGap() {
    const i = game.slots.findIndex((piece, index) => !piece && index >= game.locked);
    return i < 0 ? null : i;
  }

  function place(i) {
    if (i === null || game.phase === 'won') return;
    const error = game.place(i, kind);
    if (error) {
      chime(158, 98);
      update(error);
      return;
    }
    const path = trace(game.stage.start, game.slots);
    effect = { time, index: i, level: (path[i] + path[i + 1]) / 2 };
    aim = nextGap();
    if (game.level === 0 && i === 0 && kind === 'stairs') kind = 'bridge';
    chime(130, 315, 625);
    update();
  }

  function edit(action) {
    if (game.phase === 'won' && action !== 'reset') return;
    game[action]();
    effect = null;
    aim = nextGap();
    if (game.level === 0 && !game.slots[0]) kind = 'stairs';
    chime(270, 190);
    update();
  }

  const parts = kinds.map((key, i) => {
    const { name, copy } = pieces[key];
    const button = document.createElement('button');
    const img = new Image();
    img.src = new URL('./art/' + key + '.webp', import.meta.url);
    img.alt = '';
    img.draggable = false;
    button.append(img, element('b', name), element('small', '↳ ' + copy), element('kbd', i + 1));
    button.setAttribute('aria-label', name + ' becomes ' + copy);
    button.addEventListener('click', () => choose(key));
    get('parts').append(button);
    return button;
  });

  function start(index) {
    game = new Rescue(index);
    aim = 0;
    kind = index === 2 ? 'wall' : index === 3 || index === 5 ? 'ramp' : 'stairs';
    effect = null;
    get('mission span').textContent = number(index) + ' / ' + stages.length;
    get('mission strong').textContent = game.stage.name;
    sockets = game.slots.map((_, i) => {
      const button = document.createElement('button');
      button.append(element('b', i + 1));
      button.addEventListener('pointermove', event => {
        if (event.pointerType === 'mouse') target(i);
      });
      button.addEventListener('focus', () => target(i));
      button.addEventListener('click', event => {
        place(i);
        if (!event.detail && aim !== null) sockets[aim].focus();
        else button.blur();
      });
      return button;
    });
    get('sockets').replaceChildren(...sockets);
    update();
  }

  function send() {
    if (game.phase === 'won') {
      start((game.level + 1) % stages.length);
    } else if (game.phase === 'run') {
      edit('reset');
    } else {
      game.launch();
      lastFrame = performance.now();
      aim = null;
      effect = null;
      chime(240, 360, 480);
      update();
    }
  }

  function open(mode) {
    get('guide').hidden = mode === 'levels';
    get('levels').hidden = mode !== 'levels';
    get('title').textContent = mode === 'levels' ? 'Missions' : mode === 'pause' ? 'Paused' : 'Field guide';
    get('back').textContent = game.phase === 'run' ? 'Resume rescue' : 'Back to the planet';
    if (mode === 'levels') {
      readRescues();
      get('levels').replaceChildren(...stages.map((stage, i) => {
        const button = element('button', number(i) + '   ' + stage.name);
        const state = rescued & (1 << i) ? 'Rescued' : i === game.level ? 'Restart' : stage.spans + ' parts';
        button.append(element('small', state));
        button.addEventListener('click', () => {
          start(i);
          manual.close();
        });
        return button;
      }));
    }
    manual.showModal();
    manual.scrollTop = 0;
  }

  get('mission').onclick = () => open('levels');
  get('help').onclick = () => open('guide');
  get('pause').onclick = () => open('pause');
  get('back').onclick = get('close').onclick = () => manual.close();
  get('audio').onclick = toggleSound;
  get('undo').onclick = () => edit('undo');
  get('clear').onclick = () => edit('clear');
  get('send').onclick = send;

  root.addEventListener('click', event => {
    // A pointer selection must not swallow the next Enter or Space shortcut.
    if (event.detail && !manual.open && root.contains(document.activeElement)) document.activeElement.blur();
  });

  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    if ((key === 'enter' || key === ' ') && event.target.closest('a,button') && event.target.matches(':focus-visible')) return;
    if (event.repeat && !key.startsWith('arrow')) return;
    if (['1', '2', '3', '4'].includes(key)) choose(kinds[Number(key) - 1]);
    else if (key === 'arrowleft' || key === 'arrowright') {
      const n = game.slots.length;
      const step = key === 'arrowleft' ? -1 : 1;
      const current = aim ?? (step > 0 ? -1 : 0);
      target((current + step + n) % n);
    } else if (key === 'enter') place(aim);
    else if (key === ' ') send();
    else if (key === 'z') edit('undo');
    else if (key === 'c') edit('clear');
    else if (key === 'r') edit('reset');
    else if (key === 'm') toggleSound();
    else if (key === '?' || key === 'escape') open(key === '?' ? 'guide' : 'pause');
    else return;
    event.preventDefault();
    if (root.contains(document.activeElement) && !manual.open) document.activeElement.blur();
  });

  const syncPause = () => {
    paused = document.hidden || !!document.querySelector('dialog[open]');
    lastFrame = performance.now();
    dirty = true;
  };
  const modals = new MutationObserver(syncPause);
  document.querySelectorAll('dialog').forEach(dialog => modals.observe(dialog, { attributes: true, attributeFilter: ['open'] }));
  document.addEventListener('visibilitychange', syncPause);
  new ResizeObserver(() => {
    planet.resize();
    dirty = true;
  }).observe(get('world'));
  document.fonts.ready.then(() => {
    planet.key = '';
    dirty = true;
  });

  function frame(now) {
    const dt = Math.max(0, (now - lastFrame) / 1000);
    if (!dirty && (paused || (game.phase !== 'run' && (reduced.matches || dt < 1 / 30)))) {
      requestAnimationFrame(frame);
      return;
    }
    lastFrame = now;
    if (!paused) {
      time += dt;
      if (game.phase === 'run') {
        const { locked, wait, collected, crew } = game;
        const count = collected.size;
        const first = crew[0].saved;
        for (let remaining = dt; remaining > 0 && game.phase === 'run'; remaining -= 1 / 60) {
          game.step(Math.min(1 / 60, remaining));
        }
        if (game.phase === 'won') {
          readRescues();
          rescued |= 1 << game.level;
          try { localStorage.setItem(storageKey, rescued); } catch {}
          chime(392, 523, 659, 784, 1046);
          update();
        } else if (game.phase === 'lost') {
          chime(300, 208, 147);
          update();
        } else {
          if (count !== game.collected.size) chime(659, 988);
          if (locked !== game.locked || !!wait !== !!game.wait || first !== crew[0].saved) {
            if (aim !== null && aim < game.locked) aim = null;
            update();
          } else air();
        }
      }
    }
    planet.render(game, game.phase === 'build' || game.phase === 'run' ? aim : null,
      kind, reduced.matches ? 0 : time, reduced.matches ? null : effect);
    dirty = false;
    requestAnimationFrame(frame);
  }

  start(0);
  requestAnimationFrame(frame);
}
