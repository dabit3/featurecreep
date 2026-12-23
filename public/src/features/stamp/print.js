import { clamp, shape } from './delivery.js';

export function rng(seed) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223;
    return (seed >>> 0) / 4294967296;
  };
}

export function circle(ctx, x, y, r, fill, stroke, width = .02) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

export function star(ctx, x, y, r) {
  ctx.save();
  circle(ctx, x, y, r, '#69420d', '#fff5b4', .035);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * i / 5;
    const length = r * (i % 2 ? .39 : .84);
    ctx.lineTo(x + Math.sin(a) * length, y - Math.cos(a) * length);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffdf64';
  ctx.fill();
  ctx.restore();
}

const resolution = 200;

// Walk clockwise around a quarter. Only the two original outer edges are punched.
function quarter(ctx, art, ids, id) {
  const col = id % 2, row = id >> 1;
  const edges = [row ? id - 2 : null, col ? null : id + 1, row ? null : id + 2, col ? id - 1 : null];
  const random = rng(213 + id);
  const outline = new Path2D(), ink = new Path2D();
  edges.forEach((neighbour, i) => {
    const point = (x, y) => [[x, y], [1 - y, x], [1 - x, 1 - y], [y, 1 - x]][i];
    const line = (x, y, inset) => {
      outline.lineTo(...point(x, y));
      ink.lineTo(...point(x, y + inset));
    };
    line(0, 0, 0);
    if (neighbour == null) {
      for (let j = 0; j < 7; j++) {
        const x = (j + .5) / 7;
        outline.lineTo(...point(x - .042, 0));
        outline.arc(...point(x, 0), .042, (i / 2 + 1) * Math.PI, i * Math.PI / 2, true);
      }
    } else if (!ids.includes(neighbour)) {
      for (let j = 1; j < 47; j++) {
        line(j / 47, random() * .067, .016 + .055 * random());
      }
    }
    line(1, 0, 0);
  });
  outline.closePath();
  ctx.save();
  ctx.fillStyle = '#fff6dc';
  ctx.fill(outline);
  ctx.save();
  ctx.clip(ink);
  ctx.drawImage(art, .105 - col, .105 - row, 1.79, 1.79);
  ctx.restore();
  ctx.clip(outline);
  const fibre = ctx.createLinearGradient(0, 0, .6, 1);
  fibre.addColorStop(0, '#fff9df30');
  fibre.addColorStop(.38, '#ffffff00');
  fibre.addColorStop(1, '#71230e23');
  ctx.fillStyle = fibre;
  ctx.fillRect(0, 0, 1, 1);
  ctx.restore();
  for (let i = 0; i < 4; i++) {
    if (!ids.includes(edges[i])) continue;
    ctx.save();
    ctx.translate(.5, .5);
    ctx.rotate(i * Math.PI / 2);
    for (let j = 0; j < 10; j++) {
      circle(ctx, (j - 4.5) / 10, -.5, .013, '#683712bb', '#fff3d9ce', .009);
    }
    ctx.restore();
  }
}

export function stampPrinter(art) {
  const cache = new Map();
  return function print(ctx, ids, rotation, x, y, starred, lift = 0, angle = 0, scale = 1) {
    if (!ids.length) return;
    const { cells, width, height } = shape(ids, rotation);
    const key = [ids.join(''), rotation, starred].join('/');
    if (!cache.has(key)) {
      const sprite = document.createElement('canvas');
      sprite.width = resolution * width;
      sprite.height = resolution * height;
      const c = sprite.getContext('2d');
      c.scale(resolution, resolution);
      for (const cell of cells) {
        c.save();
        c.translate(cell.x + .5, cell.y + .5);
        c.rotate(rotation * Math.PI / 2);
        c.translate(-.5, -.5);
        quarter(c, art, ids, cell.id);
        if (starred && !cell.id) star(c, .31, .31, .24);
        c.restore();
      }
      cache.set(key, sprite);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    const px = Math.hypot(ctx.getTransform().a, ctx.getTransform().b);
    ctx.shadowOffsetX = px * (.01 + .08 * lift);
    ctx.shadowOffsetY = px * (.025 + .14 * lift);
    ctx.shadowBlur = px * (.04 + .1 * lift);
    ctx.shadowColor = '#2c190db0';
    ctx.drawImage(cache.get(key), -width / 2, -height / 2, width, height);
    ctx.restore();
  };
}

export function fold(ctx, cell, x, y, amount) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(cell.x ? -1 : 1, cell.y ? -1 : 1);
  ctx.strokeStyle = '#60350c';
  ctx.lineWidth = .085;
  ctx.strokeRect(-.45, -.45, .9, .9);
  ctx.strokeStyle = '#ffe578';
  ctx.lineWidth = .055;
  ctx.strokeRect(-.45, -.45, .9, .9);
  ctx.translate(-.5, -.5);
  const size = clamp(.47 + .28 * amount, .32, .8);
  const curl = ctx.createLinearGradient(0, 0, size, size);
  curl.addColorStop(.25, '#bfa282');
  curl.addColorStop(.34, '#fffede');
  curl.addColorStop(.55, '#eed59f');
  ctx.beginPath();
  ctx.moveTo(0, size);
  ctx.quadraticCurveTo(size * .82, size * .92, size, 0);
  ctx.closePath();
  ctx.fillStyle = curl;
  ctx.shadowColor = '#49180bdc';
  ctx.shadowOffsetY = 4;
  ctx.shadowBlur = 6;
  ctx.fill();
  ctx.restore();
}
