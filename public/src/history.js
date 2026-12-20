import { renderFeatureMedia } from './history-media.js';
import { startingState } from './starting-state.js';

const compareVersions = (a = '', b = '') => b.localeCompare(a, 'en', { numeric: true });

/** Newest first: queued picks, active builds, then releases. Only shipped features count. */
export function orderHistory(features) {
  const rank = { queued: 0, in_progress: 1, shipped: 2, baseline: 3 };
  return [...features].reverse().sort((a, b) => {
    if (a.status !== b.status) return rank[a.status] - rank[b.status];
    if (a.status === 'queued') {
      return compareVersions(a.plannedVersion, b.plannedVersion) ||
        Date.parse(b.queuedAt) - Date.parse(a.queuedAt);
    }
    if (a.status === 'in_progress') return Date.parse(b.startedAt) - Date.parse(a.startedAt);
    return compareVersions(a.version, b.version);
  });
}

const statusLabel = { queued: 'Queued', in_progress: 'In progress' };
const dateLabel = { queued: 'Selected ', in_progress: 'Started ' };
const timestamp = new Intl.DateTimeFormat('en', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short',
});

export function releaseSummary(ordered) {
  const shipped = ordered.filter((feature) => feature.status === 'shipped');
  return {
    count: shipped.filter((feature) => feature.patch !== true).length,
    version: shipped[0]?.version ?? 'v0.0.0',
  };
}

export function renderHistory(features, container, count, progress, version) {
  const ordered = orderHistory([startingState, ...features]);
  const release = releaseSummary(ordered);
  count.textContent = String(release.count).padStart(2, '0');
  progress.hidden = !features.some((feature) => feature.status === 'in_progress');
  version.textContent = release.version;
  const expanded = new Set([...container.querySelectorAll('details[open]')]
    .map((details) => `${details.dataset.featureId}:${details.dataset.section}`));
  container.querySelectorAll('video').forEach((video) => video.pause());
  const entries = ordered.map((feature) => {
    const queued = feature.status === 'queued';
    const pending = queued || feature.status === 'in_progress';
    const baseline = feature.status === 'baseline';
    const entry = document.createElement('article');
    entry.className = `feature-entry${pending ? ' feature-entry-pending' : ''}`;
    const meta = document.createElement('div');
    meta.className = 'feature-meta';
    const status = document.createElement('span');
    status.className = pending ? `feature-status${queued ? ' feature-status-queued' : ''}` : 'feature-version';
    const suffix = baseline ? ' · Starting state' : feature.patch === true ? ' · Patch' : '';
    status.textContent = pending ? statusLabel[feature.status] : feature.version + suffix;
    meta.append(status);
    if (queued && feature.plannedVersion) {
      const planned = document.createElement('span');
      planned.className = 'feature-planned';
      planned.textContent = `Planned ${feature.plannedVersion}`;
      meta.append(planned);
    }
    const time = document.createElement('time');
    time.dateTime = { baseline: feature.capturedAt, queued: feature.queuedAt,
      in_progress: feature.startedAt, shipped: feature.shippedAt }[feature.status];
    time.textContent = (dateLabel[feature.status] ?? '') + timestamp.format(new Date(time.dateTime));
    meta.append(time);
    const title = document.createElement('h3');
    title.textContent = feature.title;
    const description = document.createElement('p');
    description.textContent = feature.description;
    entry.append(meta, title, description);

    if (feature.prompt) {
      const details = document.createElement('details');
      details.className = 'feature-prompt';
      details.dataset.featureId = feature.id;
      details.dataset.section = 'prompt';
      details.open = expanded.has(`${feature.id}:prompt`);
      const summary = document.createElement('summary');
      summary.textContent = 'Original prompt';
      const prompt = document.createElement('p');
      prompt.textContent = feature.prompt;
      details.append(summary, prompt);
      entry.append(details);
    }

    const media = renderFeatureMedia(feature, expanded.has(`${feature.id}:media`));
    if (media) entry.append(media);

    // Treat registry text as text, never HTML; only link to public X suggestions.
    if (feature.sourceUrl) {
      try {
        const url = new URL(feature.sourceUrl);
        if (url.protocol === 'https:' && ['x.com', 'twitter.com'].includes(url.hostname)) {
          const link = document.createElement('a');
          link.className = 'feature-source';
          link.href = url.href;
          const author = /^@\w{1,15}$/.test(feature.author ?? '') ? `${feature.author} on X` : 'Original post on X';
          link.textContent = baseline ? 'Announcement on X ↗' : `${author} ↗`;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          entry.append(link);
        }
      } catch { /* An invalid optional link should not hide a shipped feature. */ }
    }
    return entry;
  });
  const latest = ordered.findIndex(feature => feature.status === 'shipped');
  if (latest > 0) {
    const target = entries[latest];
    target.tabIndex = -1;
    const jump = document.createElement('button');
    jump.type = 'button';
    jump.className = 'history-jump';
    jump.textContent = 'Latest release: ' + ordered[latest].title + ' ↓';
    jump.addEventListener('click', () => {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    });
    entries.unshift(jump);
  }
  container.replaceChildren(...entries);
}

export function setupHistory(dialog, trigger, close) {
  trigger.addEventListener('click', () => dialog.showModal());
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    // Clicking the backdrop closes it; clicking inside the drawer does not.
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  const pauseDemos = () => dialog.querySelectorAll('video').forEach((video) => video.pause());
  dialog.addEventListener('close', () => {
    pauseDemos();
    trigger.focus();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseDemos();
  });
}
