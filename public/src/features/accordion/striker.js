// Rear camera, 887 model units from turf to crown. The atlas pivots sit on
// the skeleton: source rectangle, local offset and, for bones, bind length.
const shirt = [3, 3, 203, 330, -104, -323];
const calfR = [211, 3, 74, 252, -34, -28, 206.53];
const calfL = [290, 3, 73, 250, -38, -27, 206.17];
const thighR = [368, 3, 115, 233, -62, -42, 159.89];
const thighL = [3, 338, 115, 230, -52, -40, 159.62];
const upperR = [123, 338, 65, 211, -33, -38, 142.71];
const upperL = [193, 338, 65, 207, -32, -36, 141.78];
const foreR = [263, 338, 52, 169, -26, -28, 123.89];
const foreL = [320, 338, 50, 163, -23, -28, 119.44];
const sole = [375, 338, 57, 154, -24, -23, 122.1];
const head = [437, 338, 90, 128, -44, -124];
const handL = [532, 338, 42, 112, -18, -13, 82.04];
const handR = [3, 573, 42, 106, -20, -13, 80.62];
const hip = [50, 573, 200, 95, -100, -49];
const heelL = [255, 573, 67, 82, -47, -14];
const heelR = [327, 573, 70, 82, -19, -14];

let home, away, loading;

async function loadSheet(url) {
  const image = new Image();
  image.src = url.href;
  await image.decode();
  return image;
}

export async function loadStriker() {
  loading ??= Promise.all([
    loadSheet(new URL('./art/striker-home.webp', import.meta.url)),
    loadSheet(new URL('./art/striker-away.webp', import.meta.url)),
  ]);
  try {
    [home, away] = await loading;
  } catch (error) {
    loading = null;
    throw error;
  }
}

const rad = Math.PI / 180;
const clamp = t => Math.max(0, Math.min(1, t));
const smooth = t => t * t * (3 - 2 * t);

// Key times in ms: left plant 1000, strike 1182, settle 1520.
// Pelvis x, elevation, hip roll, spine lean, shoulder roll, projected back
// length, head roll. Positive angles are clockwise, positive elevation is up.
const trunk = [
  [   0,  -6, 423,  1,   3,   2, 1.00,  2],
  [ 120, -22, 401, -4,   6,   5,  .96,  4],
  [ 245, -13, 415, -6,   9,   6,  .92,  4],
  [ 340,  10, 427, -3,   8,   3,  .90,  4],
  [ 450,  26, 387,  1,   8,  -2,  .88,  5],
  [ 590,  18, 399,  4,   7,  -3,  .91,  4],
  [ 715,  -3, 420,  6,   4,  -5,  .94,  2],
  [ 830, -17, 433,  5,   1,  -2,  .92, -2],
  [ 950, -20, 391, -1,  -6,   6,  .90, -6],
  [1055, -25, 379, -7, -10,   4,  .87, -8],
  [1130, -27, 377, -9, -15,  -2,  .84,-10],
  [1182, -20, 377,-10, -20,  -6,  .83,-12],
  [1260,  17, 397, -9, -18, -10,  .88,-12],
  [1340,  54, 419, -5,  -8,  -8,  .95, -4],
  [1420,  59, 400,  1,   2,  -3,  .96,  3],
  [1520,  60, 414,  2,   5,   2,  .98,  4],
];

// Knee and ankle (x, elevation), heel lift, foot roll.
const leftLeg = [
  [   0, -77, 265, -98,  67, 0,   0],
  [ 120, -71, 246,-111,  67, 0,   0],
  [ 245, -66, 258,-130,  81,.12,  6],
  [ 345, -58, 271,-132, 139,.52,  5],
  [ 460, -44, 245, -99, 245,.94,  9],
  [ 570, -38, 265, -63, 307, 1,   2],
  [ 640, -26, 282, -53, 279,.94, -8],
  [ 720, -21, 301, -61, 202,.58,-11],
  [ 835, -12, 304, -14, 117,.12, -6],
  [ 950, -14, 258,   4,  68, 0,   0],
  [1000, -22, 237,   0,  67, 0,   0],
  [1100, -37, 229,   0,  67, 0,   0],
  [1182, -40, 235,   0,  67, 0,   0],
  [1270, -20, 248,   0,  67, 0,   0],
  [1360,   5, 264,   0,  80,.13,  4],
  [1440,   3, 249,   0,  74,.07,  3],
  [1520,  -1, 259,   0,  67, 0,   0],
];
const rightLeg = [
  [   0,  69, 269,  98,  67, 0,   0],
  [ 100,  51, 252,  89,  86,.15, -2],
  [ 175,  46, 271,  61, 161,.56, -7],
  [ 250,  70, 305,  28, 203,.72,-11],
  [ 330, 104, 301,  78, 137,.27, -8],
  [ 425, 119, 251, 133,  68, 0,   0],
  [ 530, 101, 236, 106,  67, 0,   0],
  [ 660,  75, 252,  64,  85,.19,  6],
  [ 760,  53, 265,  25, 132,.47, 10],
  [ 830,  48, 273,  15, 194,.78,  5],
  [ 900,  56, 257,  15, 285,.98,-11],
  [ 980,  88, 251,  66, 369, 1, -27],
  [1050, 118, 257, 139, 398, 1, -47],
  [1100, 123, 249, 174, 350, 1, -44],
  [1140, 111, 235, 173, 222,.82,-29],
  [1166,  92, 231, 149, 126,.38,-15],
  [1182,  81, 238, 131,  76, 0,  -5],
  [1197,  76, 249, 116,  83, 0,  -1],
  [1230,  72, 277,  86, 147, 0,   5],
  [1285,  74, 316,  30, 235, 0,  12],
  [1330,  88, 333,  17, 268, 0,  18],
  [1400, 119, 309,  96, 186, 0,  12],
  [1480, 132, 254, 154,  83, 0,   1],
  [1520, 134, 256, 151,  68, 0,   0],
];

