import { clamp } from './flight.js';
import { layout, framePhoto, Phone, photograph } from './camera.js';
import { chrome, glow, lawn, shaft, surface } from './materials.js';

const tau = Math.PI * 2;
const frac = x => x - Math.floor(x);
const artUrl = name => new URL('./art/' + name + (name === 'orbit' ? '.svg' : '.webp'), import.meta.url).href;

export async function loadArt(names) {
  const entries = await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = artUrl(name);
    await image.decode();
    return [name, image];
  }));
  return Object.fromEntries(entries);
}

function sprite(image, width) {
  const ctx = surface(width, width * image.height / image.width);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height);
  return ctx.canvas;
}

function background(ctx, image, portrait, title) {
  const { width: w, height: h } = ctx.canvas;
  const scale = Math.max(w / image.width, h / image.height);
  const x = (w - image.width * scale) * (portrait ? .62 : .5);
  const y = (h - image.height * scale) * .62;
  ctx.drawImage(image, x, y, image.width * scale, image.height * scale);
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, '#020915a8');
  shade.addColorStop(.25, '#04112000');
  shade.addColorStop(.71, '#07112800');
  shade.addColorStop(1, '#020713ce');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  if (title && !portrait) {
    const side = ctx.createLinearGradient(0, 0, w * .59, 0);
    side.addColorStop(0, '#020a19b5');
    side.addColorStop(.68, '#020b1c6a');
    side.addColorStop(1, '#020a1900');
    ctx.fillStyle = side;
    ctx.fillRect(0, 0, w, h);
  }
}

function atmosphere(ctx, view, t, weather) {
  const { w, h } = view;
  ctx.save();
  if (weather === 'rain') {
    ctx.beginPath();
    ctx.strokeStyle = '#d4eeff50';
    for (let i = 1; i < 145; i++) {
      const phase = t * (.62 + (i % 7) * .18);
      const x = frac(i * .618 - phase * .088) * w;
      const y = frac(i * .357 + phase) * h;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2, y + 7 + i % 12);
    }
    ctx.stroke();
  } else {
    const wind = weather === 'coast';
    for (let i = 1; i < 38; i++) {
      const phase = t * .9 + i * 7.17;
      const x = w * frac(i * .618 + (wind ? -t * .12 : Math.sin(phase * .26) * .018));
      const y = h * (.43 + frac(i * .723) * .52 + Math.sin(phase * .7) * .046);
      const r = (1.2 + (i % 4) * .38) * clamp(w / 1000, .62, 1.3);
      ctx.globalAlpha = (.5 + .5 * Math.sin(phase)) ** 2 * .88;
      ctx.fillStyle = '#fff9b3';
      ctx.beginPath();
      ctx.ellipse(x, y, wind ? r * 2.3 : r, r * .7, wind ? phase : 0, 0, tau);
      ctx.fill();
      if (!wind) glow(ctx, x, y, r * 6, r * 6, '#edff76', .33);
    }
  }
  ctx.restore();
}

function tractor(ctx, texture, x, y, bx, ground, spread, t, power) {
  const length = ground - y;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = power;
  ctx.transform(1, 0, (bx - x) / length, 1, x, y);
  glow(ctx, 0, length * .46, spread * .63, length * .73, '#0bedc5', .2);
  ctx.drawImage(texture, -spread * .5, 0, spread, length * 1.06);
  for (let i = 0; i < 46; i++) {
    const s = frac(i * .345 - t * (.13 + i % 4 * .035));
    const p = Math.sin(49 * i + t) * Math.sin(i * 16.8);
    const r = 1 + i % 3 * .42;
    ctx.fillStyle = '#c5fff1';
    ctx.globalAlpha = (.64 - .35 * p) * Math.sin(s * Math.PI) * power;
    ctx.beginPath();
    ctx.ellipse(spread * (.08 + .32 * s) * p, length * s, r * .6, r, 0, 0, tau);
    ctx.fill();
  }
  ctx.restore();
}

