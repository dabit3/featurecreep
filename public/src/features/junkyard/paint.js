export const tau = Math.PI * 2;
export const ice = '#6cfff0';
export const fire = '#ff7628';

export function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}

export function sprite(c, image, x, y, width, angle = 0, height = width * image.height / image.width) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.drawImage(image, -width / 2, -height / 2, width, height);
  c.restore();
}

export function cover(c, image, w, h, anchor = .5) {
  const k = Math.max(w / image.width, h / image.height);
  const iw = image.width * k, ih = image.height * k;
  c.drawImage(image, (w - iw) * anchor, (h - ih) / 2, iw, ih);
}

export function arc(c, x, y, r, color, weight, from = 0, to = tau) {
  c.beginPath();
  c.arc(x, y, r, from, to);
  c.lineWidth = weight;
  c.strokeStyle = color;
  c.stroke();
}

const bulbs = new Map();
export function bloom(c, x, y, diameter, color, alpha = 1, stretch = 1) {
  if (!bulbs.has(color)) {
    const b = surface(128, 128);
    const radial = b.createRadialGradient(64, 64, 0, 64, 64, 64);
    radial.addColorStop(0, color);
    radial.addColorStop(.12, color + 'ac');
    radial.addColorStop(.34, color + '45');
    radial.addColorStop(.65, color + '13');
    radial.addColorStop(1, color + '00');
    b.fillStyle = radial;
    b.fillRect(0, 0, 128, 128);
    bulbs.set(color, b.canvas);
  }
  c.save();
  c.globalAlpha *= alpha;
  c.globalCompositeOperation = 'lighter';
  c.drawImage(bulbs.get(color), x - diameter / 2, y - diameter * stretch / 2, diameter, diameter * stretch);
  c.restore();
}

export function lamp(c, x, y, strength, color) {
  bloom(c, x, y, strength * 8, color, .75);
  bloom(c, x, y, strength * 4, color, 1, .27);
  c.fillStyle = '#fff9dc';
  c.fillRect(x - strength * .26, y - strength * .12, strength * .52, strength * .24);
}

function hologram(image, line) {
  const { width, height } = image;
  const c = surface(width, height);
  c.drawImage(image, 0, 0);
  const pixels = c.getImageData(0, 0, width, height);
  const data = pixels.data;
  for (let y = 0, i = 0; y < height; y++) {
    const scan = y % line === 0;
    for (let x = 0; x < width; x++, i += 4) {
      if (!data[i + 3]) continue;
      const value = (.45 * data[i] + .45 * data[i + 1] + .1 * data[i + 2]) * (scan ? .69 : 1);
      const edge = !data[i - 1] || !data[i + 7] || !data[i + 3 - width * 4] || !data[i + 3 + width * 4];
      data[i] = edge ? 176 : value * .45;
      data[i + 1] = edge ? 255 : 54 + value;
      data[i + 2] = edge ? 255 : 70 + value * .88;
    }
  }
  c.putImageData(pixels, 0, 0);
  return c.canvas;
}

export const artNames = [
  'basin', 'hulk', 'crane', 'gantry', 'freight', 'dock', 'nut',
  'turbine', 'drive', 'tank', 'tug', 'hero',
];
export const artUrl = name => new URL('./art/' + name + '.webp', import.meta.url).href;

export async function loadArt() {
  const art = {};
  await Promise.all(artNames.map(async name => {
    const image = new Image();
    image.src = artUrl(name);
    await image.decode();
    art[name] = image;
  }));
  art.ghost = hologram(art.tug, 4);
  art.echo = hologram(art.hero, 9);
  const foreground = surface(512, 512);
  foreground.filter = 'blur(4px) brightness(0.47)';
  foreground.drawImage(art.drive, 0, 0, 512, 512);
  art.foreground = foreground.canvas;
  return art;
}
