export const notes = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C′'];
export const letters = 'ASDFGHJK';
export const stroke = 520;
export const wind = 620;

// Each tooth of the escapement releases one pulse. The sea keeps two
// parts of its previous height and takes three parts from the new orbit.
const pulls = [0, 14, 29, 43, 57, 71, 86, 100];
export const tideAfter = (tide, note) => Math.round((2 * tide + 3 * pulls[note]) / 5);

const leg = (x, low, high, cue, obstacle = 'rocks') => ({ x, low, high, cue, obstacle });

export const harbors = [
  {
    name: 'Lantern Shoal', number: 'I', description: 'One shoal and a lantern-lit breakwater.',
    bars: [{ x: .21, width: .24, level: 48 }],
    legs: [
      leg(.30, 48, 100, 'Pluck a high note to lift the ship off the sand.'),
      leg(.42, 48, 100, 'Keep the tide high until the keel clears the shoal.'),
      leg(.55, 32, 100, 'Play on. Each note carries the ship a little farther.'),
      leg(.68, 26, 70, 'Ease the tide to slip past the breakwater.'),
      leg(.81, 32, 76, 'Hold a steady tide past the light.'),
      leg(.92, 34, 88, 'One last pull to reach open sea.'),
    ],
  },
  {
    name: 'The Low Arch', number: 'II', description: 'Dip under the arch, then lift over the reef.',
    bars: [{ x: .19, width: .21, level: 55 }, { x: .76, width: .13, level: 61 }],
    arch: { x: .52, level: 35 },
    legs: [
      leg(.26, 55, 100, 'Start high to float off the inner shoal.'),
      leg(.34, 53, 100, 'Lift the keel clear of the last ridge of sand.'),
      leg(.42, 28, 62, 'The arch is low. Let the tide fall.'),
      leg(.52, 14, 35, 'Dip the mast under the arch with a low note.', 'arch'),
      leg(.62, 18, 38, 'Keep the mast low until the sail is through.', 'arch'),
      leg(.70, 36, 76, 'Climb again before the outer reef.'),
      leg(.80, 61, 90, 'Lift over the reef without hitting the rocks.'),
      leg(.92, 36, 70, 'Settle the tide to sail into open sea.'),
    ],
  },
  {
    name: 'Twin Lighthouse Narrows', number: 'III', description: 'Thread the sea gate and the twin lights.',
    bars: [{ x: .20, width: .19, level: 60 }, { x: .71, width: .14, level: 68 }],
    arch: { x: .45, level: 30 }, twin: true,
    legs: [
      leg(.24, 60, 85, 'The keel is buried deep. Give it a strong pull.'),
      leg(.31, 69, 91, 'Stay high to ride the crest of the shoal.'),
      leg(.38, 43, 58, 'Start the descent before the sea gate.'),
      leg(.45, 20, 30, 'Bring the mast below the stone gate.', 'arch'),
      leg(.52, 12, 26, 'Duck a little lower to clear the far side.', 'arch'),
      leg(.59, 39, 55, 'Rise slowly out of the gate.'),
      leg(.66, 57, 72, 'Raise the ship toward the outer sandbank.'),
      leg(.74, 68, 81, 'Float over the bank between the lights.'),
      leg(.82, 43, 55, 'Ease between the two rocky points.'),
      leg(.92, 32, 46, 'A soft landing. Slip out of the narrows.'),
    ],
  },
];

export const capacity = harbor => harbor.legs.length + 2;
export const initial = { tide: 18, x: .17, step: 0, at: 0, note: null, impact: null, won: false };

export function advance(harbor, state, note) {
  const gate = harbor.legs[state.step];
  const tide = tideAfter(state.tide, note);
  const impact = tide < gate.low ? 'ground' : tide > gate.high ? gate.obstacle : null;
  const step = impact ? state.step : state.step + 1;
  return {
    tide, note, step, impact, x: impact ? state.x : gate.x,
    won: step === harbor.legs.length,
  };
}

// The live comb, pin editor, saved tunes and automatic playback all run
// this same finite score. Delays are active milliseconds, not frame counts.
export function score(harbor, pins) {
  const frames = [initial];
  const played = [];
  for (const pin of pins) {
    const last = frames.at(-1);
    if (last.won || played.length === capacity(harbor)) break;
    const at = last.at + (played.length ? pin.delay : 0);
    frames.push({ ...advance(harbor, last, pin.note), at });
    played.push(pin);
  }
  const end = frames.at(-1);
  return { frames, pins: played, end, duration: end.at + stroke };
}

export function savedScore(harbor, data) {
  if (!Array.isArray(data) || data.length > capacity(harbor) ||
      !data.every(pin => Number.isInteger(pin?.note) && pin.note >= 0 && pin.note < notes.length &&
        Number.isSafeInteger(pin.delay) && pin.delay >= 0 && pin.delay <= 86400000)) return null;
  const song = score(harbor, data);
  return song.end.won && song.pins.length === data.length ? song : null;
}

export function suggestion(harbor, state, pinsUsed = state.step) {
  const gate = harbor.legs[state.step];
  const spare = capacity(harbor) - pinsUsed - (harbor.legs.length - state.step);
  if (!gate || spare < 0) return null;
  const middle = (gate.low + gate.high) / 2;
  let best = null;
  let cost = Infinity;
  for (let note = 0; note < notes.length; note++) {
    const next = advance(harbor, state, note);
    if (next.impact) continue;
    const distance = Math.abs(next.tide - middle) + (note === state.note ? 8 : 0);
    if (distance < cost) {
      cost = distance;
      best = note;
    }
  }
  if (best !== null || !spare) return best;
  // The entire scale misses the gate. Spend one pin pulling toward its range.
  return tideAfter(state.tide, 0) > gate.high ? 0 : notes.length - 1;
}

export const clamp = x => Math.max(0, Math.min(x, 1));
export const mix = (a, b, t) => a + (b - a) * t;
export function ease(t) {
  const u = clamp(t);
  return u * u * (3 - 2 * u);
}

function move(pose, target, elapsed, reduced) {
  const progress = reduced ? 1 : elapsed / stroke;
  return {
    orbit: mix(pose.orbit, target.note, ease(progress * 1.6)),
    tide: mix(pose.tide, target.tide, ease(progress * 1.22)),
    x: mix(pose.x, target.x, ease((progress - .16) / .84)),
  };
}

// Sample interrupted movements from their actual intermediate poses. A fast
// trill looks identical live and on the cylinder, even after a dropped frame.
export function sample(song, elapsed, reduced = false) {
  const { frames } = song;
  let pose = { orbit: 3.5, tide: initial.tide, x: initial.x };
  let index = 0;
  while (index + 1 < frames.length && frames[index + 1].at <= elapsed) {
    const target = frames[++index];
    const until = Math.min(elapsed, frames[index + 1]?.at ?? Infinity);
    pose = move(pose, target, until - target.at, reduced);
  }
  const frame = frames[index];
  return { ...pose, index, frame, age: index ? elapsed - frame.at : Infinity };
}