function reticle(ctx, x, y, size, flight) {
  const good = flight.aligned;
  const color = good ? '#b8ff43' : flight.phase === 'aim' ? '#ffffff' : '#ff8e6f';
  const arm = Math.min(size * .18, 24);
  const r = size / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.3;
  ctx.shadowColor = '#031116';
  ctx.shadowBlur = 4;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    ctx.moveTo(-r, -r + arm);
    ctx.lineTo(-r, -r);
    ctx.lineTo(-r + arm, -r);
    ctx.rotate(tau / 4);
  }
  ctx.stroke();
  if (flight.focus > 0) {
    ctx.fillStyle = '#172423cc';
    ctx.fillRect(-r * .68, r - 1, size * .68, 4);
    ctx.fillStyle = '#ddff3d';
    ctx.fillRect(-r * .68, r - 1, size * .68 * flight.focus, 4);
  }
  ctx.restore();
}

function guide(ctx, bx, gx, y, figure, run) {
  if (run.aligned || run.phase === 'expose') return;
  const direction = Math.sign(gx - bx);
  const end = gx - direction * figure * .66;
  if ((end - bx) * direction < 12) return;
  ctx.save();
  ctx.strokeStyle = '#f0ff9f';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 7]);
  ctx.beginPath();
  ctx.moveTo(bx, y);
  ctx.lineTo(end, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(end - direction * 7, y - 6);
  ctx.lineTo(end, y);
  ctx.lineTo(end - direction * 7, y + 6);
  ctx.stroke();
  ctx.restore();
}

export class Yard {
  constructor(canvas, art) {
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.phone = new Phone(art.witness);
    this.shaft = shaft();
    this.specular = chrome(art.saucer);
  }

  resize(run) {
    const { canvas } = this.ctx;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    this.scale = Math.min(devicePixelRatio, 2, Math.sqrt(2400000 / (w * h)));
    canvas.width = Math.round(w * this.scale);
    canvas.height = Math.round(h * this.scale);
    const view = this.view = layout(w, h, !run);
    const plate = surface(canvas.width, canvas.height);
    const site = run?.course.art || 'suburb';
    const image = site === 'suburb' && view.portrait ? this.art.mobile : this.art[site];
    background(plate, image, view.portrait, !run);
    this.plate = plate.canvas;
    this.groundPass = lawn(this.plate, view, site === 'rain');
    this.phone.resize(view.hand, this.scale);
    const gnomeWidth = view.figure * this.scale * this.art.gnome.width / this.art.gnome.height;
    this.raised = sprite(this.art.gnome, gnomeWidth);
    this.resting = sprite(this.art['gnome-rest'], gnomeWidth);
    this.craft = sprite(this.art.saucer, view.ship * this.scale);
    this.smear = surface(canvas.width, view.ship * this.scale * .85);
    this.ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
  }

  aim(x) {
    return (x - this.view.x) / this.view.span + .5;
  }

