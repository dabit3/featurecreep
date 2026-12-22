const TAU = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

// Coordinates are hundredths of standing height, with the floor at y = 0.
// Each half of the stride drives one leg and the opposite arm.
// Knee, ankle, toe angle, elbow, wrist.
const stride = [
  [11, -25, 20, -6, 0, -20, -70, -31, -53],
  [12, -22, -2.5, -6, 0, -16, -57, -20, -39],
  [-3, -23, -25, -9, .48, -3, -53, 8, -39],
  [-13, -26, -37, -16, 1, 20, -56, 37, -64],
  [-13, -21, -37, -22, 1.38, 26, -54, 43, -56],
  [1, -18, -22, -25, 1.35, 19, -47, 37, -46],
  [18, -33, -2, -19, 1.1, 16, -52, 33, -43],
  [18, -35, 22, -12, .37, -16, -65, -25, -49],
];

function strideAt(phase) {
  const n = stride.length, time = (phase % 1) * n;
  const i = Math.floor(time), next = (i + 1) % n;
  const t = time - i, u = 1 - t;
  const a = stride[(i + n - 1) % n], b = stride[i];
  const c = stride[next], d = stride[(next + 1) % n];
  // Cubic tangents except for the planted ankle, which tracks the floor.
  return b.map((v, j) => {
    const start = j === 2 && i <= 2 ? -180 / n : .5 * (c[j] - a[j]);
    const end = j === 2 && next <= 2 ? -180 / n : .5 * (d[j] - v);
    return mix(v, c[j], smooth(t)) + t * u * (u * start - t * end);
  });
}

// Hip, shoulder, rear and front legs, rear and front arms.
function run(phase, carrying) {
  const a = strideAt(phase), b = strideAt(phase + .5);
  const beat = Math.sin(2 * TAU * phase);
  const rise = 4.2 * beat, sway = .7 * Math.sin(TAU * phase);
  const arms = carrying
    ? [-27 + sway, -87 + .7 * rise, -22 + sway, -111, 27 + sway, -87 + .7 * rise, 22 + sway, -111]
    : [...a.slice(5), ...b.slice(5)];
  return [-5, -46 + rise, carrying ? 0 : 8 + beat, -71 + rise,
    ...b.slice(0, 5), ...a.slice(0, 5), ...arms];
}

const ready = run(0, false), raised = run(0, true);
const brace = [-10,-23, -2,-40, -15,-7,-37,-7,1.3, 12,-24,14,-6,0, -19,-34,-26,-18, 13,-32,19,-44];
const gestures = {
  peel: [
    [0, ready],
    [.18, [-6,-38, 10,-62, -17,-19,-36,-6,.85, 16,-22,20,-6,0, -15,-55,-30,-43, 30,-57,43,-72]],
    [.49, [7,-48, 14,-74, -12,-26,-24,-6,.8, 17,-27,20,-6,0, -14,-70,-31,-80, 38,-89,34,-112]],
    [.67, [6,-49, 10,-76, -10,-26,-22,-6,.8, 16,-28,20,-6,0, -17,-82,-22,-102, 35,-90,32,-114]],
    [.85, [-5,-42, -4,-69, -12,-22,-26,-6,.25, 14,-25,20,-6,0, -28,-84,-25,-104, 22,-85,18,-106]],
    [1, raised],
  ],
  push: [
    [0, brace],
    [.23, [-12,-36, -4,-62, -18,-20,-36,-6,.18, 13,-23,20,-6,0, -10,-43,3,-31, 20,-51,38,-49]],
    [.56, [2,-33, 22,-51, -18,-21,-36,-6,.92, 24,-26,20,-6,0, 36,-37,60,-37, 45,-52,61,-54]],
    [.74, [1,-35, 19,-54, -19,-22,-36,-6,.9, 24,-27,20,-6,0, 35,-38,59,-38, 44,-53,61,-55]],
    [.88, [-6,-40, 7,-63, -15,-20,-36,-6,.85, 16,-24,20,-6,0, 0,-45,8,-29, 27,-56,43,-55]],
    [1, brace],
  ],
  place: [
    [0, raised],
    [.24, [-3,-41, 15,-62, -15,-20,-36,-6,1, 17,-25,20,-6,0, -12,-68,-29,-80, 40,-71,47,-92]],
    [.46, [-4,-29, 17,-47, -15,-11,-36,-6,1.25, 17,-26,20,-6,0, -6,-39,-25,-32, 42,-46,57,-37]],
    [.68, [-6,-24, 16,-38, -14,-7,-36,-6,1.3, 16,-26,20,-6,0, -9,-33,-20,-19, 38,-33,42,-14]],
    [.8, [-5,-26, 16,-40, -14,-7,-36,-6,1.3, 16,-26,20,-6,0, -9,-35,-20,-21, 38,-34,42,-14]],
    [1, brace],
  ],
};

