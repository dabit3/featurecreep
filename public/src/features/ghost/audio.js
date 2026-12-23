export function soundscape() {
  let audio;
  let volume;
  let enabled = false;

  function note(start, end, duration, level, type = 'sine', delay = 0) {
    const at = audio.currentTime + delay;
    const voice = audio.createOscillator();
    const gain = audio.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(start, at);
    voice.frequency.exponentialRampToValueAtTime(end, at + duration);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + Math.min(.024, duration / 5));
    gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    voice.connect(gain).connect(volume);
    voice.start(at);
    voice.stop(at + duration);
  }

  function play(name) {
    if (!enabled) return;
    if (name === 'chime' || name === 'midnight') {
      const bells = name === 'midnight' ? [392, 494, 587, 784] : [392, 294];
      bells.forEach((hz, i) => {
        note(hz, hz, 1.8, .24, 'sine', i * .38);
        note(hz * 2.014, hz * 2.014, 1.3, .1, 'sine', i * .38);
      });
    } else if (name === 'shimmer') {
      [659, 784, 988, 1318].forEach((hz, i) => note(hz, hz * 1.04, .7, .1, 'sine', i * .055));
    } else if (name === 'scare') {
      note(186, 79, .79, .33, 'triangle');
      note(335, 860, .27, .24, 'sine', .09);
      note(857, 473, .25, .19, 'sine', .31);
    } else if (name === 'floor') {
      note(83, 61, .3, .19, 'triangle');
      note(208, 363, .37, .043, 'sawtooth', .05);
      note(347, 217, .19, .035, 'sawtooth', .23);
    } else if (name === 'focus') {
      note(990, 990, .12, .11);
      note(1320, 1320, .1, .08, 'sine', .12);
    } else if (name === 'flash') {
      note(3100, 124, .07, .22, 'sawtooth');
      note(1150, 53, .08, .19, 'square', .085);
      note(442, 777, .45, .044, 'triangle', .16);
    } else if (name === 'loss') {
      note(294, 98, 1.16, .24, 'triangle');
      note(186, 71, 1.28, .28, 'sine', .12);
    }
  }

  function toggle() {
    if (!audio) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      audio = new Context();
      volume = audio.createGain();
      volume.connect(audio.destination);
    }
    enabled = !enabled;
    volume.gain.value = enabled ? .36 : 0;
    if (enabled) {
      audio.resume();
      play('shimmer');
    }
    return enabled;
  }

  return { toggle, play };
}
