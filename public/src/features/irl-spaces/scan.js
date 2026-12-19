// Pure scan processing: no DOM, no WebGL. A cloud is
// { positions: Float32Array(3n), colors: Uint8Array(4n), sizes: Float32Array(n), view }
// with metres as units, y up and the floor at y = 0. `view` is where the capture was taken.

export const EYE_HEIGHT = 1.6;
const MAX_DEPTH = 13;

export function createCloud(count) {
  return { positions: new Float32Array(count * 3), colors: new Uint8Array(count * 4),
    sizes: new Float32Array(count), view: { x: 0, y: EYE_HEIGHT, z: 0, yaw: 0 } };
}

export const cloudCount = (cloud) => cloud.sizes.length;

export function mergeClouds(clouds) {
  const merged = createCloud(clouds.reduce((total, cloud) => total + cloudCount(cloud), 0));
  let offset = 0;
  for (const cloud of clouds) {
    merged.positions.set(cloud.positions, offset * 3);
    merged.colors.set(cloud.colors, offset * 4);
    merged.sizes.set(cloud.sizes, offset);
    offset += cloudCount(cloud);
  }
  if (clouds[0]) merged.view = { ...clouds[0].view };
  return merged;
}

function boxBlur(values, width, height, radius) {
  const temp = new Float32Array(values.length), out = new Float32Array(values.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0, n = 0;
      for (let k = -radius; k <= radius; k++) {
        const xx = x + k; if (xx < 0 || xx >= width) continue; sum += values[y * width + xx]; n++;
      }
      temp[y * width + x] = sum / n;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0, n = 0;
      for (let k = -radius; k <= radius; k++) {
        const yy = y + k; if (yy < 0 || yy >= height) continue; sum += temp[yy * width + x]; n++;
      }
      out[y * width + x] = sum / n;
    }
  }
  return out;
}

/**
 * Monocular depth heuristic for a single photo or video frame. Lower pixels are usually
 * closer, fine texture is usually closer than smooth haze, and bright blue upper regions
 * read as sky. Returns depths in metres along each pixel's ray, before floor clamping.
 */
export function estimateDepth({ data, width, height }) {
  const luminance = new Float32Array(width * height), sky = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4] / 255, g = data[i * 4 + 1] / 255, b = data[i * 4 + 2] / 255;
    luminance[i] = r * .299 + g * .587 + b * .114;
    const blue = b - Math.max(r * .9, g * .85);
    sky[i] = (luminance[i] > .55 && blue > .02) || luminance[i] > .93 ? 1 : 0;
  }
  const detail = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      detail[i] = Math.abs(luminance[i + 1] - luminance[i - 1]) + Math.abs(luminance[i + width] - luminance[i - width]);
    }
  }
  const radius = Math.max(1, Math.round(width / 60));
  const texture = boxBlur(detail, width, height, radius * 2);
  let maxTexture = 1e-6; for (const value of texture) maxTexture = Math.max(maxTexture, value);
  const skyMap = boxBlur(sky, width, height, radius);
  const depth = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const v = y / Math.max(1, height - 1), prior = 9.5 - 6.5 * Math.pow(v, 1.15);
    for (let x = 0; x < width; x++) {
      const i = y * width + x, t = Math.min(1, texture[i] / maxTexture * 1.6);
      const skyWeight = skyMap[i] * (1 - v * .7);
      depth[i] = Math.min(MAX_DEPTH, prior * (1.12 - .32 * t) * (1 + skyWeight * .55));
    }
  }
  return boxBlur(depth, width, height, radius);
}

/**
 * Projects a frame into world space as splats. `mode` is 'photo' (pinhole, `fov` horizontal
 * degrees) or 'panorama' (equirectangular 360). Rays below the horizon stop at the floor,
 * which turns the bottom of a photo into walkable ground.
 */