function iconPose(pose, phase, progress) {
  if (pose === 'brace') return brace;
  if (pose === 'walk' || pose === 'carry') return run(phase, pose === 'carry');
  const keys = gestures[pose];
  if (keys) {
    for (let i = 1; i < keys.length; i++) {
      const [start, a] = keys[i - 1], [end, b] = keys[i];
      if (progress <= end) {
        const t = smooth((progress - start) / (end - start));
        return a.map((v, j) => mix(v, b[j], t));
      }
    }
    return keys.at(-1)[1];
  }
  const p = ready.slice(), breath = Math.sin(TAU * phase);
  p[1] += .6 * breath;
  p[2] += 1.2 * breath;
  p[3] += 1.3 * breath;
  p[17] -= 2 * breath;
  p[21] += 2 * breath;
  return p;
}

function runner(c, p) {
  const [hx, hy, sx, sy] = p;
  const body = new Path2D(), limbs = new Path2D();
  const reach = Math.min(1, Math.max(0, (sy - p[21]) / 32));
  body.arc(sx + (.56 * (sx - hx) + 1) * (1 - reach), sy - 19.6, 9.2, 0, TAU);
  body.closePath();
  body.moveTo(hx + 5, hy + 5);
  body.lineTo(hx - 5, hy + 5);
  body.quadraticCurveTo(hx - 11, hy + 5, hx - 11, hy - 1);
  body.lineTo(sx - 11, sy);
  body.quadraticCurveTo(sx - 11, sy - 5, sx - 6, sy - 5);
  body.lineTo(sx + 6, sy - 5);
  body.quadraticCurveTo(sx + 11, sy - 5, sx + 11, sy);
  body.lineTo(hx + 11, hy);
  body.quadraticCurveTo(hx + 11, hy + 5, hx + 5, hy + 5);
  body.closePath();
  const hip = Math.max(-4, Math.min(4, (p[11] - p[6]) / 12));
  const shoulder = Math.max(-6, Math.min(6, (p[18] - p[14]) / 5));
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1, k = 4 + i * 5, e = 14 + i * 4;
    const ax = p[k + 2], angle = Math.max(0, p[k + 4]);
    const toe = 1.5 * Math.sin(angle);
    const ay = Math.min(p[k + 3], -6.3 - toe);
    limbs.moveTo(hx + side * hip, hy);
    limbs.lineTo(p[k], p[k + 1]);
    limbs.lineTo(ax, ay);
    limbs.lineTo(ax + 3 * Math.cos(angle), ay + toe);
    limbs.moveTo(sx + side * shoulder, sy);
    limbs.lineTo(p[e], p[e + 1]);
    limbs.lineTo(p[e + 2], p[e + 3]);
  }
  const light = c.createLinearGradient(0, sy - 30, 0, 0);
  light.addColorStop(0, '#dbffe4');
  light.addColorStop(.46, '#aeffcd');
  light.addColorStop(1, '#7afdb8');
  c.setLineDash([]);
  c.lineCap = 'round';
  // Outline the whole figure before inking the joints.
  c.lineWidth = 2.4;
  c.strokeStyle = '#00bc78';
  c.stroke(body);
  c.lineWidth = 12.6;
  c.stroke(limbs);
  c.fillStyle = c.strokeStyle = light;
  c.fill(body);
  c.lineWidth = 10.2;
  c.stroke(limbs);
}

