const melody = [392, 493.88, 587.33, 659.25, 783.99, 659.25, 587.33, 440];

export function synth(ctx, output) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function envelope(source, at, peak, attack, duration) {
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(peak, at + attack);
    amp.gain.exponentialRampToValueAtTime(.0001, at + duration);
    source.connect(amp).connect(output);
  }

  function tone(at, hz, volume, duration, end = hz, wave = 'sine', attack = .006) {
    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(hz, at);
    o.frequency.exponentialRampToValueAtTime(end, at + duration);
    envelope(o, at, volume, attack, duration);
    o.start(at);
    o.stop(at + duration);
  }

  function brush(at, hz, volume, attack, duration, end = hz) {
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(hz, at);
    filter.frequency.exponentialRampToValueAtTime(end, at + duration);
    source.connect(filter);
    envelope(filter, at, volume, attack, duration);
    source.start(at);
    source.stop(at + duration);
  }

  function marimba(at, hz) {
    tone(at, hz, .34, 1.75);
    tone(at, hz * 2, .12, .86);
    tone(at, hz * 4.01, .087, .31);
    tone(at, hz * 9.15, .04, .105);
    tone(at + .17, hz * .999, .067, 1.47);
    brush(at, 2400, .06, .002, .08);
  }

  return (event, at = ctx.currentTime) => {
    switch (event.type) {
      case 'note': {
        const index = (event.note - 1) % melody.length;
        marimba(at, event.reverse ? melody[7 - index] * .75 : melody[index]);
        break;
      }
      case 'turn':
        brush(at, 140, .6, .43, 1.9, 2300);
        brush(at + .48, 1700, .36, .19, 1.32, 120);
        tone(at, 174, .21, 1.5, 72, 'triangle', .36);
        break;
      case 'post':
      case 'remove':
        tone(at + .18, 470 + event.id * 50, .12, .106, 1520);
        tone(at + .232, 780, .041, .076, 2600);
        brush(at + .25, 3200, .16, .002, .045);
        tone(at + .305, 236, .12, .103, 94, 'triangle');
        break;
      case 'hook':
      case 'unhook':
        tone(at, 1847, .088, .31);
        tone(at + .04, 2625, .054, .39);
        brush(at + .04, 5000, .18, .004, .06);
        break;
      case 'stamp':
        brush(at + .085, 640, .26, .004, .14);
        tone(at + .095, 146, .09, .13, 91);
        break;
      case 'sign':
        for (let i = 0; i < 5; i++) brush(at + .34 + i * .19, 1850, .26, .046, .18, 5700);
        break;
      case 'miss':
        tone(at + .21, 260, .16, .32, 115, 'triangle');
        break;
      case 'won':
      case 'lost': {
        const win = event.type === 'won';
        const horn = win ? 146.83 : 110;
        if (win) [392, 493.88, 587.33, 783.99].forEach((hz, j) => marimba(at + j * .118, hz));
        for (const f of [horn, horn * 1.5, horn * 2.01]) {
          tone(at + (win ? .53 : 0), f * 1.026, .135, 1.94, f * .94, 'triangle', .17);
        }
        brush(at + .3, 590, .22, .33, 1.6, 90);
        break;
      }
    }
  };
}

export function sound() {
  let ctx, output, cue;
  return {
    start() {
      try {
        ctx ??= new AudioContext();
        ctx.resume().catch(() => {});
        if (!output) {
          output = ctx.createGain();
          output.gain.value = .58;
          output.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
          cue = synth(ctx, output);
        }
        return true;
      } catch { return false; }
    },
    stop() {
      output?.disconnect();
      output = cue = null;
    },
    play(event) { cue?.(event); },
  };
}
