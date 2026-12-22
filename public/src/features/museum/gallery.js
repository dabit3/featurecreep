import { beamFor, clamp, galleries, inBeam, pigments, spread } from './tour.js';

const tau = 2 * Math.PI;

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

// Retain the painted scales and specular highlights. The eye moves independently.
function tint(art, color) {
  const ctx = surface(544, 272);
  ctx.drawImage(art, 0, 0, 544, 272);
  const pixels = ctx.getImageData(0, 0, 544, 272);
  const rgb = color?.match(/../g).map(c => parseInt(c, 16));
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const light = (.3 * d[i] + .6 * d[i + 1] + .1 * d[i + 2]) / 153;
    if (!rgb) {
      // A relief mask leaves the silk pattern and moving flashlight visible through the scales.
      const alpha = i + 3, row = ctx.canvas.width * 4 * 3;
      const rim = !d[alpha - 12] || !d[alpha + 12] || !d[alpha - row] || !d[alpha + row];
      d.fill(light > 1 || rim ? 255 : 0, i, i + 3);
      d[i + 3] *= rim ? .48 : Math.abs(light - 1) * .5;
      continue;
    }
    for (let k = 0; k < 3; k++) {
      d[i + k] = rgb[k] * Math.min(1, light ** 1.4) + Math.max(0, light - 1) ** 1.7 * 360;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return ctx.canvas;
}

function monochrome(image, frame) {
  const { x, y, size, height } = frame;
  const scale = image.width / 1600;
  const ctx = surface(size * 2, height * 2);
  ctx.drawImage(image, (x - size / 2) * scale, (y - height / 2) * scale, size * scale, height * scale,
    0, 0, ctx.canvas.width, ctx.canvas.height);
  const pixels = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = .29 * d[i] + .96 * d[i + 1] + .1 * d[i + 2];
  ctx.putImageData(pixels, 0, 0);
  return ctx.canvas;
}

export async function loadArt() {
  const art = {};
  const names = ['chameleon', 'watchman', ...galleries.flatMap(g => [g.art, g.art + '-dawn'])];
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await img.decode();
    art[name] = img;
  }));
  art.gray = new Map();
  for (const room of galleries) {
    for (const frame of room.paintings) art.gray.set(frame, monochrome(art[room.art], frame));
  }
  for (const [name, { hex }] of Object.entries(pigments)) art[name] = tint(art.chameleon, hex.slice(1));
  art.relief = tint(art.chameleon);
  art.beam = torch();
  return art;
}

function oval(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, 0, 0, tau);
  ctx.fill();
}

function glow(ctx, x, y, radius, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + '00');
  oval(ctx, x, y, radius, radius, gradient);
}

function shadow(ctx, x, y, w, h) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, h / w);
  glow(ctx, 0, 0, w, '#100705de');
  ctx.restore();
}

function torch() {
  const ctx = surface(520, 360);
  const pixels = ctx.createImageData(520, 360);
  const d = pixels.data;
  const slope = Math.tan(spread);
  for (let i = 0; i < d.length; i += 4) {
    const x = i / 4 % pixels.width, y = Math.floor(i / 4 / pixels.width) - pixels.height / 2;
    const across = Math.abs(y) / (7 + x * slope);
    const range = Math.hypot(x, y) / 500;
    const falloff = clamp((1.03 - range) * 12, 0, 1) * clamp((1.04 - across) * 9, 0, 1);
    const hot = Math.exp(-range * 3.5);
    d[i] = 255;
    d[i + 1] = 194 + hot * 56;
    d[i + 2] = 84 + hot * 90;
    d[i + 3] = (47 + 135 * hot + 30 * (1 - across)) * falloff;
  }
  ctx.putImageData(pixels, 0, 0);
  return ctx.canvas;
}

function light(ctx, beam, clock, texture) {
  ctx.save();
  ctx.translate(beam.x, beam.y);
  ctx.scale(beam.direction, 1);
  ctx.rotate(beam.angle);
  const { reach } = beam;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(texture, 0, -.36 * reach, reach * 1.04, reach * .72);
  ctx.save();
  ctx.translate(reach * .92, 0);
  ctx.scale(.51, 1.25);
  glow(ctx, 0, 0, reach * .31, '#ffe59490');
  ctx.restore();
  for (let i = 0; i < 17; i++) {
    const x = 33 + (i * 79 + clock * 14) % (reach - 55);
    oval(ctx, x, Math.sin(i * 13 + clock * .51) * x * .25, 1.4, 1.4, '#fff2b67d');
  }
  ctx.restore();
}

