/** Public history data lives in /features.json, separate from versioned code. */
export function validateFeatures(data) {
  if (!Array.isArray(data)) throw new Error('Expected a feature list');
  const ids = new Set();
  let hasBaseline = false;
  for (const feature of data) {
    if (!feature || typeof feature.id !== 'string' || !feature.id || ids.has(feature.id) ||
        typeof feature.title !== 'string' || typeof feature.description !== 'string' ||
        !['baseline', 'in_progress', 'shipped'].includes(feature.status)) {
      throw new Error('Invalid feature entry');
    }
    const date = feature.status === 'baseline' ? feature.capturedAt
      : feature.status === 'in_progress' ? feature.startedAt : feature.shippedAt;
    if (typeof date !== 'string' || !Number.isFinite(Date.parse(date))) {
      throw new Error('Invalid feature date');
    }
    if (feature.status === 'shipped' && !/^v\d+\.\d+\.\d+$/.test(feature.version)) {
      throw new Error('Shipped features need a version');
    }
    if (feature.status === 'baseline') {
      if (hasBaseline || feature.version !== 'v0.0.0') throw new Error('Expected one v0.0.0 starting state');
      hasBaseline = true;
    }
    if (feature.prompt !== undefined && typeof feature.prompt !== 'string') {
      throw new Error('Invalid feature prompt');
    }
    ids.add(feature.id);
  }
  return data;
}

export async function loadFeatures() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  // Bypass both browser caches and CDN entries from earlier deployments.
  try {
    const response = await fetch(`/features.json?updated=${Date.now()}`, {
      cache: 'no-store', signal: controller.signal,
    });
    if (!response.ok) throw new Error('Feature history is unavailable');
    return validateFeatures(await response.json());
  } finally {
    clearTimeout(timeout);
  }
}
