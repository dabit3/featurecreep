export function studioSound() {
  let ctx, output, crackle, enabled = false, paused = false, lastClack = 0;

  function note(from, to, length, level, delay = 0, noise = false) {
    if (!enabled || paused) return;
    const start = ctx.currentTime + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + .002);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    gain.connect(output);
    let source, pitch;
    if (noise) {
      source = ctx.createBufferSource();
      source.buffer = crackle;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .75;
      pitch = filter.frequency;
      source.connect(filter).connect(gain);
    } else {
      source = ctx.createOscillator();
      pitch = source.frequency;
      source.connect(gain);
    }
    pitch.setValueAtTime(from, start);
    pitch.exponentialRampToValueAtTime(to, start + length);
    source.start(start);
    source.stop(start + length);
  }

  function mix() {
    if (!ctx) return;
    output.gain.setTargetAtTime(enabled && !paused ? .56 : 0, ctx.currentTime, .008);
  }

  function toggle() {
    if (!ctx) {
      if (!window.AudioContext) return false;
      ctx = new AudioContext();
      output = ctx.createGain();
      output.gain.value = 0;
      output.connect(ctx.destination);
      crackle = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const samples = crackle.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    enabled = !enabled;
    if (enabled) ctx.resume().catch(() => {});
    mix();
    note(1240, 1250, .23, .18);
    return enabled;
  }

  function chop(id, grade) {
    if (id === 'soap' || id === 'candle') {
      note(5400, 420, .26, .42, 0, true);
      note(1200, 2400, .12, .23, .05, true);
    } else if (id === 'rainbow' || id === 'mystery') {
      note(1600, 310, .22, .3, .005, true);
    } else {
      note(2250, 170, .18, .55, 0, true);
      for (let i = 0; i < 6; i++) {
        note(4300 + i * 320, 720, .025, .25, i * .012, true);
        note(380 + i * 60, 850, .03, .08, .06 + i * .013);
      }
      if (id === 'melon' || id === 'avocado') note(880, 70, .14, .5, .03, true);
    }
    note(3200, 3800, .074, .11, .045);
    note(268, 88, .16, .64, .046);
    note(1050, 310, .072, .62, .045, true);
    if (grade >= 95) note(1319, 1320, .23, .09, .085);
  }

  function clack(force) {
    if (!enabled || paused || force < 88 || ctx.currentTime - lastClack < .085) return;
    lastClack = ctx.currentTime;
    note(360, 120, .089, Math.min(.21, force / 1700));
    note(950, 280, .075, .29, 0, true);
  }

  function finish({ photo, passed }) {
    if (photo) {
      note(3500, 300, .088, .54, 0, true);
      note(1700, 1200, .048, .34, .095, true);
      note(540, 83, .075, .28, .105);
    }
    const chord = passed ? [523, 659, 784, 1047, 1568] : [330, 247];
    chord.forEach((hz, i) => note(hz, hz, .37, .16, .12 + i * .085));
  }

  return { toggle, chop, clack, finish, pause(value) { paused = value; mix(); } };
}
