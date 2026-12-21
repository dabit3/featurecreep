import { lastKey, letter, moves, octave } from './score.js';

const tau = Math.PI * 2;
const mix = (a, b, t) => a + t * (b - a);
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const ease = n => clamp(n) ** 2 * (3 - 2 * clamp(n));

export function wash(c, x, y, w, h, color) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function gradient(c, x, y, dx, dy, colors) {
  const g = c.createLinearGradient(x, y, x + dx, y + dy);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function trapezoid(c, color, x, y, w, a, b, width) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + w, y);
  c.lineTo(a + width, b);
  c.lineTo(a, b);
  c.closePath();
  c.fill();
}

const ebonyWidth = .58, ebonyLength = .46, ebonyLip = .17;
const hasSharp = i => i >= 0 && i < lastKey + octave && letter(i) !== 'B' && letter(i) !== 'E';

function ebony(c, x, y, u, front, end) {
  const width = u * ebonyWidth;
  const a = front - width / 2;
  const b = x - width / 2;
  const lip = (end - y) * ebonyLip;
  trapezoid(c, '#23100577', b, y, width * 1.2, a - .05 * u, end + lip, width * 1.39);
  trapezoid(c, '#0d0808', b, y, width, a, end + lip * .57, width);
  c.fillStyle = gradient(c, a, 0, width, 0, ['#3a251d', '#110b09', '#080508', '#271b19']);
  c.beginPath();
  c.roundRect(a, end - lip, width, lip * 1.9, 2);
  c.fill();
  trapezoid(c, gradient(c, 0, y, 0, end - y, ['#0c0808', '#382b29', '#0c0909', '#261e1d']),
    b, y, width, a, end, width);
  trapezoid(c, '#f6d5a658', b + 1, y, 1, a + 1, end, 1.6);
  trapezoid(c, '#ffebcc70', b + 2, y, 0, a + 2, end, .48);
  c.fillStyle = '#d9b88a78';
  c.fillRect(a + 1, end - 1, width - 2, 1.2);
}

function engraving(c, x, y, u, text, color) {
  c.font = '700 ' + u + 'px "EB Garamond",serif';
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y);
}

function white(c, k, i, dz, hot, reachable, wrong) {
  const { u, top, length, depth, at, taper } = k;
  const x = at(i), rear = at(i, 0);
  const y = top - dz * .18;
  const front = top + length - dz;
  const lifted = dz > 1;
  const echo = i > lastKey;
  const width = u - Math.max(1, u * .024);
  const face = depth + dz;
  // The rear pivots on the balance rail; only the front lip makes the full excursion.
  if (lifted) {
    trapezoid(c, '#40221069', rear, y, width * taper, x + dz * .32, front + face, width);
  }
  c.fillStyle = gradient(c, 0, front, 0, face, lifted
    ? ['#422213', '#be7f35', '#f5c774', '#a5662f', '#603316', '#2e140e']
    : ['#876646', '#cdaf88', '#b6946d', '#8d6442']);
  c.fillRect(x, front - 2, width, face + 2);
  const ivory = gradient(c, 0, y, 0, front - y, wrong
    ? ['#80543f', '#ff9f6b', '#f0492a', '#e66743']
    : hot ? ['#a25722', '#ffe5a3', '#ffbd4a', '#fff2b6']
    : echo ? ['#43332b', '#a47a42', '#c39455', '#edcc83']
    : lifted ? ['#bd9868', '#fff7db', '#fae4bc', '#fbc76e']
    : ['#7a604c', '#e5ccb0', '#f3e8d3', '#fff4dc', '#f6e5cb']);
  trapezoid(c, ivory, rear, y, width * taper, x, front, width);
  trapezoid(c, '#fffef5af', rear, y, 1, x, front, 2);
  trapezoid(c, '#8f674749', rear + width * taper - 1, y, 1, x + width - 2, front, 2);
  if (i % 3 === 0) trapezoid(c, '#ab57240d', rear, y, width * taper, x, front, width);
  c.fillStyle = '#fff9dbdd';
  c.fillRect(x + 1, front - 2.5, width - 2, 2.5);
  c.fillStyle = '#4a281ba8';
  c.fillRect(x, front, width, 1);
  const mid = at(i + .5, .83);
  const labelY = mix(y, front, .842);
  const size = Math.min(u * .56, length * .271, 29);
  if (hot || reachable || wrong) {
    c.beginPath();
    c.arc(mid, labelY, size * .71, 0, tau);
    c.fillStyle = hot || wrong ? '#922e19' : '#583124';
    c.fill();
    c.lineWidth = 1.2;
    c.strokeStyle = '#ffda85';
    c.stroke();
  }
  if (!k.cover) {
    engraving(c, mid, labelY + size * .05, size, letter(i),
      reachable || hot || wrong ? '#fff4d3' : lifted ? '#572709' : '#594030db');
    if (lifted && dz > depth * .48) {
      engraving(c, x + width / 2, front + face * .52, Math.min(size * .78, face * .62), '↑', '#51220d');
    }
  }
}