export function projectFrame(image, { mode = 'photo', fov = 66, yaw = 0, maxDepth = MAX_DEPTH } = {}) {
  const { data, width, height } = image;
  const depth = estimateDepth(image);
  const cloud = createCloud(width * height);
  const tanX = Math.tan(fov * Math.PI / 360), tanY = tanX * height / width;
  const angular = mode === 'panorama' ? Math.PI * 2 / width : 2 * tanX / width;
  const cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw);
  let n = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x, u = (x + .5) / width, v = (y + .5) / height;
      let dx, dy, dz;
      if (mode === 'panorama') {
        const lon = (u - .5) * Math.PI * 2, lat = (.5 - v) * Math.PI;
        dx = Math.sin(lon) * Math.cos(lat); dy = Math.sin(lat); dz = -Math.cos(lon) * Math.cos(lat);
      } else {
        dx = (u * 2 - 1) * tanX; dy = (1 - v * 2) * tanY; dz = -1;
        const length = Math.hypot(dx, dy, dz); dx /= length; dy /= length; dz /= length;
      }
      let d = Math.min(depth[i], maxDepth);
      if (dy < -.015) d = Math.min(d, EYE_HEIGHT / -dy);
      const wx = dx * d, wz = dz * d;
      cloud.positions[n * 3] = wx * cosYaw + wz * sinYaw;
      cloud.positions[n * 3 + 1] = Math.max(0, EYE_HEIGHT + dy * d);
      cloud.positions[n * 3 + 2] = -wx * sinYaw + wz * cosYaw;
      cloud.colors.set([data[i * 4], data[i * 4 + 1], data[i * 4 + 2], 255], n * 4);
      cloud.sizes[n] = Math.min(.6, Math.max(.025, d * angular * 1.9));
      n++;
    }
  }
  cloud.view = { x: 0, y: EYE_HEIGHT, z: 0, yaw: 0 };
  return cloud;
}

/** A sweep of video frames, panned by `sweep` degrees, becomes one wraparound diorama. */
export function projectSweep(frames, sweep = 180, fov = 62) {
  const total = sweep * Math.PI / 180, clouds = frames.map((frame, index) => {
    const t = frames.length === 1 ? .5 : index / (frames.length - 1);
    const yaw = sweep >= 360 ? -t * total * (frames.length - 1) / frames.length : (.5 - t) * total;
    return projectFrame(frame, { fov, yaw });
  });
  return mergeClouds(clouds);
}

const sigmoid = (value) => 1 / (1 + Math.exp(-value));
const SH_C0 = .28209479177387814;
const TYPES = {
  char: ['getInt8', 1], int8: ['getInt8', 1], uchar: ['getUint8', 1], uint8: ['getUint8', 1],
  short: ['getInt16', 2], int16: ['getInt16', 2], ushort: ['getUint16', 2], uint16: ['getUint16', 2],
  int: ['getInt32', 4], int32: ['getInt32', 4], uint: ['getUint32', 4], uint32: ['getUint32', 4],
  float: ['getFloat32', 4], float32: ['getFloat32', 4], double: ['getFloat64', 8], float64: ['getFloat64', 8],
};