function watchman(ctx, g, beam, art, reduced) {
  const standing = reduced || g.state === 'inspect' || g.state === 'alert';
  const stride = standing ? .42 : Math.cos(g.stride / 36);
  const lift = standing ? 0 : Math.sin(g.stride / 36);
  shadow(ctx, g.x, g.y, 118, 18);
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.scale(beam.scale * g.direction, beam.scale);
  ctx.translate(-256, -764);
  // Articulated boots shear from the hip; the lamp rotates about the wrist.
  const leg = (side, sx, sy, w, x) => {
    const delta = side * 98 * (1 - stride);
    const step = 34 * Math.max(0, side * lift);
    ctx.save();
    ctx.translate(x, 492);
    ctx.transform(1, 0, delta / 170, 1 - step / 170, 0, 0);
    ctx.drawImage(art, sx, sy, w, 170, 0, 0, w, 170);
    ctx.restore();
    ctx.drawImage(art, sx, sy + 170, w, 106, x + delta, 662 - step, w, 106);
  };
  leg(-1, 730, 492, 294, 218);
  leg(1, 516, 182, 275, 0);
  ctx.drawImage(art, 0, 0, 512, 520, 0, -6 * stride ** 2, 512, 520 + 6 * stride ** 2);
  ctx.translate(344, 405);
  ctx.rotate(beam.angle - .215);
  ctx.drawImage(art, 512, 0, 160, 128, -8, -53, 160, 128);
  ctx.restore();
  glow(ctx, beam.x, beam.y, 55, '#ffe299a1');
  oval(ctx, beam.x, beam.y, 6, 6, '#fffee3');
}

