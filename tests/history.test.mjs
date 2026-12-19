import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateFeatures, loadFeatures } from '../public/src/features/registry.js';
import { orderHistory, releaseSummary } from '../public/src/history.js';
import { getFeatureMedia } from '../public/src/history-media.js';
import { startingState } from '../public/src/starting-state.js';

const pending = {
  id: 'a', title: 'An idea', description: 'A public description',
  prompt: 'The original request', sourceUrl: 'https://x.com/author/status/123',
  status: 'in_progress', startedAt: '2026-12-19T04:00:00Z',
};

const baseline = {
  id: 'starting-state', status: 'baseline', title: 'The beginning',
  description: 'The original blank canvas', version: 'v0.0.0',
  capturedAt: '2026-12-19T16:28:49.173Z',
  screenshots: [{ src: '/media/v0.0.0/starting-state.webp', alt: 'The original canvas' }],
};

test('the starting screenshot does not break the live feed for older open tabs', async () => {
  assert.equal(startingState.status, 'baseline');
  assert.equal(startingState.version, 'v0.0.0');
  assert.equal(getFeatureMedia(startingState).screenshots.length, 1);
  const feed = JSON.parse(await readFile(new URL('../public/features.json', import.meta.url), 'utf8'));
  assert.deepEqual(validateFeatures(feed), feed);
  assert.equal(feed.some((feature) => feature.status === 'baseline'), false);
  assert.throws(() => validateFeatures([startingState]));
});

test('the starting state always stays below pending work and shipped releases', () => {
  const shipped = { ...pending, id: 'shipped', status: 'shipped', shippedAt: '2026-12-20', version: 'v0.1.0' };
  for (const features of [[baseline, pending, shipped], [pending, shipped, baseline], [shipped, baseline, pending]]) {
    assert.deepEqual(orderHistory(features).map(({ id }) => id), ['a', 'shipped', 'starting-state']);
  }
});

test('a patch advances the version but never counts as a community idea', () => {
  const feature = { ...pending, status: 'shipped', version: 'v0.9.0', shippedAt: '2026-12-19' };
  const patch = { ...feature, id: 'fix', patch: true, version: 'v0.9.1' };
  const next = { ...feature, id: 'next', version: 'v0.10.0' };
  const feed = [baseline, patch, { ...pending, id: 'building' }, feature];
  assert.deepEqual(releaseSummary(orderHistory([baseline, pending])), { version: 'v0.0.0', count: 0 });
  assert.deepEqual(releaseSummary(orderHistory(feed)), { version: 'v0.9.1', count: 1 });
  assert.deepEqual(releaseSummary(orderHistory([...feed, next])), { version: 'v0.10.0', count: 2 });
});

test('empty canvas and pending entries do not need a shipped version or date', () => {
  assert.deepEqual(validateFeatures([]), []);
  assert.deepEqual(validateFeatures([pending]), [pending]);
});

test('a feature transitions to shipped using the same id and retaining provenance', () => {
  const shipped = { ...pending, status: 'shipped', shippedAt: '2026-12-20', version: 'v0.1.0' };
  assert.deepEqual(validateFeatures([shipped]), [shipped]);
  assert.throws(() => validateFeatures([{ ...shipped, version: undefined }]));
  assert.throws(() => validateFeatures([{ ...shipped, shippedAt: 'not a date' }]));
});

test('reject malformed snapshots and duplicate ids rather than replacing good history', () => {
  for (const data of [null, {}, [null], [pending, pending], [{ ...pending, status: 'unknown' }],
    [{ ...pending, startedAt: undefined }], [{ ...pending, prompt: {} }]]) {
    assert.throws(() => validateFeatures(data));
  }
});

test('fetches the mutable root feed without using the versioned module URL or cache', async (t) => {
  t.mock.method(AbortSignal, 'timeout', undefined);
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /^\/features\.json\?updated=\d+$/);
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal instanceof AbortSignal);
    return { ok: true, json: async () => [pending] };
  });
  assert.deepEqual(await loadFeatures(), [pending]);
});

test('failed or malformed responses reject so the caller can retain the last good snapshot', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => ({ ok: false }));
  await assert.rejects(loadFeatures());
  mock.mock.mockImplementation(async () => ({ ok: true, json: async () => ({ error: 'bad data' }) }));
  await assert.rejects(loadFeatures());
});

