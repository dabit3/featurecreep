import { loadFeatures } from './features/registry.js';
import { renderHistory, setupHistory } from './history.js';
import { gameForUrl } from './features/games.js';

const dialog = document.querySelector('#history-dialog');
const trigger = document.querySelector('#history-trigger');
setupHistory(
  dialog,
  trigger,
  document.querySelector('#history-close'),
);

let snapshot = '';
let refreshing = false;
async function refreshHistory() {
  if (refreshing || document.hidden) return;
  refreshing = true;
  try {
    const features = await loadFeatures();
    const next = JSON.stringify(features);
    if (next !== snapshot) {
      renderHistory(features, document.querySelector('#history-entries'),
        document.querySelector('#feature-count'), document.querySelector('#history-progress'),
        document.querySelector('#version-label'));
      snapshot = next;
    }
  } catch {
    // Retain the last good history during an outage, then retry automatically.
  } finally {
    refreshing = false;
  }
}

refreshHistory();
setInterval(refreshHistory, 15000);
trigger.addEventListener('click', refreshHistory);
document.addEventListener('visibilitychange', refreshHistory);
window.addEventListener('focus', refreshHistory);

const game = gameForUrl(location);
const night = game === 'night-shift';
const gravity = game === 'gravity-day-job';
const rewind = game === 'rewind-the-room';
const games = document.querySelector('#games-menu');
const section = document.querySelector(rewind ? '#rewind-game' : gravity ? '#gravity-game' : night ? '#night-game' : '#main');
section.hidden = false;
if (night || gravity || rewind) {
  const button = section.querySelector('.games-button');
  games.querySelector('[data-game="' + game + '"]').setAttribute('aria-current', 'page');
  button.addEventListener('click', () => {
    const { left, bottom } = button.getBoundingClientRect();
    games.showModal();
    games.style.left = Math.max(0, Math.min(left, innerWidth - games.offsetWidth - 8)) + 'px';
    games.style.top = bottom + 6 + 'px';
    button.setAttribute('aria-expanded', 'true');
  });
  games.addEventListener('close', () => button.setAttribute('aria-expanded', 'false'));
  games.addEventListener('click', event => {
    if (event.target === games || event.target.closest('[aria-current]')) {
      event.preventDefault();
      games.close();
    }
  });
  window.addEventListener('resize', () => games.close());
  window.addEventListener('hashchange', () => {
    if (gameForUrl(location) === 'irl-spaces') location.reload();
  });
}
try {
  if (!rewind) {
    document.title = (gravity ? 'Gravity Day Job' : night ? 'Night Shift' : game === 'marsbound' ? 'Marsbound' : 'IRL Spaces') + ' · FeatureCreep';
    document.querySelector('link[rel="icon"]').href = new URL(gravity ? './features/gravity/art/bell.svg' : '../favicon.svg', import.meta.url).href;
  }
  if (rewind) {
    const { mountRewind } = await import('./features/rewind/index.js');
    await mountRewind(section);
  } else if (gravity) {
    const { mountGravity } = await import('./features/gravity/index.js');
    await mountGravity();
  } else if (night) {
    const { mountWarehouse } = await import('./features/warehouse/index.js');
    mountWarehouse();
  } else {
    const { mountGalaxy } = await import('./features/galaxy/index.js');
    mountGalaxy(game === 'irl-spaces');
  }
} catch (error) {
  document.querySelector(rewind ? '#rewind-fallback' : gravity ? '#gravity-fallback' : night ? '#shift-fallback' : '#webgl-fallback').hidden = false;
  if (!night && !gravity && !rewind) document.querySelector('#launch-label').textContent = 'WebGL unavailable';
  console.error('Game initialization failed', error);
}