// Resting arm angles (upper, lower; first near, then far), cut and profile.
const cast = [
  {
    cloth: ['#ffdd9b','#bb8b5b','#63513b','#272923','#756f58'], width: 1, lean: .065,
    rest: [-.58,.67,.14,.36], swing: .46, stance: 6.5,
    coat: 'M-5 -34L3 -34 8 -29 10 -21 9 -13 12 15 7 16 6 10 4 17 -12 15 -9 0 -10 -25Q-10 -30 -5 -34Z',
    detail: 'M-6 -35L3 -35 7 -30 4 -28 8 -26 6 -15 3 -27Z M-10 -10L9 -11 9 -9 -10 -8Z M-6 -5L2 -8 -3 -3Z',
    folds: 'M-7 -30L-6 -34 3 -29 -4 -31Z M-9 -9L5 -10 -4 -8Z M4 -8L6 12 4 17Z',
    hair: 'M-4 5Q-7 0 -6 -4L-7 -5Q-4 -5 -2 -7Q3 -9 5 -6L5 -4Q3 -3 1 -4L-1 0 -2 0 -2 4Z',
  },
  {
    cloth: ['#ffd895','#cb6b3b','#6f3524','#301f1d','#735948'], width: .93, lean: .025,
    rest: [.04,.86,.22,.35], swing: .54, stance: 4,
    coat: 'M-6 -32Q1 -36 6 -30L10 -22 7 -13 8 -9Q13 0 16 19Q2 23 -18 18L-13 6 -8 -11 -9 -26Z',
    detail: 'M-8 -31L3 -36 8 -33 3 -29 6 -20 2 -25Z M-9 -12L8 -13 8 -10 -9 -9Z M5 -10L12 18 9 19Z',
    folds: 'M-6 -32L3 -36 8 -33 2 -34Z M-7 -9L-13 17 -8 5Z M3 -10L6 19 9 20Z',
    hair: 'M5 -3Q-2 -5 -1 4L1 8Q-3 9 -10 6Q-7 2 -7 -3Q-5 -10 3 -7Q6 -6 5 -3Z',
  },
  {
    cloth: ['#ffdfad','#998362','#3c413a','#182022','#5a7667'], width: 1.16, lean: .11,
    rest: [-.65,-.19,-.65,-.51], swing: .4, stance: 7.5,
    coat: 'M-7 -32L3 -33Q11 -30 11 -18L12 0 10 4 -9 4 -11 0 -10 -24Q-11 -29 -7 -32Z',
    detail: 'M-7 -31L-5 -36 4 -36 6 -32 2 -27Z M5 -29L8 -1 7 -1Z M3 -22L10 -23 9 -20 4 -20Z',
    folds: 'M-7 -31L-5 -36 4 -36 6 -32 2 -31Z M-10 -6L-7 1 -10 0Z M3 -22L10 -23 5 -21Z',
    hair: 'M-5 4Q-8 0 -6 -4Q-7 -6 -4 -6Q-3 -9 0 -7Q3 -9 4 -6Q7 -6 5 -3L1 -4 -2 -1 -1 2 3 4 5 3 5 7Q0 9 -3 5Z',
  },
  {
    cloth: ['#fff0bf','#e4be85','#928060','#413b30','#86917a'], width: .87, lean: -.015,
    rest: [-.22,1.97,.66,-1.89], swing: .44, stance: 3.6,
    coat: 'M-4 -35L3 -34 8 -29 11 -22 7 -13 12 6 10 9 -13 6 -9 -9 -11 -26Q-10 -31 -4 -35Z',
    detail: 'M-7 -33Q-1 -30 4 -36L7 -33 3 -24Z M3 -25L9 7 7 6Z M-9 -10L3 -11 -9 -8Z',
    folds: 'M-7 -33Q-1 -30 4 -36L7 -33 2 -30Z M-10 -10L-6 -9 -12 4Z',
    hair: 'M5 -4Q-2 -3 -1 2L-3 6Q-7 4 -7 -1C-14 -1 -12 -10 -6 -7Q0 -10 5 -6Z',
  },
  {
    cloth: ['#ffe6ad','#d39954','#88552e','#30271e','#7c8063'], width: .99, lean: .145,
    rest: [-.3,.18,.16,.29], swing: .62, stance: 9,
    coat: 'M-7 -33L4 -32 10 -25 9 -9 11 -3 9 1 -10 2 -12 -3 -10 -10 -11 -24Q-10 -29 -7 -33Z',
    detail: 'M-8 -35L3 -34 6 -32 3 -27Z M3 -25L8 -3 7 -1Z M-11 -3L10 -4 9 1 -10 2Z',
    folds: 'M-8 -35L3 -34 6 -32 1 -32Z M-9 -7L0 -4 -6 -4Z M6 -12L9 -17 8 -12Z',
    hair: 'M-5 6L-7 3 -6 1Q-9 -7 -4 -7L-6 -9Q-1 -7 3 -8Q8 -8 6 -3L3 -4 0 -2 -2 1 -3 5Z',
  },
  {
    cloth: ['#fff8af','#ffda48','#ffaf13','#b45508','#f8bb25'], width: .98, lean: .055,
    rest: [0,0,.37,.52], swing: .55, stance: 8.5,
    coat: 'M-8 -32L3 -34 10 -27 9 -19 11 -11 10 -8 12 2 8 7 -11 6 -13 2 -11 -6 -12 -20Z',
    detail: 'M-8 -32Q-17 -30 -14 -19L-8 -22 5 -33 4 -36Z M5 -32L9 5 8 5Z M0 -3L6 -8 6 -6Z',
    folds: 'M-15 -22Q-16 -32 -6 -34L4 -36 5 -33 -9 -29Z M-11 -10L-8 -7 -3 -6Z M4 -1L10 -7 5 -4Z',
    hair: 'M5 -4Q1 -4 0 -1L-2 4 -5 5 -7 0Q-8 -4 -12 6Q-15 -4 -7 -5Q-2 -10 4 -6Z',
  },
];

