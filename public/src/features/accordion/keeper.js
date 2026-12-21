const home = new URL('./art/keeper-home.webp', import.meta.url);
const away = new URL('./art/keeper-away.webp', import.meta.url);
let players;
let loading;

function readAtlas(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load goalkeeper artwork'));
    img.src = url.href;
  });
}

export async function loadKeeper() {
  if (players) return;
  loading ??= Promise.all([readAtlas(home), readAtlas(away)]);
  try {
    players = await loading;
  } finally {
    loading = null;
  }
}

// The two atlases share the same half-resolution layout. Each crop points
// down its bone, with a centered pivot: x, y, w, h, pivot Y, bone length.
const chest = [4, 4, 382, 480, 124, 366];
const head = [394, 392, 194, 324, 256, 100];
const glance = [202, 802, 162, 226, 186, 75];
const focus = [372, 980, 162, 226, 186, 75];
const tracking = [4, 492, 216, 302, 248, 100];
const shorts = [542, 1006, 360, 182, 90, 100];
const left = {
  sign: -1,
  shin: [394, 4, 132, 380, 54, 294],
  thigh: [674, 4, 218, 350, 92, 207],
  upper: [228, 492, 146, 278, 78, 160],
  lower: [750, 720, 126, 269, 57, 184],
  glove: [382, 724, 190, 248, 36, 188],
  boot: [4, 1058, 202, 146, 28, 100],
};
const right = {
  sign: 1,
  shin: [534, 4, 132, 380, 54, 294],
  thigh: [674, 362, 218, 350, 92, 207],
  upper: [596, 720, 146, 278, 78, 160],
  lower: [884, 720, 126, 269, 57, 184],
  glove: [4, 802, 190, 248, 36, 188],
  boot: [542, 1196, 202, 146, 28, 100],
};

const mix = (a, b, t) => a + (b - a) * t;
const { sin, cos, atan2, hypot, PI } = Math;

function paint(ctx, img, frame, x, y, angle, width, length) {
  const h = length / frame[5];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(img, frame[0] / 2, frame[1] / 2, frame[2] / 2, frame[3] / 2,
    -frame[2] * width / 2, -frame[4] * h, frame[2] * width, frame[3] * h);
  ctx.restore();
}

function leg(ctx, img, limb, px, py, roll, lean, dive, side, high, land, shift, crouch) {
  const s = limb.sign;
  const near = s === side;
  const hipX = px + s * 58 * cos(roll);
  const hipY = py + s * 58 * sin(roll);
  const kneeX = s * 188 + lean * 26;
  const kneeY = -238 + 12 * s * lean;
  const ankleX = s * 239;
  const ankleY = -64;
  let kx, ky, ax, ay, boot;
  if (side && dive > 0) {
    // Uncoil the driving leg first, then fold the trailing shin on impact.
    const kick = sin(PI * dive);
    const thighAngle = side * mix(near ? 1.21 - .47 * high : 1.54 - .32 * high,
      near ? 1.44 : 1.18, land);
    const calfAngle = side * mix(near ? 1.59 - .57 * high : 2.10 - .42 * high,
      near ? 1.6 : 2.24, land);
    const thighLength = near ? 221 : 205;
    const calfLength = near ? 216 : 199;
    const dx = shift + s * 58 * cos(.064 * lean) - kneeX;
    const dy = kneeY - crouch - s * 58 * sin(.064 * lean);
    const start = atan2(dx, dy);
    const upper = mix(start, thighAngle, dive) + side * kick * (near ? .12 : .21);
    const lower = mix(atan2(kneeX - ankleX, ankleY - kneeY), calfAngle, dive) + side * kick * (near ? .46 : -.12);
    const length = mix(hypot(dx, dy), thighLength, dive);
    const shin = mix(hypot(ankleX - kneeX, ankleY - kneeY), calfLength, dive);
    kx = hipX - sin(upper) * length;
    ky = Math.min(-90, hipY + cos(upper) * length);
    ax = kx - sin(lower) * shin;
    boot = side * dive * (near ? 1.64 : 1.42);
    ay = Math.min(-64 - (near ? 24 : 0) * kick, ky + cos(lower) * shin);
  } else {
    const lift = high * (1 - land);
    kx = mix(kneeX, s * (198 - lift * 99), dive);
    ky = mix(kneeY, -198 - lift * 122, dive);
    ax = mix(ankleX, s * (228 - lift * 144), dive);
    ay = mix(ankleY, Math.min(-72, py + 469), dive);
    boot = .17 * s * dive;
  }
  paint(ctx, img, limb.shin, kx, ky, atan2(kx - ax, ay - ky), .73, hypot(ax - kx, ay - ky));
  paint(ctx, img, limb.boot, ax, ay, boot, .72, 65);
  paint(ctx, img, limb.thigh, hipX, hipY, atan2(hipX - kx, ky - hipY), .70, hypot(kx - hipX, ky - hipY));
}

