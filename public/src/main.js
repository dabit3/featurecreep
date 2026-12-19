import { features } from './features/registry.js';
import { renderHistory, setupHistory } from './history.js';

renderHistory(features, document.querySelector('#history-entries'), document.querySelector('#feature-count'));
setupHistory(
  document.querySelector('#history-dialog'),
  document.querySelector('#history-trigger'),
  document.querySelector('#history-close'),
);

// Temporary: delete this block and blank-canvas/ when the first feature ships.
if (features.length === 0) {
  import('./blank-canvas/index.js').then(({ mountBlankCanvas }) => {
    mountBlankCanvas(document.querySelector('main'));
  }).catch(() => {
    // The title and history remain usable if the optional effect cannot load.
  });
}
