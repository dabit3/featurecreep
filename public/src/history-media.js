/** Media is optional: a bad attachment must never hide the feature itself. */
function mediaUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const local = value.startsWith('/media/');
    const url = new URL(value, 'https://featurecreep.invalid');
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (local) return url.pathname.startsWith('/media/') ? `${url.pathname}${url.search}${url.hash}` : null;
    return value.startsWith('https://') ? url.href : null;
  } catch { return null; }
}

export function getFeatureMedia(feature) {
  if (!['shipped', 'baseline'].includes(feature.status)) return { screenshots: [], video: null };
  const screenshots = (Array.isArray(feature.screenshots) ? feature.screenshots : [])
    .flatMap((shot) => {
      const src = mediaUrl(shot?.src);
      return src && typeof shot.alt === 'string' && shot.alt.trim()
        ? [{ src, alt: shot.alt }] : [];
    });
  const src = mediaUrl(feature.video?.src);
  const video = src ? { src, poster: mediaUrl(feature.video.poster),
    caption: typeof feature.video.caption === 'string' ? feature.video.caption : '' } : null;
  return { screenshots, video };
}

function externalLink(src, text) {
  const link = document.createElement('a');
  link.href = src;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = text;
  return link;
}

export function renderFeatureMedia(feature, open = false) {
  const { screenshots, video } = getFeatureMedia(feature);
  if (!screenshots.length && !video) return null;
  const details = document.createElement('details');
  details.className = 'feature-media';
  details.dataset.featureId = feature.id;
  details.dataset.section = 'media';
  const summary = document.createElement('summary');
  const labels = [];
  if (screenshots.length) labels.push(`${screenshots.length} screenshot${screenshots.length === 1 ? '' : 's'}`);
  if (video) labels.push('1 video demo');
  summary.textContent = `View ${feature.status === 'baseline' ? 'starting state' : 'gameplay'} · ${labels.join(' · ')}`;
  details.append(summary);

  let mounted = false;
  function reveal() {
    if (!details.open) {
      details.querySelector('video')?.pause();
      return;
    }
    if (mounted) return;
    mounted = true;
    if (screenshots.length) {
      const gallery = document.createElement('div');
      gallery.className = 'feature-screenshots';
      screenshots.forEach((shot, index) => {
        const link = externalLink(shot.src, '');
        link.setAttribute('aria-label', `Open screenshot ${index + 1}: ${shot.alt} (new tab)`);
        const image = document.createElement('img');
        image.src = shot.src;
        image.alt = shot.alt;
        image.loading = 'lazy';
        image.decoding = 'async';
        link.append(image);
        gallery.append(link);
      });
      details.append(gallery);
    }
    if (video) {
      const figure = document.createElement('figure');
      figure.className = 'feature-demo';
      const player = document.createElement('video');
      player.src = video.src;
      player.controls = true;
      player.playsInline = true;
      player.preload = 'none';
      player.setAttribute('aria-label', `${feature.title} gameplay demo`);
      if (video.poster) player.poster = video.poster;
      figure.append(player);
      if (video.caption) {
        const caption = document.createElement('figcaption');
        caption.textContent = video.caption;
        figure.append(caption);
      }
      figure.append(externalLink(video.src, 'Open video demo ↗'));
      details.append(figure);
    }
  }
  details.addEventListener('toggle', reveal);
  details.open = open;
  if (open) reveal();
  return details;
}