// Upper arm and forearm angle from vertical and projected length fraction.
// Arms counter the alternating strides, then open to balance the strike.
const arms = [
  [   0,  19,1,    7,.98, -22,.99,  0,.92],
  [ 130,  22,.94, -5,.76, -12,.97,-11,.91],
  [ 270,  24,.90,-48,.60, -17,.96, -4,.73],
  [ 410,  21,.90,-38,.48, -15,.96,-11,.70],
  [ 530,  20,.94,  9,.74, -19,.92, 15,.61],
  [ 680,  25,.92, 16,.79, -21,.85, 64,.54],
  [ 810,  34,.96, 23,.76, -26,.89, 53,.57],
  [ 925,  63,.99, 78,.89, -42,.94,-18,.74],
  [1030,  89,1,  107,1,   -65,.99,-52,.89],
  [1100,  98,1,  114,1,   -64,.99,-55,.98],
  [1182,  86,1,  103,.97, -32,.97,-27,.90],
  [1260,  66,.99, 86,.90, -16,.94, 32,.63],
  [1360,  42,.96, 42,.85, -20,.92, 33,.65],
  [1450,  26,.97, 16,.92, -25,.97,  5,.83],
  [1520,  20,.99,  6,.97, -21,.98,-10,.97],
];

const pose = new Float64Array(27);

function sample(track, t, offset) {
  let i = 0;
  while (i < track.length - 2 && t > track[i + 1][0]) i++;
  const a = track[i], b = track[i + 1];
  const prev = track[i - 1] || a, next = track[i + 2] || b;
  const dt = b[0] - a[0], u = (t - a[0]) / dt;
  const s = smooth(u);
  const start = dt * u * (1 - u) * (1 - u) / (b[0] - prev[0]);
  const end = dt * u * u * (u - 1) / (next[0] - a[0]);
  for (let j = 1; j < a.length; j++) {
    const d = b[j] - a[j];
    pose[offset++] = a[j] + d * s
      + ((a[j] - prev[j]) * d > 0 ? start * (b[j] - prev[j]) : 0)
      + ((next[j] - b[j]) * d > 0 ? end * (next[j] - a[j]) : 0);
  }
}

function part(ctx, image, piece, x, y, a, b, c, d) {
  ctx.save();
  try {
    ctx.transform(a, b, c, d, x, y);
    ctx.drawImage(image, piece[0], piece[1], piece[2], piece[3],
      piece[4], piece[5], piece[2], piece[3]);
  } finally {
    ctx.restore();
  }
}

function rotate(ctx, image, piece, x, y, angle, width, length) {
  const c = Math.cos(angle), s = Math.sin(angle);
  part(ctx, image, piece, x, y, c * width, s * width, -s * length, c * length);
}

function bone(ctx, image, piece, x, y, x2, y2, width) {
  const dx = x2 - x, dy = y2 - y;
  const f = width / Math.max(1, Math.hypot(dx, dy));
  part(ctx, image, piece, x, y, dy * f, -dx * f, dx / piece[6], dy / piece[6]);
}

function arm(ctx, image, left, x, y, curl) {
  const j = left ? 19 : 23;
  const upper = left ? upperL : upperR, fore = left ? foreL : foreR;
  const a = pose[j] * rad, b = pose[j + 2] * rad;
  const l = pose[j + 1], f = pose[j + 3];
  const ex = x - Math.sin(a) * upper[6] * l;
  const ey = y + Math.cos(a) * upper[6] * l;
  const wx = ex - Math.sin(b) * fore[6] * f;
  const wy = ey + Math.cos(b) * fore[6] * f;
  rotate(ctx, image, left ? handL : handR, wx, wy,
    b + (left ? -1 : 1) * (.10 + curl * .12), .98, (.98 - curl * .20) * (.48 + f * .52));
  rotate(ctx, image, fore, ex, ey, b, 1, f);
  rotate(ctx, image, upper, x, y, a, 1, l);
}

