import { arrows } from './rules.js';

export function arrow(slot) {
  const { dx, dy } = arrows[slot];
  const angle = Math.atan2(dx, -dy) * 180 / Math.PI;
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><path transform="rotate(${angle} 24 24)" d="M24 2 45 23H32V45H16V23H3Z"/></svg>`;
}

function place(el, { x, y }) {
  el.style.left = x * 100 / 7 + '%';
  el.style.top = y * 20 + '%';
}

function unit(parent, at, kind, slot) {
  const el = document.createElement('div');
  el.className = 'tg-unit ' + kind;
  if (slot != null) el.innerHTML = arrow(slot);
  place(el, at);
  parent.append(el);
  return el;
}

const floor = { '#': 'chute', '.': 'plate', R: 'plate', v: 'vent', P: 'dock' };
const location = ({ x, y }) => String.fromCharCode(65 + x) + (y + 1);

export function board(get, sound) {
  const bot = get('bot');
  const effects = get('effects');
  const preview = get('preview');
  const pads = get('pads');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const animations = new Set();
  let deck;
  let frozen = false;
  let description;

  function draw(state) {
    if (deck !== state.deck) {
      deck = state.deck;
      const tiles = get('tiles');
      tiles.replaceChildren();
      const hazards = [];
      let pod;
      deck.rows.forEach((row, y) => [...row].forEach((ch, x) => {
        unit(tiles, { x, y }, 'tg-' + floor[ch]);
        if (ch === '#') hazards.push(location({ x, y }));
        if (ch === 'P') pod = location({ x, y });
      }));
      description = 'Pod ' + pod + '. Chutes: ' + hazards.join(', ') + '.';
    }
    preview.replaceChildren();
    effects.replaceChildren();
    pads.replaceChildren();
    for (const pad of state.pads) unit(pads, pad, 'tg-pad', pad.slot);
    bot.hidden = state.status === 'fell';
    place(bot, state.robot);
    get('board').classList.toggle('tg-docked', state.status === 'escaped');
    const markers = state.pads.map(p => location(p) + ' ' + arrows[p.slot].name);
    const position = bot.hidden ? 'Robot lost' : 'Robot ' + location(state.robot);
    get('board').ariaLabel = position + '. ' + description + ' Pads: ' + (markers.join(', ') || 'none');
  }

  function trajectory(route) {
    if (route.length === 1) return;
    const paths = [];
    for (let i = 1; i < route.length; i++) {
      const { x, y } = route[i - 1];
      const dx = route[i].x - x;
      const dy = route[i].y - y;
      const angle = Math.atan2(dy, dx) * 180 / Math.PI;
      const length = Math.hypot(dx, dy) * 100;
      const bend = dy === 0 && dx < 0 ? 1 : -1;
      paths.push(`<g transform="translate(${100 * x + 50} ${100 * y + 50}) rotate(${angle}) scale(1 ${bend})">
        <path d="M39 25 Q${length / 2} 77 ${length - 44} 29" stroke-dasharray="9 11"/>
        <path d="M${length - 63} 25 l24 1 -9 22"/>
      </g>`);
    }
    preview.insertAdjacentHTML('beforeend',
      `<svg class="tg-arc" viewBox="0 0 700 500" aria-hidden="true">${paths.join('')}</svg>`);
  }

  function shadow(turn) {
    preview.replaceChildren();
    if (!turn) return;
    const { route, slot, drop, discard } = turn;
    if (deck.rows[route[0].y]?.[route[0].x]) {
      const step = unit(preview, route[0], 'tg-step', route.length > 1 ? null : slot);
      step.classList.toggle('tg-risk', turn.next.status === 'fell');
    }
    if (discard !== 'edge') {
      const target = unit(preview, drop, 'tg-shadow', slot);
      target.classList.toggle('tg-discard', !!discard);
    }
    trajectory(route);
  }

  function freeze(value) {
    frozen = value;
    for (const a of animations) value ? a.pause() : a.play();
  }

  function cancel() {
    for (const a of animations) a.cancel();
    animations.clear();
    effects.replaceChildren();
  }

  async function animate(el, frames, duration) {
    if (motion.matches) return;
    const anim = el.animate(frames, { duration, easing: 'ease-in-out' });
    animations.add(anim);
    if (frozen) anim.pause();
    try { await anim.finished; } finally { animations.delete(anim); }
  }

  async function toss({ drop, slot, discard }, key) {
    const cap = unit(effects, drop, 'tg-pad tg-flying', slot);
    if (discard === 'edge') {
      // Keep an off-board drop just outside the nearest rail.
      place(cap, { x: Math.min(7, Math.max(-1, drop.x)), y: Math.min(5, Math.max(-1, drop.y)) });
    }
    const a = key.getBoundingClientRect();
    const b = cap.getBoundingClientRect();
    const dx = a.left + a.width / 2 - b.left - b.width / 2;
    const dy = a.top + a.height / 2 - b.top - b.height / 2;
    const scale = a.width / (b.width * .8);
    const pose = (x, y, size, deg) => `translate(${x}px,${y}px) scale(${size}) rotate(${deg}deg)`;
    await animate(cap, [
      { transform: pose(dx, dy, scale, 0) },
      { transform: pose(dx, dy - 12, scale * 1.08, -9), offset: .22 },
      { transform: pose(dx * .52, dy * .52 - b.width, 1.38, 15), offset: .55 },
      { transform: 'none', offset: .9 },
      { transform: 'scale(.93)' },
    ], 410);
    preview.replaceChildren();
    if (discard) {
      sound.play('drop');
      await animate(cap, [{}, { transform: 'scale(.05) rotate(80deg)', opacity: 0 }], 195);
      cap.remove();
    } else {
      sound.play('land');
      cap.classList.remove('tg-flying');
      pads.append(cap);
    }
  }

  async function stride(from, to, jump) {
    if (jump) sound.play('launch');
    const x = (to.x - from.x) * 100;
    const y = (to.y - from.y) * 100;
    const mid = `translate(${x / 2}%,${y / 2 - (jump ? 48 : 13)}%)`;
    await animate(bot, [
      { transform: 'none' },
      { transform: 'scale(1.06,.89)', offset: .12 },
      { transform: mid + ` rotate(${Math.sign(x || y) * (jump ? 15 : 6)}deg) scale(${jump ? 1.27 : 1.04})` },
      { transform: `translate(${x}%,${y}%)` },
    ], jump ? 475 : 330);
    place(bot, to);
  }

  async function play(turn, from, key) {
    const { route, next } = turn;
    sound.play('peel');
    key.classList.add('tg-snapping');
    await Promise.all([toss(turn, key), stride(from, route[0], false)]);
    for (let i = 1; i < route.length; i++) {
      const ring = unit(effects, route[i - 1], 'tg-ring');
      await Promise.all([
        animate(ring, [{ transform: 'scale(.6)' }, { transform: 'scale(1.75)', opacity: 0 }], 430),
        stride(route[i - 1], route[i], true),
      ]);
      ring.remove();
    }
    if (next.status === 'fell') {
      sound.play('drop');
      await animate(bot, [{}, { transform: 'scale(.05) rotate(150deg)', opacity: 0 }], 260);
    } else if (next.status === 'escaped') {
      sound.play('dock');
      const ring = unit(effects, next.robot, 'tg-ring');
      await Promise.all([
        animate(ring, [{}, { transform: 'scale(2)', opacity: 0 }], 420),
        animate(bot, [{}, { transform: 'scale(.53)', offset: .7 }, { transform: 'scale(.6)' }], 420),
      ]);
    }
  }

  return { draw, shadow, play, cancel, freeze };
}
