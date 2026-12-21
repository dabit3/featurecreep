import { duration, keyAction, keyId, Run } from './run.js';
import { painter, loadArt } from './paint.js';
import { sodaSound } from './sound.js';
import { gaps, base, rim } from './straw.js';

const put = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};

function coach(g, bendFirst) {
  if (g.result) return {
    win: ['You’re out!', 'A perfect rim pop.'],
    empty: ['Out of sips', 'The ice is still in the straw.'],
    drop: ['Splash!', 'The ice slipped through the gap.'],
  }[g.result];
  if (!g.pressure && g.sips === 3 && g.ice === 100) {
    return ['Free the ice', 'Take a sip to pull it up the straw.'];
  }
  if (g.melting && (!bendFirst || g.fits)) return ['Let go!', 'The ice is small enough.'];
  if (bendFirst && !g.fits) {
    return [g.stuck ? 'Wedged! Melt to ' + g.bend.size + '%' : 'Bend · melt to ' + g.bend.size + '%',
      g.melting ? 'Let go as soon as it fits.' : 'Hold to melt' + (g.pressure ? ', then release.' : ' before your next sip.')];
  }
  if (g.danger) {
    return ['Too small for the gap!',
      g.bubble ? 'Plug it or take shelter now.' : g.flying.some(b => b.target === g.gap)
        ? 'Bubble on the way…' : g.canSip ? 'Sip now for a fresh bubble.' : 'You need a bubble to cross.'];
  }
  if (!g.pressure) {
    return ['Take ' + (g.sips === 1 ? 'your last' : 'another') + ' sip',
      !g.gap ? 'Just a little farther!' : g.bubble && g.target ? 'Use your spare bubble first.' : 'Pull the ice toward the rim.'];
  }
  if (!g.gap) return ['Clear to the rim!', 'Here comes the pop…'];
  if (g.covered) return [g.sheltering ? 'Inside the bubble' : 'Gap plugged', 'You can slide right across.'];
  if (bendFirst) return ['It fits!', 'Keep at least ' + g.gap.size + '% for the gap.'];
  if (g.ice < g.gap.size + 2) return ['Watch the heat!', 'Use a bubble if you drop below ' + g.gap.size + '%.'];
  return ['Gap · stay at ' + g.gap.size + '% or more', 'You can glide across at this size.'];
}

