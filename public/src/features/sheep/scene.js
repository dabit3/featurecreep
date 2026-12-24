import { GOAL } from './rhythm.js';

const TAU = Math.PI * 2;
const clamp = n => Math.min(1, Math.max(0, n));
export const BEDROOM_AT = .36;

export async function loadArt() {
  const art = { lids: document.createElement('canvas') };
  await Promise.all(['lamb', 'fence', 'bell'].map(async name => {
    const image = new Image();
    image.src = new URL(`./art/${name}.webp`, import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function oval(ctx, x, y, w, h, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function sparkle(ctx, x, y, size) {
  ctx.fillStyle = '#fff6c3';
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  for (const [a, b] of [[.68, 0], [0, 1], [-.68, 0], [0, -1]]) {
    ctx.quadraticCurveTo(x, y, x + a * size, y + b * size);
  }
  ctx.fill();
}

function glow(ctx, x, y, size, color) {
  const halo = ctx.createRadialGradient(x, y, 0, x, y, size);
  halo.addColorStop(0, color);
  halo.addColorStop(1, '#ffb84a00');
  ctx.fillStyle = halo;
  ctx.fillRect(x - size, y - size, 2 * size, 2 * size);
}

function shadow(ctx, x, y, size, depth = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, .15);
  ctx.globalAlpha = depth;
  glow(ctx, 0, 0, size, '#180b25f2');
  ctx.restore();
}

function meadow(ctx, w, h, t, base, radius, s) {
  for (let i = 1; i <= 24; i++) {
    const x = w * ((.617 * i) % 1) + 6 * Math.sin(i * 8 + t);
    const y = h * ((.237 * i) % .8) + 7 * Math.cos(i * 6 + .76 * t);
    const a = .5 + .5 * Math.sin(i * 14 + t * 2);
    if (y > .41 * h) {
      glow(ctx, x, y, s * .08, '#ffc54d55');
      oval(ctx, x, y, 2 * a, 3 * a, '#ffe7a3');
    } else {
      sparkle(ctx, x, y, a * s * .032);
    }
  }
  // A running stitch follows the two lanes around the quilt.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(w / 2, base + .022 * s, radius, s * .1, 0, 0, TAU);
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2.5, s * .02);
  ctx.setLineDash([.048 * s, .048 * s]);
  ctx.strokeStyle = '#381f3799';
  ctx.stroke();
  ctx.lineWidth *= .55;
  ctx.strokeStyle = '#ffe9acde';
  ctx.stroke();
  ctx.restore();
}

function fence(ctx, art, x, base, s, clock, still) {
  const ring = clock >= 0 && clock < .62;
  const top = base - .677 * s;
  shadow(ctx, x, base, s * .64);
  ctx.drawImage(art.fence, x - s / 2, top, s, s * .677);
  ctx.save();
  ctx.translate(x, top + s * .11);
  if (ring && !still) ctx.rotate(.55 * Math.sin(clock * 35) * (1 - clock / .62));
  if (ring) glow(ctx, 0, .128 * s, .42 * s, '#ffdc55');
  ctx.drawImage(art.bell, -.073 * s, 0, .146 * s, .219 * s);
  if (ring) {
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      sparkle(ctx, Math.cos(a) * s * .17, (.12 + Math.sin(a) * .158) * s, s * .04);
    }
  }
  ctx.restore();
}

function puff(ctx, x, y, size, age) {
  ctx.save();
  ctx.globalAlpha = .68 * (1 - age);
  for (const [dx, dy, r] of [[-.65, 0, .6], [.37, -.21, .73], [-.2, -.6, .62]]) {
    oval(ctx, x + dx * size, y + dy * size, size * r, size * r, '#fff6e9');
  }
  ctx.restore();
}

// Six columns of hand-rigged poses. Anchor at the contact point of the hooves.
function sprite(ctx, image, frame, x, y, width, squash = 1, direction = 1, tilt = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(direction * width / 336, width * squash / 336);
  ctx.rotate(tilt);
  ctx.drawImage(image, frame % 6 * 336, Math.floor(frame / 6) * 240, 336, 240,
    -168, -234, 336, 240);
  ctx.restore();
}

function idle(ctx, image, x, y, s, t) {
  const blink = t % 3.2;
  const frame = blink > 2.8 ? (blink > 2.94 && blink < 3.1 ? 5 : 4)
    : [0, 1, 2, 3, 2, 1][Math.floor(t * 5) % 6];
  shadow(ctx, x, y, s * .55);
  sprite(ctx, image, frame, x, y, s);
  const age = (t / 1.2) % 1;
  puff(ctx, x + (.39 + .15 * age) * s, y - (.18 + .12 * age) * s, s * .062 * age, age);
}

function moving(ctx, image, run, x, y, s, t, crash, still) {
  const over = run.pass === 'over';
  const dir = over ? 1 : -1;
  const p = clamp(run.flight);
  const arc = 4 * p * (1 - p);
  const height = over ? s * 1.04 * arc : 0;
  const stride = Math.floor(t * 30) % 12;
  let frame = 6 + stride;
  let scale = 1;
  let tilt = 0;
  if (crash) {
    frame = 36 + Math.min(3, Math.floor(crash * 11));
    x += dir * s * (still ? 0 : .14 * Math.sin(13 * crash));
    tilt = still ? 0 : -.24 * Math.sin(10 * crash);
  } else if (p > 0 && p < 1) {
    if (over) {
      frame = p < .045 ? 18 : p < .17 ? 19 : p < .38 ? 20 : p < .65 ? 21 : p < .89 ? 22 : 23;
      tilt = still ? 0 : (p - .5) * .24;
    } else {
      frame = 24 + stride;
      scale = .83;
    }
  }
  shadow(ctx, x, y, s * .48, 1 - arc * .58);
  if (!still) {
    for (let i = 0; i < 5; i++) {
      const age = (t * 2.7 + i * .2) % 1;
      const px = x - dir * s * (.3 + age * .45);
      const py = y - height - s * (.08 + .08 * Math.sin(i * 13) + age * .06);
      if (p > 0 && p < 1) sparkle(ctx, px, py, s * .047 * (1 - age));
      else puff(ctx, px, py, s * .04 * (1 - age), age);
    }
  }
  sprite(ctx, image, frame, x, y - height, s, scale, dir, tilt);
}

function eyelids(world, mask, w, h, center, sleep, t) {
  if (sleep <= 0) return;
  if (sleep >= 1) {
    world.fillStyle = '#020108';
    world.fillRect(0, 0, w, h);
    return;
  }
  // A low-res alpha mask keeps the near-camera lashes out of focus.
  const scale = 300 / Math.max(w, h);
  if (mask.width !== Math.round(w * scale) || mask.height !== Math.round(h * scale)) {
    mask.width = Math.round(w * scale);
    mask.height = Math.round(h * scale);
  }
  const ctx = mask.getContext('2d');
  ctx.setTransform(mask.width / w, 0, 0, mask.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const shut = sleep ** 1.16;
  ctx.fillStyle = `rgba(10, 3, 33, ${shut * .54})`;
  ctx.fillRect(0, 0, w, h);
  for (const sign of [1, -1]) {
    ctx.save();
    ctx.translate(0, center);
    ctx.scale(1, sign);
    const gap = (sign === 1 ? center : h - center) * (1 - shut);
    const breath = .008 * Math.sin(t * 2.75) * sleep;
    const curve = Math.min(h * .18, gap * .83) * Math.min(1, sleep * 6);
    const edge = u => -gap + h * breath + curve * (2 * u - 1) ** 2;
    // A graduated penumbra, then an opaque lid and fine tapered lashes.
    for (let i = 14; i >= 0; i--) {
      const dy = h * .005 * i;
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(0, edge(0) + dy);
      ctx.quadraticCurveTo(w / 2, edge(.5) - curve + dy, w, edge(1) + dy);
      ctx.lineTo(w, -h);
      ctx.fillStyle = i === 0 ? '#060416' : 'rgba(15, 6, 32, .086)';
      ctx.fill();
    }
    ctx.fillStyle = '#090419bb';
    for (let i = 0; i <= 32; i++) {
      const u = i / 32;
      const x = w * u, y = edge(u) - 1;
      const length = Math.min(w, h) * (sign === 1 ? .05 : .026) * (1 + .3 * Math.sin(i * 17));
      const curl = (u - .5) * 1.6 + .22 * Math.cos(i * 4);
      ctx.beginPath();
      ctx.moveTo(x - 3, y - 3);
      ctx.quadraticCurveTo(x, y + length * .65, x + curl * length, y + length);
      ctx.quadraticCurveTo(x + 4, y + length * .4, x + 3, y - 3);
      ctx.fill();
    }
    ctx.restore();
  }
  world.drawImage(mask, 0, 0, w, h);
}

export function drawScene(ctx, art, w, h, run, time, sleep, ending, still) {
  const t = still ? 0 : time;
  ctx.clearRect(0, 0, w, h);
  const narrow = w < h * 1.14;
  if (ending >= BEDROOM_AT) {
    if (run.result === 'won') {
      const s = Math.min(w * .34, h * .32);
      const x = w * (narrow ? .25 : .62);
      const y = h * (narrow ? .61 : .79);
      const settle = still ? 1 : clamp((ending - BEDROOM_AT) * 2);
      shadow(ctx, x, y, s * .55);
      const frame = settle < 1 ? 37 + Math.floor(3 * settle) : 40 + Math.floor(t * 1.6) % 2;
      sprite(ctx, art.lamb, frame, x, y, s, 1 + .023 * Math.sin(t * 3), narrow ? 1 : -1);
    }
    return;
  }
  const s = Math.min(w * .31, h * .295);
  const base = h * (narrow ? .676 : .69);
  const radius = Math.min(w * .333, h * .67);
  const center = base - .24 * s;
  const closed = sleep / (GOAL - 1);
  if (closed < 1) {
    meadow(ctx, w, h, t, base, radius, s);
    fence(ctx, art, w / 2, base, s, run?.clock ?? -1, still);
    if (!run) {
      idle(ctx, art.lamb, w / 2 - Math.max(s, radius * .56), base + s * .09, s * 1.1, t);
    } else {
      const u = run.position(narrow);
      const x = w / 2 + radius * u;
      const over = run.pass === 'over';
      const y = base + s * (.022 + (over ? .1 : -.017) * Math.sqrt(Math.max(0, 1 - u * u)));
      const size = s * (over ? .9 : .81);
      moving(ctx, art.lamb, run, x, y, size, time, run.result === 'lost' ? ending : 0, still);
    }
  }
  eyelids(ctx, art.lids, w, h, center, closed, t);
}
