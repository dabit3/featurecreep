import { centerCapture, downsample, normalizeCloud, parsePly, parseSplat, projectFrame, projectSweep } from './scan.js';

const MAX_SPLATS = 90000;
const MAX_FILE_BYTES = 120 * 1024 * 1024;

function frameData(source, width, height) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

async function loadImage(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall back to <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url; await image.decode(); return image;
  } finally { URL.revokeObjectURL(url); }
}

const once = (target, type) => new Promise((resolve, reject) => {
  target.addEventListener(type, resolve, { once: true });
  target.addEventListener('error', () => reject(new Error('This video could not be decoded here')), { once: true });
});

async function videoFrames(file, count, onProgress) {
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  const url = URL.createObjectURL(file); video.src = url;
  try {
    await once(video, 'loadeddata');
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const width = 168, height = Math.max(24, Math.round(width * video.videoHeight / Math.max(1, video.videoWidth)));
    const frames = [];
    for (let i = 0; i < count; i++) {
      video.currentTime = Math.min(duration - .05, (i + .5) / count * duration);
      await once(video, 'seeked');
      frames.push(frameData(video, width, height));
      onProgress?.((i + 1) / count);
    }
    return frames;
  } finally { URL.revokeObjectURL(url); }
}

const yieldFrame = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Turns a camera photo, 360 panorama, walkaround video, PLY point cloud or Gaussian splat,
 * or `.splat` file into a cloud ready for a plot. Everything stays in this browser.
 */
export async function processCapture(file, { sweep = 180, onProgress } = {}) {
  if (file.size > MAX_FILE_BYTES) throw new Error('That file is over 120 MB. Try a shorter clip or a smaller scan.');
  const name = file.name.toLowerCase();
  if (name.endsWith('.ply')) {
    onProgress?.(.3, 'Reading point cloud');
    const cloud = parsePly(await file.arrayBuffer()); await yieldFrame();
    return { cloud: normalizeCloud(downsample(cloud, MAX_SPLATS), { flip: cloud.sizes[0] > 0 }), kind: 'PLY scan' };
  }
  if (name.endsWith('.splat')) {
    onProgress?.(.3, 'Reading splats');
    const cloud = parseSplat(await file.arrayBuffer()); await yieldFrame();
    return { cloud: normalizeCloud(downsample(cloud, MAX_SPLATS), { flip: true }), kind: 'Gaussian splat' };
  }
  if (file.type.startsWith('video/')) {
    onProgress?.(.05, 'Sampling video frames');
    const frames = await videoFrames(file, sweep >= 360 ? 12 : 8, (t) => onProgress?.(.05 + t * .6, 'Sampling video frames'));
    onProgress?.(.7, 'Estimating depth'); await yieldFrame();
    return { cloud: centerCapture(downsample(projectSweep(frames, sweep), MAX_SPLATS)), kind: 'Video sweep' };
  }
  if (file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|heic)$/.test(name)) {
    onProgress?.(.15, 'Decoding photo');
    const image = await loadImage(file);
    return projectImage(image, image.width, image.height, onProgress);
  }
  throw new Error('Use a photo, a video, a .ply point cloud, or a .splat file.');
}

export async function projectImage(source, width, height, onProgress) {
  const panorama = width / Math.max(1, height) > 1.85;
  const targetWidth = panorama ? 480 : 260, targetHeight = Math.max(24, Math.round(targetWidth * height / Math.max(1, width)));
  const data = frameData(source, targetWidth, targetHeight);
  onProgress?.(.5, 'Estimating depth'); await yieldFrame();
  const cloud = projectFrame(data, panorama ? { mode: 'panorama' } : { fov: 66 });
  onProgress?.(.9, 'Placing splats'); await yieldFrame();
  return { cloud: panorama ? downsample(cloud, MAX_SPLATS) : centerCapture(downsample(cloud, MAX_SPLATS)), kind: panorama ? '360 panorama' : 'Photo scan' };
}

/** A painted sample room for people without a capture handy. */
export function samplePhoto() {
  const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480;
  const c = canvas.getContext('2d');
  const wall = c.createLinearGradient(0, 0, 0, 300); wall.addColorStop(0, '#d9cbb4'); wall.addColorStop(1, '#bba98f');
  c.fillStyle = wall; c.fillRect(0, 0, 640, 300);
  const sky = c.createLinearGradient(0, 50, 0, 230); sky.addColorStop(0, '#79b8f0'); sky.addColorStop(1, '#d4ecff');
  c.fillStyle = '#efe9dd'; c.fillRect(214, 44, 212, 196); c.fillStyle = sky; c.fillRect(226, 56, 188, 172);
  c.fillStyle = '#5c8a4c'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(240 + i * 13, 214 - (i % 4) * 9, 18, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#efe9dd'; c.fillRect(316, 56, 8, 172); c.fillRect(226, 138, 188, 7);
  const floor = c.createLinearGradient(0, 300, 0, 480); floor.addColorStop(0, '#8c6440'); floor.addColorStop(1, '#5c3d24');
  c.fillStyle = floor; c.fillRect(0, 300, 640, 180);
  c.strokeStyle = 'rgba(40,25,12,.35)'; c.lineWidth = 2;
  for (let i = -12; i < 22; i++) { c.beginPath(); c.moveTo(320 + i * 14, 300); c.lineTo(320 + i * 60, 480); c.stroke(); }
  c.fillStyle = '#3c6e78'; c.beginPath(); c.moveTo(170, 400); c.lineTo(470, 400); c.lineTo(530, 470); c.lineTo(110, 470); c.fill();
  c.fillStyle = '#4b3424'; c.fillRect(380, 250, 190, 14); c.fillRect(392, 264, 12, 90); c.fillRect(548, 264, 12, 90);
  c.fillStyle = '#2b2f36'; c.fillRect(430, 196, 90, 54); c.fillStyle = '#5fc4ff'; c.fillRect(436, 202, 78, 42);
  c.fillStyle = '#a65a37'; c.fillRect(84, 300, 64, 70);
  c.fillStyle = '#2f6b35'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(116 + Math.sin(i * 1.7) * 34, 270 - i * 14, 30, 16, i, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#ffe3a1'; c.beginPath(); c.arc(526, 178, 22, 0, Math.PI * 2); c.fill(); c.fillStyle = '#2a2a2a'; c.fillRect(522, 196, 6, 54);
  for (let y = 0; y < 480; y += 2) for (let x = 0; x < 640; x += 2) {
    if (((x * 7919 + y * 104729) % 97) < 9) { c.fillStyle = `rgba(0,0,0,${(x * y % 13) / 120})`; c.fillRect(x, y, 2, 2); }
  }
  return canvas;
}
