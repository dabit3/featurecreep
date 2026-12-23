import { links, nameAt, towns } from './towns.js';
import { mix, pathPoint } from './projection.js';

export async function loadModels() {
  const models = new Set([
    'dish', 'spoon', 'party', 'tunnel', 'traveler', 'step', 'streetlamp', 'biscuit', 'cypress',
    ...Array.from({ length: 6 }, (_, i) => 'village' + (i + 1)),
    ...towns.flatMap(town => town.flavors.map(flavor => flavor.toLowerCase())),
  ]);
  return Object.fromEntries(await Promise.all([...models].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    return [name, image];
  })));
}

export function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function glow(ctx, x, y, r, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + '00');
  ellipse(ctx, x, y, r, r, gradient);
}

export function shadow(ctx, x, y, w, h) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  glow(ctx, 0, 0, 1, '#35150ad9');
  ctx.restore();
}

export function standing(ctx, image, x, y, h) {
  const w = h * image.width / image.height;
  ctx.drawImage(image, x - w / 2, y - h, w, h);
}

function polygon(ctx, color, ...points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const point of points) ctx.lineTo(point.x, point.y);
  ctx.closePath();
  ctx.fill();
}

// Pavers, parapets and the walk cycle share one curved 3D path. The long
// faces under the pavers form an arch where the bridge spans two scoops.
function bridge(ctx, view, a, b) {
  const s = view.scale;
  const caramel = a.tunnel || b.tunnel;
  const count = Math.ceil(Math.hypot(a.wx - b.wx, a.wz - b.wz) * 21);
  const tiles = caramel
    ? ['#f2ad42', '#ffca66', '#e79838', '#ffdc83']
    : ['#ffe6b9', '#f6d29d', '#edc28f', '#fff0ca'];
  const edge = caramel ? '#863511' : '#936142';
  const pt = (u, side, h = 0) => pathPoint(view, a, b, u, side, h);
  const near = pt(.5, .08).d > pt(.5, -.08).d ? 1 : -1;
  const strip = (l, r, lo, hi, color, rise = 0) =>
    polygon(ctx, color, pt(lo, l, rise), pt(hi, l, rise), pt(hi, r, rise), pt(lo, r, rise));
  const width = .069;
  const base = t => -.042 - (Math.abs(t - .5) < .225 ? Math.abs((t - .5) / .225) ** 3 * .16 : .018);
  ctx.beginPath();
  for (let i = 0; i <= count; i++) {
    const p = pt(i / count, 0, -.072);
    ctx.lineTo(p.x + .024 * s, p.y);
  }
  ctx.lineWidth = width * s * 2.2;
  ctx.strokeStyle = '#52240644';
  ctx.stroke();
  for (let i = 0; i < count; i++) {
    const lo = i / count, hi = (i + 1) / count, side = near * width;
    polygon(ctx, i % 3 ? '#864623' : '#673619',
      pt(lo, side, base(lo)), pt(hi, side, base(hi)), pt(hi, side), pt(lo, side));
  }
  for (let i = 0; i < count; i++) {
    const lo = i / count, hi = (i + 1) / count;
    strip(-width, width, lo, hi + .003, edge);
    const seam = .016 * (i % 2 ? 1 : -1);
    const stair = a.tunnel !== b.tunnel;
    const lift = stair ? .018 : .005;
    strip(-.053, seam, lo, hi - .004, tiles[i % 4], lift);
    strip(seam + .004, .053, lo, hi - .004, tiles[(i + 1) % 4], lift);
    const top = stair && b.tunnel ? hi - .007 : lo;
    strip(-.053, .053, top, top + .004, '#fff1bb', lift);
    for (const k of [-1, 1]) {
      const rail = i / count >= .29 && i / count <= .68;
      strip(k * .054, k * width, lo, hi, rail ? '#a56833' : '#ffecb6', .01);
      if (!rail) continue;
      const side = k * .064, height = .055;
      polygon(ctx, caramel ? '#b15319' : '#995830',
        pt(lo, side), pt(hi, side), pt(hi, side, height), pt(lo, side, height));
      strip(k * .051, k * .078, lo, hi + .002, '#ffda90', height);
    }
  }
  for (const [t, side] of [[.28, -near], [.72, near]]) {
    const { x, y } = pt(t, side * .09);
    shadow(ctx, x, y, s * .04, s * .017);
    standing(ctx, view.models.streetlamp, x, y, s * .155);
    glow(ctx, x, y - s * .132, s * .043, '#ffdf8cbd');
  }
}