/** Reads point clouds and 3D Gaussian splat PLY files (ascii and binary). */
export function parsePly(buffer) {
  const bytes = new Uint8Array(buffer);
  const marker = 'end_header';
  let headerEnd = -1;
  for (let i = 0; i < Math.min(bytes.length, 65536) - marker.length; i++) {
    let match = true;
    for (let k = 0; k < marker.length; k++) if (bytes[i + k] !== marker.charCodeAt(k)) { match = false; break; }
    if (match) { headerEnd = i + marker.length; break; }
  }
  if (headerEnd < 0) throw new Error('This PLY file has no header');
  while (bytes[headerEnd] === 13 || bytes[headerEnd] === 32) headerEnd++;
  if (bytes[headerEnd] === 10) headerEnd++;
  const header = new TextDecoder().decode(bytes.subarray(0, headerEnd)).split(/\r?\n/);
  if (header[0].trim() !== 'ply') throw new Error('Not a PLY file');
  let format = 'ascii';
  const elements = [];
  for (const line of header) {
    const parts = line.trim().split(/\s+/);
    if (parts[0] === 'format') format = parts[1];
    if (parts[0] === 'element') elements.push({ name: parts[1], count: Number(parts[2]), properties: [] });
    if (parts[0] === 'property') {
      const element = elements[elements.length - 1];
      if (parts[1] === 'list') element.properties.push({ list: true, countType: parts[2], type: parts[3], name: parts[4] });
      else element.properties.push({ type: parts[1], name: parts[2] });
    }
  }
  const vertex = elements.find((element) => element.name === 'vertex');
  if (!vertex || !vertex.count) throw new Error('This PLY file has no points');
  const names = vertex.properties.map((property) => property.name);
  for (const axis of ['x', 'y', 'z']) if (!names.includes(axis)) throw new Error('PLY points need x, y and z');
  const rows = [];
  const read = (row) => rows.push(row);
  if (format === 'ascii') {
    const lines = new TextDecoder().decode(bytes.subarray(headerEnd)).split(/\r?\n/).filter((line) => line.trim());
    let lineIndex = 0;
    for (const element of elements) {
      for (let i = 0; i < element.count; i++, lineIndex++) {
        if (element !== vertex) continue;
        const values = lines[lineIndex].trim().split(/\s+/).map(Number);
        const row = {}; element.properties.forEach((property, k) => { row[property.name] = values[k]; }); read(row);
      }
      if (element === vertex) break;
    }
  } else {
    const little = format === 'binary_little_endian';
    if (!little && format !== 'binary_big_endian') throw new Error(`Unsupported PLY format: ${format}`);
    const view = new DataView(buffer, bytes.byteOffset + headerEnd);
    let offset = 0;
    for (const element of elements) {
      if (element !== vertex && element.properties.some((property) => property.list)) {
        throw new Error('PLY point data must come before face lists');
      }
      for (let i = 0; i < element.count; i++) {
        const row = element === vertex ? {} : null;
        for (const property of element.properties) {
          const [getter, size] = TYPES[property.type] || [];
          if (!getter) throw new Error(`Unsupported PLY property type: ${property.type}`);
          if (offset + size > view.byteLength) throw new Error('This PLY file is truncated');
          if (row) row[property.name] = view[getter](offset, little);
          offset += size;
        }
        if (row) read(row);
      }
      if (element === vertex) break;
    }
  }
  const cloud = createCloud(rows.length);
  const has = (name) => names.includes(name);
  const colorFloat = has('red') && ['float', 'float32', 'double'].includes(vertex.properties.find((p) => p.name === 'red').type);
  rows.forEach((row, i) => {
    cloud.positions.set([row.x, row.y, row.z], i * 3);
    let rgb = [200, 200, 200];
    if (has('f_dc_0')) rgb = [row.f_dc_0, row.f_dc_1, row.f_dc_2].map((dc) => (.5 + SH_C0 * dc) * 255);
    else if (has('red')) rgb = [row.red, row.green, row.blue].map((c) => colorFloat ? c * 255 : c);
    else if (has('diffuse_red')) rgb = [row.diffuse_red, row.diffuse_green, row.diffuse_blue];
    const alpha = has('opacity') ? sigmoid(row.opacity) * 255 : has('alpha') ? row.alpha : 255;
    cloud.colors.set([...rgb, alpha].map((c) => Math.max(0, Math.min(255, Math.round(c)))), i * 4);
    cloud.sizes[i] = has('scale_0')
      ? Math.cbrt(Math.exp(row.scale_0) * Math.exp(row.scale_1) * Math.exp(row.scale_2)) * 2.6 : 0;
  });
  return cloud;
}

/** Reads the common 32-byte `.splat` Gaussian splat format. */
export function parseSplat(buffer) {
  const count = Math.floor(buffer.byteLength / 32);
  if (!count) throw new Error('This .splat file has no splats');
  const view = new DataView(buffer), cloud = createCloud(count);
  for (let i = 0; i < count; i++) {
    const o = i * 32;
    cloud.positions.set([view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)], i * 3);
    const sx = view.getFloat32(o + 12, true), sy = view.getFloat32(o + 16, true), sz = view.getFloat32(o + 20, true);
    cloud.sizes[i] = Math.cbrt(Math.abs(sx * sy * sz)) * 2.6;
    cloud.colors.set([view.getUint8(o + 24), view.getUint8(o + 25), view.getUint8(o + 26), view.getUint8(o + 27)], i * 4);
  }
  return cloud;
}

/** Writes the same 32-byte `.splat` format, so any scan can be downloaded and re-shared. */
export function toSplat(cloud) {
  const count = cloudCount(cloud), buffer = new ArrayBuffer(count * 32), view = new DataView(buffer);
  for (let i = 0; i < count; i++) {
    const o = i * 32, scale = cloud.sizes[i] / 2.6;
    for (let k = 0; k < 3; k++) { view.setFloat32(o + k * 4, cloud.positions[i * 3 + k], true); view.setFloat32(o + 12 + k * 4, scale, true); }
    for (let k = 0; k < 4; k++) view.setUint8(o + 24 + k, cloud.colors[i * 4 + k]);
    view.setUint8(o + 28, 255); view.setUint8(o + 29, 128); view.setUint8(o + 30, 128); view.setUint8(o + 31, 128);
  }
  return buffer;
}

