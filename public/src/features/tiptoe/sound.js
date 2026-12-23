const notes = [261.63, 293.66, 329.63, 392, 440, 523.25];

export function hearth() {
  let context, noise, output;
  let on = false, paused = false;

  function envelope(level, start, length) {
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(level, start + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    gain.connect(output);
    return gain;
  }

  function tone(hz, level, length, delay = 0, bend = 1) {
    const start = context.currentTime + delay;
    const note = context.createOscillator();
    note.frequency.setValueAtTime(hz, start);
    note.frequency.exponentialRampToValueAtTime(hz * bend, start + length);
    note.connect(envelope(level, start, length));
    note.start(start);
    note.stop(start + length);
  }

  function rustle(hz, level, length, delay = 0) {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = hz;
    source.connect(filter);
    if (length) {
      const start = context.currentTime + delay;
      filter.connect(envelope(level, start, length));
      source.start(start);
      source.stop(start + length);
    } else {
      const volume = context.createGain();
      volume.gain.value = level;
      filter.connect(volume).connect(output);
      source.start();
    }
  }

  function startFire() {
    context = new AudioContext();
    output = context.createGain();
    output.gain.value = .56;
    output.connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * 6, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    rustle(340, .2);
    rustle(1800, .016);
    setInterval(() => {
      if (!on || paused || Math.random() > .42) return;
      rustle(1000 + 2500 * Math.random(), .04, .036);
      rustle(630, .05, .085, .06);
    }, 316);
  }

  function sync() {
    if (!context) return;
    if (on && !paused) context.resume();
    else context.suspend();
  }

  function play(kind, step) {
    if (!on || paused) return;
    if (kind === 'step') {
      tone(notes[(step - 1) % 6], .22, .125, 0, .58);
      rustle(1400, .16, .085);
    } else if (kind === 'adjust') {
      tone(685, .11, .076, 0, .8);
      tone(376, .09, .048);
    } else if (kind === 'roll') {
      rustle(650, .27, .35);
    } else if (kind === 'crumb') {
      for (let i = 0; i < 7; i++) rustle(4300 - i * 500, .38 - i * .043, .07, i * .032);
    } else if (kind === 'ring') {
      for (const [i, hz] of [1275, 1904, 3870, 5420].entries()) tone(hz, .16 / (i + 1), .82 - i * .16);
    } else if (kind === 'saucer') {
      for (const [i, hz] of [523.25, 659.25, 784, 1046.5].entries()) {
        tone(hz, .115, 1.28, i * .12);
        tone(hz * 2.72, .044, .6, i * .12);
      }
    }
  }

  return {
    toggle() {
      if (!context) startFire();
      on = !on;
      sync();
      play('adjust');
      return on;
    },
    pause(value) {
      paused = value;
      sync();
    },
    play,
  };
}
