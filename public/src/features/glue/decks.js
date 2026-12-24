// R robot, P pod, # open chute, v load-bearing vent.
export const decks = [
  {
    name: 'Peeling Rack', par: 3,
    tip: 'Reach the pod. Step one tile, drop the key one tile ahead.',
    rows: [
      'v#...#.',
      '..#.v..',
      '.R..#P.',
      '.v....#',
      '.#..v..',
    ],
  },
  {
    name: 'Gap Vault', par: 4,
    tip: 'Diagonal pads launch diagonally. Jump the divide.',
    rows: [
      '..v.#..',
      '.#..#P.',
      '....#.v',
      'v...#..',
      '.R..#v.',
    ],
  },
  {
    name: 'Chute Drop', par: 4,
    tip: 'Drop keys down the chutes to keep the deck clear.',
    rows: [
      'v..R...',
      '.#..#.v',
      '..#.#..',
      '.#.##..',
      'v.#.P..',
    ],
  },
  {
    name: 'Side Entrance', par: 5,
    tip: 'The pod catches landings, not flyovers.',
    rows: [
      '.P.#.v.',
      '.#....#',
      '..v.#R.',
      '.#...#.',
      '#..#..v',
    ],
  },
  {
    name: 'Chain Launch', par: 5,
    tip: 'Land on a second pad to turn in mid-flight.',
    rows: [
      '..v.#.P',
      '....##.',
      'R..#.#.',
      '.#...#v',
      'v....#.',
    ],
  },
  {
    name: 'Split Shift', par: 6,
    tip: 'A launch can put your next pad in reach.',
    rows: [
      '.#.#P..',
      '..#.##v',
      '.R..#..',
      '..v#.#.',
      '#.#...v',
    ],
  },
  {
    name: 'Twin Bays', par: 7,
    tip: 'Spend a key going away from the pod first.',
    rows: [
      'v.#..#.',
      '.##.#R.',
      '.#.#...',
      '.##..#.',
      'P.#.v..',
    ],
  },
  {
    name: 'Last Adhesive', par: 8,
    tip: 'Every key counts. Leave a pad for the final jump.',
    rows: [
      '..R.#.v',
      '..#.##.',
      'v..#.#.',
      '.#.###.',
      '....#.P',
    ],
  },
];
