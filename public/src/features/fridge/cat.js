// Source rectangles in the kitten atlas. The painting is stored at 3/4 scale.
const head = [4, 4, 687, 471];
const body = [699, 4, 573, 399];
const tail = [699, 411, 264, 396];
const nearEar = [1280, 4, 237, 315];
const farEar = [971, 411, 300, 219];
const arm = [1280, 327, 171, 297];
const curled = [4, 483, 210, 237];
const opening = [440, 483, 210, 237];
const splayed = [222, 483, 210, 237];
const farEye = [971, 638, 144, 135];
const nearEye = [1123, 638, 144, 135];
const whites = [1275, 638, 246, 168];
const lids = [
  [4, 865, 273, 210], [285, 865, 273, 210], [566, 865, 273, 210],
  [847, 865, 273, 210], [1128, 865, 273, 210],
];
const smile = [
  [4, 728, 135, 129], [147, 728, 135, 129],
  [290, 728, 135, 129], [433, 728, 135, 129],
];

const baseX = 589;
const baseY = 916;
const fullHeight = 875;
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

/**
 * Load once, then call drawCat with a bottom-center anchor in CSS pixels.
 * Use a unit look vector (up is negative Y). Raise alert from 0 to 1 and
 * hold it there through the swat ramp for a continuous windup and release.
 * At full extension the paw center is (x - .76 * height, y - reach * height).
 * Time is in seconds; reduced removes ambient motion, not aim or attack cues.
 */
export async function loadCat() {
  const atlas = new Image();
  atlas.src = new URL('./art/cat-marmalade.webp', import.meta.url).href;
  await atlas.decode();

  function paint(ctx, frame, x, y, width = frame[2] * 4 / 3, height = frame[3] * 4 / 3) {
    ctx.drawImage(atlas, frame[0], frame[1], frame[2], frame[3], x, y, width, height);
  }

  return function drawCat(ctx, {
    x, y, height, lookX = -0.75, lookY = -0.66,
    alert = 0, swat = 0, reach = .78, time = 0, reduced = false,
  }) {
    if (!(height > 0)) return;
    const dx = clamp(lookX, -1, 1);
    const dy = clamp(lookY, -1, 1);
    const strike = clamp(swat);
    const windup = clamp(alert) * (1 - strike);
    const focus = windup + strike;
    const idle = reduced ? 0 : 1 - focus;
    const t = reduced ? 0 : time;
    const breath = idle * Math.sin(t * 2.64);
    const twitch = Math.sin(t * 12) * Math.pow(Math.max(0, Math.cos(t * 2.2)), 8);
    const blink = idle * clamp(1.36 - Math.abs(t % 5.8 - 3.6) * 12);
    const scale = height / fullHeight;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.translate(-baseX, -baseY);

    const sway = idle * (0.09 * Math.sin(t * 3.3) + 0.12 * twitch);
    const flick = windup * (0.04 + 0.14 * Math.sin(t * 14));
    ctx.save();
    ctx.translate(758 - 24 * strike, 779 - 36 * strike);
    ctx.rotate(0.92 + sway + flick + 0.12 * strike);
    ctx.scale(0.905, 0.905);
    paint(ctx, tail, -124, -478);
    ctx.restore();

    ctx.save();
    ctx.translate(0, baseY);
    ctx.transform(1, 0, 0.18 * strike, 1 + 0.013 * breath - 0.09 * windup + 0.05 * strike, 0, 0);
    paint(ctx, body, 151, -514);
    ctx.restore();

    ctx.save();
    ctx.translate(560 + 22 * (dx + 0.75) - 67 * strike + 14 * windup,
      610 + 14 * (dy + 0.66) + 53 * windup - 39 * strike - 7 * breath);
    ctx.rotate(0.13 * (dx - dy + 0.09) - 0.11 * windup - 0.14 * strike
      + 0.025 * idle * Math.sin(t * 1.7));
    ctx.translate(-560, -610);

    ctx.save();
    ctx.translate(577, 241);
    ctx.rotate(0.185 * windup - 0.33 * strike + 0.09 * idle * twitch);
    ctx.scale(1, 1 + 0.08 * windup);
    paint(ctx, farEar, -233, -229);
    ctx.restore();
    ctx.save();
    ctx.translate(826, 440);
    ctx.rotate(-0.31 * windup + 0.25 * strike - 0.075 * idle * twitch);
    ctx.scale(1, 1 + 0.1 * windup);
    paint(ctx, nearEar, -118, -236);
    ctx.restore();

    // The face is a matte over the moving eyes, so the lids always occlude them.
    const far = 0.99 + 0.08 * focus;
    const near = 1.04 + 0.08 * focus;
    paint(ctx, whites, 394, 284);
    paint(ctx, farEye, 470 + 12 * dx - 96 * far, 347 + 10 * dy - 90 * far, 192 * far, 180 * far);
    paint(ctx, nearEye, 634 + 21 * dx - 96 * near, 443 + 17 * dy - 90 * near, 192 * near, 180 * near);
    paint(ctx, head, 108, 148);
    const lid = Math.round(5 * blink);
    const mouth = Math.round(4 * Math.max(windup, blink));
    if (lid) paint(ctx, lids[lid - 1], 374, 252);
    if (mouth) paint(ctx, smile[mouth - 1], 365, 439);
    ctx.restore();

    // Stretch the foreleg from a fixed-size mitten back to the shoulder.
    const arc = strike * (1 - strike);
    const px = (146 + 7 * breath) * (1 - strike) + 15 * windup - 88 * arc
      + (baseX - 0.76 * fullHeight) * strike;
    const py = (518 - 14 * breath) * (1 - strike) - 105 * windup - 128 * arc
      + (baseY - reach * fullHeight) * strike;
    const sx = 324 - 41 * strike - 5 * windup;
    const sy = 751 - 30 * strike + 23 * windup;
    ctx.translate(px, py);
    ctx.rotate(Math.atan2(px - sx, sy - py));
    paint(ctx, arm, -116, 54, 232, Math.hypot(sx - px, sy - py) + 47);
    ctx.translate(0, 97);
    ctx.rotate(0.22 * windup + 0.035 * breath);
    ctx.translate(0, -97);
    const paw = strike < 0.27 ? curled : strike < 0.56 ? opening : splayed;
    paint(ctx, paw, -140, -132);
    ctx.restore();
  };
}
