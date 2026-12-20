import { clamp } from './flight.js';
import { surface } from './materials.js';

export function layout(w, h, title) {
  const portrait = w <= h;
  const short = !portrait && h <= 530;
  const x = w * (title ? (portrait ? .46 : .675) : .5);
  if (title) {
    const ship = portrait ? Math.min(.76 * w, h * .53) : Math.min(w * .404, h * .81);
    const figure = portrait ? .192 * h : Math.min(w * .22, h * .295);
    const ground = h * (portrait ? .726 : .84);
    return { w, h, x, portrait, short, ship, figure, ground,
      high: h * (portrait ? .377 : .282), rise: h * (portrait ? .049 : .082),
      hand: portrait ? Math.min(w * .205, h * .101) : Math.min(w * .117, h * (short ? .153 : .177)) };
  }
  const top = short ? 46 : clamp(.21 * h, 128, 160);
  const ground = short ? .84 * h : h - Math.min(171, .22 * h);
  const field = ground - top;
  const span = Math.min(w * (short ? .66 : .715), field * 1.58);
  const ship = Math.min(field * .88, w * .49);
  const figure = Math.min(field * .306, w * .334);
  return { w, h, x, portrait, short, ship, figure, ground, span,
    high: top + ship * .22, rise: field * .188,
    hand: portrait ? Math.min(w * .162, h * .118) : Math.min(w * .112, h * (short ? .134 : .165)) };
}

export function framePhoto(view, craftX, gnomeX, feet, streak = null) {
  const { w, h, high, ship, figure } = view;
  const top = high - ship * .24;
  // Keep both wingtips for the entire exposure, not just the middle frame.
  const left = Math.min(gnomeX - figure * .46, craftX - ship * .545 + (streak ? Math.min(...streak) : 0));
  const right = Math.max(gnomeX + figure * .51, craftX + ship * .545 + (streak ? Math.max(...streak) : 0));
  const width = Math.min(w, Math.max((feet - top) * .88, right - left));
  const height = Math.min(h, Math.max(feet - top + h * .06, width * 1.09));
  return {
    x: clamp((left + right - width) / 2, 0, w - width),
    y: clamp((top + feet) / 2 - height * .5, 0, h - height),
    width, height,
  };
}

export function phonePose(view, playing, lift = 0) {
  const { w, h, hand, portrait, short } = view;
  if (portrait && playing) {
    return { x: w * .122, y: h * .557 - hand * lift * .46, angle: .17 };
  }
  if (portrait) {
    return { x: w * .85, y: Math.min(h * .518, h - Math.max(140, h * .215) - hand * 2.4), angle: .11 };
  }
  const top = short && playing ? .55 : .5;
  return { x: w * .888, y: Math.min(h * top, h - 53 - hand * 2.4) - hand * lift * .29, angle: .085 };
}

function crop(ctx, source, rect, scale) {
  const { x, y, width, height } = rect;
  ctx.drawImage(source, x * scale, y * scale, width * scale, height * scale,
    0, 0, ctx.canvas.width, ctx.canvas.height);
}

export function photograph(source, rect, scale) {
  const ctx = surface(768 * rect.width / rect.height, 768);
  ctx.imageSmoothingQuality = 'high';
  crop(ctx, source, rect, scale);
  const center = ctx.canvas.width / 2;
  const lens = ctx.createRadialGradient(center, 384, 200, center, 384, 548);
  lens.addColorStop(0, '#efffff08');
  lens.addColorStop(1, '#0210207d');
  ctx.fillStyle = lens;
  ctx.fillRect(0, 0, center * 2, 768);
  return ctx.canvas;
}

export class Phone {
  constructor(image) {
    this.original = image;
    this.preview = surface(250, 250);
  }

  resize(hand, scale) {
    const width = 650 * hand / 274 * scale;
    const height = width * 1120 / 650;
    const skin = surface(width, height);
    skin.imageSmoothingQuality = 'high';
    skin.drawImage(this.original, 0, 0, width, height);
    const cuff = skin.createLinearGradient(0, height * .6, 0, height);
    cuff.addColorStop(0, '#000');
    cuff.addColorStop(1, '#0000');
    skin.globalCompositeOperation = 'destination-in';
    skin.fillStyle = cuff;
    skin.fillRect(0, 0, width, height);
    this.image = skin.canvas;
  }

  draw(ctx, view, framing, scale, t, camera, reduced, gx, gy) {
    const { hand } = view;
    // The same clean feed supplies both the witness's display and the print.
    crop(this.preview, ctx.canvas, framing, scale);
    const rise = camera?.lift || 0;
    const drift = reduced ? 0 : Math.sin(t * 1.67);
    const pose = phonePose(view, !!camera, rise);
    ctx.save();
    ctx.translate(pose.x, pose.y + hand * drift * .021);
    ctx.rotate(pose.angle + drift * .013 - rise * .05);
    ctx.scale(hand / 274, hand / 274);
    ctx.drawImage(this.image, -254, -30, 650, 1120);
    ctx.beginPath();
    ctx.roundRect(-137, 0, 274, 598, 30);
    ctx.clip();
    ctx.fillStyle = '#060d15';
    ctx.fillRect(-137, 0, 274, 598);
    const zoom = Math.min(274 / framing.width, 390 / framing.height);
    const width = framing.width * zoom;
    const height = framing.height * zoom;
    const top = 260 - height / 2;
    ctx.drawImage(this.preview.canvas, -width / 2, top, width, height);
    ctx.strokeStyle = '#ffffff3b';
    ctx.lineWidth = 1.5;
    for (let n = 1; n <= 2; n++) {
      ctx.beginPath();
      ctx.moveTo(width * (n / 3 - .5), top);
      ctx.lineTo(width * (n / 3 - .5), top + height);
      ctx.moveTo(-width / 2, top + n * height / 3);
      ctx.lineTo(width / 2, top + n * height / 3);
      ctx.stroke();
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#f2fc71';
    const box = view.figure * zoom;
    ctx.strokeRect((gx - framing.x) * zoom - width / 2 - box * .4,
      (gy - framing.y) * zoom + top - box * .53, box * .87, box * 1.06);
    ctx.fillStyle = '#f2fc71';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PHOTO', 0, 481);
    ctx.fillStyle = '#fffbec';
    ctx.fillText('1×', 0, 434);
    ctx.fillText('HD', 94, 43);
    ctx.fillText(camera?.phase === 'lift' ? camera.remaining.toFixed(1) + 's' : 'AUTO', -87, 43);
    ctx.strokeStyle = '#fffbec';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 537, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 537, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8794a5';
    ctx.fillRect(-111, 518, 38, 38);
    ctx.beginPath();
    ctx.arc(88, 537, 17, 0, Math.PI * 1.7);
    ctx.stroke();
    ctx.restore();
  }
}
