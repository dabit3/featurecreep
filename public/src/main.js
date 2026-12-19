import { loadFeatures } from './features/registry.js';
import { renderHistory, setupHistory } from './history.js';
import { mountGalaxy } from './features/galaxy/index.js';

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

try { mountGalaxy(); } catch (error) {
  document.querySelector('#webgl-fallback').hidden = false;
  document.querySelector('#launch-label').textContent = 'WebGL unavailable';
  console.error('Galaxy initialization failed', error);
}
