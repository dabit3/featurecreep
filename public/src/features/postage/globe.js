// Project latitude drums orthographically, with the north pole tipped
// slightly toward the lamp. The carrier and the cobbles use the same map.
const tilt = .14;
const sin = Math.sin(tilt);
const cos = Math.cos(tilt);
const cuts = [.63, .21, -.21, -.63].map(y => Math.asin(y) - tilt);
const PI = Math.PI;
export const R = 400;

function project(lat, lon) {
  const r = Math.cos(lat);
  const z = r * Math.cos(lon);
  return { x: R * r * Math.sin(lon), y: R * (Math.sin(lat) * cos + z * sin),
    depth: z * cos - Math.sin(lat) * sin };
}

export function join(route, i) {
  return project(cuts[i], Math.asin(route.joins[i] / Math.cos(cuts[i])));
}

export function road(route, i, t, angle = 0) {
  const a = Math.asin(route.joins[i] / Math.cos(cuts[i]));
  const b = Math.asin(route.joins[i + 1] / Math.cos(cuts[i + 1]));
  const bend = t * t * (3 - 2 * t);
  return project(cuts[i] + t * (cuts[i + 1] - cuts[i]), a + bend * (b - a) + angle);
}

export function ringAt(x, y) {
  const z = Math.sqrt(R * R - x * x - y * y);
  const lat = Math.asin((y * cos - z * sin) / R);
  return cuts.findIndex((edge, i) => lat <= edge && lat > cuts[i + 1]);
}

export function seam(i) {
  const path = new Path2D();
  for (let j = -60; j <= 60; j++) {
    const { x, y, depth } = project(cuts[i], j * PI / 120);
    if (depth >= -.015) path.lineTo(x, y);
  }
  return path;
}

export function buffer(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

const W = 2048;
const H = 330;
function wrap(image) {
  const c = buffer(W * 2, H);
  // Doubling the map keeps the animation loop to one lookup per texel.
  c.drawImage(image, 0, 0, W, H);
  c.drawImage(c.canvas, W, 0);
  return new Uint32Array(c.getImageData(0, 0, W * 2, H).data.buffer);
}

const maps = [
  ['coast', 'hill', 'coast'],
  ['winter', 'alps', 'winter'],
  ['dusk', 'coast', 'dusk'],
];

export class Globe {
  constructor(art, index, size) {
    this.surface = buffer(size);
    this.light = buffer(size);
    this.frame = this.surface.createImageData(size, size);
    this.rgba = new Uint32Array(this.frame.data.buffer);
    const textures = {};
    this.bands = maps[index].map((name, i) => ({
      texture: textures[name] ??= wrap(art[name]),
      phase: [.24, .5, .81][i],
      samples: [], last: null,
    }));
    this.bake(size, index);
  }

  // Bake the inverse projection, the soft terminator and reflected edge
  // light once per size. Only the three longitudinal offsets change in play.
  bake(size, index) {
    const shade = this.light.createImageData(size, size);
    const s = shade.data;
    for (let y = 0, p = 0; y < size; y++) {
      const v = (y + .5) * 2 / size - 1;
      for (let x = 0; x < size; x++, p++) {
        const u = (x + .5) * 2 / size - 1;
        const d = 1 - u * u - v * v;
        if (d <= 0) continue;
        const z = Math.sqrt(d);
        const lat = Math.asin(v * cos - z * sin);
        const lon = Math.atan2(u, z * cos + v * sin);
        const band = lat > cuts[0] ? -1 : lat > cuts[1] ? 0 : lat > cuts[2] ? 1 : lat > cuts[3] ? 2 : 3;
        if (band === 3 || band === -1) {
          const h = Math.sin(u * 33 + v * 81) * 6 + Math.cos(v * 124 - u * 57) * 4;
          const base = index === 1 ? [101, 178, 193] : index === 2 ? [34, 99, 120] : [11, 147, 158];
          this.frame.data[p * 4] = base[0] + h;
          this.frame.data[p * 4 + 1] = base[1] + h;
          this.frame.data[p * 4 + 2] = base[2] + h;
          this.frame.data[p * 4 + 3] = 255;
        } else {
          const row = Math.min(H - 1, Math.floor(H * (lat - cuts[band + 1]) / (cuts[band] - cuts[band + 1])));
          const col = Math.floor((lon / PI + 1) * W) % W;
          this.bands[band].samples.push(p, row * W * 2 + col);
        }
        const sun = -.51 * u - .57 * v + .64 * z;
        const rim = (1 - z) ** 4;
        const shine = Math.max(0, -.32 * u - .44 * v + .839 * z) ** 24;
        const shadow = Math.max(0, .57 - sun) * .49 + (1 - z) ** 2 * .23;
        const light = .15 * shine + .26 * rim + .13 * rim * Math.max(0, -v);
        const alpha = shadow * (1 - light) + light;
        const f = light / Math.max(.001, alpha);
        s[4 * p] = 10 + 245 * f;
        s[4 * p + 1] = 33 + 193 * f;
        s[4 * p + 2] = 49 + 117 * f;
        s[4 * p + 3] = 255 * alpha;
      }
    }
    for (const band of this.bands) band.samples = new Uint32Array(band.samples);
    this.light.putImageData(shade, 0, 0);
  }

  draw(c, angles) {
    let changed = false;
    for (let i = 0; i < this.bands.length; i++) {
      const band = this.bands[i];
      const dx = Math.round(W * (band.phase - angles[i] / PI)) & (W - 1);
      if (dx === band.last) continue;
      const { texture, samples } = band;
      for (let j = 0; j < samples.length; j += 2) {
        this.rgba[samples[j]] = texture[samples[j + 1] + dx];
      }
      band.last = dx;
      changed = true;
    }
    if (changed) this.surface.putImageData(this.frame, 0, 0);
    c.drawImage(this.surface.canvas, -R, -R, R * 2, R * 2);
  }
}