function arm(ctx, img, limb, lean, listen, dive, side, high, land, pulse, reach, catchY) {
  const s = limb.sign;
  const ear = s === 1 ? listen : 0;
  const swing = sin(ear * PI);
  const shoulder = 106;
  let upper = mix(.58 + .12 * s * lean + pulse * .034, 1.13, ear) + .08 * swing;
  let lower = mix(.86 + .16 * s * lean - pulse * .055, 4.06, ear);
  let palm = mix(.98 + .15 * s * lean, 3.27, ear) + .09 * swing;
  let u = mix(142, 125, ear), l = mix(130, 158, ear) - 70 * swing, g = 110;
  if (side) {
    const near = s === side;
    const launch = sin(dive * PI);
    const bend = .20 * (1 - high);
    const extend = reach - 111 + (near ? 0 : 11) * (1 - high);
    const sweep = near ? dive + (.13 + .09 * high) * launch : dive + .09 * launch;
    upper = mix(upper, mix(3.25 - bend, near ? 3.10 : 2.65, land), sweep);
    lower = mix(lower, mix(3.33 + bend, near ? 3.15 : 4.27, land), sweep) + .14 * launch;
    palm = mix(palm, mix(3.42, near ? 3.29 : 3.98, land), sweep) + .14 * launch;
    const fold = near ? 0 : launch;
    u = mix(u, mix(extend * .53, 152, land), dive) - 36 * fold;
    l = mix(l, mix(extend * .50, 133, land), dive) - 33 * fold;
    lower += (1.04 + .14 * high) * fold;
    palm += (1.13 + .11 * high) * fold;
    g -= 12 * fold;
  } else {
    // At chest height the gloves meet palms-in, rotating up for a high catch.
    const up = .27 + 2.67 * mix(high, .35, land);
    const hand = 110 - 21 * sin(up);
    const wristX = 34 + sin(up) * hand;
    const wristY = catchY - cos(up) * hand;
    const elbowX = 172 + 49 * sin(up);
    const elbowY = wristY * .49 + 78 * sin(up);
    const overhead = high > .52 || ear > .5 ? 2 * PI : 0;
    upper = mix(upper, atan2(elbowX - shoulder, elbowY), dive);
    lower = mix(lower, atan2(wristX - elbowX, wristY - elbowY) + overhead, dive);
    palm = mix(palm, -up + overhead, dive);
    u = mix(u, hypot(elbowX - shoulder, elbowY), dive);
    l = mix(l, hypot(wristX - elbowX, wristY - elbowY), dive);
    g = mix(g, hand, dive);
  }
  const ex = shoulder + sin(upper) * u;
  const ey = cos(upper) * u;
  const wx = ex + sin(lower) * l;
  const wy = ey + cos(lower) * l;
  paint(ctx, img, limb.upper, s * shoulder, 0, -s * upper, .72, u);
  paint(ctx, img, limb.lower, s * ex, ey, -s * lower, .72, l);
  paint(ctx, img, limb.glove, s * wx, wy, -s * palm, .62, g);
}

// Coordinates are thousandths of standing height. The host supplies travel;
// only the weight shift before takeoff moves the pelvis off its anchor.
export function drawKeeper(ctx, {
  x, y, height, team = 'home', time = 0, lean = 0, listen = 0,
  dive = 0, side = 0, high = .5, land = 0,
}) {
  if (!players || !(height > 0)) return;
  const img = players[team === 'away' ? 1 : 0];
  const breath = sin(time * 3.5);
  const pulse = sin(time * 6.7 + .35);
  const idle = 1 - dive;
  const crouch = -391 + 11 * lean * lean + 4 * pulse - 9 * listen;
  const target = -150 - 1040 * high;
  const elevation = high * .67 - .105;
  const flight = target + 650 * Math.tan(elevation);
  const recovery = mix(275 + 298 * high, 365, land);
  const shift = 44 * lean + 3 * breath;
  const px = shift * idle;
  const arc = sin(PI * dive) * (side ? 72 - high * 47 : 0);
  const py = mix(crouch, side ? mix(flight, -120, land) : -recovery, dive) - arc;
  const tilt = mix(.21 * lean + .014 * breath + .045 * listen,
    side * mix(PI / 2 - elevation, 1.49, land), dive);
  const roll = mix(.064 * lean, side * mix(1.46 - high * .51, 1.44, land), dive);
  const spine = mix(231 + 4 * breath, side ? mix(274 + 22 * high, 249, land) : 211 + 68 * high * (1 - land), dive);
  const reach = 650 / cos(elevation) - spine;
  const catchY = mix(target, -505, land) - py + spine;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(height / 1000, height / 1000);
  leg(ctx, img, side === -1 ? right : left, px, py, roll, lean, dive, side, high, land, shift, crouch);
  leg(ctx, img, side === -1 ? left : right, px, py, roll, lean, dive, side, high, land, shift, crouch);
  paint(ctx, img, shorts, px, py, roll, .71, 77);
  ctx.translate(px, py);
  ctx.rotate(tilt);
  ctx.translate(0, -spine);
  paint(ctx, img, chest, 0, 0, 0, .71 + breath * idle * .004, spine);
  const counter = -.55 * tilt * idle + .16 * listen * idle - side * dive * (.51 + .1 * land);
  const turn = side && dive > .12;
  const face = !turn ? head : dive < .28 ? glance : dive < .44 ? focus : tracking;
  ctx.save();
  if (turn) ctx.scale(side, 1);
  paint(ctx, img, face, 0, -33 + 2 * breath * idle, turn ? counter * side : counter, 64 / face[5], 63);
  ctx.restore();
  arm(ctx, img, left, lean, listen, dive, side, high, land, pulse, reach, catchY);
  arm(ctx, img, right, lean, listen, dive, side, high, land, pulse, reach, catchY);
  ctx.restore();
}