const patterns = new Map();
function paint(c, d, color) {
  let path = patterns.get(d);
  if (!path) {
    path = new Path2D(d);
    patterns.set(d, path);
  }
  c.fillStyle = color;
  c.fill(path);
}

function textile(c, span, colors, slope = 0) {
  const g = c.createLinearGradient(-span, -23, span, -23 + slope);
  g.addColorStop(0, colors[2]);
  g.addColorStop(.07, colors[0]);
  g.addColorStop(.13, colors[1]);
  g.addColorStop(.32, colors[2]);
  g.addColorStop(.65, colors[3]);
  g.addColorStop(.88, colors[3]);
  g.addColorStop(1, colors[4]);
  return g;
}

const inks = new WeakMap();
function fabrics(c, index, facing) {
  let cache = inks.get(c);
  if (!cache) inks.set(c, cache = new Map());
  if (!cache.has(facing)) {
    const wool = ['#bd9969','#68523a','#2e2d28','#12191b','#365549'];
    const edge = c.createLinearGradient(-5 * facing, -5, 5 * facing, 0);
    edge.addColorStop(0, '#ffd491');
    edge.addColorStop(.62, '#7a644b');
    edge.addColorStop(1, '#416557');
    const shoe = c.createLinearGradient(6, -4, 5, -1.5);
    shoe.addColorStop(0, '#62513c');
    shoe.addColorStop(1, '#0b1112');
    const shared = {
      edge, shoe,
      pants: textile(c, 5.55 * facing, wool),
      cuff: textile(c, 4.65 * facing, wool),
      shade: textile(c, 5 * facing, ['#795c40','#4b382b','#262420','#0e1416','#203b34']),
      skirt: textile(c, 12 * facing, wool),
      face: textile(c, 6.35 * facing, ['#ffcd88','#ad6944','#593829','#291f1c','#887454']),
      hair: textile(c, 7 * facing, ['#b8824f','#715032','#2d241b','#151819','#395045']),
    };
    cache.set(facing, cast.map(person => ({
      ...shared,
      jacket: textile(c, 12 * facing, person.cloth, 1.2),
      sleeve: textile(c, 5.4 * facing, person.cloth),
    })));
  }
  return cache.get(facing)[index];
}

// Align a cut piece of cloth to a bone without stretching it sideways.
function panel(c, a, b, width, length, path, color) {
  const dx = b[0] - a[0], dy = b[1] - a[1], w = width / Math.hypot(dx, dy);
  c.save();
  c.transform(dy * w, -dx * w, dx / length, dy / length, a[0], a[1]);
  paint(c, path, color);
  c.restore();
}

function bend(a, b, length, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = dx * dx + dy * dy;
  const k = side * Math.sqrt(Math.max(1, length * length - d / 4) / d);
  return [a[0] + dx / 2 + dy * k, a[1] + dy / 2 - dx * k];
}

