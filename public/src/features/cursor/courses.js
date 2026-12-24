import { TAU, starAt } from './geometry.js';

export const start = { x: 92, y: 328 };
export const dockRadius = 38;

// Signed period in seconds; phase in clock degrees, measured from the right.
function rotor(x, y, orbit, phase, period, r = 23) {
  return { x, y, orbit, phase: phase * TAU / 360, speed: TAU / period, r };
}
function pin(x, y, r = 20) {
  return { x, y, orbit: 0, phase: 0, speed: 0, r };
}
function course(name, hint, stars, mines) {
  return { name, hint, stars: stars.map(starAt), mines };
}

// Stars are listed in a suggested order, not a required one.
export const courses = [
  course('Calibration Bench', 'Shed inside a ring, away from its rim.', [
    [172, 456], [259, 171], [476, 99], [692, 193], [789, 462], [474, 421], [462, 277],
  ], [
    rotor(288, 201, 118, -31, 10),
    rotor(719, 225, 137, 12, -11),
    rotor(501, 450, 132, 127, 12),
    pin(306, 386), pin(526, 211), pin(761, 549),
  ]),
  course('Orbit Rings', 'Wait inside each ring for a gap.', [
    [226, 159], [241, 455], [452, 322], [683, 456], [792, 309], [664, 150], [447, 101],
  ], [
    rotor(258, 183, 123, 85, -7.8),
    rotor(274, 478, 126, -58, 8.2),
    rotor(686, 185, 131, -17, 8.8),
    rotor(707, 482, 115, 142, -7.4),
    pin(470, 207), pin(497, 464), pin(365, 325), pin(868, 215),
  ]),
  course('Twin Gears', 'Shed before switching gears. Follow a mine through.', [
    [174, 104], [317, 266], [264, 466], [484, 423], [707, 447], [650, 229], [536, 95],
  ], [
    rotor(344, 329, 163, 243, 8.8), rotor(344, 329, 163, 63, 8.8),
    rotor(676, 329, 163, 308, -8.8), rotor(676, 329, 163, 128, -8.8),
    rotor(509, 126, 73, 52, 6.6, 19),
    pin(245, 285), pin(386, 379), pin(640, 385), pin(774, 278), pin(507, 533),
  ]),
  course('Pinwheel Vault', 'Slip in behind a mine. Shed in the pocket.', [
    [245, 313], [387, 123], [702, 159], [773, 377], [544, 459], [282, 466], [464, 294],
  ], [
    rotor(283, 316, 96, 257, -6.2),
    rotor(403, 151, 100, 73, 6.9),
    rotor(697, 170, 117, 340, -6.9),
    rotor(755, 403, 118, 101, 7.1),
    rotor(534, 487, 118, 218, -6.4),
    rotor(483, 307, 88, 303, 6, 20),
    pin(200, 156), pin(359, 555), pin(665, 225), pin(880, 285), pin(680, 575),
  ]),
  course('Clockwork Finale', 'Watch both hands. Shed by the central spindle.', [
    [202, 152], [237, 464], [443, 351], [738, 460], [784, 146], [473, 104], [487, 262],
  ], [
    rotor(509, 323, 253, -5, 10), rotor(509, 323, 253, 175, 10),
    rotor(509, 323, 130, 65, -6.8), rotor(509, 323, 130, 245, -6.8),
    rotor(226, 165, 99, 85, 5.9, 21), rotor(249, 485, 115, -35, -6.7),
    rotor(764, 160, 106, 205, -5.9, 21), rotor(761, 476, 114, 13, 6.7),
    pin(325, 300), pin(695, 320), pin(410, 170), pin(573, 503), pin(861, 307),
  ]),
];
