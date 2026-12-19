// A bossa nova in eight bars. Schedule from dance time, not a separate timer,
// so the band stops on pause and the last cadence lands on the bouquet.
export function band() {
  let audio;
  let master;
  let last = -1;
  let enabled = false;
  const chords = [
    [50, 57, 65, 69], [55, 59, 65, 69], [48, 55, 64, 71], [53, 60, 64, 69],
    [47, 57, 62, 65], [52, 59, 62, 68], [45, 55, 60, 64], [45, 55, 61, 64],
  ];
  const tune = [77, 76, 74, 72, 71, 72, 74, 69, 67, 71, 72, 76, 81, 79, 76, 72];

  function note(midi, duration, volume, delay = 0, type = 'sine') {
    if (!enabled) return;
    const now = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const level = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(volume, now + .014);
    level.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(level).connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }
  function chime(notes) {
    notes.forEach((m, i) => note(m, .8, .13, i * .09));
  }
  return {
    toggle() {
      if (!audio) {
        audio = new AudioContext();
        master = audio.createGain();
        master.connect(audio.destination);
      }
      enabled = !enabled;
      audio.resume();
      master.gain.setTargetAtTime(enabled ? .55 : 0, audio.currentTime, .018);
      chime([69, 76]);
      return enabled;
    },
    reset() { last = -1; },
    chime,
    beat(time) {
      const index = Math.floor(time * 4);
      if (!enabled || index === last || index >= 128) return;
      last = index;
      const chord = chords[Math.floor(index / 8) % 8];
      const beat = index % 8;
      if (beat === 0 || beat === 4) note(chord[0] - 12, .47, .21, 0, 'triangle');
      if ([0, 3, 6].includes(beat)) chord.slice(1).forEach(m => note(m, .34, .065, 0, 'triangle'));
      if (beat % 2 === 0) note(tune[(index / 2) % tune.length], .44, .07);
    },
  };
}
