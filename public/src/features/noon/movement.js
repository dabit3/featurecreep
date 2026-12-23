const TAU = Math.PI * 2;

// Each row gives an arbor, logical radius, texel width, rotational symmetry,
// and the source coordinates of successive fixed-light views of that wheel.
const parts = {
  barrel: { x: -34, y: -145, r: 68, size: 146, symmetry: 6, uv: [1370, 688, 1218, 1010, 784, 1860, 934, 1860] },
  relay: { x: 30, y: 22, r: 84, size: 184, symmetry: 5, uv: [792, 1672, 980, 1672, 1168, 1672, 1356, 1672, 1544, 1672] },
  drive: { x: -86, y: -40, r: 100, size: 318, symmetry: 6, uv: [1580, 2, 1580, 324, 1216, 366, 726, 492, 1538, 646, 1048, 688] },
  third: { x: 42, y: -87.8173, r: 74, size: 236, symmetry: 5, uv: [246, 970, 978, 1010, 486, 1058, 726, 1058, 246, 1210] },
  pinion: { x: 131, y: -40.4924, r: 62, size: 146, symmetry: 4, uv: [1084, 1860, 1234, 1860, 1384, 1860, 1534, 1860, 1684, 1860] },
  idler: { x: -101, y: 84.5399, r: 62, size: 184, symmetry: 5, uv: [1732, 1672, 408, 1720, 596, 1720, 194, 1834] },
  fourth: { x: -8, y: 138.4987, r: 80, size: 240, symmetry: 4, uv: [2, 726, 246, 726, 490, 814, 734, 814, 1370, 968, 1614, 968, 2, 970] },
  escape: { x: 131, y: -40.4924, r: 60, size: 188, symmetry: 5, uv: [216, 1450, 946, 1480, 408, 1528, 600, 1528, 216, 1642, 2, 1658] },
  fork: { x: 118, y: 28, r: 70, size: 210, symmetry: 1, uv: [2, 1444] },
  spring: { x: 99, y: 94, r: 54, size: 170, symmetry: 1, uv: [2, 1850] },
  balance: { x: 99, y: 94, r: 77, size: 226, symmetry: 3, uv: [1218, 1212, 1448, 1212, 1678, 1212, 2, 1214, 966, 1250, 486, 1298, 716, 1298, 1196, 1442, 1426, 1442, 1656, 1442] },
  plate: { x: 0, y: 0, r: 206, size: 486, symmetry: 1, uv: [726, 2] },
  bridge: { x: 0, y: 0, r: 206, size: 360, symmetry: 1, uv: [1216, 2] },
  face: { x: 0, y: 0, r: 206, size: 720, symmetry: 1, uv: [2, 2] },
  seat: { x: 99, y: 94, r: 60, size: 148, symmetry: 1, uv: [1048, 492] },
};

function still(ctx, sheet, part, scale = 1) {
  const r = part.r * scale;
  ctx.drawImage(sheet, part.uv[0], part.uv[1], part.size, part.size,
    part.x - r, part.y - r, r * 2, r * 2);
}

function spin(ctx, sheet, part, turns) {
  const count = part.uv.length / 2;
  const phase = turns * part.symmetry * count;
  const key = Math.round(phase);
  const offset = ((key % count + count) % count) * 2;
  const r = part.r;
  ctx.save();
  ctx.translate(part.x, part.y);
  // Rotate only the fraction between two baked views so the glints and
  // contact shadows stay on the sunlit side as the wheel turns.
  ctx.rotate((phase - key) * TAU / (part.symmetry * count));
  ctx.drawImage(sheet, part.uv[offset], part.uv[offset + 1], part.size, part.size,
    -r, -r, 2 * r, 2 * r);
  ctx.restore();
}

/** Draw at the origin, inside the caller's 205-unit circular clip. */
export function createMovement(sheet) {
  return function draw(ctx, seconds) {
    // An impulse at each centre crossing of the balance advances the
    // 15-tooth escape wheel half a tooth, and its 20-leaf pinion with it.
    const time = seconds + 0.125;
    const cycles = time * 2 + 0.12;
    const beat = Math.floor(cycles);
    const u = Math.min(1, (cycles - beat) / 0.24);
    const impulse = u * u * (3 - 2 * u);
    const advance = beat - 1 + impulse;
    const teeth = 2 * advance / 3;
    const swing = Math.sin(time * TAU);
    const pallet = (beat % 2 ? -1 : 1) * (2 * impulse - 1);

    still(ctx, sheet, parts.plate);
    spin(ctx, sheet, parts.barrel, -teeth / 48);
    spin(ctx, sheet, parts.relay, teeth / 35);
    still(ctx, sheet, parts.bridge);
    spin(ctx, sheet, parts.drive, teeth / 36);
    spin(ctx, sheet, parts.third, -teeth / 25);
    spin(ctx, sheet, parts.pinion, teeth / 20);
    spin(ctx, sheet, parts.idler, -teeth / 20);
    spin(ctx, sheet, parts.fourth, teeth / 28);
    still(ctx, sheet, parts.seat);
    spin(ctx, sheet, parts.escape, advance / 30);
    spin(ctx, sheet, parts.fork, pallet * 0.0189);
    still(ctx, sheet, parts.spring, 1 - swing * 0.014);
    spin(ctx, sheet, parts.balance, swing * 0.14);
    still(ctx, sheet, parts.face);
  };
}
