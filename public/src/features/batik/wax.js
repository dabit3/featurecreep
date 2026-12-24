import { SIZE } from './motifs.js';
import { RADIUS } from './cloth.js';

// A rounded height field lets two strokes fuse into one glossy bead. Only
// re-light the small strip that changed, including the edge of earlier wax.
const scale = 2;
const width = SIZE * scale;
const radius = RADIUS * scale;
const line = radius * radius;

export class Wax {
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
    this.pixels = this.ctx.createImageData(width, width);
    this.height = new Float32Array(width * width);
  }

  reset(strokes) {
    this.ctx.clearRect(0, 0, width, width);
    this.height.fill(0);
    this.pixels.data.fill(0);
    for (const { points } of strokes) {
      for (let i = 0; i < points.length; i++) this.paint(points[i - 1] ?? points[i], points[i]);
    }
  }

  paint(a, b) {
    const ax = a.x * scale, ay = a.y * scale;
    const bx = b.x * scale, by = b.y * scale;
    const dx = bx - ax, dy = by - ay;
    const length2 = dx * dx + dy * dy || 1;
    const left = Math.max(0, Math.floor(Math.min(ax, bx) - radius - 2));
    const top = Math.max(0, Math.floor(Math.min(ay, by) - radius - 2));
    const right = Math.min(width, Math.ceil(Math.max(ax, bx) + radius + 2));
    const bottom = Math.min(width, Math.ceil(Math.max(ay, by) + radius + 2));
    const h = this.height, data = this.pixels.data;
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const u = x + .5 - ax, v = y + .5 - ay;
        const t = Math.max(0, Math.min(1, (u * dx + v * dy) / length2));
        const i = y * width + x;
        h[i] = Math.max(h[i], line - (u - dx * t) ** 2 - (v - dy * t) ** 2);
      }
    }
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const i = y * width + x;
        if (!h[i]) continue;
        const z = Math.sqrt(h[i]) / radius;
        const nx = (x === width - 1 ? 0 : h[i + 1]) - (x === 0 ? 0 : h[i - 1]);
        const ny = (h[i + width] ?? 0) - (h[i - width] ?? 0);
        const light = (nx * .55 + ny * .84) / (4 * radius);
        const luster = Math.exp(-65 * (light - .43) ** 2) * z;
        const fleck = ((x * 11 ^ y * 5) & 7) - 4;
        const k = i * 4;
        data[k] = 115 + z * 115 + 50 * light + 85 * luster + fleck;
        data[k + 1] = 38 + z * 99 + 39 * light + 113 * luster + fleck;
        data[k + 2] = 6 + z * 13 + 16 * light + 177 * luster;
        data[k + 3] = Math.min(248, h[i] * 20);
      }
    }
    this.ctx.putImageData(this.pixels, 0, 0, left, top, right - left, bottom - top);
  }
}