export function downsample(cloud, max, seed = 7) {
  const count = cloudCount(cloud);
  if (count <= max) return cloud;
  const out = createCloud(max), step = count / max;
  let state = seed >>> 0;
  for (let i = 0; i < max; i++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const source = Math.min(count - 1, Math.floor((i + state / 4294967296) * step));
    out.positions.set(cloud.positions.subarray(source * 3, source * 3 + 3), i * 3);
    out.colors.set(cloud.colors.subarray(source * 4, source * 4 + 4), i * 4);
    out.sizes[i] = cloud.sizes[source] * Math.min(2.2, Math.sqrt(step));
  }
  out.view = { ...cloud.view };
  return out;
}

function percentile(values, fraction) {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(fraction * (sorted.length - 1)))];
}

/**
 * Fits an imported cloud into a walkable plot: optional flip for y-down splat captures,
 * floor at y = 0, centred, at most `extent` metres across, with automatic splat sizes.
 * Robust percentiles ignore the floaters most real captures contain.
 */
export function normalizeCloud(cloud, { extent = 14, flip = false } = {}) {
  const count = cloudCount(cloud), p = cloud.positions;
  if (flip) for (let i = 0; i < count; i++) { p[i * 3 + 1] *= -1; p[i * 3 + 2] *= -1; }
  const axis = (k) => { const values = new Float32Array(count); for (let i = 0; i < count; i++) values[i] = p[i * 3 + k]; return values; };
  const [xs, ys, zs] = [axis(0), axis(1), axis(2)];
  const lo = [percentile(xs, .02), percentile(ys, .02), percentile(zs, .02)];
  const hi = [percentile(xs, .98), percentile(ys, .98), percentile(zs, .98)];
  const span = Math.max(hi[0] - lo[0], hi[2] - lo[2], (hi[1] - lo[1]) * .8, 1e-6);
  const scale = extent / span, cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2;
  for (let i = 0; i < count; i++) {
    p[i * 3] = (p[i * 3] - cx) * scale;
    p[i * 3 + 1] = (p[i * 3 + 1] - lo[1]) * scale;
    p[i * 3 + 2] = (p[i * 3 + 2] - cz) * scale;
  }
  const automatic = Math.min(.35, Math.max(.03, extent / Math.sqrt(count) * 1.4));
  for (let i = 0; i < count; i++) {
    const size = cloud.sizes[i] * scale;
    cloud.sizes[i] = size > .004 ? Math.min(.6, size) : automatic;
  }
  cloud.view = { x: 0, y: EYE_HEIGHT, z: ((hi[2] - lo[2]) * scale) / 2 + 1.5, yaw: 0 };
  return cloud;
}

/** Re-centres a projected capture on its plot while remembering where the camera stood. */
export function centerCapture(cloud, extent = 15) {
  const count = cloudCount(cloud), p = cloud.positions;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < count; i++) {
    minX = Math.min(minX, p[i * 3]); maxX = Math.max(maxX, p[i * 3]);
    minZ = Math.min(minZ, p[i * 3 + 2]); maxZ = Math.max(maxZ, p[i * 3 + 2]);
  }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const scale = Math.min(1, extent / Math.max(maxX - minX, maxZ - minZ, 1e-6));
  for (let i = 0; i < count; i++) {
    p[i * 3] = (p[i * 3] - cx) * scale; p[i * 3 + 1] *= scale; p[i * 3 + 2] = (p[i * 3 + 2] - cz) * scale;
    cloud.sizes[i] *= scale;
  }
  cloud.view = { x: (cloud.view.x - cx) * scale, y: EYE_HEIGHT, z: (cloud.view.z - cz) * scale, yaw: cloud.view.yaw };
  return cloud;
}

/** Back-to-front order for alpha blended splats (16-bit counting sort, linear time). */
export function sortSplats(positions, count, camera, indices, counts = new Uint32Array(65536)) {
  const distances = new Float32Array(count);
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < count; i++) {
    const dx = positions[i * 3] - camera.x, dy = positions[i * 3 + 1] - camera.y, dz = positions[i * 3 + 2] - camera.z;
    const d = dx * dx + dy * dy + dz * dz; distances[i] = d; if (d < min) min = d; if (d > max) max = d;
  }
  counts.fill(0);
  const scale = 65535 / Math.max(max - min, 1e-9), keys = new Uint16Array(count);
  for (let i = 0; i < count; i++) { keys[i] = 65535 - Math.floor((distances[i] - min) * scale); counts[keys[i]]++; }
  for (let i = 1; i < 65536; i++) counts[i] += counts[i - 1];
  for (let i = count - 1; i >= 0; i--) indices[--counts[keys[i]]] = i;
  return indices;
}

