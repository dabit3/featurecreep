import { Beach, capacity, closest, flags, surf, today, warningTime } from './weather.js';
import { loadArt, Seaside } from './scene.js';
import { Breakers } from './sound.js';

const byId = id => document.getElementById('sf-' + id);
const vane = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>';
const check = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
const travel = new Map([
  ['arrowleft', -1], ['a', -1], ['arrowright', 1], ['d', 1], ['arrowdown', 0], ['s', 0],
]);

function label(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

export async function mountBeach(root) {
  const canvas = byId('beach');
  const log = byId('log');
  const menu = document.getElementById('games-menu');
  const history = document.getElementById('history-dialog');
  const gusts = byId('gusts');
  const controls = byId('controls');
  const touch = matchMedia('(pointer: coarse)');
  const sound = new Breakers();
  const scene = new Seaside(canvas, await loadArt());
  const held = new Map();
  let game = new Beach();
  let title = true;
  let practice = false;
  let pointer = null;
  let frame = 0;
  let last = 0;
  let bulletin = null;
  let passed = -1;

  function announce(message, tip, duration = 1.3) {
    bulletin = { message, tip, until: game.time + duration };
  }

  function cue(type, t) {
    sound.play(type);
    if (['refill', 'miss', 'bind', 'stop', 'crumble', 'built'].includes(type)) scene.burst(type, t);
    if (type === 'condense') announce('One drop gained', 'Another tower ordered!');
    if (type === 'order') announce('Here comes the bucket!', 'Rain on the new tower.');
    if (type === 'miss') announce('Missed the mark', 'Tap a tower to fly and rain.');
    if (type === 'empty') announce('Out of rain', 'Skim the surf to refill.');
    if (type === 'bind') announce(t.flag < 0 ? 'Sand bound!' : flags[t.flag] + ' flag safe', 'Blue rings slowly dry out.', .95);
    if (type === 'stop') announce('Chain stopped!', 'Wet sand took the hit.');
    if (type === 'fall') announce('Tower falling!', 'Water its neighbor.', 1.6);
    if (type === 'refill' && game.cloud.water === capacity) announce('Cloud full', 'Head back to the flags.');
    if (type === 'built' && !t.wet) announce('Tower ' + game.ordered + ' is dry', 'Give it a drop!');
  }

  function hints() {
    const { child, cloud, target, offshore, towers } = game;
    const drop = game.drops.at(-1);
    if (drop?.target && !drop.target.fall) return ['Rain on the way', 'One drop binds the sand.'];
    if (game.impacts.length) return ['Sand on the move!', 'Wet sand stops a chain.'];
    if (offshore && cloud.water < capacity) return [cloud.height >= .18 ? 'Dipping into mist' : 'Filling up…', 'Stay over the surf.'];
    if (!cloud.water) return ['Out of rain', 'Tap Surf or fly left to refill.'];
    if (bulletin && game.time < bulletin.until) return [bulletin.message, bulletin.tip];
    const dry = towers.filter(t => !t.fall && t.life <= 4).sort((a, b) => a.life - b.life)[0];
    if (dry) return [dry.flag < 0 ? 'Dry tower!' : flags[dry.flag] + ' flag at risk!', 'Water the red ring.'];
    if (child.job) return ['Building in your shade', 'Give this tower a drop.'];
    if (game.time < 4) return ['Tap towers to water', touch.matches ?
      'Or drag the sky and tap Rain.' : 'Or steer with ← → and rain with Space.'];
    if (offshore) return ['Cloud full', 'Head back to the flags.'];
    if (game.shade > .32) return ['Linger for a drop', 'And another tower…'];
    if (target && !target.wet) return ['Ready to rain', 'Give this tower a drop.'];
    if (cloud.water < 3) return ['Running light', 'Tap Surf to refill.'];
    return [game.ordered + ' towers ordered', 'Keep all three flags flying.'];
  }

  function update() {
    const { next, time, cloud } = game;
    if (game.passed !== passed) {
      passed = game.passed;
      game.gusts.forEach((g, i) => {
        const li = gusts.children[i];
        li.className = (i < passed ? 'done' : i === passed ? 'next' : '') +
          (g.direction < 0 && i >= passed ? ' west' : '');
        li.innerHTML = i < passed ? check : vane;
        li.setAttribute('aria-label', 'Gust ' + (i + 1) + (i < passed ? ' passed' :
          g.direction > 0 ? ' to the right' : ' to the left'));
      });
    }
    const until = next ? next.start - time : 0;
    const phase = until <= 0 ? 'blowing' : until <= warningTime ? 'warning' : 'calm';
    if (gusts.dataset.gust !== phase) gusts.dataset.gust = phase;
    const heading = passed === game.gusts.length - 1 ? 'Last gust' : 'Gust ' + (passed + 1);
    const arrow = next?.direction > 0 ? ' →' : ' ←';
    const countdown = byId('countdown');
    const direction = until > 0 ? arrow : '';
    if (countdown.dataset.direction !== direction) countdown.dataset.direction = direction;
    const eta = until > 0 ? ' in ' + Math.ceil(until) + 's' : arrow;
    label(countdown, next ? heading + eta : 'Wind clear');
    label(byId('water'), String(cloud.water));
    if (controls.dataset.empty !== String(!cloud.water)) controls.dataset.empty = !cloud.water;
    const [message, tip] = hints();
    label(byId('notice'), message);
    label(byId('tip'), tip);
  }

  const blocked = () => document.hidden || log.open || menu.open || history.open;
  function request() {
    if (!frame && !blocked()) frame = requestAnimationFrame(animate);
  }

  function animate(now) {
    frame = 0;
    if (blocked()) return;
    const dt = last ? Math.min(.15, Math.max(0, (now - last) / 1000)) : 0;
    last = now;
    if (!title) {
      const directions = [...held.values()];
      const dx = Number(directions.includes(1)) - Number(directions.includes(-1));
      game.step(dt, dx, directions.includes(0));
      if (sound.enabled) sound.breeze(Math.abs(game.wind));
      update();
    }
    scene.draw(game, dt);
    if (game.result) {
      sound.breeze(0);
      openLog('result');
    } else if (!title || !scene.reduced) request();
  }

  function reset(seed, atHome = false) {
    log.close();
    last = 0;
    held.clear();
    pointer = bulletin = null;
    passed = -1;
    game = new Beach(seed, cue);
    sound.clear();
    title = atHome;
    root.dataset.view = title ? 'title' : 'play';
    byId('launch').hidden = byId('intro').hidden = !title;
    controls.hidden = byId('weather').hidden = byId('pause').hidden = title;
    if (!title) {
      label(byId('mode'), practice ? 'Practice' : 'Daily');
      gusts.replaceChildren(...game.gusts.map(() => document.createElement('li')));
      update();
    }
    scene.resize(title);
    request();
  }

  function play(freshWinds) {
    practice = freshWinds;
    reset(freshWinds ? 'practice-' + Math.random() : today());
  }

  function openLog(kind) {
    if (log.open || history.open || menu.open) return;
    const help = kind === 'help';
    const result = game.result;
    log.dataset.kind = kind;
    byId('flags').toggleAttribute('hidden', !result?.won);
    byId('guide').hidden = !help;
    byId('close').hidden = !!result;
    byId('home').hidden = help;
    byId('secondary').hidden = help;
    byId('report').hidden = help;
    label(byId('stamp'), help ? 'Shore guide' : practice ? 'Practice report' : 'Daily · ' + game.seed);
    let headline = help ? 'How to play' : 'Wind on hold';
    let report = game.passed + ' of 5 gusts passed. Your towers are safe while you pause.';
    if (result?.won) {
      headline = 'All flags flying!';
      report = 'Five gusts passed, three flags aloft. Clear skies for the rest of the day.';
    } else if (result) {
      headline = result.flag + ' flag down';
      report = result.chain ? 'A dry tower fell into its neighbor. Keep the next tower wet to break the chain.' :
        'The flagged tower dried out and toppled. Refresh its blue ring before the red countdown ends.';
    }
    label(byId('heading'), headline);
    label(byId('report'), report);
    label(byId('tally'), help ? '' : game.ordered + ' towers · ' + game.spent + ' drops · ' +
      game.refills + (game.refills === 1 ? ' refill' : ' refills'));
    label(byId('primary'), help ? 'Got it' : result ? 'Retry' : 'Resume');
    label(byId('secondary'), result ? 'New winds' : 'Reset');
    log.showModal();
    log.scrollTop = 0;
    byId('primary').focus({ preventScroll: true });
  }

  function act(key) {
    if (key === 'm') byId('sound').setAttribute('aria-pressed', sound.toggle());
    else if (key === '?') openLog('help');
    else if (title) {
      if (key === 'enter' || key === ' ') play(false);
    } else if (key === 'p' || key === 'escape') openLog('pause');
    else if (key === 'r') reset(game.seed);
    else if (key === ' ') game.rain();
  }

  byId('daily').onclick = () => play(false);
  byId('practice').onclick = () => play(true);
  byId('pause').onclick = () => act('p');
  byId('help').onclick = () => act('?');
  byId('sound').onclick = () => act('m');
  byId('surf').onclick = () => game.steer(.08);
  byId('rain').onclick = () => game.rain();
  byId('primary').onclick = () => game.result ? reset(game.seed) : log.close();
  byId('secondary').onclick = () => game.result ? play(true) : reset(game.seed);
  byId('home').onclick = () => reset(today(), true);
  byId('close').onclick = () => log.close();
  log.oncancel = e => {
    if (game.result) {
      e.preventDefault();
      reset(today(), true);
    }
  };

  // History restores its trigger on close. Only a keyboard-opened control
  // should then receive Space instead of the cloud.
  function pointerFocus(e) {
    const button = e.target.closest('button');
    if (!button || !e.detail || button.closest('dialog')) return;
    const dialog = [menu, history, log].find(d => d.open);
    if (dialog) dialog.addEventListener('close', () => canvas.focus({ preventScroll: true }), { once: true });
    else button.blur();
  }
  root.addEventListener('click', pointerFocus);
  document.getElementById('history-trigger').addEventListener('click', pointerFocus);

  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.isComposing || e.metaKey || e.altKey || e.ctrlKey ||
        document.hidden || history.open || menu.open) return;
    const key = e.key.toLowerCase();
    if (log.open) {
      if (e.repeat) return;
      if ((key === 'p' && log.dataset.kind === 'pause') || (key === '?' && log.dataset.kind === 'help')) log.close();
      if (key === 'r' && log.dataset.kind !== 'help') reset(game.seed);
      return;
    }
    if ([' ', 'enter'].includes(key) && e.target.closest?.('a,button')) return;
    if (!travel.has(key) && !['p', 'r', 'm', 'escape', '?', ' ', 'enter'].includes(key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (!title && travel.has(key)) held.set(e.code || key, travel.get(key));
    else act(key);
  });
  window.addEventListener('keyup', e => held.delete(e.code || e.key.toLowerCase()));

  function steer(e, tap) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = e.clientY - rect.top;
    const row = y >= scene.ground - scene.keep * 1.6 && y <= scene.ground + Math.max(30, scene.keep * .4);
    let tower;
    if (tap && row) {
      const sites = game.child.job ? [...game.towers, game.child.job] : game.towers;
      tower = closest(sites, x, Math.max(.045, scene.keep * .54 / rect.width));
    }
    game.steer(tower ? tower.x : x <= surf ? .08 : x);
    pointer.tower = tower;
  }
  canvas.addEventListener('pointerdown', e => {
    if (title || blocked() || pointer || e.button !== 0) return;
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    steer(e, true);
  });
  canvas.addEventListener('pointermove', e => {
    if (pointer?.id !== e.pointerId || Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 6) return;
    steer(e, false);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, e => {
      if (pointer?.id !== e.pointerId) return;
      if (event === 'pointerup' && pointer.tower && !pointer.tower.fall) game.steer(pointer.tower.x, true);
      pointer = null;
    });
  }
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  function suspend() {
    held.clear();
    pointer = null;
    last = 0;
    sound.pause(document.hidden || menu.open || history.open || (log.open && !game.result));
    request();
  }
  function interrupt() {
    if (!title && !game.result) openLog('pause');
    suspend();
  }
  window.addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', () => document.hidden ? interrupt() : suspend());
  for (const dialog of [menu, history, log]) {
    new MutationObserver(suspend).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  new ResizeObserver(() => {
    scene.resize(title);
    scene.draw(game, 0);
  }).observe(canvas);
  scene.motion.addEventListener('change', request);
  byId('daily').disabled = byId('practice').disabled = false;
  request();
}
