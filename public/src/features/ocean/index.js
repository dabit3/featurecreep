import { loadArt } from './art.js';
import { Radio } from './radio.js';
import { Scene } from './scene.js';
import { Rescue, sites, stepTime } from './tide.js';
import { gamePages } from '../games.js';

const storage = 'ocean-moon-rescue:clearance:';
const cues = {
  lift: [392, 523, 659],
  ready: [660, 880],
  sling: [440, 659, 880],
  miss: [330, 247, 196],
  won: [392, 523, 659, 784, 1047],
};

function best(site, clearance = 0) {
  try {
    const key = storage + site.sky;
    const prior = Number(localStorage.getItem(key)) || 0;
    if (clearance > prior) localStorage.setItem(key, clearance);
    return Math.max(prior, clearance);
  } catch {
    return clearance;
  }
}

function guidance(game, send) {
  const { phase, weak, site } = game;
  if (phase === 'pump') {
    if (weak) return 'Low run. Pump back to leave water for the slingshot.';
    if (game.needed <= 0) return 'In reach! Hoist ' + site.robot + ' before the tide drops.';
    if (game.raft > site.lift - site.tide) return 'Wait for high tide or pump a little more.';
    return 'Hold “To raft” to raise ' + site.robot + ' to the hook.';
  }
  if (phase === 'lift') return game.liftProgress < 1 ? 'Lifting ' + site.robot + '…' : site.robot + ' is aboard. Heading for the run.';
  if (phase === 'dock') return 'Docking…';
  if (phase === 'sling') return game.last ? 'Last stretch to the landing deck.' : 'Hold again to dive into the next run.';
  if (send) return 'Let go now to sling over the ice!';
  if (game.skimming) return 'Keep holding. Wait for the dotted path to turn mint.';
  if (game.held) return 'Stay down to build speed.';
  if (weak) return 'Low water. Try a tight skim or restart with more in the run.';
  return 'Hold to skim the sea. Release on the mint path.';
}

function outcome(game) {
  const { site, phase, reason } = game;
  if (phase === 'won') {
    const margin = game.margin.toFixed(1);
    const record = best(site, game.margin).toFixed(1);
    return {
      title: site.robot + ' is home!',
      detail: `${game.reserve}% left for the run. Clearance: ${margin} m. Best: ${record} m.`,
      primary: site === sites.at(-1) ? 'Choose a site' : 'Next rescue',
      secondary: 'Play again',
    };
  }
  const dry = reason === 'water' || game.weak;
  const late = reason === 'late';
  return {
    title: dry ? 'Not enough sea.' : late ? 'Too close to the ice.' : 'A little too soon.',
    detail: dry ? 'Catch a high tide to hoist with less water. Leave at least 40% for the way home.' :
      late ? 'Let go sooner, when the dots turn mint. A late release misses the gravity turn.' :
        'Hold the dive longer. The water speeds you up until the dotted path turns mint.',
    primary: dry ? 'Rebalance' : 'Retry flight',
    secondary: dry ? 'Retry flight' : 'Rebalance',
  };
}

function write(node, value) {
  if (node.textContent !== value) node.textContent = value;
}

