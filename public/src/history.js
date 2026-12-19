import { renderFeatureMedia } from './history-media.js';

/** Active builds come first; only shipped features count toward the version. */
export function orderHistory(features) {
  const rank = { in_progress: 0, shipped: 1, baseline: 2 };
  return [...features].reverse().sort((a, b) => {
    if (a.status !== b.status) return rank[a.status] - rank[b.status];
    if (a.status === 'in_progress') return Date.parse(b.startedAt) - Date.parse(a.startedAt);
    return b.version.localeCompare(a.version, 'en', { numeric: true });
  });
}

export function renderHistory(features, container, count, progress, version) {
  const ordered = orderHistory(features);
  const shipped = ordered.filter((feature) => feature.status === 'shipped');
  count.textContent = String(shipped.length).padStart(2, '0');
  progress.hidden = !features.some((feature) => feature.status === 'in_progress');
  version.textContent = shipped[0]?.version ?? 'v0.0.0';
  const expanded = new Set([...container.querySelectorAll('details[open]')]
    .map((details) => `${details.dataset.featureId}:${details.dataset.section}`));
  container.querySelectorAll('video').forEach((video) => video.pause());
  if (!features.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-history';
    const cross = document.createElement('span');
    cross.className = 'empty-cross';
    cross.setAttribute('aria-hidden', 'true');
    cross.textContent = '+';
    const message = document.createElement('span');
    message.textContent = 'No features have been added yet.';
    empty.append(cross, message);
    container.replaceChildren(empty);
    return;
  }

  const entries = ordered.map((feature) => {
    const pending = feature.status === 'in_progress';
    const baseline = feature.status === 'baseline';
    const entry = document.createElement('article');
    entry.className = `feature-entry${pending ? ' feature-entry-pending' : ''}`;
    const meta = document.createElement('div');
    meta.className = 'feature-meta';
    const status = document.createElement('span');
    status.className = pending ? 'feature-status' : 'feature-version';
    status.textContent = pending ? 'In progress' : `${feature.version}${baseline ? ' · Starting state' : ''}`;
    const time = document.createElement('time');
    time.dateTime = baseline ? feature.capturedAt : pending ? feature.startedAt : feature.shippedAt;
    time.textContent = `${pending ? 'Started ' : ''}${new Intl.DateTimeFormat('en', {
      month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
    }).format(new Date(time.dateTime))}`;
    meta.append(status, time);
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
      summary.textContent = 'View feature prompt';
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
          link.textContent = baseline ? 'View announcement ↗' : 'View original tweet ↗';
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          entry.append(link);
        }
      } catch { /* An invalid optional link should not hide a shipped feature. */ }
    }
    return entry;
  });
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
