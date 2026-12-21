export async function loadHound() {
  const sheet = new Image();
  sheet.src = new URL('./art/hound.webp', import.meta.url).href;
  await sheet.decode();
  return { sheet };
}

// Atlas coordinates are in rig units. The painted sheet is stored at 1.5x.
function part(ctx, sheet, sx, sy, x, y, w, h) {
  ctx.drawImage(sheet, sx * 1.5, sy * 1.5, w * 1.5, h * 1.5, x, y, w, h);
}

function pivot(ctx, x, y, angle) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

export function drawHound(ctx, { sheet }, { x, y, width, t = 0, twitch = 0, awake = 0, reduced = false }) {
  const lift = reduced ? Number(awake >= 0.5) : Math.min(1, Math.max(0, awake));
  const flick = reduced ? 0 : Math.min(1, Math.max(0, twitch));
  const phase = t * 2.15;
  const breath = reduced ? 0 : Math.sin(phase) * 0.5 + 0.085 * Math.sin(phase * 2);
  const scale = width / 884;
  const alpha = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale * (1.08 - 0.07 * lift));
  ctx.translate(-480, -620);

  // Let the ribs expand above the grounded paws. The muzzle follows more slowly.
  ctx.save();
  ctx.translate(0, 620);
  ctx.scale(1, 1 + (0.08 + 0.068 * breath) * (1 - lift));
  ctx.translate(0, -620);
  part(ctx, sheet, 4, 4, 32, 286, 896, 340);
  if (lift < 0.52) {
    ctx.globalAlpha = alpha * (1 - lift / 0.52);
    part(ctx, sheet, 4, 664, 158, 290, 338, 130);
    part(ctx, sheet, 350, 664, 52, 390, 468, 230);
  }
  ctx.restore();

  if (lift < 0.08) {
    ctx.translate(0, -4 - 7 * breath - 2 * flick - 105 * lift);
    pivot(ctx, 220, 572, 0.014 * flick + 0.01 * breath);
    ctx.save();
    pivot(ctx, 174, 389, 0.34 * flick);
    part(ctx, sheet, 554, 352, 78, 342, 140, 220);
    ctx.restore();
    part(ctx, sheet, 324, 352, 150, 310, 222, 280);
    pivot(ctx, 332, 370, -0.49 * flick);
    part(ctx, sheet, 702, 352, 294, 336, 176, 252);
  } else {
    ctx.save();
    ctx.translate(0, 486);
    ctx.scale(1, 0.45 + 0.55 * lift);
    ctx.translate(0, -486);
    part(ctx, sheet, 4, 352, 144, 200, 312, 304);
    ctx.restore();

    // Eyes snap open, then the nose tips up and the ears trail the lift.
    const frame = Math.round(5 * (lift - 0.08) / 0.92);
    const rise = 300 * (1 - lift);
    ctx.translate(0, rise - 3 * breath * lift);
    pivot(ctx, 265, 270, 0.015 * breath * lift);
    part(ctx, sheet, 4 + 452 * (frame % 2), 904 + 348 * Math.floor(frame / 2), 46, 0, 444, 340);
  }
  ctx.restore();
}
