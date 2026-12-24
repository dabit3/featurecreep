const scale = [392, 440, 523.25, 587.33, 659.25, 784, 880, 1046.5];

export function instruments() {
  let context, output;
  let enabled = false;
  let quiet = false;

  function mix() {
    if (!context) return;
    const now = context.currentTime;
    output.gain.cancelScheduledValues(now);
    output.gain.setTargetAtTime(enabled && !quiet ? .52 : 0, now, .005);
  }

  function tone(hz, duration, volume, type = 'sine', drop = 1, delay = 0) {
    if (!enabled || quiet) return;
    const start = context.currentTime + delay;
    const wave = context.createOscillator();
    const level = context.createGain();
    wave.type = type;
    wave.frequency.setValueAtTime(hz, start);
    wave.frequency.exponentialRampToValueAtTime(hz * drop, start + duration);
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(volume, start + .006);
    level.gain.exponentialRampToValueAtTime(.0001, start + duration);
    wave.connect(level).connect(output);
    wave.start(start);
    wave.stop(start + duration);
  }

  function bell(note) {
    tone(note, .52, .32);
    tone(note * 2.01, .32, .07);
    tone(note * 3.99, .10, .04);
  }

  return {
    toggle() {
      if (!context) {
        try {
          context = new (window.AudioContext || window.webkitAudioContext)();
          output = context.createGain();
          output.gain.value = 0;
          output.connect(context.destination);
        } catch {
          return null;
        }
      }
      enabled = !enabled;
      if (enabled) context.resume().catch(() => {});
      mix();
      if (enabled) bell(523.25);
      return enabled;
    },
    silence(value) {
      quiet = value;
      mix();
      if (!quiet && enabled && context.state === 'suspended') context.resume().catch(() => {});
    },
    move(lane) { tone(320 - lane * 65, .14, .22, 'triangle', 1.55); },
    morph(key) { tone(scale['qwer'.indexOf(key)], .115, .2, 'sine', .72); },
    tap() { tone(780, .07, .09, 'triangle', .42); },
    hit({ points, protectedMiss, streak }) {
      if (points) {
        tone(166, .17, .3, 'sine', .3);
        bell(scale[(streak - 1) % scale.length]);
        if (streak % 5 === 0) tone(1174.66, .36, .14, 'sine', 1, .09);
      } else if (protectedMiss) {
        tone(524, .19, .1, 'sine', 1.5);
      } else {
        tone(190, .32, .4, 'triangle', .25);
        tone(130, .34, .2, 'sawtooth', .32);
        tone(1046, .065, .13, 'triangle', .12);
      }
    },
    finish(won) {
      const notes = won ? [523.25, 659.25, 784, 1046.5] : [293.66, 196, 146.83];
      notes.forEach((note, i) => tone(note, .48, .24, 'triangle', 1, .12 * (i + 1)));
    },
  };
}
