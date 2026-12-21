// Atlas coordinates and rest positions in the same space as the rig.
const body = [0, 0, 566, 302, 506, 60];
const head = [572, 0, 322, 290, 948, 38];
const ear = [994, 310, 116, 148, 1058, 42];
const blinking = [900, 0, 322, 290, 948, 38];
const backFoot = [0, 310, 188, 364, 470, 204];
const thigh = [194, 310, 252, 424, 528, 134];
const foreleg = [452, 310, 190, 328, 806, 184];
const paw = [654, 516, 164, 150, 838, 420];
const arm = [648, 310, 206, 190, 874, 266];
const wrist = [862, 310, 124, 172, 958, 360];
const pivotX = 965, pivotY = 553, keyWidth = 200;

export async function loadFox() {
  const atlas = new Image();
  atlas.src = new URL('./art/vixen.webp', import.meta.url).href;
  await atlas.decode();
  return { atlas };
}

function turn(ctx, x, y, angle) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

function part(ctx, image, [u, v, w, h, x, y]) {
  ctx.drawImage(image, u, v, w, h, x, y, w, h);
}

// Keep the top joint fixed, moving the far end by (dx, dy).
function leg(ctx, image, sprite, jointY, length, dx, dy) {
  ctx.save();
  ctx.translate(0, jointY);
  ctx.transform(1, 0, dx / length, 1 + dy / length, 0, 0);
  ctx.translate(0, -jointY);
  part(ctx, image, sprite);
  ctx.restore();
}

// Six overlapping locks follow the arc from the rump to the playing key.
function brush(ctx, image, t, step, tap, reach, alert, dy) {
  const sway = Math.sin(2.1 * t) + 0.4 * Math.sin(3.8 * t);
  const rest = 1 - tap;
  const endX = pivotX - keyWidth * (reach * tap + rest * (4.94 - 0.11 * sway - 0.19 * step));
  const endY = (310 + 43 * sway - 93 * step - 178 * alert) * rest + pivotY * tap
    - Math.sin(Math.PI * tap) * 54;
  const bend = tap * (93 + 28 * (reach - 3));
  const rootX = 565, rootY = 151 + dy;
  let x = rootX, y = rootY;
  for (let i = 0; i < 6; i++) {
    const s = (i + 1) / 6;
    const arc = Math.sin(s * Math.PI);
    const nx = rootX + (endX - rootX) * s - bend * arc;
    const ny = rootY * (1 - s) + endY * s
      + arc * (rest * (62 + 26 * Math.sin(2.6 * t - 3 * s) + step * 43) - tap * 82);
    const vx = nx - x, vy = ny - y;
    const length = Math.hypot(vx, vy);
    ctx.save();
    ctx.transform(vx / 92, vy / 92, vy / length, -vx / length, x, y);
    ctx.drawImage(image, 174 * i, 740, 168, 200, -38, -100, 168, 200);
    ctx.restore();
    x = nx;
    y = ny;
  }
}

export function drawFox(ctx, art, {
  x, y, unit, t = 0, stride = 0, tail = 0, reach = 4, startled = 0, reduced = false,
}) {
  const { atlas } = art;
  const time = reduced ? 0 : t;
  const phase = reduced || tail > 0 ? 0 : Math.PI * stride;
  const lift = Math.sin(phase);
  const swing = Math.sin(phase * 2);
  const breath = Math.sin(time * 3.25);
  const dy = 3.3 * breath + lift * 8 - 10 * startled;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(unit / keyWidth, unit / 180);
  ctx.translate(-pivotX, -pivotY);
  brush(ctx, atlas, time, lift, tail, reach, startled, dy);
  ctx.translate(0, dy);

  // Pin both weight-bearing paws to the keybed while the shoulders breathe.
  leg(ctx, atlas, backFoot, 285, 262, 12 + 29 * swing - 32 * lift, 6 - dy - 58 * lift + 9 * swing);

  ctx.save();
  ctx.translate(0, -dy);
  turn(ctx, 932, 319, -0.07 - 0.36 * lift + 0.16 * swing);
  part(ctx, atlas, arm);
  turn(ctx, 1034, 411, -0.22 * lift - 0.29 * swing);
  part(ctx, atlas, wrist);
  ctx.restore();
  part(ctx, atlas, body);

  ctx.save();
  ctx.translate(0, -dy - 20 * lift);
  turn(ctx, 644, 247, 0.31 * lift - 0.14 * swing);
  part(ctx, atlas, thigh);
  ctx.restore();

  const dx = 30 - 45 * swing;
  const raise = dy + 63 * lift + 6 * swing;
  leg(ctx, atlas, foreleg, 294, 180, dx, -raise);
  ctx.save();
  ctx.translate(dx, -raise);
  turn(ctx, 892, 474, 0.61 * lift + 0.15 * swing);
  part(ctx, atlas, paw);
  ctx.restore();

  const listen = Math.sin(time * 1.75);
  ctx.translate(-28 - 14 * startled, 1 + 4 * listen - 11 * startled);
  turn(ctx, 1014, 221, 0.036 * listen + 0.07 * swing - 0.24 * startled + 0.04 * tail);
  const blink = !reduced && !startled && (t + 1.4) % 4.65 < 0.125;
  part(ctx, atlas, blink ? blinking : head);
  const twitch = Math.max(0, Math.cos(2.9 * time + 2)) ** 12;
  turn(ctx, 1115, 151, -0.25 * twitch + 0.05 * listen - 0.6 * startled - 0.1 * lift);
  part(ctx, atlas, ear);
  ctx.restore();
}