const MAGIC = 0x46435331; // "FCS1"
const bytesToBase64 = (bytes) => {
  let binary = ''; for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const base64ToBytes = (text) => {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length); for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};
async function transform(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

/** Packs a space into a compact URL-safe string. Nothing is stored on a server. */
export async function encodeSpace({ name, cloud }, maxPoints = 9000) {
  const small = downsample(cloud, maxPoints), count = cloudCount(small);
  const title = new TextEncoder().encode(String(name).slice(0, 48));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], small.positions[i * 3 + k]); hi[k] = Math.max(hi[k], small.positions[i * 3 + k]); }
  let maxSize = 1e-6; for (const size of small.sizes) maxSize = Math.max(maxSize, size);
  const headerSize = 4 + 4 + 24 + 4 + 16 + 1 + title.length;
  const buffer = new ArrayBuffer(headerSize + count * 11), view = new DataView(buffer), bytes = new Uint8Array(buffer);
  let o = 0;
  view.setUint32(o, MAGIC); o += 4; view.setUint32(o, count); o += 4;
  for (let k = 0; k < 3; k++) { view.setFloat32(o, lo[k]); view.setFloat32(o + 12, hi[k]); o += 4; }
  o += 12; view.setFloat32(o, maxSize); o += 4;
  for (const value of [small.view.x, small.view.y, small.view.z, small.view.yaw]) { view.setFloat32(o, value); o += 4; }
  bytes[o++] = title.length; bytes.set(title, o); o += title.length;
  // Planar layout compresses far better than interleaved points.
  for (let k = 0; k < 3; k++) {
    const range = Math.max(hi[k] - lo[k], 1e-6);
    for (let i = 0; i < count; i++, o += 2) view.setUint16(o, Math.round((small.positions[i * 3 + k] - lo[k]) / range * 65535));
  }
  for (let k = 0; k < 4; k++) for (let i = 0; i < count; i++) bytes[o++] = small.colors[i * 4 + k];
  for (let i = 0; i < count; i++) bytes[o++] = Math.round(small.sizes[i] / maxSize * 255);
  return bytesToBase64(await transform(bytes, new CompressionStream('deflate-raw')));
}

export async function decodeSpace(text) {
  if (typeof text !== 'string' || text.length > 400000 || !/^[\w-]+$/.test(text)) throw new Error('Invalid space link');
  const bytes = await transform(base64ToBytes(text), new DecompressionStream('deflate-raw'));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0) !== MAGIC) throw new Error('Invalid space link');
  const count = view.getUint32(4);
  if (!count || count > 200000) throw new Error('Invalid space link');
  let o = 8; const lo = [], hi = [];
  for (let k = 0; k < 3; k++) { lo.push(view.getFloat32(o)); hi.push(view.getFloat32(o + 12)); o += 4; }
  o += 12; const maxSize = view.getFloat32(o); o += 4;
  const viewpoint = []; for (let k = 0; k < 4; k++) { viewpoint.push(view.getFloat32(o)); o += 4; }
  const titleLength = bytes[o++];
  const name = new TextDecoder().decode(bytes.subarray(o, o + titleLength)); o += titleLength;
  if (bytes.length < o + count * 11) throw new Error('Invalid space link');
  const cloud = createCloud(count);
  for (let k = 0; k < 3; k++) {
    const range = Math.max(hi[k] - lo[k], 1e-6);
    for (let i = 0; i < count; i++, o += 2) cloud.positions[i * 3 + k] = lo[k] + view.getUint16(o) / 65535 * range;
  }
  for (let k = 0; k < 4; k++) for (let i = 0; i < count; i++) cloud.colors[i * 4 + k] = bytes[o++];
  for (let i = 0; i < count; i++) cloud.sizes[i] = Math.max(.01, bytes[o++] / 255 * maxSize);
  const [x, y, z, yaw] = viewpoint;
  cloud.view = { x, y, z, yaw };
  return { name: name.trim() || 'Shared space', cloud };
}

/** Layout of plots on concentric rings around the Commons beacon. */
export function plotLayout(index) {
  let ring = 0, start = 0, slots = 6;
  while (index >= start + slots) { start += slots; ring++; slots = 6 + ring * 6; }
  const radius = 27 + ring * 22, angle = Math.PI + (index - start) / slots * Math.PI * 2 + ring * .26;
  return { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius, rotation: angle + Math.PI };
}
