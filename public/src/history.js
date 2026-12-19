/** History only displays shipped features. Suggestion ingestion lives elsewhere. */
export function renderHistory(features, container, count) {
  count.textContent = String(features.length).padStart(2, '0');
  if (!features.length) return;

  const entries = [...features].reverse().map((feature) => {
    const entry = document.createElement('article');
    entry.className = 'feature-entry';
    const time = document.createElement('time');
    time.dateTime = feature.shippedAt;
    time.textContent = new Intl.DateTimeFormat('en', {
      month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
    }).format(new Date(feature.shippedAt));
    const title = document.createElement('h3');
    title.textContent = feature.title;
    const description = document.createElement('p');
    description.textContent = feature.description;
    entry.append(time, title, description);

    // Treat registry text as text, never HTML; only link to public X suggestions.
    if (feature.sourceUrl) {
      try {
        const url = new URL(feature.sourceUrl);
        if (url.protocol === 'https:' && ['x.com', 'twitter.com'].includes(url.hostname)) {
          const link = document.createElement('a');
          link.className = 'feature-source';
          link.href = url.href;
          link.textContent = 'Original suggestion ↗';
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
  dialog.addEventListener('close', () => trigger.focus());
}
