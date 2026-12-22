export const routes = [
  {
    name: 'Meadow Stitch', scene: 'meadow', length: 222, yarn: 215, pace: 10.8,
    bends: [[0, 21, .36], [72, 106, .9], [132, 170, -.92], [187, 211, .76]],
    tip: 'Feather the gas. Leave room for Grandma’s needles.',
  },
  {
    name: 'Cable-Knit Switchbacks', scene: 'cable', length: 296, yarn: 241, pace: 12,
    bends: [[49, 81, 1.1], [87, 116, -1.18], [161, 193, -1.15], [223, 258, 1.22]],
    tip: 'Save yarn on blue straights. Knit red before the switchbacks.',
  },
  {
    name: 'Cathedral Ridge', scene: 'cathedral', length: 360, yarn: 290, pace: 13,
    bends: [[52, 75, -1.16], [82, 109, 1.24], [151, 183, 1.32],
      [207, 234, -1.26], [241, 265, 1.22], [305, 332, -1.38]],
    tip: 'Use blue on every straight and brake early on the descents.',
  },
];

export const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

// Signed curvature drives both the projected road and the force at the tires.
export function curve(route, at) {
  for (const [start, end, strength] of route.bends) {
    if (at < start) break;
    if (at < end) return strength * Math.min(1, (at - start) / 4, (end - at) / 4);
  }
  return 0;
}

export function surface(stitches, at) {
  for (let i = stitches.length - 1; i > 0; i--) {
    if (at >= stitches[i].at) return stitches[i].ice;
  }
  return false;
}

export function newDrive(stage = 0) {
  return {
    stage, mode: 'ready', time: 0, distance: 0, edge: 25, yarn: routes[stage].yarn,
    speed: 0, lane: 0, slide: 0, ice: false, braking: false, beat: 0,
    stitches: [{ at: 0, ice: false }], sleeves: [], boredom: 0, snag: 0,
    horn: 0, honks: 0, reason: '',
  };
}

export function honk(s) {
  if (s.mode !== 'ready' && s.mode !== 'drive') return;
  s.horn = .65;
  s.honks++;
  if (s.edge < routes[s.stage].length) s.ice = !s.ice;
}

export function grade(s) {
  if (s.stage === 0) return .25 * Math.sin(s.distance / 15);
  if (s.stage === 1) return 1.25 * Math.sin(s.distance / 17);
  return 1.9 * Math.sin((s.distance - 25) / 14) - .5;
}

export function pace(s) {
  return routes[s.stage].pace + .65 * Math.sin(s.time * 1.4) - grade(s) * .4;
}

function spend(s, amount) {
  s.yarn -= amount;
  if (s.yarn <= 0) {
    s.yarn = 0;
    s.mode = 'lost';
    s.reason = 'yarn';
  }
}

function knit(s, dt) {
  const route = routes[s.stage];
  if (s.edge >= route.length) return;
  const gap = s.edge - s.distance;
  const slow = gap > 40 || (s.speed < 5 && s.time > 1.6);
  s.boredom = clamp(s.boredom + (slow ? 1 : -2) * dt, 0, 2.25);
  if (s.boredom >= 2.25) {
    s.boredom = 0;
    const side = s.sleeves.length % 2 ? -1 : 1;
    const last = s.sleeves.at(-1)?.at ?? 0;
    const at = Math.min(s.edge - 3, Math.max(s.distance + 17, last + 5));
    s.sleeves.push({ at, side, born: s.time, caught: false });
    spend(s, 14);
    if (!s.yarn) return;
  }
  // Each clack completes a row. A long tail diverts the needles to cuffs.
  s.beat += dt * pace(s) / 3;
  const rate = pace(s) * (gap > 44 ? .14 : 1) * (1 - .34 * Math.cos(s.beat * Math.PI * 2));
  const length = Math.min(rate * dt, route.length - s.edge);
  if (s.stitches.at(-1).ice !== s.ice) s.stitches.push({ at: s.edge, ice: s.ice });
  s.edge += length;
  spend(s, length * (s.ice ? .65 : 1));
}

function drive(s, input, dt) {
  const ice = surface(s.stitches, s.distance);
  const slope = grade(s);
  const top = (ice ? 23 : 18) - slope;
  const brake = input.brake || s.snag > 0;
  const thrust = brake ? (ice ? -9 : -15) : input.gas ? (ice ? 5.6 : 7.4) : (ice ? -1.35 : -3.6);
  s.braking = brake;
  s.speed = Math.max(0, s.speed + (thrust - slope) * dt);
  if (s.speed > top) s.speed = Math.max(top, s.speed - 8 * dt);
  const turn = curve(routes[s.stage], s.distance);
  const drift = turn * (ice ? .96 : .45) * (s.speed / 12) ** 2;
  const steering = input.steer * (ice ? 1.08 : 1.19) * Math.min(1, s.speed / 6);
  s.slide += (steering - drift - s.slide) * (1 - Math.exp(-(ice ? 2.35 : 9) * dt));
  s.lane += s.slide * dt;
  s.distance += s.speed * dt;
  s.snag = Math.max(0, s.snag - dt);
  for (const sleeve of s.sleeves) {
    if (sleeve.caught || Math.abs(sleeve.at - s.distance) > 2 || s.lane * sleeve.side < .48) continue;
    sleeve.caught = true;
    s.snag = .46;
    s.slide = sleeve.side * .48;
    spend(s, 6);
  }
}

// Integrate on short steps so a slow frame cannot skip a seam, a cuff or the finish.
export function advance(s, input, seconds) {
  if (s.mode === 'ready' && input.gas) {
    s.mode = 'drive';
    s.speed = 4;
  }
  if (s.mode !== 'drive') return;
  const route = routes[s.stage];
  while (seconds > 0 && s.mode === 'drive') {
    const dt = Math.min(seconds, 1 / 120);
    seconds -= dt;
    s.time += dt;
    s.horn = Math.max(0, s.horn - dt);
    knit(s, dt);
    if (!s.yarn) break;
    drive(s, input, dt);
    if (Math.abs(s.lane) >= .87) s.reason = 'side';
    if (s.distance >= s.edge && s.edge < route.length) s.reason = 'needles';
    if (s.reason) s.mode = 'lost';
    else if (s.distance >= route.length) {
      s.distance = route.length;
      s.mode = 'won';
    }
  }
}

// Keep a short roll of whole stitch states, independent of the render frame rate.
export class Rewind {
  frames = [];

  record(s, force = false) {
    const last = this.frames.at(-1);
    if (!force && last && s.time - last.time < .4) return;
    this.frames.push({ ...s, stitches: s.stitches.slice(), sleeves: s.sleeves.map(sleeve => ({ ...sleeve })) });
    if (this.frames.length > 60) this.frames.shift();
  }

  undo(s) {
    if (s.mode === 'ready') return this.frames.pop() || s;
    let frame;
    do {
      frame = this.frames.pop();
    } while (this.frames.length && frame.time > s.time - 2.6);
    return frame || s;
  }
}
