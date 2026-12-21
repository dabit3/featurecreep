import { CHAR, clamp } from './flight.js';

export async function loadArt() {
  const art = {};
  await Promise.all(['ship', 'ice', 'toast', 'char', 'shock', 'tempest', 'sky'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    art[name] = image;
  }));
  return art;
}

const fract = x => x - Math.floor(x);
const tau = Math.PI * 2;

function glow(ctx, x, y, r, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = light;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function turbine(ctx, t, thrust) {
  ctx.save();
  ctx.translate(-482, 0);
  ctx.scale(1 + .55 * thrust, 1 + .18 * thrust);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, -50, 0, 176, '#0779ffa0');
  for (let i = 0; i < 10; i++) {
    const size = 1 - i / 12;
    const length = size * (594 + 37 * Math.sin(53 * t + i * 4));
    const height = 62 * size;
    const fuel = ctx.createLinearGradient(0, 0, -length, 0);
    fuel.addColorStop(0, '#91ebffbc');
    fuel.addColorStop(.35, '#108aff63');
    fuel.addColorStop(1, '#416bff00');
    ctx.fillStyle = fuel;
    ctx.beginPath();
    ctx.moveTo(0, -height * .73);
    ctx.bezierCurveTo(-82, -height, -142, -height * .46, -length, -height * 1.75);
    ctx.lineTo(-length, height * 1.75);
    ctx.bezierCurveTo(-142, height * .46, -82, height, 0, height * .73);
    ctx.fill();
  }
  ctx.restore();
}

function wake(ctx, t, strength) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < 88; i++) {
    const age = fract(t * (.6 + fract(i * 7.137)) + i * .6727);
    const side = i % 2 ? -1 : 1;
    const x = 394 - 1380 * age;
    const y = side * (112 + (85 + fract(i * .738) * 135) * Math.sqrt(age));
    ctx.globalAlpha = strength * Math.pow(1 - age, 1.6);
    ctx.strokeStyle = i % 4 ? '#ffac44' : '#fffcc5';
    ctx.lineWidth = 1.4 + 3.4 * fract(i * .481);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7 - 40 * fract(i * .992), y + side * 3);
    ctx.stroke();
  }
  ctx.restore();
}

// Local units: 1,000 from the engine bell to the leading edge of the filling.
function spacecraft(ctx, art, width, t, flight, thrust, reduced) {
  const { phase, crust, toast } = flight || {};
  const flying = phase === 'flying';
  const intensity = !flight ? .85 : flying ? clamp((flight.heat - .21) * .98) : 0;
  ctx.save();
  ctx.scale(width / 1000, width / 1000);
  turbine(ctx, t, flying ? thrust : -.7);
  if (intensity) {
    ctx.globalAlpha = intensity;
    ctx.drawImage(art.shock, -694, -348, 1371, 697);
    ctx.globalAlpha = 1;
    if (!reduced) wake(ctx, t, intensity);
  }
  const layer = (image, opacity) => {
    if (opacity <= 0) return;
    ctx.globalAlpha = opacity;
    ctx.drawImage(image, -500, -254, 1000, 455);
  };
  layer(art.ship, 1);
  if (flight) {
    layer(art.ice, phase === 'cold' && flight.core < 0 ? 1 : clamp((59 - crust) / 77));
    layer(art.toast, toast);
    layer(art.char, clamp((crust - 198) / (CHAR - 198)) ** 2);
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 1;
  glow(ctx, -493, 0, 95, '#5ed6ffab');
  if (intensity) {
    ctx.globalAlpha = intensity * (.77 + .065 * Math.sin(t * 26));
    glow(ctx, 410, -122, 190, '#ff720492');
    glow(ctx, 450, 125, 150, '#ff440490');
    glow(ctx, 39, -117, 112, '#ff7d2990');
    glow(ctx, 268, 133, 75, '#ff8734df');
    ctx.globalAlpha = intensity * .43;
    const pulse = 6 * Math.sin(t * 27);
    ctx.drawImage(art.shock, -702 + pulse, -336, 1360, 672);
  }
  if (!reduced && (phase === 'served' || phase === 'burnt')) {
    for (let i = 0; i < 13; i++) {
      const age = fract(i * .317 + t * .52);
      ctx.globalAlpha = .5 * (1 - age);
      glow(ctx, 158 + i * 24 + Math.sin(t * 5 + i) * 12 - age * 80,
        -100 - age * 242, 25 + age * 60, phase === 'served' ? '#fff1dcba' : '#ff692485');
    }
  }
  ctx.restore();
}

function world(ctx, art, flight, w, h, radius, horizon, reduced) {
  const { distance, world, level } = flight;
  const skyWidth = Math.max(1.2 * w, h * 2);
  const parallax = reduced ? 0 : distance / world.length;
  ctx.drawImage(art.sky, .76 * w - .712 * skyWidth - .09 * w * parallax, 0,
    skyWidth, skyWidth * art.sky.height / art.sky.width);

  const x = .5 * w;
  const y = horizon + radius;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, horizon - 2, w, h - horizon + 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-.7 - level * .56 - distance * (reduced ? .0015 : .019));
  ctx.drawImage(art.tempest, -radius, -radius, radius * 2, radius * 2);
  ctx.restore();

  // Reuse the scattering layer as the cloud deck rotates beneath it.
  if (art.rim?.widthKey !== w || art.rim.heightKey !== h || art.rim.level !== level) {
    art.rim = atmosphere(w, h, radius, world.tint, level);
  }
  ctx.drawImage(art.rim.canvas, 0, horizon - h * .56, w, h);
}

