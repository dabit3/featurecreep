import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EYE_HEIGHT, cloudCount, decodeSpace, encodeSpace, normalizeCloud, parsePly, parseSplat,
  plotLayout, projectFrame, projectSweep, sortSplats, toSplat, centerCapture,
} from '../public/src/features/irl-spaces/scan.js';

function frame(width, height, paint) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...paint(x, y), 255], (y * width + x) * 4);
  return { data, width, height };
}
const room = frame(48, 36, (x, y) => (y < 14 ? [120, 180, 240] : y < 24 ? [190, 170, 140] : [(x * 13) % 255, 90, 60]));

test('photo projection keeps colours, stays above the floor and puts lower pixels closer', () => {
  const cloud = projectFrame(room, { fov: 66 });
  assert.equal(cloudCount(cloud), 48 * 36);
  let minY = Infinity;
  for (let i = 0; i < cloudCount(cloud); i++) minY = Math.min(minY, cloud.positions[i * 3 + 1]);
  assert.ok(minY >= 0);
  const depthAt = (x, y) => -cloud.positions[(y * 48 + x) * 3 + 2];
  assert.ok(depthAt(24, 35) < depthAt(24, 2));
  assert.deepEqual([...cloud.colors.subarray(0, 4)], [120, 180, 240, 255]);
  assert.ok(cloud.sizes.every((size) => size > 0));
});

test('a video sweep spans the requested turn and a panorama surrounds the viewer', () => {
  const sweep = projectSweep([room, room, room], 180);
  let left = 0, right = 0;
  for (let i = 0; i < cloudCount(sweep); i++) { if (sweep.positions[i * 3] < -3) left++; if (sweep.positions[i * 3] > 3) right++; }
  assert.ok(left > 100 && right > 100);
  const pano = projectFrame(frame(64, 32, () => [100, 100, 100]), { mode: 'panorama' });
  let behind = 0; for (let i = 0; i < cloudCount(pano); i++) if (pano.positions[i * 3 + 2] > 1) behind++;
  assert.ok(behind > 200);
  const centered = centerCapture(projectFrame(room));
  assert.ok(centered.view.z > 0, 'the capture viewpoint faces into the plot');
});

test('reads ascii and binary Gaussian splat PLY files', () => {
  const ascii = 'ply\nformat ascii 1.0\nelement vertex 2\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n0 0 0 255 0 0\n1 2 3 0 255 0\n';
  const cloud = parsePly(new TextEncoder().encode(ascii).buffer);
  assert.equal(cloudCount(cloud), 2);
  assert.deepEqual([...cloud.positions], [0, 0, 0, 1, 2, 3]);
  assert.deepEqual([...cloud.colors.subarray(4, 8)], [0, 255, 0, 255]);

  const names = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2'];
  const header = `ply\nformat binary_little_endian 1.0\nelement vertex 1\n${names.map((n) => `property float ${n}`).join('\n')}\nend_header\n`;
  const head = new TextEncoder().encode(header), body = new Float32Array([1, 2, 3, 0, 0, 0, 10, -2, -2, -2]);
  const bytes = new Uint8Array(head.length + body.byteLength); bytes.set(head); bytes.set(new Uint8Array(body.buffer), head.length);
  const splat = parsePly(bytes.buffer);
  assert.deepEqual([...splat.positions], [1, 2, 3]);
  assert.equal(splat.colors[0], 128); assert.equal(splat.colors[3], 255);
  assert.ok(splat.sizes[0] > .3 && splat.sizes[0] < .4);
  assert.throws(() => parsePly(new TextEncoder().encode('not a ply').buffer));
});

test('.splat export round-trips and normalizing fits a walkable plot', () => {
  const cloud = projectFrame(room);
  const back = parseSplat(toSplat(cloud));
  assert.equal(cloudCount(back), cloudCount(cloud));
  assert.ok(Math.abs(back.positions[5] - cloud.positions[5]) < 1e-5);
  const fitted = normalizeCloud(back, { extent: 10 });
  let minY = Infinity, maxX = -Infinity;
  for (let i = 0; i < cloudCount(fitted); i++) { minY = Math.min(minY, fitted.positions[i * 3 + 1]); maxX = Math.max(maxX, Math.abs(fitted.positions[i * 3])); }
  assert.ok(minY > -1 && maxX < 9);
  assert.equal(fitted.view.y, EYE_HEIGHT);
});

test('share codes carry the space in a URL-safe string', async () => {
  const cloud = projectFrame(room);
  const code = await encodeSpace({ name: 'My <b>room</b>', cloud }, 500);
  assert.match(code, /^[\w-]+$/);
  const space = await decodeSpace(code);
  assert.equal(space.name, 'My <b>room</b>');
  assert.equal(cloudCount(space.cloud), 500);
  for (let i = 0; i < 500; i++) assert.ok(space.cloud.positions[i * 3 + 1] >= -1e-3);
  await assert.rejects(decodeSpace('AAAA'));
  await assert.rejects(decodeSpace('not a code!'));
});

test('splats sort back to front and plots never overlap', () => {
  const positions = new Float32Array([0, 0, -1, 0, 0, -9, 0, 0, -4]);
  const order = sortSplats(positions, 3, { x: 0, y: 0, z: 0 }, new Uint32Array(3));
  assert.deepEqual([...order], [1, 2, 0]);
  const plots = Array.from({ length: 20 }, (_, i) => plotLayout(i));
  for (let i = 0; i < plots.length; i++) for (let j = i + 1; j < plots.length; j++) {
    assert.ok(Math.hypot(plots[i].x - plots[j].x, plots[i].z - plots[j].z) > 19, `${i} and ${j} overlap`);
  }
  assert.ok(Math.hypot(plots[0].x, plots[0].z) > 20);
});
