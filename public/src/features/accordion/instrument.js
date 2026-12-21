const HEIGHT = 512;
const LEFT = 306;
const RIGHT = 146;
const FOLDS = 10;
const SHUT_WIDTH = 592;
const TRAVEL = 435;
let atlas;
let loading;

export async function loadInstrument() {
  if (!loading) {
    const image = new Image();
    image.src = new URL('./art/instrument.webp', import.meta.url).href;
    loading = image.decode().then(() => { atlas = image; }).catch(error => {
      loading = null;
      throw error;
    });
  }
  await loading;
}

// The centre folds yield first and sag slightly under the extended bellows.
function offset(t, span, spread) {
  return t * span + t * (1 - t) * (2 * t - 1) * spread;
}

export function drawInstrument(ctx, { x, y, height, open = 0, pulse = 0, time = 0 }) {
  if (!atlas || !(height > 0)) return;
  open = Math.min(1, Math.max(0, open));
  pulse = Math.min(1, Math.max(0, pulse));
  const flutter = pulse * Math.sin(time * 68);
  const squeeze = (14 + 56 * open) * (pulse + .09 * flutter);
  const spread = open * (162 - 130 * open) + 13 * flutter;
  const bow = 6 * open - 7 * pulse + 1.6 * flutter;
  const half = (SHUT_WIDTH + TRAVEL * open - squeeze) / 2;
  const start = LEFT - half - 3;
  const span = 2 * half - LEFT - RIGHT + 6;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(height / HEIGHT, height / HEIGHT);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';

  // The top and bottom lining recede behind the opening folds.
  ctx.drawImage(atlas, 144, 520, 560, 24, start, -58, span, 47 - 36 * open + bow);
  ctx.drawImage(atlas, 720, 520, 560, 24, start, 12 + 22 * open + .6 * bow - HEIGHT, span, 40);

  // Cloth expands between the hinges; brass-bound ribs keep their thickness.
  let left = start;
  for (let i = 0; i < FOLDS; ++i) {
    const t = (i + .5) / FOLDS;
    const right = start + offset((i + 1) / FOLDS, span, spread);
    const top = 4 * t * (1 - t) * bow - HEIGHT;
    ctx.drawImage(atlas, 480 + 72 * i, 0, 64, HEIGHT, left - 2, top, right - left + 4, HEIGHT);
    left = right;
  }
  for (let i = 1; i < FOLDS; ++i) {
    const t = i / FOLDS;
    const hinge = start + offset(t, span, spread);
    const top = 4 * t * (1 - t) * bow - HEIGHT;
    ctx.drawImage(atlas, 1200 + 20 * (i - 1), 0, 16, HEIGHT, hinge - 6, top, 12, HEIGHT);
  }

  ctx.drawImage(atlas, 320, 0, RIGHT, HEIGHT, half - RIGHT, -HEIGHT, RIGHT, HEIGHT);

  // The key slips beneath the adjacent black key as it pivots into its well.
  const travel = pulse * 17;
  ctx.save();
  ctx.fillStyle = '#180f10';
  ctx.fillRect(6 - half, -254, 122, 28);
  ctx.globalAlpha *= 1 - pulse * .43;
  ctx.drawImage(atlas, 0, 520, 120, 24, 6 - half + travel, -252, 120 - travel, 24);
  ctx.restore();
  ctx.drawImage(atlas, 0, 0, LEFT, HEIGHT, -half, -HEIGHT, LEFT, HEIGHT);
  ctx.restore();
}
