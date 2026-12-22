export const clamp = t => Math.min(1, Math.max(0, t));
export const mix = (a, b, t) => a + (b - a) * t;
export function ease(t) {
  const p = clamp(t);
  return p * p * (3 - 2 * p);
}

export function glow(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'transparent');
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function plaque(ctx, room, table, lit) {
  const { booth, brass, wall } = room;
  const exit = table === 7;
  const x = (table - .5) * booth;
  const y = wall - brass * .61;
  const w = Math.min(booth * .74, brass * 1.65);
  const h = brass * .91;
  if (lit) glow(ctx, x, y, w * 1.5, h * 1.85, exit ? '#ff3c12' : '#ffb126');
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, h * .15);
  ctx.lineWidth = Math.max(1, h * .064);
  ctx.strokeStyle = lit ? '#fff3a5' : '#321202';
  ctx.stroke();
  const glaze = ctx.createLinearGradient(0, -h / 2, w * .27, h / 2);
  const colors = exit ? ['#ff7146', '#c82009', '#8f0b00'] : lit
    ? ['#fffcb8', '#ffec91', '#ffa523'] : ['#fbda94', '#d29041', '#9e561e'];
  colors.forEach((color, i) => glaze.addColorStop(i / 2, color));
  ctx.fillStyle = glaze;
  ctx.fill();
  ctx.strokeStyle = exit ? '#ffd383' : '#ffedac88';
  ctx.lineWidth = h * .045;
  ctx.strokeRect(-w * .45, -h * .42, w * .9, h * .84);
  ctx.fillStyle = exit ? '#fff4c7' : '#301101';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(w * .37 * side, 0, h * .045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + h * .82 + 'px Georgia, serif';
  ctx.fillText(table, 0, h * .055);
  ctx.restore();
}

// Static depth layers are repainted only for a resize or a new seating.
export function furnish(ctx, art, room, tables) {
  const { width, wall, booth, rail, brass } = room;
  const floor = rail - wall;
  const stone = Math.min(art.slate.width, width / floor * art.slate.height);
  ctx.drawImage(art.slate, (art.slate.width - stone) / 2, 0, stone, art.slate.height, 0, wall - 1, width, floor + 1);
  const edge = ctx.createLinearGradient(0, wall, 0, rail);
  edge.addColorStop(0, '#130500e8');
  edge.addColorStop(.36, '#25080345');
  edge.addColorStop(.85, '#05040745');
  edge.addColorStop(1, '#100300cf');
  ctx.fillStyle = edge;
  ctx.fillRect(0, wall, width, floor);
  for (let n = 1; n <= 7; n++) {
    const index = tables.includes(n) || n === 7 ? n : 0;
    const x = (n - 1) * booth;
    const sx = index % 4 * 520;
    const sy = Math.floor(index / 4) * 596;
    const trim = wall - brass * 1.21;
    ctx.drawImage(art.booths, sx, sy, 520, 456, x, 0, booth + 1, trim + 1);
    ctx.drawImage(art.booths, sx, sy + 456, 520, 140, x, trim, booth + 1, wall - trim);
    glow(ctx, x + booth / 2, wall * .23, booth * .55, wall * .53, '#ffb9304d');
    plaque(ctx, room, n, false);
  }
  const door = 7 * booth;
  ctx.drawImage(art.exit, door, 0, width - door, wall);
  glow(ctx, door + (width - door) / 2, wall * .11, width - door, wall * .4, '#ff28004d');
  glow(ctx, door + (width - door) / 2, wall + floor * .34, width - door, floor, '#ec310747');
}

function openDoor(ctx, art, room, amount) {
  if (!amount) return;
  const { width, wall, booth } = room;
  const d = width - booth * 7;
  const x = width - d * .865;
  const w = d * .73;
  const y = wall * .25;
  ctx.drawImage(art.outside, x, y, w, wall - y);
  const hinge = w * (1 - amount * .94);
  ctx.drawImage(art.exit, 64, 211, 346, 631, x + w - hinge, y, hinge, wall - y);
  glow(ctx, x + w * .5, wall, w * 1.2, wall * .65, '#91ceff6b');
}

