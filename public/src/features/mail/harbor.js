import { disc, gradient, sprite, tile } from './art.js';

const tau = Math.PI * 2;
const wrap = x => x - Math.floor(x);

function rope(ctx, x, y, endX, endY, thickness) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  for (const [scale, color] of [[1, '#5a321b'], [.76, '#f8c676'], [.54, '#9c5c1c']]) {
    ctx.lineWidth = thickness * scale;
    ctx.strokeStyle = color;
    if (scale < .6) ctx.setLineDash([thickness * .45, thickness * .65]);
    ctx.stroke();
  }
  ctx.restore();
}

export function backdrop(scene, art, ratio) {
  const { w, h, sea, boxes, box, tall, cx } = scene;
  const rays = tile(640, 460, ctx => {
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, 0, 460), [[0, '#fffac33b'], [1, '#e9fff900']]);
    for (let i = 0; i < 6; i++) {
      const start = i * 52;
      const bottom = 270 + 36 * i;
      ctx.beginPath();
      ctx.moveTo(start, 0);
      ctx.lineTo(start + 9 + (i * 13) % 20, 0);
      ctx.lineTo(start + bottom * .75, bottom);
      ctx.lineTo(start + bottom * .38, bottom);
      ctx.fill();
    }
  });
  const harbor = tile(w * ratio, h * ratio, ctx => {
    ctx.scale(ratio, ratio);
    const sky = art.sky;
    const trim = tall ? 0 : .25;
    ctx.drawImage(sky, 0, sky.height * trim, sky.width, sky.height * (.715 - trim), 0, 0, w, sea + 2);
    ctx.drawImage(tall ? art.deep : art.harbor, 0, sea, w, h - sea);
    if (tall) {
      for (const { x, y } of boxes.slice(4, 8)) {
        sprite(ctx, art.pier, x, y + box * 1.6, box * .57, box * 3.85);
      }
    } else {
      for (const i of [0, 4]) {
        const { x, y } = boxes[i];
        ctx.save();
        ctx.translate(x, y - box * .64);
        ctx.scale(x > cx ? -1 : 1, 1);
        ctx.drawImage(art.pier, -box * .36, 0, box * .72, h - y + box * .58);
        ctx.restore();
      }
    }
    for (const { x, y } of boxes.slice(tall ? 4 : 0, 8)) {
      ctx.shadowColor = '#001c3cea';
      ctx.shadowBlur = box * .10 * ratio;
      ctx.fillStyle = '#0019348c';
      ctx.fillRect(x - .38 * box, y - .33 * box, box * .82, box * .88);
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, .74 * h, 0, h), [
      [0, '#001c3800'], [1, '#02233bea'],
    ]);
    ctx.fillRect(0, .74 * h, w, h * .26);
  });
  return { rays, harbor };
}

function boat(ctx, s, art, t, leave) {
  const { cx, sea, w, tall } = s;
  const width = Math.min(sea * 2.40, w * (tall ? .40 : .36));
  const x = cx + (w + width) * .53 * Math.min(1, leave * leave * .34);
  const y = sea + Math.sin(t * 1.75) * width * .009;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 1.95) * .023 - Math.min(.063, leave * .05));
  for (let i = 0; i < 5; i++) {
    const p = wrap(t * .61 + i * .2);
    disc(ctx, -width * (.13 + p * .28), -width * (.355 + p * .165),
      width * (.012 + p * .06), 'rgba(255,251,221,' + (.62 - .6 * p) + ')');
  }
  ctx.drawImage(art.boat, -width / 2, -width * .37, width, width * .404);
  ctx.restore();
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, sea - 2, 0, sea + width * .09), [
    [0, '#edfffab5'], [.24, '#1fc7d677'], [1, '#1fc7d600'],
  ]);
  ctx.fillRect(0, sea - 2, w, width * .094);
  ctx.strokeStyle = '#e9ffffce';
  ctx.lineWidth = Math.max(1.5, width * .009);
  ctx.beginPath();
  for (let u = 0; u <= w + 4; u += 4) {
    ctx.lineTo(u, sea + Math.sin(u * .073 - t * 3) * 1.5 + Math.sin(u * .148 + t * 4));
  }
  ctx.stroke();
  for (let i = 0; i < 27; i++) {
    const p = wrap(i * .335 + t * .42);
    const a = x + (i % 2 ? 1 : -1) * width * (.33 + p * .29);
    disc(ctx, a, sea - Math.sin(tau * p) * 2.5, (1 - p) * width * .015, '#e2fff6ac');
  }
}

