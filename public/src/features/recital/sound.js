export function createSound() {
  let ctx, noise, hall, input, master, playing;
  const active = new Set();
  const rand = Math.random;

  function unlock() {
    try {
      if (!ctx) {
        const audio = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
        if (!audio.createConvolver || !audio.createWaveShaper || !audio.createBiquadFilter ||
            !audio.createOscillator || !audio.createBufferSource) return;
        const rate = audio.sampleRate;
        noise = audio.createBuffer(1, rate, rate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < rate; i++) data[i] = 2 * rand() - 1;
        // Glass reflections arrive before a darker, diffuse stereo tail.
        hall = audio.createBuffer(2, Math.floor(rate * 1.56), rate);
        for (let side = 0; side < 2; side++) {
          const ir = hall.getChannelData(side);
          let lp = 0, decay = .015 * Math.sqrt(48000 / rate);
          const loss = Math.exp(-3.6 / rate);
          for (let i = Math.floor(.031 * rate); i < ir.length; i++) {
            lp += (.49 - .19 * i / rate) * (2 * rand() - 1 - lp);
            ir[i] = lp * (decay *= loss);
          }
          [.016, .029, .043, .068].forEach((t, i) => {
            ir[Math.floor(rate * (t + side * (i % 2 ? -.005 : .003)))] += .14 * (-.72) ** i;
          });
        }
        ctx = audio;
      }
      if (!input) room();
      if (ctx.state !== 'running') return ctx.resume?.()?.catch?.(() => {});
    } catch { input = null; }
  }

  function room() {
    const reflections = ctx.createConvolver();
    reflections.normalize = false;
    reflections.buffer = hall;
    master = ctx.createGain();
    input = ctx.createGain();
    input.connect(reflections).connect(master);
    input.connect(master);
    const limit = ctx.createWaveShaper();
    limit.curve = Float32Array.from({ length: 1025 }, (_, i) => .94 * Math.tanh((i - 512) / 210));
    master.gain.value = .46;
    master.connect(limit).connect(ctx.destination);
  }

  function play(action) {
    if (!input || ctx.state === 'closed') return;
    playing = true;
    action(ctx.currentTime + .003);
  }

  function stop() {
    if (!playing || !input) return;
    playing = false;
    // Retire the entire room so even an immediate restart has no old echoes.
    const t = ctx.currentTime;
    master.gain.setValueAtTime(ctx.state === 'running' ? .46 : 0, t).linearRampToValueAtTime(0, t + .009);
    for (const src of active) src.stop(t + .01);
    active.clear();
    try { room(); } catch { input = null; }
  }

  function voice(pan) {
    const out = ctx.createGain();
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      out.connect(p).connect(input);
    } else out.connect(input);
    return out;
  }

  // A freely ringing mode, or a patch of filtered friction when Q is supplied.
  function mode(out, t, hz, amp, attack, life, endHz = hz, q = 0, cut = Infinity, body = 0) {
    const src = q ? ctx.createBufferSource() : ctx.createOscillator();
    const tone = q ? ctx.createBiquadFilter() : src;
    if (q) {
      src.buffer = noise;
      tone.type = 'bandpass';
      tone.Q.value = q;
      src.connect(tone);
    }
    tone.frequency.setValueAtTime(hz, t);
    if (endHz !== hz) tone.frequency.exponentialRampToValueAtTime(endHz, t + Math.min(.13, life));
    const env = ctx.createGain();
    tone.connect(env).connect(out);
    const gain = env.gain;
    gain.setValueAtTime(0, t).linearRampToValueAtTime(amp, t + attack);
    if (body) gain.exponentialRampToValueAtTime(amp * body, t + .082);
    gain.exponentialRampToValueAtTime(amp * .001, t + life);
    if (q) src.start(t, rand() * .5);
    else src.start(t);
    active.add(src);
    src.onended = () => active.delete(src);
    src.stop(Math.min(t + life, cut));
  }

  function strike(t, key, v, hold) {
    if (v <= 0) return;
    const out = voice((key - 59) / 92);
    const stretch = ((key - 60) / 30) ** 3 * 7;
    const f = 440 * 2 ** ((key - 69 + stretch / 100) / 12);
    const power = .14 * v ** 1.22;
    const bass = Math.min(1, (100 / f) ** 1.8);
    const release = .51 + 23 / f + Math.max(0, key - 76) * .058;
    const end = t + hold + release;
    out.gain.setValueAtTime(1, t + hold).exponentialRampToValueAtTime(.001, end);
    mode(out, t, 290, power * 1.8, .006, .17, 145, 1.1);
    mode(out, t, 1150 + 2600 * v, power * (.16 + .34 * v), .003, .068, 1400, .8);
    mode(out, t + .009, 159 + rand() * 7, power * .21, .008, .26, 135);
    mode(out, t + hold, 285, power * .24, .009, .133, 220, 1.6);
    // Sympathetic strings ring across the harp after the key is damped.
    const bloom = voice((61 - key) / 64);
    mode(bloom, t, f * .9987, power * .21, .089, 2.05 + hold);
    mode(bloom, t, f * 2.002, power * .24, .078, 1.75 + hold);
    // Stiff strings stretch the upper partials; hammer position notches the eighth.
    const stiffness = .000065 + .00011 * (f / 260) ** 1.6 + .00009 * (50 / f) ** 2;
    for (let n = 1; n <= 52; n += n > 14 ? 3 : 1) {
      const hz = n * f * Math.sqrt(1 + stiffness * (n * n - 1));
      if (hz > 5700) break;
      const weight = n === 1 ? 1.12 : n === 2 ? .89 + .3 * bass : Math.abs(Math.sin(n * .38)) / n ** (.82 - .19 * bass);
      const felt = Math.exp(-(n - 1) / (3 + 41 * v ** 2)) / (1 + (hz / (800 + v * 3300)) ** 2);
      const bridge = Math.min(1, (hz / 101) ** 3) * (1 + .17 * Math.cos(hz * .047) + .19 * Math.cos(hz * .083));
      const amp = power * weight * felt * bridge * (n > 7 ? 2.25 : n > 2 ? .87 : 1);
      if (n > 3 && amp < .0018) continue;
      const life = (7.1 + 1.6 * Math.cos(n * 3.2)) / (.58 + hz / 480 + .002 * n ** 1.47);
      const onset = t + .001 + rand() * Math.min(.0035, .5 / f);
      const attack = .003 + 1.87 / (hz + 81) + .002 * rand();
      mode(out, onset, hz * 1.0008, amp, attack, life, hz, 0, end, .79 / (1 + .007 * n));
      if (n <= 3) {
        const twin = hz + (n % 2 ? 1 : -1) * Math.min(.0029 * hz, .44 + hz * .00067);
        mode(out, onset + .038 / hz, twin, amp * .44, attack * 2, life * 1.4, twin, 0, end);
      }
    }
  }

  function click(direction) {
    play(t => {
      const out = voice(.24);
      const up = direction > 0;
      const brass = (up ? 1120 : 905) * (.97 + .06 * rand());
      mode(out, t, brass, .028, .001, .17);
      mode(out, t, brass * 2.61, .014, .001, .077);
      mode(out, t + .024, brass * .73, .019, .001, .102);
      mode(out, t, 1600, .084, .002, .064, 710, 1);
      const hemp = 290 + 100 * rand();
      mode(out, t, 810, .13, .024, .33, up ? 1200 : 550, 1.8);
      for (let i = 0; i < 5; i++) {
        const hz = hemp * (up ? 1 + .082 * i : 1.1 - .068 * i);
        const at = t + .016 + i * .028 + rand() * .011;
        mode(out, at, hz, .014 * (1 - i * .14), .007, .094, hz * 1.04);
        mode(out, at, hz, .28, .013, .11, hz * .94, 15);
      }
    });
  }

  function thump() {
    play(t => {
      const out = voice(-.12);
      mode(out, t, 99, .19, .004, .38, 58);
      mode(out, t, 226, .54, .002, .221, 102, 1.6);
      mode(out, t + .009, 1240, .25, .001, .09, 620, .8);
      mode(out, t + .048, 147, .085, .003, .17, 94);
      mode(out, t + .018, 198, .065, .008, .53, 183);
    });
  }

  function jump() {
    play(t => {
      const root = 45 + Math.floor(rand() * 5);
      [0, 13, 18, 19].forEach((n, i) => strike(t + .022 * i, root + n, .94, .17));
    });
  }

  const note = (key, velocity, hold, delay = 0) => play(t => strike(t + delay, key, velocity, hold));
  return { unlock, note, click, thump, jump, stop };
}