function chameleon(ctx, game, art, clock, reduced) {
  const { x, y, direction, stride } = game.player;
  const step = reduced ? 0 : Math.sin(stride / 12);
  const size = 164 + (y - 580) * .12;
  const hidden = game.hidden;
  const skin = hidden ? art.relief : art[game.worn] || art.chameleon;
  const color = pigments[game.worn]?.hex || '#b3ff70';
  if (y >= 550) {
    shadow(ctx, x, y, size * .64, 18);
    ctx.save();
    ctx.translate(x, y + 3);
    ctx.scale(direction, -.52);
    ctx.globalAlpha = .14;
    ctx.drawImage(skin, -size / 2, -size / 2, size, size / 2);
    ctx.restore();
  } else if (!hidden) shadow(ctx, x, y - 20, size * .62, 40);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(direction * size / 1088, size / 1088);
  ctx.translate(-544, -539);
  const sx = skin.width / 1088;
  const sway = .075 * Math.sin(clock * 2.1) + step * .08;
  ctx.save();
  ctx.transform(1, sway, 0, 1, 0, -sway * 344);
  ctx.drawImage(skin, 0, 0, 344 * sx, skin.height, 0, 0, 344, 544);
  ctx.restore();
  const breath = reduced ? 0 : Math.sin(clock * 2.7) * 4 + 13 * step ** 2;
  ctx.save();
  ctx.translate(0, -breath);
  ctx.drawImage(skin, 344 * sx, 0, 744 * sx, 414 * sx, 344, 0, 744, 414);
  ctx.translate(922, 176);
  ctx.rotate(.45 + Math.sin(clock * 2.4) * .85);
  ctx.beginPath();
  ctx.arc(0, 0, 61, 0, tau);
  ctx.clip();
  ctx.globalAlpha = hidden ? .48 : 1;
  ctx.drawImage(art.chameleon, 859, 113, 126, 126, -63, -63, 126, 126);
  if (!reduced && clock % 4.8 > 4.66) oval(ctx, 0, 0, 65, 65, color);
  ctx.restore();
  for (const [left, width, sign] of [[344, 339, 1], [683, 405, -1]]) {
    ctx.save();
    ctx.translate(left, 414 - breath);
    ctx.transform(1, 0, sign * step * .26, 1 + breath / 130, 0, 0);
    ctx.drawImage(skin, left * sx, 414 * sx, width * sx, 130 * sx, 0, 0, width, 130);
    ctx.restore();
  }
  ctx.restore();
  if (hidden && game.contact >= .25) {
    for (const sign of [-1, 1]) {
      const edge = x + sign * size * .62;
      glow(ctx, edge, y - 32, 23, '#b2ffd677');
      oval(ctx, edge, y - 32, 2, 6, '#dfffdc');
    }
  } else if (hidden || game.exposure > 0) {
    ctx.beginPath();
    ctx.lineWidth = 5;
    ctx.strokeStyle = hidden ? '#e2ffcf' : '#ff543b';
    ctx.arc(x, y - 34, size * .55, -tau / 4, tau * ((hidden ? Math.min(1, game.contact * 4) : game.exposure) - .25));
    ctx.stroke();
  } else {
    const py = y - size / 2 - 22 + Math.sin(clock * 3) * 3;
    ctx.fillStyle = '#fff8c9';
    ctx.strokeStyle = '#493112';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 11, py - 6);
    ctx.lineTo(x + 11, py - 6);
    ctx.lineTo(x, py + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function transfer(ctx, game, event, age) {
  const { frame, color } = event;
  const p = game.player;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 23; i++) {
    let t = (age - i * .016) * 1.8;
    if (t < 0 || t > 1) continue;
    if (event.type === 'return') t = 1 - t;
    const x = frame.x + (p.x - frame.x) * t + Math.sin(i * 9.2 + t * 5) * (1 - t) * 74;
    const y = frame.y + (p.y - 38 - frame.y) * t;
    glow(ctx, x, y, 20, pigments[color].hex + 'ce');
    oval(ctx, x, y, 3, 4, '#fff9bea6');
  }
  ctx.restore();
}

export class GalleryView {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.left = 0;
    this.resize();
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(3200000 / (width * height)));
    this.canvas.width = Math.max(1, Math.round(width * ratio));
    this.canvas.height = Math.max(1, Math.round(height * ratio));
    this.width = width;
    this.height = height;
    this.view = clamp(width * 800 / height, 695, 1600);
    this.tall = clamp(height * this.view / width, 714, 800);
    this.top = (800 - this.tall) * .63;
    this.scale = width / this.view;
  }

  position(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return [this.left + (clientX - rect.left) / this.scale, this.top + this.tall * (clientY - rect.top) / this.height];
  }

  label(x, y, message, tone, highlighted = false) {
    if (x < this.left || x > this.left + this.view) return;
    const ctx = this.ctx;
    const size = clamp(this.scale * 22, 12, 26);
    ctx.save();
    ctx.setTransform(this.canvas.width / this.width, 0, 0, this.canvas.height / this.height, 0, 0);
    ctx.font = '700 ' + size + 'px "Museum Assistant", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const half = ctx.measureText(message).width / 2 + size * .68;
    const h = size * .86;
    const center = clamp((x - this.left) * this.scale, half + 3, this.width - half - 3);
    ctx.translate(center, (y - this.top) * this.height / this.tall);
    ctx.fillStyle = highlighted ? '#143629f5' : '#130f0cdb';
    ctx.strokeStyle = highlighted ? '#f9db92' : '#d9b171ae';
    ctx.lineWidth = highlighted ? 1.6 : 1;
    ctx.beginPath();
    ctx.roundRect(-half, -h, 2 * half, 2 * h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tone;
    ctx.fillText(message, 0, 0);
    ctx.restore();
  }

  draw(game, clock, reduced) {
    const { ctx, art, canvas } = this;
    const { player, room, time } = game;
    const dawn = Math.pow(time / room.duration, 1.85);
    this.left = clamp(player.x - this.view / 2, 0, 1600 - this.view);
    ctx.setTransform(canvas.width / this.view, 0, 0, canvas.height / this.tall,
      -this.left * canvas.width / this.view, -this.top * canvas.height / this.tall);
    ctx.drawImage(art[room.art], 0, 0, 1600, 800);
    if (dawn > .001) {
      ctx.globalAlpha = dawn;
      ctx.drawImage(art[room.art + '-dawn'], 0, 0, 1600, 800);
      ctx.globalAlpha = 1;
    }
    for (const x of room.windows) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, x, 310, 335, '#759ce52b');
      ctx.globalAlpha = dawn;
      glow(ctx, x, 362, 505, '#ff9a50a8');
      ctx.translate(x, 341);
      ctx.transform(1, 0, -.61, 1, 0, 0);
      ctx.scale(.4, 1.55);
      glow(ctx, 0, 160, 301, '#ffe9b77b');
      ctx.restore();
    }
    if (!reduced) {
      for (let i = 0; i < 54; i++) {
        const x = (i * 735.4 + 20 * Math.cos(i + clock * .26)) % 1600;
        oval(ctx, x, (i * 211.1 + clock * (i % 6 + 5)) % 585, 1.3, 1.3, '#ffe3b65a');
      }
    }
    for (const frame of room.paintings) {
      const { color, x, y, size, height } = frame;
      const gray = game.colors.includes(color);
      if (gray) ctx.drawImage(art.gray.get(frame), x - size / 2, y - height / 2, size, height);
      const chip = pigments[color];
      const printed = game.prints.includes(color);
      const word = gray ? 'Return' : printed ? 'Restored' : chip.name;
      this.label(x, game.index ? y - height / 2 - 51 : 480, (printed && !gray ? '✓' : chip.symbol) + ' ' + word,
        printed && !gray ? '#a2f7c0' : '#fff1cc', game.frame === frame);
    }
    for (const w of room.walls) {
      const chip = pigments[w.color];
      const active = game.worn === w.color;
      const hidden = game.hidden && active;
      const done = game.prints.includes(w.color);
      const wallLabel = w.color === 'red' ? 'Red' : chip.name;
      glow(ctx, w.x, 414, w.radius * 1.32, chip.hex + (active ? '9d' : '59'));
      if (!game.index && !hidden) {
        ctx.globalAlpha = .26;
        ctx.drawImage(art.red, w.x - 106, 299, 212, 106);
        ctx.globalAlpha = 1;
      }
      const label = hidden ? (done ? '✓ Blended' : 'Blending…') : (done ? '✓ ' : chip.symbol + ' ') + wallLabel + ' wall';
      this.label(w.x, game.index ? (hidden ? 512 : 414) : 233, label, hidden ? '#b7ffce' : '#fff5db', active);
    }
    if (game.complete) {
      glow(ctx, room.exit, 422, 212, '#fff7ae8a');
      glow(ctx, room.exit, 530, 125, '#ffdc80a6');
    }
    this.label(room.exit, 333, game.complete ? 'Exit →' : 'Exit', game.complete ? '#ffffbe' : '#dcc69f', game.complete);
    if (game.destination && !reduced) {
      const { x, y } = game.destination;
      ctx.beginPath();
      ctx.ellipse(x, y, 22 + Math.cos(clock * 5) * 4, 9, 0, 0, tau);
      ctx.strokeStyle = '#ffefb9';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    for (const g of game.guards) {
      const beam = beamFor(g, game.phase === 'ready' && !reduced ? .15 * Math.sin(clock) : time);
      light(ctx, beam, reduced ? 0 : clock, art.beam);
      watchman(ctx, g, beam, art.watchman, reduced);
      const alert = game.exposure > .05 && !game.hidden && inBeam(beam, player);
      if (g.state !== 'patrol' || alert) {
        const x = g.x, y = g.y - 766 * beam.scale - 33;
        oval(ctx, x, y, 24, 24, alert ? '#bd3116' : '#ffde88');
        ctx.fillStyle = alert ? '#fff' : '#3b180e';
        ctx.font = 'bold 36px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(alert ? '!' : '?', x, y + 12);
      }
    }
    chameleon(ctx, game, art, reduced ? 0 : clock, reduced);
    if (!reduced && this.effect && clock - this.effect.start < 1) {
      transfer(ctx, game, this.effect, clock - this.effect.start);
    }
    if (game.exposure > 0) {
      ctx.strokeStyle = 'rgba(255,68,28,' + game.exposure + ')';
      ctx.lineWidth = 14;
      ctx.strokeRect(this.left, this.top, this.view, this.tall);
    }
  }
}