function bowl(ctx, view) {
  const { cx, cy, tilt, scale: s, models } = view;
  const w = s * 2.39, h = s * (mix(1.92, 2.17, tilt) - (view.compact ? .41 : 0));
  const y = cy - s * mix(.62, .74, tilt);
  ctx.save();
  ctx.translate(cx + .052 * s, y + h * .6);
  ctx.scale(w * .56, h * .49);
  const shade = ctx.createRadialGradient(0, 0, .72, 0, 0, 1);
  shade.addColorStop(0, '#351709ad');
  shade.addColorStop(1, '#35170900');
  ellipse(ctx, 0, 0, 1, 1, shade);
  ctx.restore();
  ctx.drawImage(models.dish, cx - w / 2, y, w, h);
  const light = ctx.createLinearGradient(cx - s, cy, cx + s, cy);
  light.addColorStop(0, '#fff2b31e');
  light.addColorStop(1, '#71311252');
  ellipse(ctx, cx, cy, .945 * s, .58 * s, light);
}

function tunnel(ctx, view, node) {
  const { x, y } = node, r = node.radius * view.scale;
  shadow(ctx, x + .05 * r, y + .13 * r, r * 1.24, r);
  // Pools of glossy melted caramel, with a wafer-lined bore in the center.
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const dx = Math.cos(a) * r * .62, dy = Math.sin(a) * r * .47;
    const size = r * (.22 + .042 * (i % 3));
    ellipse(ctx, x + dx, y + dy, size, size * .72, i % 3 ? '#a34d16' : '#cc721d');
    ellipse(ctx, x + dx - size * .26, y + dy - size * .36, size * .34, size * .095, '#ffcd69');
  }
  ctx.drawImage(view.models.tunnel, x - r * .82, y - r * .83, 1.64 * r, r * 1.45);
  glow(ctx, x, y + r * .18, r * .62, '#fe9f29aa');
}

export function gelato(ctx, view, state, node, size = 1) {
  const p = view.project(node.wx, node.wz, 0);
  const r = view.scale * node.radius * size;
  const scoop = view.models[nameAt(state, node.i).toLowerCase()];
  shadow(ctx, p.x + .13 * r, p.y + .29 * r, r * 1.21, r * 1.06);
  ctx.drawImage(scoop, p.x - r, p.y - 1.05 * r, r * 2, r * 1.97);
}

// Each site is tucked into the free shoulder beside its plaza, not in the
// middle of a road. Rotate its footprint in the same plane as the scoops.
const sites = [
  [[-.6, -.08], [-.42, -.5], [.48, -.39], [.54, .05], [.45, -.45]],
  [[-.48, -.4], [.47, -.3], [-.47, -.36], [.55, .13], [.48, -.4], [.57, .13]],
  [[-.52, .18], [-.64, -.02], [-.46, -.36], [0, -.61], [.53, .32], [.54, -.24], [.43, -.46], [-.05, .46]],
];

function village(ctx, view, node, index) {
  const { scale: s, models } = view;
  const [dx, dz] = sites[index][node.i], r = node.radius;
  const p = view.project(node.wx + dx * r, node.wz + dz * r, .19);
  const model = models['village' + (1 + (node.i + index * 2) % 6)];
  const w = r * s * .88;
  const h = w * model.height / model.width * (1 - view.tilt * .11);
  shadow(ctx, p.x + w * .09, p.y - h * .09, w * .69, h * .29);
  ctx.drawImage(model, p.x - w / 2, p.y - h, w, h);
  if (index === 2 && node.i % 2) return;
  const tree = view.project(node.wx + (dx - .86 * dz) * r,
    node.wz + (dz + .86 * dx) * r, .11);
  shadow(ctx, tree.x + .02 * s, tree.y, w * .25, w * .11);
  standing(ctx, models.cypress, tree.x, tree.y, .58 * w);
}

function pavilion(ctx, view, goal) {
  const { x, y } = goal, s = view.scale;
  const h = s * ((view.compact ? .46 : .56) - view.tilt * .055);
  shadow(ctx, x, y, s * .22, s * .08);
  glow(ctx, x, y - h * .41, h * .78, '#ffdd78c9');
  standing(ctx, view.models.party, x, y + .045 * s, h);
}

export function paintTown(ctx, view, state) {
  const ordered = view.nodes.slice().sort((a, b) => a.d - b.d);
  bowl(ctx, view);
  for (const node of ordered) {
    if (node.goal) {
      const size = view.scale * (view.compact ? .34 : .404);
      shadow(ctx, node.x, node.y + size * .53, size * .64, size * .32);
      ctx.drawImage(view.models.biscuit, node.x - size / 2, node.y - size * .27, size, size * .97);
    } else if (node.tunnel) tunnel(ctx, view, node);
    else gelato(ctx, view, state, node);
  }
  const roads = links(state).map(([a, b]) => [view.nodes[a], view.nodes[b]]);
  roads.sort(([a, b], [c, d]) => a.d + b.d - c.d - d.d);
  for (const [a, b] of roads) bridge(ctx, view, a, b);
  for (const node of ordered) {
    if (node.goal) pavilion(ctx, view, node);
    else if (!node.tunnel) village(ctx, view, node, towns.indexOf(state.town));
  }
}
