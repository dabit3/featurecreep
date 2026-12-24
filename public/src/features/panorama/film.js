import { columns, shoots, silhouette } from './scan.js';

const height = 816;
const dogWidth = 704;
const baseline = 376;
const percent = x => (100 * x / columns) + '%';

async function load(name) {
  const image = new Image();
  image.src = new URL('./art/' + name + '.webp', import.meta.url);
  await image.decode();
  return image;
}

function surface(options) {
  const canvas = document.createElement('canvas');
  canvas.width = dogWidth;
  canvas.height = 384;
  return canvas.getContext('2d', options);
}

function shade(ctx, x, y, rx, ry, opacity) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  fade.addColorStop(0, 'rgba(48, 18, 8, ' + opacity + ')');
  fade.addColorStop(1, 'rgba(48, 18, 8, 0)');
  ctx.fillStyle = fade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// The first two rows are idle poses. Only the standing pose and the four
// rows of trot frames go through the slit. Measure before adding shadows.
function cel(sheet, i, scratch) {
  const ctx = surface();
  const w = sheet.width / 4;
  const h = sheet.height / 6;
  const body = scratch.canvas;
  scratch.clearRect(0, 0, body.width, body.height);
  scratch.drawImage(sheet, i % 4 * w, Math.floor(i / 4) * h, w, h, 0, 0, dogWidth, 352);
  const shape = silhouette(scratch.getImageData(0, 0, dogWidth, 352), 291);
  ctx.save();
  ctx.setTransform(.88, 0, .67, -.13, -140, 372);
  ctx.drawImage(body, 0, 0);
  ctx.restore();
  ctx.globalCompositeOperation = 'source-in';
  const shadow = ctx.createLinearGradient(0, 0, 140, 0);
  shadow.addColorStop(0, '#42211500');
  shadow.addColorStop(1, '#42211544');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, dogWidth, 384);
  ctx.globalCompositeOperation = 'source-over';
  shade(ctx, 313, 331, 304, 23, .55);
  for (const { start, end } of shape.legs) {
    shade(ctx, (start + end) / 2, 328, (end - start) * .83, 7, .8);
  }
  ctx.drawImage(body, 0, 0);
  return { ...shape, image: ctx.canvas };
}

export async function cameraArt() {
  const [sheet, ...places] = await Promise.all([load('trot'), ...shoots.map(s => load(s.art))]);
  const scratch = surface({ willReadFrequently: true });
  const cels = Array.from({ length: 24 }, (_, i) => cel(sheet, i, scratch));
  return { places, idle: cels.slice(0, 8), poses: [cels[0], ...cels.slice(8)] };
}

export class Film {
  constructor(get, art) {
    this.art = art;
    this.finder = get('finder');
    this.world = get('world');
    this.slit = get('slit');
    this.future = get('future');
    this.print = get('print').getContext('2d', { alpha: false });
    this.dog = get('dog').getContext('2d');
    this.mini = get('mini').querySelector('canvas').getContext('2d');
    this.sample = get('sample').querySelector('canvas').getContext('2d');
    this.ruler = get('ruler');
    this.paws = get('paws');
    this.speed = get('speed');
    this.belly = get('belly');
    this.stop = get('stop');
  }

  reset(index, shot) {
    this.print.drawImage(this.art.places[index], 0, 0, columns, height);
    this.finder.style.setProperty('--scene', 'url("' + this.art.places[index].src + '")');
    this.paws.replaceChildren();
    this.speed.replaceChildren();
    for (const [from, to] of shot.shoot.bursts) {
      const burst = document.createElement('i');
      burst.style.left = percent(from);
      burst.style.width = percent(to - from);
      this.speed.append(burst);
    }
    const legs = shot.poses[0].legs;
    this.belly.style.width = percent(legs[2].start - legs[1].end);
    this.belly.style.left = percent(legs[1].end);
    this.pose = null;
  }

  postcard() {
    const ctx = this.sample;
    const { image } = this.art.poses[0];
    ctx.drawImage(this.print.canvas, 0, 246, columns, 540, 0, 0, 640, 180);
    ctx.save();
    ctx.translate(43, 43);
    ctx.scale(1 / 3, 1 / 3);
    ctx.drawImage(image, 0, 0, 320, 384, 0, 0, 320, 384);
    ctx.drawImage(image, 320, 0, 1, 384, 320, 0, 960, 384);
    ctx.drawImage(image, 321, 0, 383, 384, 1280, 0, 383, 384);
    ctx.restore();
  }