function atmosphere(w, h, radius, blue, level) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 850 / Math.max(w, h));
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / w, canvas.height / h);
  const x = .5 * w, horizon = h * .56, y = horizon + radius;
  const rim = ctx.createRadialGradient(x, y, radius - .44 * h, x, y, radius + .54 * h);
  rim.addColorStop(0, '#080f28a2');
  rim.addColorStop(.29, blue + (level ? '8f' : '40'));
  rim.addColorStop(.415, blue + '2d');
  rim.addColorStop(.441, '#fff3df88');
  rim.addColorStop(.449, '#ffffffed');
  rim.addColorStop(.458, blue + 'ed');
  rim.addColorStop(.505, blue + 'a4');
  rim.addColorStop(.64, blue + '32');
  rim.addColorStop(1, blue + '00');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  const extent = Math.min(h, w * .9);
  glow(ctx, .34 * w, horizon, extent * .64, blue + '64');
  const sun = w * .894;
  const top = y - Math.sqrt(radius ** 2 - (sun - x) ** 2);
  glow(ctx, sun, top, .37 * extent, '#ff631896');
  glow(ctx, sun, top, .12 * extent, '#ffad38db');
  glow(ctx, sun, top, .044 * extent, '#ffffe7ff');
  return { canvas, widthKey: w, heightKey: h, level };
}

function guide(ctx, f, w, h, nose, radius, scale) {
  // Project the pressure surface ahead, not an arbitrary screen-space lane.
  const middle = x => h * .5 - (f.band(f.distance + (x - nose) / w * 53) - 65) * scale
    + radius - Math.sqrt(radius ** 2 - (x - w * .5) ** 2);
  const path = (offset, backwards) => {
    for (let i = 0; i <= 60; i++) {
      const x = (backwards ? 60 - i : i) * w / 60;
      ctx.lineTo(x, middle(x) + offset);
    }
  };
  const half = 3.5 * scale;
  ctx.save();
  const band = ctx.createLinearGradient(0, 0, w, 0);
  band.addColorStop(0, '#ffb52700');
  band.addColorStop(.5, '#ffc11836');
  band.addColorStop(1, '#ffb63260');
  ctx.fillStyle = band;
  ctx.beginPath();
  path(-half, false);
  path(half, true);
  ctx.fill();
  for (const s of [-1, 1]) {
    ctx.beginPath();
    path(s * half, false);
    ctx.strokeStyle = '#742b075c';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = '#ffdd73';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.beginPath();
  path(0, false);
  ctx.setLineDash([9, 13]);
  ctx.lineDashOffset = f.distance * 6;
  ctx.strokeStyle = '#fff3b8c5';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

export function draw(ctx, art, w, h, time, flight, thrust, reduced) {
  const portrait = w < .94 * h;
  const t = reduced ? 0 : time;
  const phase = flight?.phase;
  const playing = phase === 'ready' || phase === 'flying';
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  if (!playing) {
    const size = portrait ? Math.min(.82 * w, .51 * h) : Math.min(.472 * w, .94 * h);
    const offset = flight && portrait ? .31 : .49;
    ctx.translate(w * (portrait ? .464 : .715), h * (portrait ? offset : .502) + Math.sin(t * 1.4) * h * .007);
    ctx.rotate(-.286 + .018 * Math.cos(t * 1.7));
    spacecraft(ctx, art, size, t, flight, 0, reduced);
  } else {
    const radius = Math.max(w * 1.16, h * .98);
    const scale = h * (h < 480 ? .0062 : .0078);
    const horizon = h * (.64 + (flight.altitude - 65) * .0015);
    const nose = (portrait ? .644 : .562) * w;
    const size = Math.min(w * (portrait ? .55 : .328), h * .65);
    const y = h * .5 - (flight.altitude - 65) * scale;
    world(ctx, art, flight, w, h, radius, horizon, reduced);
    guide(ctx, flight, w, h, nose, radius, scale);
    const pitch = flight.pitch * (reduced ? .4 : .91);
    const shake = reduced || phase === 'ready' ? 0 : clamp(flight.heat - .6, 0, 1.25);
    ctx.translate(nose - .5 * size * Math.cos(pitch), y + .5 * size * Math.sin(pitch)
      + Math.sin(t * 52) * shake * size * .005);
    ctx.rotate(-pitch);
    spacecraft(ctx, art, size, t, flight, thrust, reduced);
  }
  ctx.restore();
}
