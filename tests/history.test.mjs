import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFeatures, loadFeatures } from '../public/src/features/registry.js';
import { orderHistory } from '../public/src/history.js';

const pending = {
  id: 'a', title: 'An idea', description: 'A public description',
  prompt: 'The original request', sourceUrl: 'https://x.com/author/status/123',
  status: 'in_progress', startedAt: '2026-12-19T04:00:00Z',
};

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
