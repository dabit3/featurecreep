// Number the eyelets from pole to pole. The order is the flight path;
// the sign determines which way the thread crosses the fault.
function fault(order, rise) {
  return order.map(slot => {
    const y = .7 * (2 * (Math.abs(slot) - 1) / (order.length - 1) - 1);
    const x = -.02 - .036 * Math.cos(4.6 * y);
    return [x, y, Math.sign(slot) * rise];
  });
}

export const planets = [
  {
    name: 'Caelia', tilt: 0, color: [59, 127, 250], tip: 'Tap in gold or hold to aim.',
    // Original five stitches: fault center, height and half-rise, in planet radii.
    rows: [[.032, -.67, .075], [-.034, -.34, -.095], [-.056, 0, .105],
      [-.05, .34, -.087], [.012, .67, .064]],
  },
  {
    name: 'Dune', tilt: -.44, rows: fault([-5, 4, -3, 2, -1], .11),
    color: [255, 155, 63], ring: -.32, wind: .42, tip: 'Blue winds speed you up.',
  },
  {
    name: 'Brine', tilt: .52, rows: fault([3, 2, -4, 1, -5], .115),
    color: [44, 239, 191], tide: .16, tip: 'Follow the drifting arc.',
  },
  {
    name: 'Glacier', tilt: -.18, rows: fault([1, -6, -2, 5, 3, -4], .074),
    color: [129, 209, 255], guard: 'edge', tip: 'Avoid the red ice.',
  },
  {
    name: 'Vesper', tilt: .81, rows: fault([-6, -5, 4, 3, -2, -1], .20),
    color: [191, 118, 255], ring: .31, guard: 'edge', wind: .55, course: 'reverse',
    tip: 'Fly counterclockwise.',
  },
  {
    name: 'Cinder', tilt: -.68, rows: fault([3, -4, -2, 5, 1, -6], .20),
    color: [249, 65, 40], guard: 'pulse', tide: .12, tip: 'Flares pinch the gold arc.',
  },
  {
    name: 'Verdant', tilt: .29, rows: fault([-1, 3, -5, 7, -6, 4, -2], .175),
    color: [106, 222, 86], guard: 'sweep', course: 'alternate', tip: 'Each stitch flips your orbit.',
  },
  {
    name: 'Pearl', tilt: -.91, rows: fault([7, -1, 6, -2, 5, -3, 4], .185),
    color: [255, 213, 185], ring: -.58, guard: 'pulse', course: 'reverse', tide: .19,
    tip: 'Track the tide in reverse.',
  },
  {
    name: 'Tempest', tilt: .64, rows: fault([4, -2, 6, -1, 7, -3, 5], .175),
    color: [82, 112, 255], guard: 'sweep', course: 'alternate', tide: .16, wind: .65,
    tip: 'Winds flip after each stitch.',
  },
  {
    name: 'Solstice', tilt: -.32, rows: fault([1, -8, 4, -5, -2, 7, -3, 6], .15),
    color: [255, 186, 53], ring: .14, guard: 'pulse', course: 'alternate', tide: .2, wind: .8,
    tip: 'Dodge flares as orbit flips.',
  },
];