const ramp = t => smooth(Math.max(0, Math.min(1, t)));
// Alternate feet and hands in quarter turns: three contacts stay on the ladder.
const step = t => ramp(4 * t - 3);
const rung = t => 38 * (step(t) - t);

function shoe(pose, t, near, model) {
  if (pose === 'hurry') {
    const swing = ramp((t - .4) / .6);
    const bend = Math.sin(Math.PI * swing);
    const angle = .94 * bend;
    return [112 * (.2 - t + swing), -17 * bend - 7 * Math.sin(angle), angle];
  }
  if (pose === 'climb') {
    const lift = Math.sin(Math.PI * step(t));
    return [8 - 12 * lift, rung(t) - 3.9 * lift, .38 * lift];
  }
  if (pose !== 'walk') return [near ? -model.stance : model.stance, 0, 0];
  // A flat stance followed by a roll over the toe, then a swinging heel.
  const swing = ramp((t - .57) / .43);
  const angle = -.21 * (1 - ramp(t / .09)) + .82 * ramp((t - .39) / .18) - 1.03 * swing;
  const pivot = angle < 0 ? -3.7 : 10.2;
  return [
    74 * (.236 - t + swing) + pivot * (1 - Math.cos(angle)),
    -pivot * Math.sin(angle) - 4.1 * Math.sin(Math.PI * swing), angle,
  ];
}

function leg(c, hip, foot, near, width, fabric) {
  const [x, y, angle] = foot;
  const ankle = [x + 4 * Math.sin(angle), y - 4 * Math.cos(angle)];
  const knee = bend(hip, ankle, 23.7, 1);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  paint(c, 'M-3.8 -7H3L4 -4 9 -2.6Q10.5 -2 10.2 0H1L0 -1 -1 0H-3.7Z', near ? fabric.shoe : '#0b1112');
  c.restore();
  panel(c, knee, ankle, width, 24,
    'M-4 -2Q-5 3 -4 11L-3.8 16 -4.4 20 -3.5 21 -4 23 3.6 24 4.6 23 3.8 21 4.3 19 4 10 4.7 0 3 -3Z',
    near ? fabric.cuff : fabric.shade);
  panel(c, hip, knee, width, 24,
    'M-6 -3Q-7 7 -4.2 18L-4.5 24 -3 26 4 25 5 23 4.5 21Q6 9 6 -3Z',
    near ? fabric.pants : fabric.shade);
}

function arm(c, s, t, near, pose, model, fabric) {
  const rescue = model === cast[5], width = model.width;
  const climb = pose === 'climb', wave = rescue && pose === 'idle' && near;
  let elbow, wrist;
  if (climb) {
    const grip = (t + .25) % 1;
    wrist = [15.5 - 6 * Math.sin(Math.PI * step(grip)), -64 + rung(grip)];
    elbow = bend(s, wrist, 16.5, -1);
  } else if (pose === 'hurry') {
    const swing = Math.cos(TAU * t) * .93;
    elbow = [s[0] - 17 * Math.sin(swing), s[1] + 17 * Math.cos(swing)];
    wrist = [elbow[0] + 15 * Math.cos(swing), elbow[1] + 15 * Math.sin(swing)];
  } else if (wave) {
    const beat = Math.sin(TAU * t);
    elbow = [s[0] + 19 + 1.5 * beat, s[1] - 7 + beat];
    wrist = [elbow[0] + 9 * Math.sin(TAU * t - .6) + 2, elbow[1] - 16 + 1.7 * beat * beat];
  } else {
    const swing = -model.swing * Math.cos(TAU * t - .22);
    const a = pose === 'walk' ? -.13 + swing : model.rest[near ? 0 : 2];
    const b = pose === 'walk' ? .22 + .92 * swing - .1 * Math.sin(TAU * t) :
      model.rest[near ? 1 : 3] + .03 * Math.sin(TAU * t);
    elbow = [s[0] + 17 * Math.sin(a), s[1] + 17 * Math.cos(a)];
    wrist = [elbow[0] + 14 * Math.sin(b), elbow[1] + 14 * Math.cos(b)];
  }
  const cloth = near ? fabric.sleeve : rescue ? '#a9580b' : fabric.shade;
  const hand = climb ? [wrist[0] + 4.4, wrist[1] - 2.5] :
    [wrist[0] + (wrist[0] - elbow[0]) * .4, wrist[1] + (wrist[1] - elbow[1]) * .4];
  const pocket = pose === 'idle' && near && model === cast[0];
  if (!pocket) {
    panel(c, wrist, hand, 1, 6, wave
      ? 'M-2 -2L-2.7 5 -1.4 7 1 7 2.1 4 3.6 3 3.8 1 2 2 1.6 -2Z'
      : 'M-2 -2L-1.8 4 0 6 2 5 2.2 3 2.8 2 1.8 -2Z',
      wave ? '#ffd78b' : near ? '#945f3f' : '#553c29');
  }
  panel(c, elbow, wrist, width, 14, 'M-4 -1L-3.8 5 -3 11 -3.3 14 3.2 14 3 11 4.3 5 3.7 -1Z', cloth);
  panel(c, s, elbow, width, 17, 'M-5 0Q-4 -6 2 -4Q5 -3 5 3L4.4 11 5 13 4.1 18 0 20 -4 19 -4.7 14Z', cloth);
}