function kelp(ctx, s, t, direction) {
  const { h, w, box } = s;
  for (let i = 0; i < 14; i++) {
    const right = i % 2;
    const x = (right ? w : 0) + (right ? -1 : 1) * (i % 7) * w * .012;
    const height = (.10 + .047 * (i * 5 % 7)) * h;
    const sway = direction * box * .53 + Math.sin(t * 1.71 + i) * box * .16;
    const twist = Math.sin(t * 2.2 + i * 3) * box * .54;
    ctx.fillStyle = gradient(ctx.createLinearGradient(0, h, 0, h - height), [
      [0, '#003545'], [1, i % 3 === 0 ? '#80bc51ce' : '#1aac8db0'],
    ]);
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.bezierCurveTo(x - twist, h - height * .5, x + sway + twist, h - height * .64, x + sway, h - height);
    ctx.bezierCurveTo(x + sway + twist + box * .28, h - height * .6,
      x - twist + box * .13, h - height * .56, x + box * .10, h);
    ctx.fill();
  }
}

export function water(ctx, s, art, background, game, t, leave, still) {
  const { w, h, sea, tall, box } = s;
  const ebb = game.turn !== null;
  const since = ebb ? game.time - game.turn : 0;
  const direction = ebb ? 1 - 2 * Math.min(1, since * 1.6) : 1;
  const flow = still ? 0 : t - since * 2;
  ctx.drawImage(background.harbor, 0, 0, w, h);
  if (ebb) {
    ctx.fillStyle = '#220d7752';
    ctx.fillRect(0, sea, w, h - sea);
  }
  if (!still) {
    ctx.save();
    const size = Math.min(w, 1000);
    const left = (wrap(flow * .046) - 1) * size;
    for (let x = left; x < w; x += size) {
      ctx.globalAlpha = .22;
      ctx.drawImage(art.light, x, sea, size + 1, h * .101);
      ctx.globalAlpha = .24;
      ctx.drawImage(art.light, x, h * .825, size + 1, h * .18);
    }
    ctx.globalAlpha = 1;
    const shift = Math.sin(t * .61);
    ctx.drawImage(background.rays, w * (.087 + .038 * shift), sea, w * (.72 - .048 * shift), h * .713);
    ctx.restore();
  }
  boat(ctx, s, art, t, leave);
  if (tall) {
    const upper = game.signed === null ? [0, 1, 2, 3] : [0, 8, 3];
    for (const i of upper) {
      const { x, y } = s.boxes[i];
      rope(ctx, x, sea, x, y, box * .066);
    }
  }
  kelp(ctx, s, t, direction);
  for (let i = 0; i < (tall ? 74 : 121); i++) {
    const x = w * wrap(i * .618 + flow * (.045 + .012 * (i % 7)));
    const y = sea + (h - sea) * wrap(i * .417 - t * .012 + .016 * Math.sin(t + i));
    if (i % 8 === 0) sprite(ctx, art.bubble, x, y, box * (.043 + .027 * (i % 6)));
    else {
      const length = box * (ebb ? .22 : .10) * (.16 + .11 * (i % 7));
      ctx.fillStyle = i % 3 === 0 ? '#f5ffffa1' : '#9bf8f56a';
      ctx.fillRect(x, y, length * direction, 1.15);
      disc(ctx, x + length * direction, y, Math.max(1, box * .013), '#fdf9dab3');
    }
  }
  if (ebb && since < 1.15 && !still) {
    const x = (1 - since) * w;
    ctx.fillStyle = gradient(ctx.createLinearGradient(x - .18 * w, 0, x + .25 * w, 0), [
      [0, '#65f4ff00'], [.42, '#defffc77'], [1, '#aeceff00'],
    ]);
    ctx.fillRect(x - .18 * w, sea, .43 * w, h - sea);
  }
}
