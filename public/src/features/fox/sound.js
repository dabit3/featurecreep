import { midi } from './score.js';

export function parlorSound() {
  let ctx, bus, noise;
  let enabled = false;

  function open() {
    if (!enabled || !window.AudioContext) return;
    try {
      if (!ctx) {
        ctx = new AudioContext();
        bus = ctx.createGain();
        const limiter = ctx.createDynamicsCompressor();
        limiter.connect(ctx.destination);
        bus.connect(limiter);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

        const room = ctx.createConvolver();
        const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.3), ctx.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
          const data = impulse.getChannelData(channel);
          for (let i = 0; i < data.length; i++) {
            data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 5;
          }
        }
        room.buffer = impulse;
        const wet = ctx.createGain();
        wet.gain.value = .265;
        bus.connect(room).connect(wet).connect(limiter);
      }
      ctx.resume().catch(() => {});
      bus.gain.setTargetAtTime(.82, ctx.currentTime, .012);
    } catch {
      enabled = false;
    }
  }

  function hush() {
    if (bus) bus.gain.setTargetAtTime(0, ctx.currentTime, .015);
  }

  function envelope(node, start, peak, attack, length, sustain = false) {
    const volume = ctx.createGain();
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(peak, start + attack);
    if (sustain) {
      volume.gain.exponentialRampToValueAtTime(peak * .42, start + length * .115);
      volume.gain.exponentialRampToValueAtTime(peak * .025, start + length * .64);
    }
    volume.gain.exponentialRampToValueAtTime(.00001, start + length);
    node.connect(volume).connect(bus);
  }

  function rustle(start, hz, gain, length, attack = .006) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = .85;
    source.connect(filter);
    envelope(filter, start, gain, attack, length);
    source.start(start);
    source.stop(start + length);
    return filter;
  }

  function wire(hz, start, amplitude, length, attack) {
    const string = ctx.createOscillator();
    string.frequency.setValueAtTime(hz * 1.0013, start);
    string.frequency.exponentialRampToValueAtTime(hz, start + .076);
    envelope(string, start, amplitude, attack, length, true);
    string.start(start);
    string.stop(start + length);
  }

  // Short upper partials stretch sharp. Slightly mistuned strings beat against one another.
  function piano(pitch, start, velocity, damped = false) {
    const f = 440 * 2 ** ((pitch - 69) / 12);
    const spectrum = f < 85 ? [.36, .71, .86, .43, .29, .16, .02, .13, .12, .08, .06, .035, .017]
      : [.97, .5, .27, .13, .074, .043, .015, .04, .025, .02, .008];
    const sustain = damped ? .42 : Math.max(.75, 3.63 - pitch * .026);
    const stretch = .00013 + .0005 * (pitch / 100) ** 4;
    for (let n = 1; n <= spectrum.length; n++) {
      const hz = f * n * Math.sqrt(1 + stretch * (n * n - 1));
      if (hz > 8800) break;
      const length = sustain / (1 + (n - 1) * .4);
      const gain = velocity * spectrum[n - 1] * Math.min(1, 920 / f);
      wire(hz, start, gain, length, .003 + .004 / n);
      if (!damped && n <= 3 && f > 52) {
        wire(hz * 1.0014, start + .001, gain * .48, length * .82, .01);
        if (f > 160) wire(hz * .9988, start + .0025, gain * .29, length * .73, .009);
      }
    }
    rustle(start, Math.min(2560, 900 + f), velocity * .42, .084);
  }

  function bark(t) {
    for (const dt of [0, .235]) {
      const start = t + dt;
      const throat = ctx.createOscillator();
      throat.type = 'sawtooth';
      throat.frequency.setValueAtTime(125, start);
      throat.frequency.exponentialRampToValueAtTime(dt ? 260 : 325, start + .046);
      throat.frequency.exponentialRampToValueAtTime(92, start + .187);
      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(930, start);
      formant.frequency.exponentialRampToValueAtTime(410, start + .16);
      formant.Q.value = 2.2;
      throat.connect(formant);
      envelope(formant, start, .57, .039, .275);
      throat.start(start);
      throat.stop(start + .28);
      rustle(start, 1470, .15, .224, .032);
    }
  }

  function snore() {
    if (!ctx || !enabled) return;
    const start = ctx.currentTime;
    const breath = rustle(start, 245, .113, 1.42, .49);
    breath.frequency.setValueAtTime(245, start);
    breath.frequency.exponentialRampToValueAtTime(430, start + .61);
    const growl = ctx.createOscillator();
    growl.type = 'triangle';
    growl.frequency.setValueAtTime(78, start);
    growl.frequency.linearRampToValueAtTime(113, start + .44);
    growl.frequency.linearRampToValueAtTime(61, start + .91);
    const flutter = ctx.createOscillator();
    const throat = ctx.createGain();
    flutter.frequency.value = 17;
    throat.gain.value = 11;
    flutter.connect(throat).connect(growl.frequency);
    flutter.start(start);
    flutter.stop(start + 1);
    envelope(growl, start, .055, .43, 1);
    growl.start(start);
    growl.stop(start + 1);
  }

  function note(key, tail, state) {
    if (!ctx || !enabled) return;
    const start = ctx.currentTime;
    const pitch = midi(key);
    rustle(start, tail ? 2300 : 180, tail ? .05 : .19, tail ? .23 : .14);
    if (state === 'awake') {
      for (const offset of [-7, 0, 1, 6]) piano(52 + pitch % 12 + offset, start, .16, true);
      rustle(start, 330, .41, .28);
      bark(start + .17);
    } else {
      piano(pitch, start, tail ? .148 : .181);
      if (!tail) rustle(start + .055, 650, .042, .13);
      if (state === 'won') {
        [60, 67, 76, 79, 84].forEach((p, i) => piano(p, start + .16 + i * .116, .13));
      }
    }
  }

  return {
    open, hush, snore, note,
    get enabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      if (enabled) open();
      else hush();
    },
  };
}