function shin(ctx, image, left) {
  const j = left ? 7 : 13;
  const kx = pose[j], ky = -pose[j + 1];
  const ax = pose[j + 2], ay = -pose[j + 3];
  const lift = clamp(pose[j + 4]), angle = pose[j + 5] * rad;
  bone(ctx, image, left ? calfL : calfR, kx, ky, ax, ay, 1 + .08 * lift);

  // Roll the heel away as the studs turn towards the camera.
  const tip = clamp((lift - .15) / .85);
  if (tip < .9) {
    const forward = !left && !tip ? smooth(clamp((-ay - 80) / 155)) : 0;
    rotate(ctx, image, left ? heelL : heelR, ax + (left ? 8 : -8) * tip, ay, angle,
      1 - .65 * tip - .23 * forward, 1 - .49 * tip - .17 * forward);
  }
  if (tip > 0) {
    const start = 52 * (1 - tip);
    rotate(ctx, image, sole, ax - Math.sin(angle) * start, ay + Math.cos(angle) * start,
      angle, (left ? -1 : 1) * (.86 + .26 * tip), .08 + .88 * tip);
  }
}

// Move (x, y) to the plant foot during run, then hold run at 1 during kick.
// Contact at kick=.35 is (x + .16 * height, y - .045 * height).
export function drawStriker(ctx, {
  x, y, height, team, time = 0, run = 0, kick = 0, side = 0, reaction = 0,
}) {
  const image = team === 'away' ? away : home;
  if (!image || !(height > 0)) return;

  const t = 1000 * clamp(run) + 520 * clamp(kick);
  sample(trunk, t, 0);
  sample(leftLeg, t, 7);
  sample(rightLeg, t, 13);
  sample(arms, t, 19);

  const idle = 1 - smooth(clamp(t / 200));
  const breath = idle * Math.sin(time * 2.52);
  const sway = idle * Math.sin(time * 1.47);
  pose[0] += sway * 3;
  pose[3] += sway * .7;
  pose[5] += breath * .008;
  pose[19] += breath * .9;
  pose[23] -= breath * .9;

  const aim = Math.max(-1, Math.min(1, side));
  const arc = aim * smooth(clamp((t - 1182) / 155));
  pose[3] += 6 * arc;
  pose[6] += 8 * aim * smooth(clamp((t - 1000) / 260));
  pose[13] += 26 * arc;
  const recover = smooth(clamp((t - 1330) / 190));
  const open = Math.max(0, arc) * (1 - recover);
  pose[15] += arc * (92 - 56 * recover) + 49 * open;
  pose[16] -= 26 * open;
  pose[18] -= 24 * arc * (1 - recover);

  const joy = clamp(reaction), slump = clamp(-reaction);
  const cheer = joy * Math.sin(time * 7);
  pose[1] += 9 * joy - 15 * slump + 3 * cheer;
  pose[3] -= joy * 5 + slump * 3 + 2 * cheer;
  pose[5] += joy * .034 - slump * .11;
  pose[6] += (12 + 3 * Math.sin(time * 4)) * slump;
  pose[19] += joy * 95 - slump * 7 + 4 * cheer;
  pose[21] += joy * 137 + 8 * cheer;
  pose[23] -= joy * 85 - slump * 9 - 5 * cheer;
  pose[25] -= joy * 120 - 9 * cheer;

  const px = pose[0], py = -pose[1];
  const pelvis = pose[2] * rad;
  const pc = Math.cos(pelvis), ps = Math.sin(pelvis);
  const lean = pose[3] * rad, roll = pose[4] * rad;
  const twist = 1 - .12 * Math.abs(Math.sin(lean - pelvis));
  const a = Math.cos(roll) * twist, b = Math.sin(roll) * twist;
  const c = -Math.sin(lean) * pose[5], d = Math.cos(lean) * pose[5];
  const tx = px + ps * 17, ty = py - pc * 17;
  const sx = tx - 254 * c, sy = ty - 254 * d - 8 * joy + 5 * slump;
  const curl = smooth(clamp(t / 170)) * (1 - smooth(clamp((t - 1340) / 180))) + joy * .7;

  ctx.save();
  try {
    ctx.translate(x, y);
    ctx.scale(height / 887, height / 887);
    arm(ctx, image, true, sx - 93 * a, sy - 93 * b, curl);
    arm(ctx, image, false, sx + 89 * a, sy + 89 * b, curl);
    const rightNear = t < 370 || (t >= 765 && t <= 1182);
    if (rightNear) bone(ctx, image, thighL, px - 50 * pc, py - 50 * ps, pose[7], -pose[8], 1);
    bone(ctx, image, thighR, px + 50 * pc, py + 50 * ps, pose[13], -pose[14], 1);
    if (!rightNear) bone(ctx, image, thighL, px - 50 * pc, py - 50 * ps, pose[7], -pose[8], 1);
    rotate(ctx, image, hip, px, py, pelvis, 1, 1);
    const tuck = Math.max(0, (1 - pose[5]) * 92) + slump * 26 + joy * 5;
    rotate(ctx, image, head, tx - 2 * a - 321 * c + sway * 1.3, ty - 2 * b - 321 * d + tuck,
      pose[6] * rad, 1, 1 - .1 * slump);
    part(ctx, image, shirt, tx, ty, a, b, c, d);
    shin(ctx, image, rightNear);
    shin(ctx, image, !rightNear);
  } finally {
    ctx.restore();
  }
}
