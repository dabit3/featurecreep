import { planets } from './planets.js';

const scoresKey = 'stitch-the-planet:scores';
const endingsKey = 'stitch-the-planet:endings';

export class Journey {
  scores = [];
  endings = new Set();

  constructor() {
    this.refresh();
  }

  refresh() {
    try {
      const saved = localStorage.getItem(endingsKey)?.split(',') ?? [];
      for (const name of saved) if (name === 'core' || name === 'escape') this.endings.add(name);
      const scores = JSON.parse(localStorage.getItem(scoresKey));
      if (!Array.isArray(scores)) return;
      // Only the contiguous run of completed planets unlocks another flight.
      for (const [i, score] of scores.slice(0, planets.length).entries()) {
        if (!Number.isInteger(score) || score < 0 || score > 100) break;
        this.scores[i] = Math.max(this.scores[i] ?? 0, score);
      }
    } catch { /* Storage may be disabled or unreadable. */ }
  }

  finish({ level, accuracy, ending }) {
    this.refresh();
    this.endings.add(ending);
    this.scores[level] = Math.max(this.scores[level] ?? 0, accuracy);
    try {
      localStorage.setItem(scoresKey, JSON.stringify(this.scores));
      localStorage.setItem(endingsKey, [...this.endings].join(','));
    } catch { /* Private play still unlocks planets until reload. */ }
  }
}
