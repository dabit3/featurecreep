// Times on the wax are always in seconds of the original recording.
// A red peak and a gold note are both attacks, not entire sustained sounds.
function record(name, label, tempo, leap, roots, tune, audience, description) {
  const beat = 60 / tempo;
  const duration = roots.length * 3 * beat;
  const notes = tune.map(([b, pitch]) => ({ time: b * beat, kind: 'note', pitch }));
  const noises = audience.map(([b, kind]) => ({ time: b * beat, kind }));
  const markers = [...notes, ...noises].sort((a, b) => a.time - b.time);
  const music = [...markers];
  roots.forEach(([root, third = 4], i) => {
    // Pizzicato bass, two offbeat chords and a winding comb above them.
    const bar = i * 3 * beat;
    music.push({ kind: 'bass', time: bar, pitch: root });
    for (const offset of [1, 2]) {
      for (const interval of [third, 7]) {
        music.push({ kind: 'bow', time: bar + offset * beat, pitch: root + interval + 12 });
      }
    }
    [12, 19, 24 + third].forEach((step, j) =>
      music.push({ kind: 'pin', time: bar + (j + .5) * beat, pitch: root + step }));
  });
  return { name, label, tempo, duration, leap, notes, noises, markers, music, description };
}

export const records = [
  record('Swan Waltz', 'swan', 144, .98,
    [[48], [43], [45, 3], [40, 3], [41], [48], [38, 3], [43], [43], [48]],
    [[.4, 76], [2, 79], [3.5, 83], [8.5, 81], [10, 79], [12, 77],
      [17.5, 76], [19, 74], [21, 79], [26.5, 83], [28, 84]],
    [[6, 'cough'], [15, 'throat'], [24, 'cough']],
    'A solo music box and three coughs. Start here.'),
  record('Winter Nocturne', 'moon', 132, .86,
    [[45, 3], [40, 3], [41], [38, 3], [45, 3], [43], [41], [38, 3], [40], [45, 3]],
    [[.3, 81], [2.5, 76], [6.5, 77], [8, 76], [10, 74], [14, 81], [15, 84],
      [17.5, 83], [21.5, 81], [23, 77], [24, 76], [28, 81]],
    [[4.5, 'sneeze'], [12, 'cough'], [19.5, 'chair'], [26, 'throat']],
    'Quiet strings. Listen for a squeaking chair.'),
  record('Grand Encore', 'lyre', 156, .94,
    [[46], [41], [43, 3], [38, 3], [39], [46], [48, 3], [41], [43, 3], [39], [41], [46]],
    [[.25, 74], [1.5, 77], [3, 82], [9, 81], [10, 79], [12, 75],
      [17, 77], [18.5, 79], [20, 84], [25.5, 82], [27, 79], [28, 75],
      [33.5, 77], [35, 82]],
    [[5.5, 'cough'], [6.5, 'throat'], [14.5, 'chair'], [22.25, 'cough'],
      [23.25, 'sneeze'], [31, 'cough']],
    'A packed house. Cut each double cough in one leap.'),
  record('Swallow Flight', 'swallow', 192, .66,
    [[50], [45], [47, 3], [42, 3], [43], [50], [40, 3], [45], [45], [50]],
    [[.25, 78], [1.5, 81], [5.5, 85], [7, 86], [11, 81], [13, 79],
      [17, 78], [19, 76], [23, 81], [24.5, 85], [28.5, 86]],
    [[3.5, 'sneeze'], [9, 'throat'], [15, 'cough'], [21, 'chair'], [26.5, 'cough']],
    'A fast 45 RPM pressing. Five short jumps.'),
];

export const hop = .2;
export const cueTime = 1.2;
export const recovery = .17;
export const clamp = x => Math.max(0, Math.min(1, x));
export const bypassed = (cut, time) => cut.start <= time && time < cut.end;

export function inspectCut(record, cut) {
  const clipped = record.notes.filter(m => bypassed(cut, m.time)).length;
  const caught = record.noises.filter(m => bypassed(cut, m.time)).length;
  return { clipped, caught };
}

