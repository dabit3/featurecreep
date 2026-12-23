// A small bank of struck, slightly inharmonic resonances. No audio graph
// exists until the player explicitly turns sound on.
export function chimes() {
  let context;
  let enabled = false;
  const voices = new Set();

  function strike(source, delay, level, life, attack = .008) {
    const gain = context.createGain();
    const start = context.currentTime + delay;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, start + life);
    source.connect(gain).connect(context.destination);
    voices.add(source);
    source.onended = () => voices.delete(source);
    source.start(start);
    source.stop(start + life);
  }

  function note(hz, delay = 0, level = .095, life = .65) {
    const tone = context.createOscillator();
    tone.frequency.value = hz;
    strike(tone, delay, level, life);
  }

  function bell(hz, delay) {
    note(hz, delay, .09, 1.1);
    note(hz * 2.01, delay, .038, .64);
    note(hz * 4.27, delay, .012, .32);
  }

  function rustle() {
    const noise = context.createBuffer(1, context.sampleRate * .5, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 1; i < data.length; i++) data[i] = .91 * data[i - 1] + .09 * (Math.random() * 2 - 1);
    const source = context.createBufferSource();
    source.buffer = noise;
    strike(source, 0, .28, .5, .17);
  }

  function hush() {
    for (const voice of voices) voice.stop();
    voices.clear();
  }

  return {
    toggle() {
      if (!window.AudioContext) return false;
      context ??= new AudioContext();
      enabled = !enabled;
      if (enabled) {
        context.resume();
        bell(660, 0);
      } else hush();
      return enabled;
    },
    hush,
    play(cue, value) {
      if (!enabled) return;
      if (context.state === 'suspended') context.resume();
      if (cue === 'urn') {
        const hz = [392, 440, 523, 587, 659][value - 1];
        note(hz);
        note(hz * 2.62, 0, .045, .16);
        note(hz * 4.1, 0, .02, .09);
      } else if (cue === 'ask' || cue === 'unveil') {
        rustle();
        if (value === 'white') {
          bell(1046, .12);
          bell(1318, .22);
        } else if (value === 'black') {
          note(147, .08, .16, .85);
          bell(294, .2);
        }
        if (cue === 'ask') bell(880, value ? .51 : .2);
      } else if (cue === 'win') {
        [392, 523, 659, 784, 1046, 1318].forEach((hz, i) => bell(hz, i * .115));
        note(262, .43, .15, 2);
      } else if (cue === 'miss') {
        note(116, 0, .24, .37);
        note(219, 0, .15, .14);
        note(78, .09, .25, .6);
      }
    },
  };
}
