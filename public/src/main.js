import { features } from './features/registry.js';
import { renderHistory, setupHistory } from './history.js';

renderHistory(features, document.querySelector('#history-entries'), document.querySelector('#feature-count'));
setupHistory(
  document.querySelector('#history-dialog'),
  document.querySelector('#history-trigger'),
  document.querySelector('#history-close'),
);
