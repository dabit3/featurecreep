export function chimes() {
  let context;
  let enabled = false;
  function note(frequency, duration, gain, delay = 0, type = 'sine') {
    if (!context || !enabled) return;
    const start = context.currentTime + delay;
    const wave = context.createOscillator();
    const volume = context.createGain();
    wave.type = type;
    wave.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(gain, start + .008);
    volume.gain.exponentialRampToValueAtTime(.0001, start + duration);
    wave.connect(volume).connect(context.destination);
    wave.start(start);
    wave.stop(start + duration);
  }
  function play(event) {
    if (event === 'step') {
      note(144, .12, .074, 0, 'triangle');
      note(106, .14, .07, .19, 'triangle');
    } else {
      const chord = {
        clear: [392, 493.88, 587.33, 783.99, 987.77],
        wind: [987.77, 783.99, 659.26, 493.88, 392, 246.94],
        key: [659.26, 987.77, 1318.51],
        click: [493.88, 659.26],
      }[event];
      chord.forEach((f, i) => {
        note(f, 1.12, .059, i * .094);
        note(f * 2.01, .37, .026, i * .094);
      });
    }
  }
  function toggle() {
    if (!window.AudioContext) return false;
    context ??= new AudioContext();
    enabled = !enabled;
    if (enabled) {
      context.resume();
      play('click');
    } else context.suspend();
    return enabled;
  }
  return { play, toggle };
}
