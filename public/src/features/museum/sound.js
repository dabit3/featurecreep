// All notes and foley are made locally, after an explicit opt-in.
export function soundscape() {
  let context, master, rustle, enabled = false;
  const active = new Set();

  function toggle() {
    if (!context) {
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = .48;
      master.connect(context.destination);
      rustle = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = rustle.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    enabled = !enabled;
    if (enabled) context.resume();
    else quiet();
    return enabled;
  }

  function quiet() {
    for (const source of active) source.stop();
    active.clear();
  }

  function note(frequency, duration, volume, delay = 0, end = frequency, brush = false) {
    const source = brush ? context.createBufferSource() : context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + delay;
    let pitch;
    if (brush) {
      source.buffer = rustle;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      source.connect(filter).connect(gain);
      pitch = filter.frequency;
    } else {
      source.connect(gain);
      pitch = source.frequency;
    }
    pitch.setValueAtTime(frequency, start);
    pitch.exponentialRampToValueAtTime(end, start + duration);
    gain.connect(master);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(.045, duration * .1));
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    active.add(source);
    source.onended = () => active.delete(source);
    source.start(start);
    source.stop(start + duration);
  }

  function play(event) {
    if (!enabled) return;
    switch (event) {
      case 'tiptoe':
        note(1270, .076, .072, 0, 520, true);
        note(260, .068, .044, 0, 137);
        break;
      case 'boot':
        note(124, .21, .14, 0, 73);
        note(504, .16, .18, .028, 276, true);
        break;
      case 'borrow':
        note(340, .56, .36, 0, 3600, true);
        note(880, .62, .19, 0, 392);
        note(170, 1.35, .19, .23, 285);
        note(175, 1.2, .11, .3, 283);
        break;
      case 'return':
        note(2400, .45, .24, 0, 450, true);
        [392, 587, 784].forEach((f, i) => note(f, .94, .19, i * .1));
        break;
      case 'blend':
      case 'wear':
        note(658, .58, .12);
        note(988, .53, .1, .08);
        break;
      case 'clock':
        for (const beat of [0, 1.5, 3]) {
          note(196, 3, .24, beat);
          note(397, 2.2, .115, beat);
          note(1184, .95, .043, beat);
        }
        break;
      case 'caught':
      case 'sunrise':
        note(330, .94, .23, 0, 123);
        note(220, 1.56, .21, .18, 73);
        break;
      case 'cleared':
        [262, 330, 392, 494, 587, 784, 1047].forEach((f, i) => note(f, 2.65, .19, i * .125));
        break;
    }
  }
  return { play, quiet, toggle };
}