function visitor(c, kind, facing, pose, phase) {
  const rescue = kind === 'stranded', index = rescue ? 5 : kind, model = cast[index];
  const fabric = fabrics(c, index, facing), t = TAU * phase;
  const hurry = pose === 'hurry', walking = pose === 'walk' || hurry, climb = pose === 'climb';
  const other = (phase + .5) % 1, bob = Math.cos(2 * t - .7);
  const hip = [
    climb ? -9 : walking ? 0 : .8 * Math.sin(t),
    hurry ? -47 + 2.5 * bob : walking || climb ? (climb ? -47 : -50) + 1.2 * bob : -50.7,
  ];
  const sway = walking ? .035 + .02 * Math.sin(2 * t) : (rescue ? .05 : .015) * Math.sin(t);
  const lean = climb ? .13 : model.lean + sway + (hurry ? .18 : 0);
  const lift = walking ? 0 : .6 * Math.sin(t);
  const sx = hip[0] + 29 * Math.sin(lean), sy = hip[1] - 29 * Math.cos(lean) + lift;
  const width = model.width;
  arm(c, [sx + 2, sy], other, false, pose, model, fabric);
  leg(c, hip, shoe(pose, other, false, model), false, width, fabric);
  leg(c, hip, shoe(pose, phase, true, model), true, width, fabric);
  c.save();
  c.translate(hip[0], hip[1] + lift);
  c.rotate(lean);
  if (kind === 3) paint(c, 'M-9 -3L8 -3 12 20 9 23 -12 21Z', fabric.skirt);
  c.save();
  c.translate(1.8, -42);
  c.rotate((walking ? .035 * Math.sin(2 * t - 1) : .045 * Math.sin(t)) + (climb ? .23 : rescue ? -.1 : 0));
  c.save();
  c.transform(1.075, 0, 0, 1.025, -.3 * facing, -.6);
  paint(c, model.hair, fabric.edge);
  c.restore();
  paint(c, 'M-5 12L-3.5 4Q-9 -6 0 -7Q5 -7 5 -2L4.9 -.2 6.5 2 5 2.4 5 3.2 4.6 3.4 5 4 4.4 4.3 4.2 5.9Q4 6.5 2 6L2 11Z', fabric.face);
  paint(c, model.hair, fabric.hair);
  c.restore();
  c.scale(width, 1);
  if (walking) {
    const drag = .05 * Math.sin(2 * t - .9);
    c.transform(1, 0, drag, 1, 29 * drag, 0);
  }
  paint(c, model.coat, fabric.jacket);
  paint(c, model.detail, rescue ? '#723509' : '#161813b0');
  paint(c, model.folds, rescue ? '#ffbc1d' : '#ffd79256');
  c.restore();
  arm(c, [sx - 2, sy], phase, true, pose, model, fabric);
}

// A cycle covers 1.8 heights running, 1.12 hurrying, .74 walking, .38 descending.
// Use progress for peel, push and place. Carry palms reach 1.17 heights above the ground.
export function drawActor(ctx, { kind, x, y, height, facing = 1, pose = 'idle', phase = 0, progress = 0 }) {
  phase -= Math.floor(phase);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * height / 100, height / 100);
  ctx.lineJoin = 'round';
  if (kind === 'hero') runner(ctx, iconPose(pose, phase, progress));
  else visitor(ctx, kind, facing, pose, phase);
  ctx.restore();
}