  disc(ctx, x, y, angle, t, streak = null) {
    const image = this.craft;
    const w = this.view.ship, h = w * image.height / image.width;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, 0, h * .23, w * .61, h * .68, '#249bdf', .21);
    if (streak) {
      // Add each sub-exposure at equal weight, including the transparent
      // silhouette. Repeated source-over would bias the photo toward the end.
      const layer = this.smear;
      const { width, height } = layer.canvas;
      layer.clearRect(0, 0, width, height);
      layer.save();
      layer.translate(width / 2, height / 2);
      layer.scale(this.scale, this.scale);
      layer.globalAlpha = 1 / streak.length;
      layer.globalCompositeOperation = 'lighter';
      for (const dx of streak) layer.drawImage(image, dx - w / 2, -h / 2, w, h);
      layer.restore();
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(layer.canvas, -width / this.scale / 2, -height / this.scale / 2,
        width / this.scale, height / this.scale);
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(image, -w / 2, -h / 2, w, h);
      ctx.globalCompositeOperation = 'lighter';
      this.specular(ctx, .5 + Math.sin(t * .83) * .46 + angle, w, h);
      for (const side of [-1, 1]) {
        const blink = (.5 + .5 * Math.sin(t * 5 + side * 1.57)) ** 5;
        glow(ctx, side * w * .362, h * .034, w * .045, h * .09, '#ff3823', .86 * blink);
        glow(ctx, side * w * .199, h * .015, w * .037, h * .087, '#ff9527', .45);
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    const pulse = .85 + .15 * Math.cos(t * 7);
    glow(ctx, 0, h * .42, w * .23, h * .32, '#3cffec', .69 * pulse);
    glow(ctx, 0, h * .43, w * .38, h * .038, '#ceffff', .62 * pulse);
    ctx.restore();
  }

  gnome(ctx, x, y, angle, lift, blurred, rain) {
    const pose = Math.floor((lift - .21) * 22);
    const moving = pose >= 0 && pose < 8;
    const image = moving ? this.art.raise : pose < 0 ? this.resting : this.raised;
    const frame = moving ? image.width / 8 : image.width;
    const offset = moving ? frame * pose : 0;
    const h = this.view.figure, w = h * frame / image.height;
    const draw = () => ctx.drawImage(image, offset, 0, frame, image.height,
      -h * 270 / 960, -h / 2, w, h);
    ctx.save();
    if (rain) {
      ctx.save();
      ctx.globalAlpha = .18;
      ctx.translate(x, this.view.ground * 1.36 - y * .36);
      ctx.scale(1, -.36);
      draw();
      ctx.restore();
    }
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (blurred) ctx.filter = 'blur(' + Math.max(3, h * this.scale * .038) + 'px)';
    draw();
    ctx.restore();
  }

  draw(run, clock, reduced, shot = null) {
    const t = reduced ? 0 : clock;
    const v = this.view;
    const { w, h, ship, figure, ground } = v;
    const ctx = this.ctx;
    const site = run?.course.art || 'suburb';
    ctx.drawImage(this.plate, 0, 0, w, h);
    atmosphere(ctx, v, t, site);
    const lift = run ? run.lift * (.57 + run.focus * .43) : 1;
    const gx = run ? v.x + v.span * (run.target - .5) : v.x;
    const bx = run ? v.x + v.span * (run.beam - .5) : gx;
    const mean = shot && shot.frames.reduce((sum, x) => sum + x, 0) / shot.frames.length;
    const sx = run ? v.x + v.span * ((mean ?? run.saucer) - .5) : gx + Math.sin(t * .72) * ship * .032;
    const sy = v.high + Math.sin(t * 1.45) * ship * .013;
    const feet = ground - v.rise * lift + Math.sin(t * 2) * figure * .019 * lift;
    const gy = feet - figure / 2;
    const off = (bx - gx) / ship;
    const bank = run ? clamp(run.speed * .16 + run.offset * .4, -.21, .21) : -.09;
    const angle = reduced ? 0 : bank + Math.sin(t * 1.27) * .019;
    const emitter = ship * this.art.saucer.height / this.art.saucer.width * .45;
    const power = run && !run.aligned ? .63 : 1;
    this.groundPass(ctx, bx, ship * .44, power * .82);
    glow(ctx, bx, ground, ship * .32, ship * .073, '#4bfec6', power * .42);
    glow(ctx, gx, ground, figure * (.37 + lift * .14), figure * .065, '#01080e', .96 - .49 * lift);
    tractor(ctx, this.shaft, sx - Math.sin(angle) * emitter, sy + emitter, bx,
      ground, ship * .68, t, power);
    const wobble = Math.sin(t * 1.78) * .047 + clamp(off, -.24, .24);
    this.gnome(ctx, gx, gy, lift * wobble, reduced ? Number(lift > .35) : lift,
      shot && !shot.sharp, site === 'rain');
    const streak = shot?.blurred ? shot.frames.map(x => (x - mean) * v.span) : null;
    this.disc(ctx, sx, sy, angle, t, streak);
    const framing = framePhoto(v, sx, gx, feet, streak);
    if (shot) return photograph(ctx.canvas, framing, this.scale);
    this.phone.draw(ctx, v, framing, this.scale, t, run, reduced, gx, gy);
    if (run) {
      guide(ctx, bx, gx, gy, figure, run);
      reticle(ctx, gx, gy, figure * 1.12, run);
    }
  }
}