test('pending entries lead, while releases follow version order rather than selection order', () => {
  const shipped = (id, version) => ({ ...pending, id, status: 'shipped', shippedAt: '2026-12-20', version });
  const data = [shipped('later', 'v0.10.0'), shipped('earlier', 'v0.9.0'),
    pending, { ...pending, id: 'new', startedAt: '2026-12-20' }, shipped('patch', 'v0.10.1')];
  assert.deepEqual(orderHistory(data).map(({ id }) => id), ['new', 'a', 'patch', 'later', 'earlier']);
  assert.equal(data[0].id, 'later');
});

test('equally dated pending builds use newest-added-first as their tie breaker', () => {
  const older = { ...pending, startedAt: '2026-12-20' };
  const newer = { ...older, id: 'newer' };
  assert.deepEqual(orderHistory([older, newer]).map(({ id }) => id), ['newer', 'a']);
});

test('shipped media can be attached later without changing feature identity or version', () => {
  const feature = { ...pending, status: 'shipped', shippedAt: '2026-12-20', version: 'v0.1.0' };
  assert.deepEqual(getFeatureMedia(feature), { screenshots: [], video: null });
  const updated = { ...feature,
    screenshots: [{ src: '/media/v0.1.0/playing.webp', alt: 'Trying the new mechanic' }],
    video: { src: 'https://cdn.example.com/gameplay.mp4', poster: '/media/v0.1.0/playing.webp',
      caption: 'A short playthrough' },
  };
  assert.deepEqual(validateFeatures([updated]), [updated]);
  assert.deepEqual(getFeatureMedia(updated), {
    screenshots: updated.screenshots, video: updated.video,
  });
  assert.equal(updated.id, feature.id);
  assert.equal(updated.version, feature.version);
  assert.deepEqual(getFeatureMedia({ ...updated, status: 'in_progress' }), { screenshots: [], video: null });
});

test('optional media rejects unsafe URLs and malformed attachments without hiding valid ones', () => {
  const feature = { ...pending, status: 'shipped', shippedAt: '2026-12-20', version: 'v0.1.0' };
  for (const src of ['javascript:alert(1)', 'data:image/svg+xml,test', '//example.com/a.png',
    'http://example.com/a.png', '/media/../src/main.js', '/other/a.png',
    'https://user:password@example.com/a.png', '', null, {}]) {
    const updated = { ...feature, screenshots: [{ src, alt: 'Screenshot' }], video: { src } };
    assert.deepEqual(getFeatureMedia(updated), { screenshots: [], video: null });
    assert.deepEqual(validateFeatures([updated]), [updated]);
  }
  const valid = { src: '/media/v0.1.0/playing.webp', alt: '<img onerror="alert(1)"> gameplay' };
  assert.deepEqual(getFeatureMedia({ ...feature,
    screenshots: [null, false, 'bad', {}, { ...valid, alt: '' }, { ...valid, alt: '  ' }, valid],
    video: { src: '/media/v0.1.0/demo.webm', poster: 'javascript:bad()', caption: {} },
  }), { screenshots: [valid], video: { src: '/media/v0.1.0/demo.webm', poster: null, caption: '' } });
  for (const screenshots of [null, 'bad', {}]) {
    assert.deepEqual(getFeatureMedia({ ...feature, screenshots, video: [] }), { screenshots: [], video: null });
  }
});

test('queued picks validate with their selection date and lead the history', () => {
  const queued = { ...pending, id: 'queued', status: 'queued', startedAt: undefined,
    queuedAt: '2026-12-19T17:08:00Z', plannedVersion: 'v0.2.0', author: '@someone' };
  assert.deepEqual(validateFeatures([pending, queued]), [pending, queued]);
  assert.throws(() => validateFeatures([{ ...queued, queuedAt: undefined }]));
  assert.throws(() => validateFeatures([{ ...queued, queuedAt: undefined, shippedAt: '2026-12-20' }]));
  assert.throws(() => validateFeatures([{ ...pending, startedAt: undefined, shippedAt: '2026-12-20' }]));
  assert.throws(() => validateFeatures([{ ...queued, plannedVersion: '0.2' }]));
  const shipped = { ...pending, id: 'shipped', status: 'shipped', shippedAt: '2026-12-20', version: 'v0.1.0' };
  const later = { ...queued, id: 'later', plannedVersion: 'v0.10.0' };
  assert.deepEqual(orderHistory([baseline, shipped, pending, queued, later]).map(({ id }) => id),
    ['later', 'queued', 'a', 'shipped', 'starting-state']);
  assert.deepEqual(getFeatureMedia({ ...queued, screenshots: baseline.screenshots }), { screenshots: [], video: null });
});
