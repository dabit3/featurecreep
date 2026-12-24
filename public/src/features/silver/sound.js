export function stadiumSound() {
  let context, master, air;
  let enabled = false;
  let paused = false;

  function mix() {
    if (master) {
      master.disconnect();
      master = null;
    }
    if (!enabled || paused) return;
    master = context.createGain();
    master.gain.value = .47;
    master.connect(context.destination);
  }

  function envelope(node, start, length, level, attack) {
    const volume = context.createGain();
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(level, start + attack);
    volume.gain.exponentialRampToValueAtTime(.0001, start + length);
    node.connect(volume).connect(master);
  }

  function tone(from, to, length, level, after = 0, type = 'sine') {
    const note = context.createOscillator();
    const start = context.currentTime + after;
    note.type = type;
    note.frequency.setValueAtTime(from, start);
    note.frequency.exponentialRampToValueAtTime(to, start + length);
    envelope(note, start, length, level, .004);
    note.start(start);
    note.stop(start + length);
  }

  function noise(hz, length, level, attack = .004, after = 0) {
    const start = context.currentTime + after;
    const source = context.createBufferSource();
    source.buffer = air;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    filter.Q.value = .85;
    envelope(filter, start, length, level, attack);
    source.connect(filter);
    source.start(start, Math.random() * .25);
    source.stop(start + length);
  }

  function applause() {
    noise(730, 1.6, .43, .3);
    noise(1380, 1.35, .23, .26);
    for (let i = 0; i < 23; i++) noise(1200 + Math.random() * 1500,
      .08, .1 + Math.random() * .12, .002, i * .045 + Math.random() * .045);
  }

  function cue(name) {
    if (!master) return;
    switch (name) {
      case 'step':
        noise(4800, .072, .34);
        tone(168, 54, .074, .24);
        noise(2900, .048, .16, .002, .024);
        break;
      case 'lift':
        tone(174, 38, .21, .6);
        noise(2550, .15, .45);
        break;
      case 'sand':
        noise(430, .52, .55);
        noise(3600, .46, .33, .032);
        noise(8100, .34, .12, .06, .04);
        break;
      case 'foul':
        noise(1200, .62, .31, .09);
        tone(124, 116, .39, .19, .04, 'sawtooth');
        tone(130, 122, .39, .14, .04, 'square');
        break;
      case 'fired':
        noise(600, .54, .4, .08);
        [293, 233, 196, 138].forEach((hz, i) => {
          tone(hz, hz * .89, .67, .25, i * .15, 'triangle');
          tone(hz / 2, hz * .39, .75, .14, i * .15, 'sawtooth');
        });
        break;
      case 'silver':
      case 'won':
        applause();
        for (const [i, hz] of (name === 'won' ? [659, 988, 1319, 1480, 1976] : [831, 1245, 1661]).entries()) {
          tone(hz, hz, .95, .28, i * .134);
          tone(hz * 2.71, hz * 2.7, .32, .06, i * .134);
        }
        break;
      case 'miss':
        noise(875, .71, .36, .12);
        tone(311, 220, .51, .25, .06, 'triangle');
        break;
      case 'on':
        tone(660, 660, .24, .27);
        tone(990, 990, .36, .22, .076);
        break;
    }
  }

  return {
    cue,
    toggle() {
      if (!context) {
        if (!window.AudioContext) return false;
        context = new AudioContext();
        air = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const data = air.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
      }
      enabled = !enabled;
      if (enabled) context.resume();
      mix();
      cue('on');
      return enabled;
    },
    pause(value) {
      if (paused === value) return;
      paused = value;
      mix();
    },
  };
}
