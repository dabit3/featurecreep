// The motor follows the drive rather than replaying a fixed-length sample.
export function createSound() {
  let audio, output, motor, throttle;
  let enabled = false;
  function wake() {
    if (!enabled || !globalThis.AudioContext) return;
    if (!audio) {
      audio = new AudioContext();
      output = audio.createGain();
      output.gain.value = 0.31;
      output.connect(audio.destination);
      motor = audio.createOscillator();
      motor.type = 'triangle';
      throttle = audio.createGain();
      throttle.gain.value = 0;
      motor.connect(throttle).connect(output);
      motor.start();
    }
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  }

  function tone(from, to, duration, gain, delay = 0, wave = 'sine') {
    const at = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const volume = audio.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(gain, at + 0.016);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(volume).connect(output);
    osc.start(at);
    osc.stop(at + duration);
  }

  return {
    wake,
    toggle() {
      enabled = !enabled;
      wake();
      if (output) output.gain.setTargetAtTime(enabled ? 0.31 : 0, audio.currentTime, 0.015);
      return enabled;
    },
    roll(speed) {
      if (!audio) return;
      const now = audio.currentTime;
      motor.frequency.setTargetAtTime(70 + speed * 75, now, 0.09);
      throttle.gain.setTargetAtTime(speed * 0.14, now, 0.04);
    },
    play(cue) {
      if (!enabled || !audio) return;
      switch (cue) {
        case 'flight':
          tone(44, 390, 1.23, 0.43, 0, 'triangle');
          tone(610, 90, 0.94, 0.18, 0.29);
          break;
        case 'bump':
          tone(152, 38, 0.26, 0.96, 0, 'triangle');
          tone(671, 130, 0.11, 0.33, 0.04);
          break;
        case 'turn':
          tone(312, 630, 0.18, 0.22);
          tone(147, 228, 0.76, 0.18, 0.08, 'triangle');
          break;
        case 'loaded':
          [330, 415, 494, 659, 988].forEach((note, i) => tone(note, note, 0.8, 0.4, i * 0.12));
          break;
        case 'dawn':
          tone(349, 310, 0.52, 0.46);
          tone(262, 132, 0.84, 0.53, 0.28);
          break;
        case 'tick': tone(638, 506, 0.09, 0.36); break;
        default:
          tone(502, 502, 0.12, 0.41);
          tone(753, 753, 0.13, 0.32, 0.06);
      }
    },
  };
}
