export const groceries = [
  { id: 'melon', name: 'Watermelon', weight: 4.8 },
  { id: 'milk', name: 'Milk', weight: 3.8 },
  { id: 'flour', name: 'Flour', weight: 2.2 },
  { id: 'cereal', name: 'Cereal', weight: 0.7 },
  { id: 'bread', name: 'Baguette', weight: 0.3 },
];

export const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
export const capRadius = 41;
export const cartRadius = 34;
export const pickupRadius = 60;

export function floorPlan(narrow, order = groceries) {
  const width = narrow ? 760 : 1280;
  const height = narrow ? 1200 : 840;
  const top = narrow ? 101 : 117;
  const shelfCenters = narrow
    ? [[340, 322], [420, 550], [340, 778], [420, 1006]]
    : [[340, 342], [940, 342], [340, 602], [940, 602]];
  const targets = narrow
    ? [[188, 200], [580, 200], [475, 895], [504, 437], [158, 1117]]
    : [[228, 219], [1050, 219], [966, 748], [860, 480], [277, 747]];
  const items = order.map((item, i) => ({ ...item, x: targets[i][0], y: targets[i][1] }));
  const length = narrow ? 217 : 264;
  const racks = shelfCenters.map(([x, y], i) => ({
    x, y, half: length / 2, depth: 38, art: ['drinks', 'flakes', 'bakes', 'sacks'][i],
  }));
  const displays = racks.flatMap(({ x, y, half }) => [-1, 1].map(side => ({
    x: x + side * (half + 34), y, broken: false,
  })));
  return {
    narrow, width, height, top, bottom: height - 18, left: 20, right: width - 20,
    start: { x: width / 2, y: height - 86 }, exit: { x: width / 2, y: top + 33 },
    items, racks, displays,
  };
}

// Project out of the nearest face as well as the rounded corners. A resized
// shop can put a body inside a shelf even if its last move was legal.
export function constrain(body, floor, radius, bounce = 0.26) {
  let impact = 0;
  function repel(nx, ny, distance) {
    body.x += nx * distance;
    body.y += ny * distance;
    const speed = -(body.vx * nx + body.vy * ny);
    if (speed > 0) {
      impact = Math.max(impact, speed);
      body.vx += (1 + bounce) * speed * nx;
      body.vy += (1 + bounce) * speed * ny;
    }
  }
  const { left, right, top, bottom } = floor;
  if (body.x < left + radius) repel(1, 0, left + radius - body.x);
  if (body.x > right - radius) repel(-1, 0, body.x - right + radius);
  if (body.y < top + radius) repel(0, 1, top + radius - body.y);
  if (body.y > bottom - radius) repel(0, -1, body.y - bottom + radius);
  for (const rack of floor.racks) {
    const x = body.x - rack.x, y = body.y - rack.y;
    const w = Math.abs(x) - rack.half, h = Math.abs(y) - rack.depth;
    if (w >= radius || h >= radius) continue;
    if (w <= 0 || h <= 0) {
      if (w > h) repel(x > 0 ? 1 : -1, 0, radius - w);
      else repel(0, y > 0 ? 1 : -1, radius - h);
    } else {
      const dist = Math.hypot(w, h);
      if (dist < radius) repel(Math.sign(x) * w / dist, Math.sign(y) * h / dist, radius - dist);
    }
  }
  return impact;
}
