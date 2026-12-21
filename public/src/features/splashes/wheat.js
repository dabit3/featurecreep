import { clamp, mix, randomSource, trenchWidth } from './crossing.js';

const tau = Math.PI * 2;
const cell = 96;
const tilts = 19;
const sunshine = [.58, .84, 1.08, 1.32, 1.64];

function canvas(w, h) {
  const surface = document.createElement('canvas');
  surface.width = w;
  surface.height = h;
  return surface.getContext('2d');
}

// Bake the bent sheaves once. The two clumps lean from their roots, with
// the taller ears moving further in the wind than their neighbours.
function seedHeads(sheaf) {
  const atlas = canvas(cell * tilts, cell * sunshine.length);
  const light = canvas(96, 96);
  light.drawImage(sheaf, 0, 0, 96, 96);
  const source = light.getImageData(0, 0, 96, 96);
  const tint = light.createImageData(96, 96);
  sunshine.forEach((gain, j) => {
    for (let p = 0; p < source.data.length; p++) {
      tint.data[p] = source.data[p] * (p % 4 === 3 ? 1 : gain);
    }
    light.putImageData(tint, 0, 0);
    for (let i = 0; i < tilts; i++) {
      const lean = i / (tilts - 1) - .5;
      atlas.save();
      atlas.translate((i + .5) * cell, (j + 1) * cell - 2);
      atlas.transform(1, 0, -lean, 1 - Math.abs(lean) * .23, -lean * 26, 0);
      atlas.drawImage(light.canvas, -25, -87, 38, 87);
      atlas.scale(-1, 1);
      atlas.drawImage(light.canvas, -27, -69, 41, 69);
      atlas.restore();
    }
  });
  return atlas.canvas;
}

function furrow(ctx, view, c, width, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 100; i++) {
      const z = mix(c.mother - 54, c.tip, side < 0 ? i * .01 : 1 - i * .01);
      const open = openness(c, z);
      const edge = side * width * open * (1 + .045 * Math.sin(z * 3 + side));
      ctx.lineTo(view.x(c.x(z) + edge, z), view.y(z));
    }
  }
  ctx.closePath();
  ctx.fill();
}

function openness(c, z) {
  if (z > c.tip) return 0;
  const young = clamp((c.tip - z + .2) * .25, 0, 1);
  return Math.sqrt(young * clamp((c.field.recovery - c.age(z)) / .9, 0, 1));
}

function ground(ctx, view, c, grain) {
  const { w, h, camera } = view;
  const edge = view.y(c.field.length);
  ctx.fillStyle = '#d7973b';
  ctx.fillRect(0, edge - h * .04, w, h);
  // World-aligned bands narrow towards the sea. Snap their shared edges
  // to backing pixels so even a slow pan never exposes the layer below.
  let y = view.y(camera - 89);
  for (let z = Math.floor(camera) - 88; z <= c.field.length + 2; z++) {
    const next = Math.round(view.y(z) * view.dpr) / view.dpr;
    if (next < y && next < h) {
      const sy = ((-z % 90) + 90) % 90 * 10;
      const span = 900 / Math.max(.45, view.scale(z));
      ctx.drawImage(grain, (2700 - span) / 2, sy, span, 10, 0, next, w, y - next + .35);
    }
    if (next < y) y = next;
  }
  const haze = ctx.createLinearGradient(0, edge, 0, h);
  haze.addColorStop(0, '#ffd977ba');
  haze.addColorStop(.25, '#f3982133');
  haze.addColorStop(.6, '#b85f0011');
  haze.addColorStop(1, '#4b1a0360');
  ctx.fillStyle = haze;
  ctx.fillRect(0, edge - h * .045, w, h);
  furrow(ctx, view, c, trenchWidth * .78, '#70360940');
  furrow(ctx, view, c, trenchWidth * .60, '#51280780');
  furrow(ctx, view, c, trenchWidth * .49, '#391e12a8');
  furrow(ctx, view, c, trenchWidth * .33, '#2315185e');
}

