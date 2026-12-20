import { clamp } from './crossing.js';

export function framing(w, h, game) {
  const { pass, intro } = game;
  const tight = h <= 515;
  const tall = w / h <= .85 || (w <= 670 && !tight);
  const span = pass.gap < 10 ? .49 : .63;
  const sx = Math.min(w * span / pass.gap, h * .14);
  const verticalLimit = pass.height > 4 ? .039 : pass.height > 2 ? .049 : .063;
  const sy = Math.min(h * verticalLimit, Math.max(Math.min(w * .067, h * .053), sx * .82));
  const size = clamp(sx * 1.67, Math.min(.132 * w, .091 * h), .131 * h);
  const lip = w * .525 - pass.gap * sx / 2;
  const floor = h * (intro ? .68 : tight ? .615 : tall ? .59 : .635);
  const sources = pass.sources.map((kind, i) => {
    const n = pass.sources.length;
    const x = intro ? w * (tall ? .5 : .657) : w / 2 + (i - (n - 1) / 2) * Math.min(w * .317, h * .46);
    const y = intro ? h * (tall ? (h < 720 ? .45 : .415) : .304) : h * (tall ? .245 : tight ? .211 : .237);
    const height = intro ? Math.min(w * (tall ? .32 : .195), h * (tall ? .143 : .255))
      : Math.min(h * (tight ? .112 : .124), w * (kind === 'whale' ? .168 : .2));
    return { x, y, height, kind };
  });
  return { w, h, tall, tight, sx, sy, size, lip, floor, sources };
}

export function glow(c, x, y, r, color, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color + '00');
  c.save();
  c.globalAlpha *= alpha;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}

export function oval(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

export function sparkle(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x + r * .11, y - r * .12, x + r * .8, y);
  c.quadraticCurveTo(x + r * .11, y + r * .12, x, y + r);
  c.quadraticCurveTo(x - r * .11, y + r * .12, x - r * .8, y);
  c.quadraticCurveTo(x - r * .11, y - r * .12, x, y - r);
  c.fill();
}

function planted(c, img, x, y, width) {
  const h = width * img.height / img.width;
  oval(c, x - .1 * width, y, width * .55, width * .05, '#4f211867');
  c.drawImage(img, x - width / 2, y - .93 * h, width, h);
}

function pennant(c, art, x, y, h, time, won) {
  const width = h * art.mast.width / art.mast.height;
  planted(c, art.mast, x, y, width);
  glow(c, x + width * .11, y - h * .39, h * .23, '#ffd17b', .52);
  c.save();
  c.translate(x, y - h * .855);
  c.scale(h / 100, h / 100);
  // Parallel strips keep the seam on the staff fixed while the loose end whips.
  for (let i = 0; i < 42; i++) {
    const u = i / 42;
    const fold = Math.sin(u * 8 - time * 5);
    const y = u * (4.5 * fold - 4 + 2 * Math.cos(time * 3));
    const top = y + u * 9;
    const height = 24 - u * 18;
    c.fillStyle = won ? '#35cca2' : '#e23f22';
    c.fillRect(i, top, 1.5, height);
    c.fillStyle = '#fff2bc';
    if (i > 3 && i < 7) c.fillRect(i, top, 1.5, height);
    c.fillRect(i, top, 1.5, 1.2);
    c.fillRect(i, top + height - 1, 1.5, 1);
    c.fillStyle = fold > 0 ? 'rgba(255,205,100,' + fold * .39 + ')' : 'rgba(71,0,16,' + -fold * .38 + ')';
    c.fillRect(i, top, 1.5, height);
  }
  c.restore();
}

function plate(screen, opaque) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(screen.canvas.width * 1.02);
  canvas.height = screen.canvas.height;
  const layer = canvas.getContext('2d', { alpha: !opaque });
  layer.setTransform(screen.getTransform());
  layer.imageSmoothingQuality = 'high';
  return layer;
}

