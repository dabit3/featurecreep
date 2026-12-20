function texture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  return canvas;
}

// A finite light above a wet plane, tabulated once rather than shading every
// pixel every frame. GGX lobe, water Fresnel and inverse-square falloff.
function wetLight(color, roughness) {
  return texture(128, (ctx, size) => {
    const pixels = ctx.createImageData(size, size);
    const a2 = roughness ** 4;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (2 * x + 1) / size - 1;
        const v = (2 * y + 1) / size - 1;
        const range = Math.hypot(u, v, 0.27);
        const nl = 0.27 / range;
        const half = Math.hypot(-u / range, 0.45 - v / range, 0.893 + nl);
        const nh = (0.893 + nl) / half;
        const distribution = a2 / (Math.PI * (nh * nh * (a2 - 1) + 1) ** 2);
        const fresnel = 0.02 + 0.98 * (1 - half * 0.5) ** 5;
        const intensity = (0.045 * nl + distribution * fresnel) / (range * range);
        const index = 4 * (size * y + x);
        for (let i = 0; i < 3; i++) pixels.data[index + i] = color[i];
        pixels.data[index + 3] = 255 * Math.min(1, intensity) * Math.max(0, 1 - u * u - v * v);
      }
    }
    ctx.putImageData(pixels, 0, 0);
  });
}

function soft(color) {
  return texture(96, ctx => {
    const glow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    glow.addColorStop(0, color);
    glow.addColorStop(0.5, color + '88');
    glow.addColorStop(1, color + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 96, 96);
  });
}

export function lighting() {
  return {
    gold: wetLight([255, 157, 23], 0.53),
    purple: wetLight([136, 58, 246], 0.66),
    lamp: soft('#ff7026'),
    shade: soft('#020310'),
    halo: soft('#af68ff'),
  };
}

export function pool(ctx, image, x, y, w, h, opacity) {
  ctx.globalAlpha = opacity;
  ctx.drawImage(image, x - w / 2, y - h / 2, w, h);
  ctx.globalAlpha = 1;
}

// Break up the reflected silhouette in horizontal bands of moving water.
export function reflect(ctx, img, sx, sy, cell, width, offset, time) {
  ctx.save();
  ctx.scale(1, -0.63);
  const bands = 8;
  for (let i = 0; i < bands; i++) {
    const wobble = 0.036 * Math.sin(time * 4.5 + i * 2.9);
    ctx.globalAlpha = 0.055 + 0.024 * i;
    ctx.drawImage(img, sx, sy + i * cell / bands, cell, cell / bands,
      -width / 2 + wobble, offset + i * width / bands, width, width / bands);
  }
  ctx.restore();
}