function octaveTrail(c, k, strike, t) {
  const p = (t - strike.landed) / 1.12;
  if (p < 0 || p >= 1) return;
  const x = k.at(strike.key + .5, .63);
  const end = k.at(strike.key + octave + .5, .63);
  const y = k.top + k.length * .61;
  const h = k.length * .8;
  c.save();
  c.globalAlpha = (1 - p) ** 1.3;
  c.strokeStyle = '#ffca62';
  c.lineWidth = Math.min(k.u * .05, 2);
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo((x + end) / 2, y - h * 1.65, end, y - h * .38);
  c.stroke();
  for (let i = 0; i < 10; i++) {
    const q = clamp(p * 2.7 - i * .036);
    if (i && (q === 0 || q === 1)) continue;
    const a = mix(x, end, q), b = y - h * (3.3 * q * (1 - q) + q * q * .38);
    wash(c, a, b, k.u * .33, k.u * .33, '#ffbf29da');
    c.fillStyle = '#fff5ba';
    c.fillRect(a - 1.5, b - 1.5, 3, 3);
  }
  c.restore();
}

export function keyboard(w, h, portrait, cover) {
  const top = h * (portrait ? .423 : .451);
  const length = h * (portrait ? .138 : .18);
  const depth = length * .23;
  const wide = w / h;
  const span = portrait ? w * 1.055 : w * .869;
  const visible = cover ? Math.max(13.2, wide * 8.55) : clamp(wide * 10.9, 13.6, 28);
  const u = span / visible;
  const taper = portrait ? .96 : .917;
  const center = w * (portrait ? .5 : .505);
  const k = {
    u, top, length, depth, taper, cover, first: cover ? 0 : -6.4,
    bottom: top + length + depth,
    at(i, f = 1) {
      return center + ((i - k.first) * u - span / 2) * mix(taper, 1, f);
    },
    follow(foot) {
      // Both the tip of the brush and the sympathetic key stay in frame.
      return clamp(foot - Math.max(5.15, visible * .38), -6.4, lastKey + octave + 1 - visible);
    },
    camera(motion, foot, t, reduced) {
      if (!motion?.duration || reduced || motion.move === 'tail') return k.follow(foot);
      const from = k.follow(motion.from), to = k.follow(motion.key);
      // On narrow stages the new octave can land beyond the right cheek.
      // Start panning mid-leap so the whole rising key is visible on contact.
      const lead = clamp(motion.key + octave + 1.35 - visible - from, 0, to - from);
      const before = ease(((t - motion.start) / motion.duration - .2) / .8);
      const after = motion.landed === null ? 0 : ease((t - motion.landed) / .18);
      return from + lead * before + (to - from - lead) * after;
    },
    hit(x, y) {
      if (y < top || y > this.bottom) return null;
      const f = clamp((y - top) / length);
      const position = (x - center) / (u * mix(taper, 1, f)) + visible / 2 + this.first;
      const seam = Math.round(position);
      if (f <= ebonyLength * (1 + .9 * ebonyLip) && hasSharp(seam - 1) &&
          Math.abs(x - this.at(seam, Math.min(f, ebonyLength))) <= u * ebonyWidth / 2) return null;
      const i = Math.floor(position);
      return i >= 0 && i <= lastKey && x >= this.at(this.first, f) &&
        x < this.at(this.first + visible, f) ? i : null;
    },
    visible,
  };
  return k;
}

