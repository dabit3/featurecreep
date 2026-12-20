import { clamp } from './flight.js';

export function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  return canvas.getContext('2d');
}

export function glow(ctx, x, y, rx, ry, color, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  ctx.fillStyle = light;
  ctx.globalAlpha *= alpha;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// Preintegrate the grazing highlights once, not per frame. A normal derived
// from the plate's fine detail breaks the reflected light up on individual
// wet blades. The light footprint and reflected subject move independently.
export function lawn(plate, view, wet) {
  const width = Math.min(plate.width, 1152);
  const scale = width / view.w;
  const height = Math.ceil(view.h * scale * .25);
  const map = surface(width, height);
  const y = Math.round(view.ground * scale - height / 2);
  map.drawImage(plate, 0, -y, width, view.h * scale);
  const pixels = map.getImageData(0, 0, width, height);
  const data = pixels.data;
  const relief = new Float32Array(width * height);
  for (let i = 0; i < relief.length; i++) {
    relief[i] = (data[i * 4 + 1] * .7 + data[i * 4 + 2] * .3) / 255;
  }
  for (let i = width; i < relief.length - width; i++) {
    const h = relief[i];
    const dx = (relief[i - 1] - relief[i + 1]) * 1.6;
    const dz = (relief[i - width] - relief[i + width]) * 1.6;
    const ny = 1 / Math.sqrt(1 + dx * dx + dz * dz);
    // Overhead emitter, eye just above the grass. GGX distribution and
    // Schlick Fresnel for water (IOR 1.33); puddles have a tighter lobe.
    const nh = clamp((.78 + .626 * dz) * ny);
    const roughness = (wet ? .23 : .42) + .22 * (1 - h);
    const a2 = roughness ** 4;
    const d = a2 / (Math.PI * (nh * nh * (a2 - 1) + 1) ** 2);
    const fresnel = .02 + .98 * (1 - .78) ** 5;
    const specular = clamp(d * fresnel * 3.5);
    const diffuse = Math.sqrt(h) * ny;
    data[i * 4] = 54 * diffuse + 210 * specular;
    data[i * 4 + 1] = 245 * diffuse + 245 * specular;
    data[i * 4 + 2] = 183 * diffuse + 255 * specular;
  }
  map.putImageData(pixels, 0, 0);
  const spot = surface(width, height);
  return (ctx, x, radius, intensity) => {
    spot.globalCompositeOperation = 'copy';
    spot.drawImage(map.canvas, 0, 0);
    spot.globalCompositeOperation = 'destination-in';
    const r = radius * scale;
    const cx = x * scale;
    spot.save();
    spot.translate(cx, height / 2);
    spot.scale(r, height * .5);
    const falloff = spot.createRadialGradient(0, 0, .08, 0, 0, 1);
    falloff.addColorStop(0, '#fff');
    falloff.addColorStop(.55, '#ffffff9a');
    falloff.addColorStop(1, '#fff0');
    spot.fillStyle = falloff;
    spot.fillRect(-1, -1, 2, 2);
    spot.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = intensity;
    ctx.drawImage(spot.canvas, 0, y / scale, width / scale, height / scale);
    ctx.restore();
  };
}

// A reusable light shaft with a narrow throat and feathered boundaries.
// Project it onto the gimballed beam with a shear, not a rotated cone.
export function shaft() {
  const ctx = surface(384, 512);
  const pixels = ctx.createImageData(384, 512);
  for (let y = 0; y < 512; y++) {
    const t = y / 512;
    for (let x = 0; x < 384; x++) {
      const u = (x - 192) / (47 + 117 * t);
      const rim = Math.exp(-((Math.abs(u) - .81) ** 2) * 340);
      const striation = .8 + .14 * Math.sin(u * 28) + .06 * Math.cos(u * 71);
      const cone = clamp(1 - Math.abs(u) ** 3) * striation + .15 * rim;
      const a = cone * (.44 + .53 * (1 - t) ** 3) * clamp((1 - t) * 8);
      const i = (y * 384 + x) * 4;
      pixels.data[i] = 55 + 120 * (1 - t) ** 5;
      pixels.data[i + 1] = 255;
      pixels.data[i + 2] = 218;
      pixels.data[i + 3] = 255 * a;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return ctx.canvas;
}

// Extract a specular pass from the baked chrome, so reflected light can
// travel across the disc as it banks without whitening the dark glass.
export function chrome(image) {
  const ctx = surface(640, 640 * image.height / image.width);
  const { width, height } = ctx.canvas;
  ctx.drawImage(image, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height);
  const p = pixels.data;
  for (let i = 0; i < p.length; i += 4) {
    p[i + 3] *= Math.sqrt((p[i] + p[i + 1] + p[i + 2]) / 765);
  }
  ctx.putImageData(pixels, 0, 0);
  const pass = surface(width, height);
  return (out, position, w, h) => {
    pass.globalCompositeOperation = 'copy';
    pass.drawImage(ctx.canvas, 0, 0);
    pass.globalCompositeOperation = 'source-in';
    const x = position * width;
    const strip = pass.createLinearGradient(x - 110, 0, x + 65, height * .24);
    strip.addColorStop(0, '#baffff00');
    strip.addColorStop(.43, '#d2ffffa1');
    strip.addColorStop(.57, '#bbdeff33');
    strip.addColorStop(1, '#bbdeff00');
    pass.fillStyle = strip;
    pass.fillRect(0, 0, width, height);
    out.drawImage(pass.canvas, -w / 2, -h / 2, w, h);
  };
}
