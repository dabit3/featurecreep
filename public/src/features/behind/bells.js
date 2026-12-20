// A small brass bell with inharmonic overtones, and short filtered splashes.
export function bells(button) {
  let audio, gain, water;
  let enabled = false;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) button.hidden = true;

  function note(hz, end, volume, duration, delay = 0) {
    const sound = audio.createOscillator();
    const envelope = audio.createGain();
    const start = audio.currentTime + delay;
    sound.frequency.setValueAtTime(hz, start);
    sound.frequency.exponentialRampToValueAtTime(end, start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + 0.005);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    sound.connect(envelope).connect(gain);
    sound.start(start);
    sound.stop(start + duration);
  }

  function strike(hz, delay) {
    note(hz, hz, 0.22, 0.8, delay);
    note(hz * 2.76, hz * 2.76, 0.065, 0.37, delay);
    note(hz * 5.4, hz * 5.4, 0.018, 0.15, delay);
  }

  function play(kind) {
    if (!enabled) return;
    if (kind === 'coin') {
      strike(880, 0);
      strike(1318, 0.079);
    } else if (kind === 'step' || kind === 'land') {
      const splash = audio.createBufferSource();
      splash.buffer = water;
      splash.playbackRate.value = kind === 'land' ? 0.42 : 1 + 0.2 * Math.random();
      splash.connect(gain);
      splash.start();
      if (kind === 'land') note(182, 62, 0.28, 0.25);
    } else if (kind === 'bump') {
      note(320, 124, 0.17, 0.12);
    } else if (kind === 'awaken') {
      note(300, 84, 0.24, 1.05);
      note(292, 78, 0.19, 1.08);
    } else if (kind === 'caught' || kind === 'crossed') {
      [659, 587, 440, 220].forEach((hz, i) => strike(hz, i * 0.115));
    }
  }

  button.addEventListener('click', () => {
    if (!audio) {
      audio = new Audio();
      gain = audio.createGain();
      gain.connect(audio.destination);
      water = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.12), audio.sampleRate);
      const samples = water.getChannelData(0);
      let low = 0;
      for (let i = 0; i < samples.length; i++) {
        low = low * 0.77 + 0.23 * (Math.random() * 2 - 1);
        samples[i] = low * 0.24 * Math.exp(-i * 6 / samples.length);
      }
    }
    audio.resume();
    enabled = !enabled;
    gain.gain.setTargetAtTime(enabled ? 0.48 : 0, audio.currentTime, 0.01);
    button.setAttribute('aria-pressed', String(enabled));
    if (enabled) strike(659, 0);
  });
  return play;
}
