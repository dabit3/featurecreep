const clamp = (n, lo, hi) => Math.min(Math.max(n, lo), hi);

// Coordinates are in CSS pixels. The same slots drive the drawing, touch
// targets, focus rings and the path an arm remembers across a rotation.
export function layout(w, h) {
  const tall = w / h < 0.84;
  const small = h < 520 && !tall;
  const sea = Math.min(Math.max(h * 0.133, 42), w * 0.239);
  const span = Math.min(w, h * 2.05);
  const cx = w / 2;
  const cy = h * (tall ? 0.496 : 0.515);
  const foot = small ? 30 : 45;
  const hint = clamp(h * 0.051, 30, 60);
  const bottom = h - foot - hint - (tall ? clamp(h * 0.075, 42, 78) : 8);
  const step = (bottom - sea - 10) / 4;
  const box = tall ? Math.min(w * 0.179, h * 0.091) : Math.min(span * 0.137, step * 0.80);
  const bubble = tall ? Math.min(w * 0.187, h * 0.094) : Math.min(span * 0.144, step * 0.82);
  const face = tall ? Math.min(w * 0.359, h * 0.169) : Math.min(span * 0.235, step * 1.47);
  const arms = [];
  const boxes = [];
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1;
    const j = i % 4;
    const inner = j === 1 || j === 2;
    if (tall) {
      const x = cx + (j - 1.5) * w * 0.234;
      const y = side === -1 ? sea + box * 0.68 + 29 : bottom - box * 0.61;
      boxes.push({ x, y });
      const reach = side === -1 ? (inner ? 0.182 : 0.060) : (inner ? 0.161 : 0.079);
      const armY = cy + side * Math.min(h * reach, Math.abs(cy - y) - (box + bubble) * 0.55);
      const dx = inner ? (side < 0 ? 0.193 : 0.128) : 0.38;
      arms.push({ x: cx + (j < 2 ? -1 : 1) * w * dx, y: armY });
    } else {
      const y = sea + 5 + (j + 0.5) * step;
      const dock = Math.min(span * 0.40, h * 0.745);
      boxes.push({ x: cx + side * dock, y });
      const dx = Math.min(dock - (box + bubble) * 0.57, inner ? span * 0.235 : span * 0.158);
      arms.push({ x: cx + side * dx, y: y + (j < 2 ? 1 : -1) * step * (inner ? 0 : 0.10) });
    }
  }
  const last = tall ? Math.min(box * 1.16, w * 0.2) : box * 0.98;
  boxes.push({ x: cx, y: tall ? boxes[0].y : sea + last * 0.60 + (small ? 17 : 28) });
  return { w, h, cx, cy, sea, tall, small, arms, boxes, box, bubble, face, last, step, foot, hint };
}

export function targets(scene, final) {
  const slots = [];
  const { bubble, box, last, arms, boxes } = scene;
  arms.forEach(({ x, y }, i) => {
    const size = Math.max(42, bubble * 1.08);
    slots.push({ kind: 'arm', i, x, y, size });
  });
  boxes.forEach(({ x, y }, i) => {
    if ((i === 8) === final) {
      const size = Math.max(42, (i === 8 ? last : box) * 1.12);
      slots.push({ kind: 'box', i, x, y, size });
    }
  });
  return slots;
}

export function hitTest(slots, x, y) {
  let best = Infinity;
  let hit;
  for (const slot of slots) {
    const dx = Math.abs(slot.x - x);
    const dy = Math.abs(slot.y - y);
    const distance = Math.hypot(dx, dy);
    if (Math.max(dx, dy) <= slot.size * 0.57 && distance < best) {
      best = distance;
      hit = slot;
    }
  }
  return hit;
}