function paintSky(c, art, f, game) {
  const { w, h } = f;
  const { pass, index } = game;
  const image = art[pass.view];
  const bh = Math.max(h, w * .45);
  const bw = Math.max(w * 1.1, bh * (f.tall ? 1.4 : 2.1));
  const pan = index === 3 ? .74 : index === 1 ? .32 : .5;
  c.drawImage(image, (w - bw) * pan, (h - bh) / 2, bw, bh);
  c.globalCompositeOperation = 'screen';
  for (let i = 0; i < 3; i++) {
    c.globalAlpha = .13 + .07 * i;
    c.drawImage(art.haze, w * (.19 * i - .37), h * (.31 + i * .15), 1.45 * w, h * .36);
  }
}

function paintRim(c, art, f, game) {
  const { w, h, sx, sy, size, lip, floor } = f;
  const { pass, index } = game;
  const edge = lip + pass.gap * sx;
  const farY = floor - pass.height * sy;
  const left = Math.max(lip * 1.85, (h - floor) * 1.34);
  const right = Math.max((w - edge) * 1.55, (h - farY) * .93);
  const depth = Math.max(left * .64, (h - floor) * 1.28);
  const farDepth = Math.max(right * .99, (h - farY) * 1.24);
  // The flat playable edge is inset from the eroded shoulders in each plate.
  c.drawImage(art.cliff, lip - .943 * left, floor - .084 * depth, left, depth);
  c.drawImage(art.summit, edge - .015 * right, farY - .041 * farDepth, right, farDepth);
  planted(c, index % 2 ? art.cactus : art.juniper, lip - w * .225, floor - size * .075,
    Math.min(size * (index % 2 ? 1.15 : 1.85), w * .192));
  planted(c, art.agave, lip - w * .189, floor + .023 * size, size * .73);
  planted(c, index % 2 ? art.juniper : art.cactus, edge + .207 * w, farY - size * .03, size * 1.54);
  planted(c, art.sage, edge + .145 * w, farY + size * .014, .7 * size);
  if (index === 4) {
    c.fillStyle = '#2d195441';
    c.fillRect(0, 0, w * 1.02, h);
  }
}

export function landscape(c, art, f, game, time, scroll) {
  const { w, h, sx, sy, lip, floor } = f;
  const { pass, phase } = game;
  // Resample the two parallax planes only on a resize or checkpoint.
  if (!f.sky) {
    const sky = plate(c, true);
    const rim = plate(c, false);
    paintSky(sky, art, f, game);
    paintRim(rim, art, f, game);
    f.sky = sky.canvas;
    f.rim = rim.canvas;
  }
  const offset = Math.round(scroll * c.canvas.width / w);
  c.save();
  c.resetTransform();
  c.drawImage(f.sky, Math.round(offset * .19), 0);
  c.drawImage(f.rim, offset, 0);
  c.restore();
  c.save();
  c.globalAlpha = .15 + .055 * Math.sin(time * .23);
  c.globalCompositeOperation = 'screen';
  c.drawImage(art.haze, w * (.1 + .09 * Math.sin(time * .085)), h * .46, .8 * w, h * .23);
  c.restore();
  c.save();
  c.translate(scroll, 0);
  pennant(c, art, lip + pass.gap * sx + .058 * w, floor - pass.height * sy,
    Math.min(.176 * h, w * .192), time, phase === 'across' || phase === 'won');
  c.restore();
}

export function dust(c, { w, h }, time) {
  c.save();
  for (let i = 0; i < 70; i++) {
    const x = ((i * .618 + time * (.008 + i % 4 * .002)) % 1) * w;
    const y = (.24 + i * .337 % .68 + .036 * Math.cos(time * .63 + i * 41)) * h;
    const r = (1 + Math.sin(i * 23 + time)) * (i % 5 + 1) * .21;
    c.globalAlpha = .17 + .25 * r;
    oval(c, x, y, r, r * .81, '#ffe9b2');
  }
  c.restore();
}