export function drawKeys(c, k, game, strike, t, hint, reduced) {
  const { u, top, length, depth, first, visible, at } = k;
  const rear = at(first, 0);
  const front = at(first);
  const span = visible * u;
  const bottom = k.bottom;
  c.save();
  c.beginPath();
  c.moveTo(rear - 1, top - 5);
  c.lineTo(rear + span * k.taper + 1, top - 5);
  c.lineTo(front + span + 1, top + length);
  c.lineTo(front + span + 1, bottom + 1);
  c.lineTo(front - 1, bottom + 1);
  c.lineTo(front - 1, top + length);
  c.closePath();
  c.clip();
  c.fillStyle = '#25120b';
  c.fillRect(front - 2, top - 5, span + 4, bottom - top + 7);
  if (first < 0) {
    c.fillStyle = gradient(c, 0, top, 0, bottom - top,
      ['#1a0c08', '#42261a', '#140e0c', '#4e2e20', '#27130f', '#0d0706']);
    c.fillRect(front, top, Math.max(at(0), at(0, 0)) - front, bottom - top);
    c.strokeStyle = '#cf914e87';
    c.lineWidth = 1.3;
    c.strokeRect(front + u * .24, top + depth * .58, at(0) - front - u * .42, length - depth * .97);
  }
  c.fillStyle = '#500d0c';
  c.fillRect(front, top - 5, span, 6);
  c.fillStyle = '#be2d25';
  c.fillRect(front, top - 3, span, 2);
  const start = Math.max(0, Math.floor(first));
  const end = Math.min(lastKey + octave, Math.ceil(first + visible));
  const played = strike?.landed != null;
  const since = played ? t - strike.landed : Infinity;
  const impact = reduced ? 1 : ease(since / .108);
  const reach = new Set();
  if (game?.state === 'playing') {
    for (const move in moves) {
      const key = game.keyFor(move);
      if (key !== null && !game.raised.has(key)) reach.add(key);
    }
  }
  const raised = [];
  for (let i = start; i <= end; i++) {
    let height = game?.raised.has(i) ? 1 : 0;
    if (played && impact < 1) height = mix(strike.before.has(i) ? 1 : 0, height, impact);
    if (height) {
      raised.push([i, height]);
      continue;
    }
    const paw = game?.foot === i;
    const tail = strike?.move === 'tail' && strike.key === i && played;
    const press = tail ? Math.max(0, 1 - since / .32) : paw ? 1 : 0;
    white(c, k, i, -depth * .36 * press, i === hint, reach.has(i),
      game?.state === 'awake' && strike?.key === i);
  }
  for (let i = start; i <= end; i++) {
    if (hasSharp(i)) ebony(c, at(i + 1, 0), top, u, at(i + 1, ebonyLength), top + length * ebonyLength);
  }
  for (const [i, height] of raised) {
    const dz = height * length * .335;
    wash(c, at(i + 1), bottom - depth, u * .95, depth * 2.7, '#24120ec4');
    white(c, k, i, dz, false, false, false);
  }
  const glow = gradient(c, front, 0, span, 0,
    ['#33140033', '#fff4c82d', '#ffcf6f09', '#4225110f', '#30140842']);
  c.fillStyle = glow;
  c.fillRect(front, top, span, bottom - top);
  c.restore();
  if (played && strike.move !== 'tail' && !reduced) octaveTrail(c, k, strike, t);
}
