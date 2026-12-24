export function kitchen() {
  let context, master, water;
  let enabled = false, paused = false;
  const voices = new Set();

  function silence() {
    for (const node of voices) node.stop();
    voices.clear();
  }

  function sync() {
    if (!context) return;
    const hush = !enabled || paused;
    master.gain.setValueAtTime(hush ? 0 : 0.5, context.currentTime);
    if (hush) {
      silence();
      context.suspend().catch(() => {});
    } else context.resume().catch(() => {});
  }

  function play(node, delay, length, gain, filter) {
    const start = context.currentTime + delay;
    const volume = context.createGain();
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(gain, start + 0.009);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
    (filter ? node.connect(filter) : node).connect(volume).connect(master);
    node.onended = () => voices.delete(node);
    voices.add(node);
    node.start(start);
    node.stop(start + length);
  }

  function tone(hz, end, length, gain, delay = 0) {
    const note = context.createOscillator();
    const start = context.currentTime + delay;
    note.frequency.setValueAtTime(hz, start);
    note.frequency.exponentialRampToValueAtTime(end, start + length * 0.6);
    play(note, delay, length, gain);
  }

  function splash(gain) {
    const noise = context.createBufferSource();
    noise.buffer = water;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1700, context.currentTime);
    filter.frequency.exponentialRampToValueAtTime(320, context.currentTime + 0.26);
    play(noise, 0, 0.34, gain, filter);
    tone(190, 350, 0.13, 0.08, 0.025);
    tone(360, 600, 0.09, 0.04, 0.09);
  }

  function clink(delay) {
    tone(1404, 1398, 0.51, 0.14, delay);
    tone(2421, 2420, 0.31, 0.065, delay);
    tone(3805, 3800, 0.15, 0.04, delay);
  }

  function sound(event, motion = true) {
    if (!enabled || paused) return;
    switch (event.type) {
      case 'stroke':
        splash(0.33);
        break;
      case 'set':
        tone(742, 930, 0.21, 0.036);
        tone(1245, 1245, 0.17, 0.024, 0.045);
        break;
      case 'bump':
        tone(280, 81, 0.25, 0.19);
        clink(0.025);
        break;
      case 'scoop':
        splash(0.54);
        tone(320, 1060, 0.23, 0.21);
        tone([659, 784, 880, 1175][event.count - 1], 1319, 0.53, 0.17, 0.13);
        break;
      case 'win':
        [587, 740, 880, 1175, 1480, 1760, 2349].forEach((hz, i) =>
          tone(hz, hz, 0.72, 0.15, 0.28 + i * 0.105));
        break;
      case 'plate':
        tone(523, 165, 0.89, 0.16);
        tone(392, 110, 0.66, 0.15, 0.28);
        clink(motion ? 1.27 : 0.15);
        break;
    }
  }

  return {
    toggle() {
      if (!context) {
        try {
          context = new AudioContext();
          master = context.createGain();
          master.connect(context.destination);
          water = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
          const data = water.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        } catch {
          return false;
        }
      }
      enabled = !enabled;
      sync();
      if (enabled && !paused) clink(0);
      return enabled;
    },
    pause(value) {
      if (value === paused) return;
      paused = value;
      sync();
    },
    silence,
    sound,
  };
}