  // The landscape is stationary and already on the paper. Composite only
  // the moving part of each column, using the same cel as the paw detector.
  expose = (x, frame, local) => {
    if (local < 0 || local >= dogWidth) return;
    this.print.drawImage(this.art.poses[frame].image, local, 0, 1, 384, x, baseline, 1, 384);
  };

  show(pose) {
    if (this.pose === pose) return;
    this.pose = pose;
    this.dog.clearRect(0, 0, dogWidth, 384);
    this.dog.drawImage(pose.image, 0, 0);
  }

  idle(seconds) {
    const blink = seconds % 4.6 > 4.47;
    this.show(this.art.idle[blink ? 7 : Math.floor(seconds * 8) % 7]);
  }

  // A narrow phone gets a tracking view plus a separate full-width print.
  // Framing never affects the film coordinates or the available play time.
  layout(mode) {
    const w = this.finder.clientWidth;
    const h = this.finder.clientHeight;
    const narrow = w / h < 1.7;
    this.finder.classList.toggle('pd-narrow', narrow);
    this.tracking = narrow && mode === 'scanning';
    const cameraHeight = this.tracking ? h - w * .25 - 17 : h;
    const full = mode === 'result' || !narrow;
    const worldWidth = full ? w : Math.max(w, Math.min(cameraHeight * columns / height, 2.27 * w));
    const worldHeight = mode === 'result' && narrow ? w * height / columns : cameraHeight;
    this.worldWidth = worldWidth;
    this.visible = columns * w / worldWidth;
    const crop = full ? 0 : (columns - this.visible) * .565;
    this.world.style.width = worldWidth + 'px';
    this.world.style.height = worldHeight + 'px';
    this.world.style.top = (h - worldHeight) * (mode === 'result' ? .76 : 0) + 'px';
    this.world.style.transform = 'translateX(-' + percent(crop) + ')';
    if (mode === 'ready') {
      this.slit.style.transform = 'translateX(' + ((crop + this.visible * .047) * worldWidth / columns) + 'px)';
      this.future.style.transform = '';
      this.dog.canvas.style.transform = '';
      this.dog.canvas.style.width = '';
      this.dog.canvas.style.left = percent(crop + this.visible * (narrow ? .065 : .075));
    } else {
      this.dog.canvas.style.width = percent(dogWidth);
      this.dog.canvas.style.left = '0';
    }
  }

  develop(shot) {
    const progress = percent(shot.x);
    const x = shot.x * this.worldWidth / columns;
    this.slit.style.transform = 'translateX(' + x + 'px)';
    this.future.style.transform = 'translateX(' + progress + ')';
    this.speed.style.setProperty('--progress', progress);
    if (this.tracking && !shot.done) {
      const crop = Math.max(0, Math.min(shot.x - .37 * this.visible, columns - this.visible));
      this.world.style.transform = 'translateX(-' + percent(crop) + ')';
      this.mini.drawImage(this.print.canvas, 0, 298, columns, 480, 0, 0, 768, 192);
      this.mini.canvas.parentNode.style.setProperty('--progress', progress);
    }
    this.show(shot.poses[shot.frame]);
    const local = (Math.round(shot.dog) - shot.x) * 100 / dogWidth;
    this.dog.canvas.style.transform = 'translateX(' + local + '%)';
    this.belly.style.transform = 'translateX(' + Math.round(shot.dog * this.worldWidth / columns) + 'px)';
    this.stop.classList.toggle('pd-alert', shot.tip >= columns * .875);
    this.ruler.hidden = !shot.length;
    if (!shot.length) return;
    this.ruler.style.left = percent(shot.first);
    this.ruler.style.width = percent(shot.last - shot.first + 1);
    for (let i = Math.max(0, this.paws.childElementCount - 1); i < shot.legs.length; i++) {
      if (!this.paws.children[i]) {
        const number = document.createElement('i');
        number.textContent = i + 1;
        this.paws.append(number);
      }
      const { start, end } = shot.legs[i];
      this.paws.children[i].style.left = percent((start + end) / 2);
    }
  }

  save(shoot) {
    const link = document.createElement('a');
    link.download = 'panorama-' + shoot.art + '.png';
    link.href = this.print.canvas.toDataURL();
    link.click();
  }
}
