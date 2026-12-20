// All instruments feed the same short, asymmetric canyon impulse.
export function soundstage(ctx) {
  const bus = ctx.createGain();
  const out = ctx.createGain();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -15;
  limit.ratio.value = 5;
  bus.connect(limit).connect(out).connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
  const impulse = ctx.createBuffer(2, Math.floor(1.65 * ctx.sampleRate), ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const t = i / ctx.sampleRate;
      if (t > .08) data[i] = samples[i + ch * 1200] * .009 * (1 - i / data.length) ** 3;
    }
    for (const [delay, strength] of [[.118, .16], [.251, .09], [.42, .06]]) {
      data[Math.round((delay + ch * .016) * ctx.sampleRate)] = strength;
    }
  }
  const echo = ctx.createConvolver();
  echo.normalize = false;
  echo.buffer = impulse;
  bus.connect(echo).connect(limit);

  function envelope(source, start, duration, peak, attack) {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(peak, start + attack);
    env.gain.exponentialRampToValueAtTime(.0001, start + duration);
    source.connect(env).connect(bus);
  }

  function tone(time, notes, duration, level, type = 'sine', attack = .012) {
    const source = ctx.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(notes[0], time);
    notes.slice(1).forEach((f, i) => {
      source.frequency.exponentialRampToValueAtTime(f, time + (i + 1) * duration / (notes.length - 1));
    });
    envelope(source, time, duration, level, attack);
    source.start(time);
    source.stop(time + duration);
  }

  function breath(time, frequency, duration, level, q = 1, attack = .008) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    source.connect(filter);
    envelope(filter, time, duration, level, attack);
    source.start(time, Math.random());
    source.stop(time + duration);
  }

  function call(kind, time, pouring) {
    if (kind === 'whale') {
      const length = pouring ? 2.9 : 2.05;
      const contour = pouring ? [148, 215, 258, 232, 169, 115, 86] : [112, 159, 208, 202, 220, 128, 94];
      for (const [harmonic, gain] of [[1, .26], [2.005, .095], [3, .04], [4.02, .013]]) {
        tone(time, contour.map(n => n * harmonic), length, gain, 'sine', length * .33);
      }
      tone(time + .55, [510, 454, 365, 248], length * .72, .048, 'sine', .41);
      breath(time, 240, length, .25, 2.6, .4);
    } else if (kind === 'door') {
      tone(time, [510, 665, 420], .13, .038, 'triangle');
      const t = time + .1;
      breath(t, 760, .21, .53);
      breath(t, 140, .36, 1.2);
      for (const [f, gain] of [[103, .4], [170, .19], [293, .09]]) {
        tone(t, [f * 1.65, f, f * .94, f * .8], .43, gain, 'triangle', .003);
      }
      breath(t + .055, 2100, .09, .16);
      tone(t + .09, [980, 640], .16, .045);
    } else if (kind === 'bird') {
      [0, .14, .28, .48, .56, .64].forEach((offset, i) => {
        const base = 1340 + (i % 3) * 210;
        tone(time + offset, [base, base * 1.32, base * 1.09, base * .8], .17, .079, 'sine', .045);
      });
    } else if (kind === 'bell') {
      [1, 2.01, 2.39, 3.03, 4.17, 5.43].forEach((ratio, i) => {
        tone(time, [(pouring ? 330 : 392) * ratio], 2.6 - i * .26, .16 / (i + 1), 'sine', .005);
      });
    } else if (kind === 'record') {
      breath(time, 2300, 1.25, .08, 1.1, .2);
      [293.66, 349.23, 440, 523.25].forEach((f, i) => {
        tone(time + .01 * i, [f * .91, f, f, f * .985], .62, .055, 'triangle', .055);
      });
      [587, 523, 440, 392].forEach((f, i) =>
        tone(time + .19 + .11 * i, [f, f, f * .83], .3, .064, 'triangle', .023));
    }
  }

  function play(event, kind) {
    const t = ctx.currentTime;
    if (event === 'catch' || event === 'pour' || event === 'listen') {
      const pour = event === 'pour';
      call(kind, t + (pour ? .08 : 0), pour);
      if (event === 'listen') return;
      tone(t, [405, 920, 660], .097, .12);
      if (pour) {
        for (let i = 0; i < 6; i++) tone(t + .042 * i, [320 + i * 65, 650 + i * 88], .11, .048);
        breath(t, 2200, .63, .09, 1, .15);
      } else {
        tone(t + .34, [1558], .43, .037);
        tone(t + .38, [1140], .29, .048);
        tone(t + .41, [310, 130], .1, .12);
      }
    } else if (event === 'step' || event === 'land') {
      const hit = event === 'land' ? .27 : .12;
      breath(t, kind === 'rock' ? 1150 : 480, .14, hit);
      tone(t, [150, 65], .13, hit * .67);
      if (kind === 'door') tone(t, [268, 197], .14, hit / 2, 'triangle');
      if (kind && kind !== 'rock' && kind !== 'door') {
        tone(t, [kind === 'bell' ? 987 : 587], .33, hit * .13);
      }
    } else if (event === 'jump' || event === 'spring') {
      breath(t, 1420, .34, .13);
      tone(t, [140, 460], .23, .11);
      if (event === 'spring') call('bell', t, true);
    } else if (event === 'fall' || event === 'fade') {
      tone(t, [398, 190, 94], .62, .08, 'triangle', .05);
      breath(t, 750, .88, .12, 1, .14);
    } else if (event === 'note' || event === 'across' || event === 'won') {
      const notes = event === 'note' ? [1175, 1568] : event === 'won'
        ? [294, 440, 587, 740, 880, 1175, 1480, 1760] : [440, 587, 880];
      notes.forEach((f, i) => tone(t + .098 * i, [f], 1.2, .089, 'triangle'));
    }
  }
  return { play, mute: silent => out.gain.setTargetAtTime(silent ? 0 : .83, ctx.currentTime, .02) };
}
