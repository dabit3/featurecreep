// A small march in C. Scale degrees from middle C, one column per footfall;
// a pair on the same beat is a pair of beamed eighths in the score.
const parts = [
  [-7, -10, -7, -10, -6, -10, -6, -10, -7, -10, -5, -7, -11, -8, -11, -9,
   -6, -10, -8, -10, -7, -10, -7, -5, -11, -8, -6, -10, -7, -10, -10, -7],
  [-3, -5, -3, -5, -4, -1, -4, -1, -5, -3, -5, -3, -4, -2, -4, -2,
   -4, -1, -6, -4, -3, -5, -3, -2, -4, -2, -4, -1, -5, -3, -4, -5],
  [4, [4, 5], 7, 7, [6, 5], 4, [8, 7], 6, 7, 9, [7, 5], 4, 5, [7, 6], 5, 3,
   4, [6, 7], 8, 6, [7, 8], 9, 7, [4, 5], 7, 5, [4, 5], 6, [7, 9], 8, 6, 7],
  [9, 7, [4, 5], 9, 8, [6, 7], 6, 4, [4, 5], 7, 9, [7, 6], 5, 3, [3, 4], 5,
   6, 4, [6, 7], 8, 9, 7, [4, 5], 7, [5, 4], 3, 6, 8, 9, [6, 4], 8, 7],
];

export function notes(part, beat, length) {
  const index = beat >= length - 4 ? beat + 32 - length : beat;
  return [].concat(parts[part][index]);
}

const pitch = degree => 60 + 12 * Math.floor(degree / 7) + [0, 2, 4, 5, 7, 9, 11][(degree + 14) % 7];
const harmonics = [
  [1, .61, .23, .14, .11, .05, .033],
  [1, .8, .53, .26, .21, .13, .06, .032],
  [1, .95, .71, .59, .4, .27, .2, .12, .068, .03],
  [1, .08, .59, .04, .25, .03, .13, .02, .05],
];

export function voices(s) {
  return parts.flatMap((_, i) => {
    if (i === s.selected) return [];
    const line = notes(i, s.beat, s.length);
    return line.map((n, j) => ({
      part: i, pitch: pitch(n), delay: j / line.length, length: 1 / line.length,
    }));
  });
}

export function band() {
  let ctx, output, wind, waves;
  let on = false;

  function hush() {
    if (!ctx) return;
    output.disconnect();
    output = ctx.createGain();
    output.gain.value = .6;
    output.connect(ctx.destination);
  }

  function tone(part, pitch, when, duration, level) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();
    pan.pan.value = (part - 1.5) * .32;
    osc.setPeriodicWave(waves[part]);
    const hz = 440 * 2 ** ((pitch - 69) / 12);
    osc.frequency.setValueAtTime(hz * .982, when);
    osc.frequency.exponentialRampToValueAtTime(hz, when + .035);
    const end = when + duration;
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(level, when + .023);
    gain.gain.linearRampToValueAtTime(.67 * level, end - .063);
    gain.gain.exponentialRampToValueAtTime(.0001, end);
    osc.connect(gain).connect(pan).connect(output);
    osc.start(when);
    osc.stop(end);
  }

  function noise(time, freq, target, duration, level, pan) {
    const source = ctx.createBufferSource();
    source.buffer = wind;
    const filter = ctx.createBiquadFilter();
    const pos = ctx.createStereoPanner();
    pos.pan.value = pan;
    const env = ctx.createGain();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, time);
    filter.frequency.exponentialRampToValueAtTime(target, time + duration);
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(level, time + duration * .22);
    env.gain.exponentialRampToValueAtTime(.0001, time + duration);
    source.connect(filter).connect(env).connect(pos).connect(output);
    source.start(time);
    source.stop(time + duration);
  }

  return {
    hush,
    toggle() {
      if (!ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return false;
        ctx = new Audio();
        wind = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = wind.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        waves = harmonics.map(series => ctx.createPeriodicWave(
          new Float32Array(series.length + 1), new Float32Array([0, ...series])));
        output = ctx.createGain();
      }
      hush();
      on = !on;
      if (on) {
        ctx.resume().catch(() => {});
        tone(2, 67, ctx.currentTime, .17, .2);
        tone(2, 72, ctx.currentTime + .15, .3, .19);
      }
      return on;
    },
    play(s) {
      if (!on) return;
      hush();
      const t = ctx.currentTime;
      const beat = 60 / s.route.bpm;
      for (const v of voices(s)) {
        const strength = [.35, .21, .17, .14][v.part] * (s.beat % 4 ? .83 : 1);
        tone(v.part, v.pitch, t + v.delay * beat, v.length * beat * .77, strength);
      }
      noise(t, 220, 80, .15, .65, 0);
      noise(t, 2400, 590, .52, .28, (s.selected - 1.5) * .45);
    },
    result(s) {
      if (!on) return;
      const t = ctx.currentTime + .25;
      if (s.status === 'glass') {
        hush();
        noise(t, 6600, 1600, .74, .72, .5 * s.side);
        [93, 102, 89, 100, 96].forEach((n, i) => tone(3, n, t + .067 * i, .35, .09));
      } else if (s.status === 'air') {
        tone(s.out, 85, t, .12, .18);
        tone(s.out, 83, t + .09, .14, .11);
      } else {
        [60, 64, 67, 72].forEach((n, i) => tone(i, n, t + .11 * i, .81 - i * .11, .18));
      }
    },
  };
}
