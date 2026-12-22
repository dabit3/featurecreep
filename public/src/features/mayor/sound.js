export function townBand() {
  let ctx, wind, bus;
  function silence() {
    if (!bus) return;
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.006);
    bus = null;
  }

  function enable() {
    if (bus) return;
    if (!ctx) {
      ctx = new AudioContext();
      wind = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = wind.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    bus = ctx.createGain();
    bus.gain.value = 0.46;
    bus.connect(ctx.destination);
  }

  function play(source, output, start, attack, duration, volume) {
    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    output.connect(envelope).connect(bus);
    source.start(start);
    source.stop(start + duration);
  }

  function tone(hz, duration, volume, delay = 0, type = 'sine', end = hz) {
    const source = ctx.createOscillator();
    const start = ctx.currentTime + delay;
    source.type = type;
    source.frequency.setValueAtTime(hz, start);
    source.frequency.exponentialRampToValueAtTime(end, start + duration);
    play(source, source, start, type === 'sine' ? 0.002 : 0.024, duration, volume);
  }

  function air(from, to, duration, volume, delay = 0) {
    const noise = ctx.createBufferSource();
    noise.buffer = wind;
    const filter = ctx.createBiquadFilter();
    const start = ctx.currentTime + delay;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.linearRampToValueAtTime(to, start + duration);
    noise.connect(filter);
    play(noise, filter, start, duration * 0.55, duration, volume);
  }

  function bell() {
    for (const [ratio, gain] of [[1, 0.24], [2.01, 0.11], [2.76, 0.08], [4.08, 0.045]]) {
      tone(760 * ratio, 1.65 / Math.sqrt(ratio), gain);
    }
  }

  function bleat() {
    const start = ctx.currentTime + 0.99;
    const goat = ctx.createOscillator();
    goat.type = 'sawtooth';
    goat.frequency.setValueCurveAtTime(
      [230, 365, 420, 382, 409, 370, 392, 354, 365, 329, 301, 237], start, 0.63);
    const throat = ctx.createBiquadFilter();
    throat.type = 'bandpass';
    throat.frequency.value = 1130;
    throat.Q.value = 2.1;
    goat.connect(throat);
    play(goat, throat, start, 0.26, 0.68, 0.46);
  }

  const sounds = {
    bell,
    slide() {
      tone(1770, 0.053, 0.09, 0, 'sine', 960);
      air(5000, 2000, 0.04, 0.26);
    },
    inhale() { air(680, 2300, 0.84, 0.33); },
    word(index) {
      tone(380, 0.11, 0.38, 0, 'sine', 92);
      air(2900, 800, 0.052, 0.42);
      tone([392, 494, 587, 784, 988][index], 0.38, 0.17, 0.04, 'triangle');
    },
    wrong() {
      for (let i = 0; i < 5; i++) {
        const delay = 0.13 + i * 0.046;
        air(480, 2300, 0.65, 0.22, delay);
        tone(170 + 39 * i, 0.63, 0.105, delay, 'triangle', 430 + 46 * i);
      }
    },
    won() {
      [392, 523, 659, 784, 1047].forEach((note, i) => {
        const delay = 0.08 + i * 0.142;
        const duration = i === 4 ? 1.25 : 0.42;
        tone(note, duration, 0.19, delay, 'triangle');
        tone(note * 0.5, duration, 0.077, delay, 'sawtooth');
        tone(note * 1.5, duration, 0.063, delay);
      });
      bleat();
    },
  };
  return {
    enable, silence,
    cue(name, index) { if (bus) sounds[name](index); },
  };
}