export async function mountOcean(root) {
  const $ = name => root.querySelector('#om-' + name);
  const book = $('book');
  const chart = $('chart');
  const dive = $('dive');
  const start = $('start');
  const end = $('end');
  const left = $('left');
  const right = $('right');
  const hoist = $('hoist');
  const site = $('site');
  const radio = new Radio();
  const scene = new Scene($('sea'), await loadArt());
  const games = document.querySelector('#games-menu');
  for (const link of games.querySelectorAll('[data-game]')) {
    const icon = gamePages[link.dataset.game].icon;
    const url = new URL(icon ? '../' + icon : '../../../favicon.svg', import.meta.url);
    link.style.setProperty('--emblem', 'url("' + url.href + '")');
  }
  const history = document.querySelector('#history-dialog');
  const input = new Map();
  let game = null;
  let lastPhase;
  let lastCue = false;
  let time = 0;
  let lastFrame = performance.now();
  let debt = 0;
  let dirty = true;
  let idleFrame = 0;

  const paused = () => document.hidden || book.open || history.open || games.open;
  const playing = () => game && !['won', 'miss'].includes(game.phase);
  const direction = () => {
    if (game?.phase !== 'pump') return 0;
    let sign = 0;
    for (const code of input.values()) sign += code;
    return Math.sign(sign);
  };

  function clearInput() {
    input.clear();
    if (game) game.held = game.skimming = false;
    radio.mix(game, 0, true);
  }

  function updatePage(phase) {
    const play = playing();
    const page = !game ? 'cover' : play ? 'play' : 'result';
    root.dataset.page = page;
    root.dataset.phase = phase;
    $('cover').hidden = page !== 'cover';
    $('console').hidden = $('pause').hidden = !play;
    site.hidden = !game;
    end.hidden = page !== 'result';
    if (game) {
      write(site.querySelector('span'), game.site.name);
      $('pump').hidden = phase !== 'pump';
      dive.hidden = ['pump', 'lift', 'dock'].includes(phase);
      if (!play) {
        const result = outcome(game);
        write(end.querySelector('small'), game.site.name + ' / ' + (phase === 'won' ? 'Rescued' : 'Return run'));
        write(end.querySelector('h2'), result.title);
        write(end.querySelector('p'), result.detail);
        write($('again'), result.primary);
        write($('other'), result.secondary);
        clearInput();
      }
    }
    if (cues[phase]) radio.call(cues[phase]);
    lastPhase = phase;
    lastCue = false;
    dirty = true;
  }

  function refresh() {
    const phase = game?.phase || 'cover';
    if (phase !== lastPhase) updatePage(phase);
    if (!playing()) return;
    const pump = phase === 'pump';
    const send = game.skimming && game.predict().margin >= 0;
    const cue = pump ? game.needed <= 0 : send;
    if (cue && !lastCue) radio.call(send ? [784, 1047] : [660]);
    lastCue = cue;
    const step = game.liftProgress < 1 ? 'Lift' : phase === 'lift' ? 'Aboard' : 'Run ' + (game.jump + 1) + '/' + game.site.jumps;
    write(site.querySelector('small'), step);
    write($('hint'), guidance(game, send));
    if (pump) {
      const amount = 100 - game.reserve;
      if (left.querySelector('b').textContent !== amount + '%') {
        write(left.querySelector('b'), amount + '%');
        write(right.querySelector('b'), game.reserve + '%');
        left.setAttribute('aria-label', 'Pump to raft, ' + amount + '%');
        right.setAttribute('aria-label', 'Pump to run, ' + game.reserve + '%');
        $('split').style.setProperty('--water', amount + '%');
      }
      left.toggleAttribute('data-on', direction() > 0);
      right.toggleAttribute('data-on', direction() < 0);
      hoist.toggleAttribute('disabled', !cue);
    } else if (!dive.hidden) {
      dive.toggleAttribute('data-hold', game.held);
      dive.toggleAttribute('data-send', send);
      dive.toggleAttribute('disabled', phase === 'sling' && game.last);
      write(dive.querySelector('span'), send ? 'Release!' : dive.disabled ? 'Slingshot' :
        game.held ? 'Keep holding' : 'Hold to dive');
    }
  }

  function change(next) {
    clearInput();
    game = next;
    debt = 0;
    lastPhase = null;
    if (book.open) book.close();
    $('sea').focus({ preventScroll: true });
    refresh();
  }

  function begin(index = 0) {
    change(new Rescue(sites[index]));
  }

  function showGuide() {
    clearInput();
    chart.hidden = true;
    $('guide').hidden = $('options').hidden = false;
    write($('heading'), game ? 'Rescue paused' : 'How to play');
    write($('go'), game ? 'Resume' : 'Start rescue');
    $('reset').hidden = $('exit').hidden = !game;
    book.showModal();
    book.scrollTop = 0;
  }

  function showSites() {
    clearInput();
    write($('heading'), 'Rescue sites');
    $('guide').hidden = $('options').hidden = true;
    chart.hidden = false;
    chart.replaceChildren();
    sites.forEach((location, i) => {
      const button = document.createElement('button');
      button.style.setProperty('--photo', 'url("' + scene.art[location.sky].src + '")');
      button.textContent = location.name + ' · ' + location.robot;
      const detail = document.createElement('small');
      const record = best(location);
      detail.textContent = location.jumps + (i ? ' crossings' : ' crossing') +
        (record ? '  · Best ' + record.toFixed(1) + ' m' : '');
      button.append(detail);
      button.addEventListener('click', () => begin(i));
      chart.append(button);
    });
    book.showModal();
    book.scrollTop = 0;
  }

  function afterFlight(primary) {
    const i = sites.indexOf(game.site);
    if (game.phase === 'won') {
      if (primary && i === sites.length - 1) showSites();
      else begin(primary ? i + 1 : i);
    } else if ((game.weak || game.reason === 'water') === primary) {
      begin(i);
    } else {
      game.ready();
      change(game);
    }
  }

  start.addEventListener('click', () => begin());
  $('how').addEventListener('click', showGuide);
  $('sites').addEventListener('click', showSites);
  $('map').addEventListener('click', showSites);
  $('pause').addEventListener('click', showGuide);
  $('sound').addEventListener('click', () => {
    $('sound').setAttribute('aria-pressed', radio.toggle());
    if (playing()) $('sea').focus({ preventScroll: true });
  });
  $('close').addEventListener('click', () => book.close());
  $('go').addEventListener('click', () => game ? book.close() : begin());
  $('reset').addEventListener('click', () => begin(sites.indexOf(game.site)));
  $('exit').addEventListener('click', () => change(null));
  $('home').addEventListener('click', () => change(null));
  $('again').addEventListener('click', () => afterFlight(true));
  $('other').addEventListener('click', () => afterFlight(false));
  hoist.addEventListener('click', () => {
    if (game.hoist()) clearInput();
    refresh();
  });
  book.addEventListener('click', event => {
    if (event.target === book) book.close();
  });
  for (const dialog of [book, history, games]) {
    new MutationObserver(() => {
      if (dialog.open) clearInput();
      else {
        if (playing()) $('sea').focus({ preventScroll: true });
        lastFrame = performance.now();
        dirty = true;
      }
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }

  function press(key, sign) {
    if (!playing() || paused() || input.has(key)) return;
    if (sign && game.phase !== 'pump') return;
    if (!sign && game.phase === 'pump') return hoist.click();
    input.set(key, sign);
    if (sign) game.pump(sign * 1.5);
    else game.press();
    refresh();
  }

  function release(key) {
    if (!input.has(key)) return;
    const sign = input.get(key);
    input.delete(key);
    if (sign === 0 && !Array.from(input.values()).includes(0)) game.release();
    refresh();
  }

  for (const [button, sign] of [[left, 1], [right, -1], [dive, 0]]) {
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0 || button.disabled) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      press(event.pointerId, sign);
    });
    button.addEventListener('lostpointercapture', event => release(event.pointerId));
    button.addEventListener('pointerup', event => release(event.pointerId));
    button.addEventListener('contextmenu', event => event.preventDefault());
    button.addEventListener('click', event => {
      if (event.detail !== 0) return;
      if (sign) game.pump(sign * 2);
      else if (game.held) game.release();
      else game.press();
      refresh();
    });
  }

  const keys = { ArrowLeft: 1, KeyA: 1, ArrowRight: -1, KeyD: -1, Space: 0 };
  document.addEventListener('keydown', event => {
    if (paused() || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.code;
    const focused = event.target.closest('button, a');
    if (focused && (key === 'Enter' || (key === 'Space' && !focused.closest('#om-console')))) return;
    if (!Object.hasOwn(keys, key) && !['KeyM', 'KeyR', 'Escape', 'Enter'].includes(key)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (key === 'KeyM') $('sound').click();
    else if (!game) {
      if (key === 'Space' || key === 'Enter') begin();
    } else if (key === 'KeyR') begin(sites.indexOf(game.site));
    else if (!playing()) {
      if (key === 'Space' || key === 'Enter') afterFlight(true);
      if (key === 'Escape') change(null);
    } else if (key === 'Escape') showGuide();
    else if (key === 'Space' && (focused === left || focused === right)) press(key, focused === left ? 1 : -1);
    else if (Object.hasOwn(keys, key)) press(key, keys[key]);
  });
  document.addEventListener('keyup', event => {
    if (input.has(event.code)) {
      event.preventDefault();
      release(event.code);
    }
  });

  function suspend() {
    clearInput();
    if (playing() && !book.open && !games.open && !history.open) showGuide();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
    lastFrame = performance.now();
  });
  window.addEventListener('blur', suspend);
  window.addEventListener('resize', () => {
    scene.resize();
    scene.render(game, time, direction());
  });
  document.fonts.ready.then(() => { dirty = true; });
  scene.reduced.addEventListener('change', () => { dirty = true; });

  function frame(now) {
    const dt = Math.max(0, Math.min((now - lastFrame) / 1000, 0.1));
    lastFrame = now;
    if (!paused()) {
      time += dt;
      if (playing()) {
        debt += dt;
        while (debt >= stepTime) {
          game.step(stepTime, direction());
          debt -= stepTime;
        }
        refresh();
        dirty = true;
      }
      if (dirty || (!scene.reduced.matches && (!game || game.phase === 'won') && now >= idleFrame)) {
        scene.render(game, time, direction());
        idleFrame = now + 32;
        dirty = false;
      }
      radio.mix(game, direction(), false);
    }
    requestAnimationFrame(frame);
  }

  refresh();
  scene.render(null, 0, 0);
  start.disabled = false;
  requestAnimationFrame(frame);
}
