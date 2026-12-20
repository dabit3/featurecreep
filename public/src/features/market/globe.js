const TAU = Math.PI * 2;
export const inclinations = [.29, -.32, -.19];
export const ringAspect = .34;

// Inverse orthographic projection. Only the longitude of a cloud band
// changes every frame; cache the curved UVs, illumination and haze.
export class Globe {
  constructor(size, index, texture) {
    this.size = size;
    this.index = index;
    this.texture = texture;
    const count = size * size;
    this.u = new Uint16Array(count);
    this.v = new Uint16Array(count);
    this.light = new Float32Array(count);
    this.haze = new Float32Array(count);
    this.alpha = new Uint8ClampedArray(count);
    this.span = new Uint16Array(size);
    this.shift = new Int32Array(texture.height);
    const tilt = inclinations[index];
    const lx = -.73 * Math.cos(tilt) - .46 * Math.sin(tilt);
    const ly = -.46 * Math.cos(tilt) + .73 * Math.sin(tilt);
    const lz = .505;
    const sin = [.131, ringAspect, -.12][index];
    const cos = Math.sqrt(1 - sin * sin);
    for (let j = 0; j < size; j++) {
      const y = (j + .5) * 2 / size - 1;
      const start = Math.floor((1 - Math.sqrt(1 - y * y)) * size / 2);
      this.span[j] = start;
      for (let i = start; i < size - start; i++) {
        const p = j * size + i;
        const x = (i + .5) * 2 / size - 1;
        const z2 = 1 - x * x - y * y;
        const z = Math.sqrt(Math.max(0, z2));
        const lat = y * cos - z * sin;
        const lon = Math.atan2(x, z * cos + y * sin);
        this.u[p] = Math.floor((lon / TAU + .5) * texture.width);
        this.v[p] = Math.min(texture.height - 1,
          Math.floor((Math.asin(lat) / Math.PI + .5) * texture.height));
        const sun = x * lx + y * ly + z * lz;
        const direct = (sun + Math.sqrt(sun * sun + .009)) * .5;
        let illumination = 1.12 * Math.sqrt(direct) + .05 * (1 - z);
        // Intersect the sun ray with Saturn's ring plane for the cast shadow.
        if (index === 1 && lat > 0) {
          const t = lat / (sin * lz - cos * ly);
          const r = Math.sqrt((x + t * lx) ** 2 + ((z + t * lz) / cos) ** 2);
          if (r > 1.21 && r < 2.08) illumination *= r < 1.51 ? .72 : r > 1.92 && r < 1.98 ? .84 : .28;
        }
        const limb = 1 - z;
        this.haze[p] = limb ** 4 * (.15 + direct * .95) + limb ** 12 * .23 + direct * .012;
        this.light[p] = illumination;
        this.alpha[p] = 255 * (.5 + z2 * size * .25);
      }
    }
  }

  project(out, turn, shear) {
    const { size, texture, u, v, light, haze, alpha, span, shift, index } = this;
    const { data, width, height } = texture;
    const blue = index === 2;
    for (let j = 0; j < height; j++) {
      const lat = j / height;
      const wind = Math.sin(lat * 44) * .55 + Math.sin(lat * 102) * .18;
      const longitude = turn + wind * shear;
      shift[j] = Math.floor((longitude - Math.floor(longitude)) * width);
    }
    for (let j = 0; j < size; j++) {
      const end = (j + 1) * size - span[j];
      for (let p = j * size + span[j]; p < end; p++) {
        const row = v[p];
        const col = u[p] + shift[row];
        const source = (row * width + (col >= width ? col - width : col)) * 4;
        const dest = p * 4;
        const k = light[p];
        const h = haze[p];
        out[dest] = data[source] * k + h * (blue ? 77 : 196);
        out[dest + 1] = data[source + 1] * k + h * (blue ? 199 : 183) + 3;
        out[dest + 2] = data[source + 2] * k + h * (blue ? 255 : 178) + 7;
        out[dest + 3] = alpha[p];
      }
    }
  }
}

export function readMap(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function globeLayer(size, index, texture) {
  const globe = new Globe(size, index, texture);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const frame = ctx.createImageData(size, size);
  let previous = '';
  return (turn, shear) => {
    const key = Math.floor(turn * texture.width) + ':' + Math.floor(shear * texture.width);
    if (key !== previous) {
      globe.project(frame.data, turn, shear);
      ctx.putImageData(frame, 0, 0);
      previous = key;
    }
    return canvas;
  };
}
