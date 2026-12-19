import { loadFeatures } from './features/registry.js';
import { renderHistory, setupHistory } from './history.js';

const dialog = document.querySelector('#history-dialog');
const trigger = document.querySelector('#history-trigger');
setupHistory(
  dialog,
  trigger,
  document.querySelector('#history-close'),
);

let snapshot = '';
let refreshing = false;
let hasShippedFeatures = false;
async function refreshHistory() {
  if (refreshing || document.hidden) return;
  refreshing = true;
  try {
    const features = await loadFeatures();
    hasShippedFeatures = features.some((feature) => feature.status === 'shipped');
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

const initialHistory = refreshHistory();
setInterval(refreshHistory, 15000);
trigger.addEventListener('click', refreshHistory);
document.addEventListener('visibilitychange', refreshHistory);
window.addEventListener('focus', refreshHistory);

// Temporary: delete this block and blank-canvas/ when the first feature ships.
initialHistory.then(() => {
  if (!hasShippedFeatures) {
    import('./blank-canvas/index.js').then(({ mountBlankCanvas }) => {
      mountBlankCanvas(document.querySelector('main'));
    }).catch(() => {
      // The title and history remain usable if the optional effect cannot load.
    });
  }
});