export async function mountSips(root) {
  const el = name => root.querySelector('#sip-' + name);
  const drink = el('drink');
  const menu = el('menu');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const menus = ['history-dialog', 'games-menu'].map(id => document.getElementById(id));
  const art = await loadArt();
  const scene = painter(el('cafe'), drink, art);
  const sound = sodaSound();
  const melt = el('melt');
  const tokens = el('tokens').children;
  const draw = el('draw').firstElementChild;
  const gauge = el('gauge').firstElementChild;
  const limit = el('gauge').lastElementChild;
  const held = new Set();
  let title = true;
  let game = new Run();
  let mode, previous, stamp, frame, endTime;

  const elsewhere = () => document.hidden || menus.some(d => d.open);
  const playing = () => !title && !game.result && !menu.open && !elsewhere();

  function release() {
    held.clear();
    melt.setAttribute('aria-pressed', 'false');
  }

  function hud() {
    const g = game;
    const goal = g.obstacle;
    const bendFirst = goal && goal === g.bend;
    put(el('percent'), g.percent + '%');
    gauge.style.transform = 'scaleX(' + g.ice / 100 + ')';
    limit.hidden = !goal || (!bendFirst && g.covered);
    if (goal) limit.style.left = goal.size + '%';
    draw.style.transform = 'scaleX(' + (g.pressure / duration || Number(g.sips === 3)) + ')';
    for (let i = 0; i < 3; i++) {
      const current = g.pressure && i === g.sips;
      tokens[i].classList.toggle('spent', !current && i >= g.sips);
      tokens[i].classList.toggle('current', !!current);
    }
    put(el('count-label'), g.pressure ? 'Sip ' + (3 - g.sips) : 'Sips left');
    el('count').setAttribute('aria-label', g.sips + ' sips left');
    el('sip').disabled = !g.canSip;
    el('plug').disabled = !!g.result || !g.bubble || !g.target;
    el('wrap').disabled = !!g.result || !g.bubble || g.sheltering || !g.gap;
    melt.disabled = el('pause').disabled = el('help').disabled = !!g.result;
    melt.setAttribute('aria-pressed', String(held.size > 0));
    put(el('bubble'), g.result || !g.gap ? 'Air bubble' : g.bubble ? 'Use bubble' : g.sheltering ? 'In shelter' :
      g.flying.length ? 'Traveling…' : g.plugs.size ? 'Plug set' : 'Air bubble');
    const [heading, tip] = coach(g, bendFirst);
    put(el('next'), heading);
    put(el('tip'), tip);
    el('coach').dataset.safe = String(!g.danger && (!bendFirst || g.fits) && !g.melting);
  }

  function onEvent(kind, s) {
    scene.event(kind, s ?? game.s);
    sound.play(kind);
    if (game.result) release();
  }

  function resize() {
    scene.resize();
    scene.paint(game, 0, title, motion.matches);
  }

  function newGlass(cover = false) {
    if (menu.open) menu.close();
    release();
    mode = previous = '';
    stamp = 0;
    endTime = 0;
    title = cover;
    game = new Run(onEvent);
    scene.event('reset');
    root.dataset.scene = title ? 'title' : 'play';
    el('title').hidden = !title;
    el('game').hidden = el('pause').hidden = title;
    if (title) el('help').disabled = false;
    else hud();
    resize();
    if (title) el('play').focus({ preventScroll: true });
    request();
  }

  function sheet(next) {
    if (elsewhere()) return;
    release();
    previous = next === 'rules' && menu.open ? mode : '';
    mode = next;
    const help = mode === 'rules';
    const pause = mode === 'pause';
    const pages = {
      rules: ['How to play', '', previous ? 'Back' : title ? 'Play' : 'Resume'],
      pause: ['On ice', 'Your lemonade can wait.', 'Resume'],
      win: ['Out of the straw!', 'You escaped in ' + (3 - game.sips) + ' sips with ' + game.percent
        + '% ice left. You crossed ' + (gaps.length - game.clean) + ' gaps by bubble.', 'Play again'],
      drop: ['Splash!', 'Your ' + game.percent + '% cube slipped into the lemonade. Gap ' + (game.passed + 1)
        + ' needed at least ' + game.gap?.size + '%. Melt less or use a bubble.', 'Try again'],
      empty: ['Out of sips', 'You made it ' + Math.floor(100 * (game.s - base) / (rim - base))
        + '% up the straw. Melt before each bend so you don’t get stuck.', 'Try again'],
    };
    const [heading, copy, action] = pages[mode];
    put(el('heading'), heading);
    put(el('reason'), copy);
    put(el('primary'), action);
    el('rules').hidden = !help;
    el('reason').hidden = help;
    el('restart').hidden = !pause;
    el('guide').hidden = el('home').hidden = help;
    if (!menu.open) menu.showModal();
    menu.scrollTop = 0;
    el('primary').focus({ preventScroll: true });
  }

  function resume() {
    if (previous) return sheet(previous);
    if (game.result) return newGlass();
    menu.close();
    mode = '';
    stamp = 0;
    request();
  }

  function request() {
    if (!frame && !menu.open && !elsewhere()) frame = requestAnimationFrame(drawFrame);
  }

  function drawFrame(now) {
    frame = 0;
    if (menu.open || elsewhere()) return;
    const dt = stamp ? Math.max(0, Math.min(.1, (now - stamp) * .001)) : 0;
    stamp = now;
    if (!title && !game.result) {
      game.advance(dt, held.size > 0);
      sound.tick(game);
      hud();
    }
    const wasSplash = scene.splashed;
    scene.paint(game, dt, title, motion.matches);
    if (scene.splashed && !wasSplash) sound.play('splash');
    if (game.result) {
      endTime += dt;
      if (endTime > (game.result === 'empty' ? .34 : 1.25)) return sheet(game.result);
    }
    if (!title || !motion.matches) request();
  }

  function act(action) {
    if (elsewhere()) return;
    if (action === 'reset') return newGlass();
    if (action === 'pause' && menu.open) return resume();
    if (menu.open || game.result) return;
    if (action === 'audio') {
      el('audio').setAttribute('aria-pressed', String(sound.toggle()));
    } else if (action === 'help') {
      sheet('rules');
    } else if (action === 'sip' && !game.result) {
      if (title) newGlass();
      game.sip();
    } else if (playing()) {
      if (action === 'pause') sheet('pause');
      if (action === 'plug') game.plug();
      if (action === 'wrap' && game.gap) game.shelter();
    }
    if (playing()) hud();
  }

  el('play').addEventListener('click', () => newGlass());
  for (const name of ['audio', 'help', 'pause', 'sip', 'plug', 'wrap']) {
    el(name).addEventListener('click', () => act(name));
  }
  el('primary').addEventListener('click', () => {
    if (title) newGlass();
    else resume();
  });
  el('guide').addEventListener('click', () => sheet('rules'));
  el('restart').addEventListener('click', () => newGlass());
  el('home').addEventListener('click', () => newGlass(true));
  menu.addEventListener('cancel', e => {
    e.preventDefault();
    resume();
  });
  drink.addEventListener('click', e => {
    if (!playing() || !game.bubble) return;
    const gap = scene.gapAt(e.clientX, e.clientY);
    if (gap) game.plug(gap);
  });
  melt.addEventListener('pointerdown', e => {
    if (!playing() || e.button !== 0) return;
    e.preventDefault();
    melt.setPointerCapture(e.pointerId);
    held.add(e.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    melt.addEventListener(type, e => held.delete(e.pointerId));
  }
  melt.addEventListener('contextmenu', e => e.preventDefault());

  // Escape can make a mouse-opened dialog's trigger look keyboard-focused.
  function releasePointerFocus(e) {
    if (!e.detail) return;
    const button = e.target.closest('button');
    if (!button || button.closest('dialog')) return;
    const dialog = [menu, ...menus].find(d => d.open);
    if (!dialog) return button.blur();
    dialog.addEventListener('close', () => {
      if (playing()) button.blur();
    }, { once: true });
  }
  root.addEventListener('click', releasePointerFocus);
  document.getElementById('history-trigger').addEventListener('click', releasePointerFocus);

  window.addEventListener('keydown', e => {
    if (elsewhere() || e.defaultPrevented) return;
    const control = e.target.closest?.('a, button');
    if (e.key === ' ' && control && control !== melt) return;
    const action = keyAction(e);
    const enter = e.key === 'Enter' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing;
    if (menu.open && action !== 'reset' && action !== 'pause') return;
    if (title && !menu.open && !control && (enter || action === 'melt' && e.key === ' ')) {
      e.preventDefault();
      if (!e.repeat) newGlass();
      return;
    }
    if (!action || (title && action === 'melt')) return;
    e.preventDefault();
    if (e.repeat) return;
    if (action === 'melt' && playing()) held.add(keyId(e));
    else act(action);
  });
  window.addEventListener('keyup', e => held.delete(keyId(e)));
  function interrupt() {
    release();
    stamp = 0;
    if (!title && !game.result && !menu.open && !menus.some(d => d.open)) {
      if (document.hidden) return;
      sheet('pause');
    } else request();
  }
  for (const dialog of menus) {
    new MutationObserver(() => {
      release();
      stamp = 0;
      request();
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  }
  window.addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', interrupt);
  motion.addEventListener('change', () => { resize(); request(); });
  new ResizeObserver(resize).observe(root);
  document.fonts.ready.then(resize);
  el('play').disabled = false;
  resize();
  request();
}
