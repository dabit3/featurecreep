import { underground, party } from './towns.js';

export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = n => Math.max(0, Math.min(1, n));
export const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));

// The rim has radius one. Rotate in the table plane, then pitch the
// orthographic camera. Painting, picking and keyboard aim share this view.
export function projectTown(state, width, height, yaw, tilt) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pitch = mix(.75, 1.15, tilt);
  const depth = Math.sin(pitch) * .88;
  const up = Math.cos(pitch) * .88;
  const compact = height < 300 && width > height * 1.4;
  const top = depth * .78 + up * .28 + (compact ? .49 : .62);
  const bottom = (compact ? .94 : 1.35) + .12 * tilt;
  const scale = Math.min(width / 2.55, height / (top + bottom));
  const cx = width / 2, cy = (height + (top - bottom) * scale) / 2;
  function project(x, z, h) {
    const d = x * s + z * c;
    return { x: cx + scale * (x * c - z * s), y: cy + scale * (d * depth - h * up), d };
  }
  const nodes = state.town.points.map(([x, z], i) => {
    const goal = i === party(state);
    const tunnel = underground(state, i);
    const h = tunnel ? 0 : .28;
    const radius = party(state) === 8 && i !== 3 ? .322 : party(state) === 6 ? .388 : .415;
    return { i, goal, tunnel, wx: x, wz: z, h, radius, ...project(x, z, h) };
  });
  return { nodes, scale, cx, cy, compact, project, tilt, width, height };
}

// A street follows the rounded gelato down to its bridge. Stairs follow
// a smooth incline. The walker samples the same centerline as the pavers.
export function pathPoint(view, a, b, t, offset = 0, rise = 0) {
  const dx = b.wx - a.wx, dz = b.wz - a.wz;
  const len = Math.hypot(dx, dz);
  const wave = Math.sin(Math.PI * t);
  const side = offset + wave * .038 * (a.i < b.i ? 1 : -1);
  const crest = a.tunnel || b.tunnel ? .018 : -.085;
  const h = mix(a.h, b.h, smooth(t)) + wave ** 2 * crest + rise;
  return view.project(a.wx + dx * t - dz / len * side, a.wz + dz * t + dx / len * side, h);
}

export function pick(view, x, y) {
  const dist = (p, dy = 0) => Math.hypot(x - p.x, y - p.y - dy);
  const spots = view.nodes.slice().sort((a, b) => dist(a) - dist(b));
  if (dist(spots[0]) <= Math.max(20, view.scale * .135)) return spots[0].i;
  let near = null, best = Infinity;
  for (const node of spots) {
    const center = view.project(node.wx, node.wz, 0);
    const dy = node.goal ? -.23 : node.tunnel ? -.09 : 0;
    const radius = node.goal ? .26 : node.tunnel ? .21 : node.radius;
    const distance = dist(node.goal ? node : center, dy * view.scale) / radius;
    if (distance < view.scale && distance < best) {
      near = node.i;
      best = distance;
    }
  }
  return near;
}

export function selectDirection(view, from, choices, dx, dy) {
  const origin = view.nodes[from];
  // Once a stop is selected, left/right run through projected rows. That
  // guarantees access to interior scoops even in a ring of better angles.
  if (dx && choices.includes(from)) {
    const row = node => Math.round((node.y - view.cy) / (view.scale * .18));
    const order = choices.map(i => view.nodes[i])
      .sort((a, b) => row(a) - row(b) || a.x - b.x);
    return order[(order.indexOf(origin) + dx + order.length) % order.length].i;
  }
  let best = null, score = Infinity;
  for (const to of choices) {
    if (to === from) continue;
    const x = view.nodes[to].x - origin.x, y = view.nodes[to].y - origin.y;
    const along = x * dx + y * dy;
    if (along < 1) continue;
    const cost = along + Math.abs(x * dy - y * dx) * 2;
    if (cost < score) {
      best = to;
      score = cost;
    }
  }
  if (best !== null) return best;
  if (!choices.length) return null;
  const offset = (choices.indexOf(from) + (dx + dy > 0 ? 1 : -1) + choices.length) % choices.length;
  return choices[offset] ?? null;
}
