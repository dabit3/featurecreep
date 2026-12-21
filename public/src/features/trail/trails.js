// Coordinates on each diorama: trailhead, six footfalls, cottage threshold.
// Half steps keep the walk on the winding path between adjacent prints.
const woods = [
  {
    id: 'fern', name: 'Fern Hollow',
    wide: [
      [96, 286], [146, 267], [201, 248], [262, 240], [324, 246],
      [380, 269], [426, 320], [470, 362], [535, 394], [597, 400],
      [668, 385], [728, 352], [777, 317], [803, 275],
    ],
    tall: [
      [126, 812], [182, 749], [260, 698], [341, 646], [401, 569],
      [391, 506], [314, 460], [219, 437], [140, 400], [144, 339],
      [203, 293], [271, 279], [333, 295], [376, 266],
    ],
  },
  {
    id: 'maple', name: 'Maple Crossing',
    wide: [
      [114, 399], [179, 378], [230, 330], [268, 275], [324, 222],
      [385, 206], [461, 218], [527, 250], [592, 302], [625, 339],
      [685, 354], [737, 336], [779, 314], [793, 282],
    ],
    tall: [
      [438, 826], [365, 790], [253, 761], [166, 716], [103, 645],
      [100, 581], [168, 527], [271, 482], [367, 444], [412, 396],
      [395, 353], [344, 330], [282, 313], [280, 258],
    ],
  },
  {
    id: 'bells', name: 'Bluebell Falls',
    wide: [
      [301, 441], [304, 390], [247, 344], [188, 313], [160, 259],
      [204, 222], [276, 195], [344, 201], [398, 248], [446, 299],
      [497, 329], [552, 340], [609, 320], [657, 266],
    ],
    tall: [
      [421, 821], [361, 778], [278, 752], [208, 726], [145, 684],
      [111, 625], [131, 555], [198, 507], [289, 473], [366, 444],
      [412, 384], [382, 340], [325, 306], [380, 262],
    ],
  },
  {
    id: 'frost', name: 'Frostpine Pass',
    wide: [
      [117, 388], [182, 382], [252, 401], [320, 411], [387, 390],
      [433, 352], [453, 293], [480, 239], [529, 221], [583, 242],
      [616, 291], [677, 313], [728, 293], [772, 261],
    ],
    tall: [
      [122, 821], [154, 760], [220, 716], [315, 662], [392, 594],
      [399, 528], [337, 478], [249, 453], [166, 424], [134, 374],
      [174, 328], [245, 335], [296, 389], [365, 349],
    ],
  },
];

export const dayNumber = (date = new Date()) => Math.floor(date.getTime() / 86400000);

export function dailyTrail(day = dayNumber()) {
  const wood = woods[((day % woods.length) + woods.length) % woods.length];
  let seed = day;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const flipped = Boolean(Math.floor(day / woods.length) & 1);
  const path = (points, width) => points.map(([x, y], i) => {
    if (i && i < points.length - 1) {
      x += (random() - 0.5) * 18;
      y += (random() - 0.5) * 20;
    }
    return { x: flipped ? width - x : x, y };
  });
  const sizes = [0.76, 1.34, 1.16, 0.84, 1.36, 0.78];
  for (let i = 0; i < sizes.length; i += 2) {
    if (random() < 0.5) [sizes[i], sizes[i + 1]] = [sizes[i + 1], sizes[i]];
  }
  return {
    id: wood.id, name: wood.name, day, flipped, sizes,
    wide: path(wood.wide, 1000), tall: path(wood.tall, 560),
    // A gust sets the starting direction of each flap; a clap reverses it.
    winds: [[false, false, random() < 0.5], [false, random() < 0.5, false]],
  };
}

export function onPath(path, progress) {
  const t = Math.max(0, Math.min(path.length - 1, progress * 2));
  const i = Math.floor(t);
  const a = path[i];
  const b = path[i + 1] || a;
  return { x: a.x + (b.x - a.x) * (t - i), y: a.y + (b.y - a.y) * (t - i) };
}