// Map the score once, so the needle, hearing and grading all take identical cuts.
export function master(record, cuts) {
  let removed = 0;
  const bridges = cuts.map(cut => {
    const at = cut.start - removed;
    removed += cut.end - cut.start - hop;
    return { ...cut, at };
  });
  const events = [];
  for (const event of record.music) {
    if (cuts.some(c => bypassed(c, event.time))) continue;
    let at = event.time;
    for (const cut of cuts) {
      if (cut.end <= event.time) at -= cut.end - cut.start - hop;
    }
    events.push({ ...event, at });
  }
  for (const bridge of bridges) events.push({ kind: 'hop', at: bridge.at });
  return { bridges, events: events.sort((a, b) => a.at - b.at), duration: record.duration - removed };
}

export function needleAt(edit, elapsed) {
  let time = elapsed;
  for (const bridge of edit.bridges) {
    if (elapsed < bridge.at) break;
    const f = (elapsed - bridge.at) / hop;
    if (f < 1) return bridge.start + f * (bridge.end - bridge.start);
    time += bridge.end - bridge.start - hop;
  }
  return time;
}

export function grade(record, cuts) {
  const kept = m => !cuts.some(c => bypassed(c, m.time));
  const remaining = record.noises.filter(kept);
  const lost = record.notes.filter(m => !kept(m));
  const clean = !remaining.length && !lost.length;
  const quality = Math.max(0, Math.round(100 - 70 * remaining.length / record.noises.length
    - 30 * lost.length / record.notes.length));
  let advice = 'Every cough is gone. Every note is still there.';
  if (lost.length) {
    const cut = cuts.find(c => bypassed(c, lost[0].time));
    const { caught } = inspectCut(record, cut);
    const side = lost[0].time < (cut.start + cut.end) / 2 ? 'later' : 'earlier';
    advice = caught ? 'A gold note went too. Jump a little ' + side + '.' :
      'Let gold notes play. Jump only on the red waves.';
  } else if (remaining.length) {
    const t = remaining[0].time;
    const near = cuts.find(c => c.start - record.leap < t && t < c.end + record.leap);
    advice = near ? 'Try jumping a little ' + (t < near.start ? 'earlier' : 'later') + ' on the red wave.' :
      'Jump as each red wave crosses the diamond.';
  }
  return { clean, quality, remaining: remaining.length, lost: lost.length, advice };
}

export class Pressing {
  constructor(record) {
    this.record = record;
    this.phase = 'skate';
    this.elapsed = 0;
    this.cuts = [];
    this.original = master(record, []);
  }

  get time() {
    if (this.phase === 'skate') return this.elapsed;
    if (this.phase === 'cue') return 0;
    if (this.phase === 'listen') return needleAt(this.edit, this.elapsed);
    return this.record.duration;
  }

  get ready() {
    const last = this.cuts.at(-1);
    return this.phase === 'skate' && (!last || this.elapsed >= last.end + recovery)
      && this.elapsed + this.record.leap <= this.record.duration;
  }

  get onBeat() {
    if (!this.ready) return false;
    const start = this.time;
    const end = start + this.record.leap;
    const { caught, clipped } = inspectCut(this.record, { start, end });
    // Wait for both peaks of a double cough to fit before flashing "Jump!".
    return caught > 0 && !clipped &&
      !this.record.noises.some(m => end <= m.time && m.time < end + this.record.leap / 2);
  }

  jump() {
    if (!this.ready) return;
    const cut = { start: this.elapsed, end: this.elapsed + this.record.leap };
    this.cuts.push(cut);
    return cut;
  }

  replay() {
    this.elapsed = 0;
    this.phase = 'cue';
  }

  advance(dt) {
    if (this.phase === 'result') return;
    this.elapsed += dt;
    if (this.phase === 'skate' && this.elapsed >= this.record.duration) {
      this.elapsed -= this.record.duration;
      this.edit = master(this.record, this.cuts);
      this.result = grade(this.record, this.cuts);
      this.phase = 'cue';
    }
    if (this.phase === 'cue' && this.elapsed >= cueTime) {
      this.elapsed -= cueTime;
      this.phase = 'listen';
    }
    if (this.phase === 'listen' && this.elapsed >= this.edit.duration) {
      this.phase = 'result';
      this.elapsed = this.edit.duration;
    }
  }
}
