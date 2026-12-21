// Share a bank of filtered air across the field, rustle and burst effects.
export function soundscape() {
  let ac, output, noise, air, straw, wind, enabled = false, quiet = true;
  function connect() {
    if (!window.AudioContext) return;
    ac = new AudioContext();
    output = ac.createGain();
    output.gain.value = 0;
    output.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    air = hiss(240, .54);
    straw = hiss(5900, .82);
    wind = hiss(530, 1.7);
  }

  function hiss(hz, q) {
    const source = ac.createBufferSource();
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = q;
    const gain = ac.createGain();
    gain.gain.value = 0;
    source.buffer = noise;
    source.loop = true;
    source.connect(filter).connect(gain).connect(output);
    source.start(0, Math.random() * 2);
    return { source, hz: filter.frequency, level: gain.gain };
  }

  function burst(hz, end, peak, length, lag = 0) {
    const node = hiss(hz, .85);
    const now = ac.currentTime + lag;
    node.level.setValueAtTime(.0001, now);
    node.level.exponentialRampToValueAtTime(peak, now + length * .08);
    node.level.exponentialRampToValueAtTime(.0001, now + length);
    node.hz.exponentialRampToValueAtTime(end, now + length);
    node.source.stop(now + length);
  }

  function note(from, to, length, strength, lag = 0, type = 'sine') {
    const now = ac.currentTime + lag;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = from;
    osc.frequency.exponentialRampToValueAtTime(to, now + length * .8);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(strength, now + length * .17);
    gain.gain.exponentialRampToValueAtTime(.0001, now + length);
    osc.connect(gain).connect(output);
    osc.start(now);
    osc.stop(now + length);
  }

  function sing(pitch) {
    for (let i = 1; i <= 3; i++) {
      note(pitch * i, pitch * 1.43 * i, 2.8, .13 / (i * i));
      note(pitch * 1.25 * i, pitch * .76 * i, 2.1, .11 / (i * i), .77);
    }
  }

  function volume() {
    if (ac) output.gain.setTargetAtTime(enabled && !quiet ? .7 : 0, ac.currentTime, .035);
  }

  return {
    get enabled() { return enabled; },
    wake() {
      if (!enabled) return;
      try {
        if (!ac) connect();
        if (ac?.state === 'suspended') ac.resume().catch(() => {});
      } catch {
        enabled = false;
      }
      quiet = false;
      volume();
    },
    mute() {
      enabled = !enabled;
      volume();
    },
    quiet() {
      quiet = true;
      volume();
    },
    update(c) {
      if (!ac || !enabled || quiet) return;
      const now = ac.currentTime;
      const gust = c.leaps[0] === null ? c.power : 0;
      const wave = Math.sin(c.time * 2.1);
      air.level.setTargetAtTime(.083 + .059 * wave + gust * .17, now, .2);
      air.hz.setTargetAtTime(190 + 56 * wave + 190 * gust, now, .12);
      wind.level.setTargetAtTime(gust * .17 + (c.boost ? .22 : 0), now, .12);
      wind.hz.setTargetAtTime(530 + c.aim * 3.8 + 80 * wave + (c.boost ? 350 : 0), now, .1);
      straw.level.setTargetAtTime(gust * (.043 + Math.sin(18 * c.time) * .022), now, .04);
    },
    cue(name) {
      if (!ac || !enabled) return;
      if (name === 'run') sing(112);
      if (name === 'calf') sing(221);
      if (name === 'lost') {
        burst(470, 100, .8, 1.4);
        note(168, 53, 1.4, .22);
      }
      if (name === 'bend' || name === 'boost') {
        for (let i = 0; i < 4; i++) {
          const lag = i * .092 + i ** 2 * .013;
          note(134 - i * 10, 56, .18, .15, lag, 'triangle');
          note(320 + i * 10, 155, .14, .05, lag, 'triangle');
          burst(1400, 360, .25, .17, lag);
        }
        burst(870, name === 'bend' ? 320 : 2600, .57, 1.6);
        if (name === 'boost') sing(235);
      }
      if (name === 'motherIn' || name === 'calfIn') {
        const pitch = name === 'motherIn' ? 68 : 102;
        note(pitch * 1.9, pitch * .66, 1.55, .58);
        burst(510, 105, 2.4, 2.58);
        burst(3000, 680, .97, 2.17, .08);
        burst(4800, 3300, .22, 2.9, .25);
        for (let i = 0; i < 17; i++) {
          const hz = 370 + Math.random() * 780;
          note(hz, hz * 1.48, .1, .035, .15 + i * .066);
        }
        if (name === 'calfIn') sing(165);
      }
    },
  };
}