function heads(ctx, view, c, atlas, rows, t) {
  const { camera, unit, h, w } = view;
  const gust = c.power;
  const surge = c.boost > 0;
  // Distant rows would stack many entire stalks into a single pixel.
  // Blend them into the grain bed rather than overdrawing that strip.
  for (let r = Math.floor(camera + 66); r > camera - 73; r--) {
    if (r > c.field.length) continue;
    const y = view.y(r);
    if (y > h * 1.09) break;
    const scale = view.scale(r);
    const stem = (h * .025 + unit * 1.58) * scale;
    ctx.globalAlpha = clamp((66 - r + camera) / 30, 0, 1);
    const gap = view.y(r - 1) - y;
    const open = openness(c, r);
    const center = c.x(r);
    const dz = r - c.tip;
    const delta = c.aim - center;
    const line = center + delta * clamp(dz / 26, 0, 1);
    const wave = (r - c.mother) * .31 - t * 5;
    const row = rows[(r + rows.length) % rows.length];
    const sunlight = .44 * Math.sin(r * .17 - t * .64);
    for (const plant of row) {
      const x = view.x(plant.x, r);
      if (x < -stem || x > w + stem) continue;
      const dx = plant.x - center;
      const bent = clamp((open * 8 - Math.abs(dx)) * .32, 0, 1);
      if (bent === 1 && plant.height < 1) continue;
      const py = y + plant.offset * gap;
      const wind = Math.sin(plant.phase + t * 1.9 + r * .22);
      const swell = Math.sin(plant.x * .23 + r * .17 - t * 2.3 + sunlight + wind * .22);
      const front = clamp(1 - Math.abs(plant.x - line) / 21, 0, 1) *
        clamp(1 - Math.abs(dz - 7) / 27, 0, 1) * gust;
      const ripple = Math.sin(wave + plant.x * .19) * front;
      const bend = Math.sign(dx) * bent;
      const tilt = wind * .16 + swell * .46 + ripple * .82 + bend * 1.45;
      const exposure = 2.2 + plant.shade + sunlight + swell * 1.15 + ripple * 2 - bent * 3;
      const col = clamp(Math.round((tilts - 1) * (.5 + tilt * .42)), 0, tilts - 1);
      const level = clamp(Math.round(exposure), 0, sunshine.length - 1);
      const size = plant.height * stem;
      const length = size * (1 - .69 * bent - .14 * Math.abs(ripple));
      ctx.drawImage(atlas, col * cell, level * cell, cell, cell,
        x - size * .5, py - length, size, length);
    }
  }
  ctx.globalAlpha = 1;
  if (surge) {
    const travel = Math.min(1, (2.6 - c.boost) * 1.7);
    for (let i = 0; i < 3; i++) {
      const z = mix(c.mother, c.calf, travel) - i * 1.5;
      const x = view.x(c.x(z), z), y = view.y(z);
      ctx.strokeStyle = 'rgba(173,255,244,' + (.65 - i * .15) * (1 - travel) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, unit * 5, unit * 1.6, 0, 0, Math.PI);
      ctx.stroke();
    }
  }
}

export function sow({ grain, sheaf }) {
  const bed = canvas(2700, 900);
  for (let i = 0; i < 3; i++) bed.drawImage(grain, i * 900, 0);
  const atlas = seedHeads(sheaf);
  const rng = randomSource(27);
  const rows = Array.from({ length: 193 }, () => Array.from({ length: 68 }, (_, i) => ({
    x: (i + rng() - 34) * 3.2, offset: rng(), height: .7 + rng() * .62,
    phase: rng() * tau, shade: rng() * 1.55 - .77,
  })));
  return (ctx, view, c, t) => {
    ground(ctx, view, c, bed.canvas);
    heads(ctx, view, c, atlas, rows, t);
  };
}