function aimingLight(ctx, x, y, dx, dy, exit) {
  const length = Math.hypot(dx, dy);
  const width = Math.min(length * .29, 39);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(dy, dx));
  const beam = ctx.createLinearGradient(0, 0, length, 0);
  beam.addColorStop(0, '#fff09400');
  beam.addColorStop(.73, exit ? '#ff6d2675' : '#ffcc5f66');
  beam.addColorStop(1, '#fff09400');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, -width);
  ctx.lineTo(length, -width * .3);
  ctx.lineTo(length, width * .3);
  ctx.lineTo(0, width);
  ctx.fill();
  ctx.lineWidth = Math.max(2, width * .11);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffefb2';
  ctx.shadowColor = '#ff8616';
  ctx.shadowBlur = 6;
  for (const p of [.63, .74]) {
    ctx.beginPath();
    ctx.moveTo(length * p, -width * .32);
    ctx.lineTo(length * p + width * .25, 0);
    ctx.lineTo(length * p, width * .32);
    ctx.stroke();
  }
  ctx.restore();
}

// Shoes rotate about the heels. The tray socket is in the same coordinates
// as the articulated body, so the ordered plate follows each footfall.
export function patrol(ctx, art, room, game, clock, reduced) {
  const { booth, wall, rail, brass } = room;
  const { table, previous, progress, duration } = game.shoes;
  const ride = game.order?.elapsed ?? 0;
  const exit = table === 7;
  const target = (table - .5) * booth;
  const height = Math.min(booth * 2.16, rail * .83);
  const sideOf = n => n < 3 || n === 6 ? 1 : -1;
  const stop = n => (n - .5) * booth + sideOf(n) * Math.max(booth * .64, height * .49);
  const sinceTurn = duration * progress + (game.order ? game.time - game.order.start + ride : 0);
  const stride = reduced || game.time < 1 ? 1 : ease(sinceTurn / .5);
  const carry = ease((ride - .73) / (exit ? .93 : .43));
  const x = mix(mix(stop(previous), stop(table), stride), target + sideOf(table) * height * .29, carry);
  const feet = rail - Math.max((rail - wall) * .19, height * .082);
  const direction = x < target ? 1 : -1;
  const dx = target - x;
  const dy = wall - feet - brass * .52;
  const angle = Math.atan2(dy, dx);
  const pace = Math.sin(stride * Math.PI) + Math.sin(carry * Math.PI);
  const step = Math.sin((stride + carry) * Math.PI * 4) * pace;
  const bob = reduced ? 0 : .004 * Math.sin(clock * 4) - .013 * Math.abs(step);
  const opening = exit ? ease((ride - 1.25) / .5) : 0;
  openDoor(ctx, art, room, opening);
  plaque(ctx, room, table, true);
  if (!carry) aimingLight(ctx, x, feet, dx, dy, exit);
  glow(ctx, x, feet, height * .46, height * .116, '#070409eb');
  ctx.save();
  ctx.translate(x, feet);
  ctx.scale(height, height);
  for (const side of [-direction, direction]) {
    const lift = step * side;
    const knee = side * .053;
    const swing = side * .165 + lift * .25;
    const heel = knee + .28 * Math.sin(swing);
    const ankle = .28 * (Math.cos(swing) - 1) + bob + Math.min(0, lift) * .053;
    ctx.save();
    ctx.translate(heel, ankle);
    ctx.scale(direction, 1);
    ctx.rotate(Math.atan2(dy, Math.abs(dx)) * .55);
    ctx.shadowColor = '#ffd58e';
    ctx.shadowBlur = Math.min(height * .028, 8);
    ctx.drawImage(art.oxford, -.057, -.069, .267, .12);
    ctx.restore();
    ctx.save();
    ctx.translate(knee, bob - .31);
    ctx.rotate(-swing);
    ctx.drawImage(art.leg, -.052, -.006, .104, .29 + Math.min(0, lift) * .053);
    ctx.restore();
  }
  ctx.scale(-direction, 1);
  ctx.drawImage(art.waiter, -.375, bob - .972, .532, .674);
  ctx.restore();
  return { x: x + direction * height * .271, y: feet + (bob - .803) * height,
    width: height * .218, angle };
}
