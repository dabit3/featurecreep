// Modified Blue Marble and Black Marble: NASA Earth Observatory / NASA Goddard Space Flight Center.
export function createEarth(image) {
  const size = 352, r = 171, fps = 12;
  const w = image.naturalWidth, h = image.naturalHeight;
  const canvas = document.createElement('canvas');
  // Prefilter a second strip for the limb. Repeat the first column for seamless sampling.
  canvas.width = w + 1;
  canvas.height = 2 * h;
  const buffer = canvas.getContext('2d', { willReadFrequently: true });
  buffer.drawImage(image, 0, 0);
  buffer.drawImage(image, 0, 1.5*h, w/2, h/2);
  buffer.drawImage(canvas, 0, 1.5*h, w/2, h/2, 0, h, w, h/2);
  buffer.drawImage(canvas, 0, 0, 1, 1.5*h, w, 0, 1, 1.5*h);
  const texture = buffer.getImageData(0, 0, w+1, 1.5*h).data;
  canvas.width = canvas.height = size;
  const frame = buffer.createImageData(size, size);
  const out = frame.data;
  const uv = new Uint32Array(size * size);
  const glint = new Int16Array(size * size);
  const airlight = new Uint8ClampedArray(out.length);
  let previous;

  // Cache the tilted orthographic projection, fixed sunlight and atmospheric scattering.
  for (let i = 0; i < size * size; ++i) {
    const x = (i % size + .5 - size / 2) / r;
    const y = (size / 2 - .5 - Math.floor(i / size)) / r;
    const d = Math.sqrt(x*x + y*y), edge = (1 - d) * r;
    if (edge < -4) continue;
    const z = Math.sqrt(Math.max(0, 1 - d*d));
    const east = .97815*x + .20791*y, north = .97815*y - .20791*x;
    const lon = Math.atan2(east, .99905*z + .04362*north);
    const lat = Math.asin(Math.min(1, Math.max(-1, .99905*north - .04362*z)));
    const v = Math.min(h-1, Math.floor((.5 - lat / Math.PI)*h));
    const row = z < .55 || Math.abs(lat) > 1.02 ? h + (v>>1) : v;
    const sun = .590*x + .471*y + .656*z;
    const day = Math.min(1, Math.max(0, (sun+.07)*4));
    const haze = (1-z)**2;
    const rim = Math.exp(-Math.abs(edge)*.74);
    const arc = Math.max(0, (.8*x+.6*y)/d);
    const warm = arc**8 * Math.exp(-Math.abs(edge)*.048);
    const glow = warm**4;
    const core = arc > .96 ? Math.exp(-.044*edge*edge - .022*((.6*x-.8*y)*r)**2) : 0;
    const air = (.115 + day*.885) * haze;
    const blue = (.12 + day*.88) * rim;
    const bounce = Math.max(0, -.35*x - .94*y)**4 * haze;
    const half = .324*x + .259*y + .910*z;
    const specular = half > .88 ? half**48 : 0;
    const alpha = Math.min(1, Math.max(0, edge+.6) + rim*(.21+.64*day) + glow*glow*.59);
    out[i*4+3] = 255*alpha;
    uv[i] = (row << 16) | (Math.round((.5 + lon / (2*Math.PI) - .5/w)*65536) & 65535);
    airlight[i*4] = 2 + 7*day + 75*air + 100*blue + 209*glow + 87*warm + 4*bounce + 175*core;
    airlight[i*4+1] = 7 + 13*day + 131*air + 122*blue - 38*glow + 18*warm + 150*core + 20*bounce;
    airlight[i*4+2] = 21 + 22*day + 203*air + 108*blue - 245*glow - 23*warm + 174*core + 47*bounce;
    airlight[i*4+3] = 256*(.045 + 1.03*day*Math.sqrt(Math.max(0, sun+.028)))*(1 - .78*haze - .16*glow);
    glint[i] = sun < 0 ? Math.max(-1,sun*6)*Math.min(1,z*3)*560 : specular*(113 + 208*specular**4);
  }

  function render(tick) {
    // A 16-bit turn wraps longitude independently of latitude. Start over 33° E.
    const shift = Math.round((33/360 - tick/(270*fps))*65536);
    for (let i = 0; i < uv.length; ++i) {
      if (!uv[i]) continue;
      const p = i*4, u = ((uv[i] + shift) & 65535)*w;
      const q = ((uv[i] >>> 16)*(w+1) + (u >>> 16))*4;
      const f = (u >>> 8) & 255, g = 256-f, light = airlight[p+3];
      const red = g*texture[q] + f*texture[q+4];
      const green = g*texture[q+1] + f*texture[q+5];
      const blue = g*texture[q+2] + f*texture[q+6];
      let reflection = 0, city = 0;
      // Ocean specularity follows the blue channel excess. Inverted alpha holds city lights.
      if (glint[i] > 0) reflection = (Math.max(0, blue-red)*glint[i]) >> 16;
      if (glint[i] < 0) city = ((g*texture[q+3] + f*texture[q+7] - 255*256)*glint[i]) >> 16;
      out[p] = (red*light >> 16) + airlight[p] + reflection + city;
      out[p+1] = (green*light >> 16) + airlight[p+1] + ((15*reflection + 10*city)>>4);
      out[p+2] = (blue*light >> 16) + airlight[p+2] + ((3*reflection + city)>>2);
    }
    buffer.putImageData(frame, 0, 0);
  }

  return function draw(ctx, x, y, radius, timeSeconds) {
    const tick = Math.floor(timeSeconds * fps);
    if (tick !== previous) render(tick);
    previous = tick;
    const half = radius * size / (2*r);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    const { a, b } = ctx.getTransform();
    ctx.imageSmoothingQuality = radius * Math.hypot(a, b) < .9*r ? 'medium' : 'low';
    ctx.drawImage(canvas, x-half, y-half, 2*half, 2*half);
    ctx.restore();
  };
}
