// Metres in scan space: origin at the back left corner, +y towards the camera.
// Each fixture is [kind, x, y, width, depth] on the corresponding cutaway.
export const jobs = [
  {
    name: 'Sunbeam Studio', address: '3A', art: 'sunbeam', seconds: 60,
    width: 9.2, depth: 6.5, door: 6.1, gap: 1.44, start: [3.9, 4.55],
    fixtures: [
      ['kitchen', 0, 0, 4.42, 0.78],
      ['island', 0.7, 1.47, 2.15, 0.85],
      ['plant', 0, 2.95, 0.66, 0.66],
      ['boxes', 0, 5.12, 1.5, 1.38],
      ['desk', 7.58, 0, 1.62, 1.68],
      ['shelf', 8.67, 2.45, 0.53, 2.06],
      ['plant', 8.32, 4.7, 0.88, 0.88],
      ['boxes', 7.25, 5.65, 1.95, 0.85],
    ],
  },
  {
    name: 'Split Level', address: '8B', art: 'split', seconds: 75,
    width: 10.2, depth: 9.2, door: 2.1, gap: 1.22, start: [3.24, 6.83],
    fixtures: [
      ['plant', 0, 0, 0.74, 0.74],
      ['desk', 0, 2.52, 1.34, 1.98],
      ['divider', 0, 4.5, 5.4, 0.38],
      ['shelf', 0, 4.88, 0.56, 2.02],
      ['boxes', 0, 7.88, 1.6, 1.32],
      ['boxes', 4.64, 4.88, 0.76, 0.78],
      ['kitchen', 5.74, 0, 4.46, 0.78],
      ['plant', 9.44, 3.6, 0.76, 0.76],
      ['shelf', 9.64, 4.36, 0.56, 2.8],
      ['boxes', 8.96, 7.86, 1.24, 1.34],
    ],
  },
  {
    name: 'The Dogleg', address: '12C', art: 'dogleg', seconds: 90,
    width: 11.2, depth: 9.4, door: 8.8, gap: 1.08, start: [7.83, 7.17],
    fixtures: [
      ['plant', 0, 0, 0.88, 0.88],
      ['kitchen', 1.12, 0, 4.28, 0.74],
      ['shelf', 0, 2.52, 0.52, 2.53],
      ['boxes', 0, 8.08, 1.32, 1.32],
      ['divider', 5.4, 0, 0.36, 1.48],
      ['divider', 5.4, 2.88, 0.36, 2.12],
      ['divider', 5.4, 5, 5.8, 0.36],
      ['desk', 9.72, 0, 1.48, 1.55],
      ['plant', 10.34, 4.14, 0.86, 0.86],
      ['boxes', 5.4, 5.36, 1.24, 0.84],
      ['shelf', 10.64, 5.36, 0.56, 2.38],
      ['boxes', 9.6, 8.12, 1.6, 1.28],
      ['plant', 4.08, 8.55, 0.85, 0.85],
    ],
  },
];

export function measuredStudio(cm) {
  if (!Number.isInteger(cm) || cm < 93 || cm > 170) throw new RangeError('Door width must be 93–170 cm');
  return { ...jobs[0], name: 'Your doorway', address: '3B', gap: cm / 100, measured: true };
}
