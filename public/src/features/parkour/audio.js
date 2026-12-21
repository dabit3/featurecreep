// Low tire rumble and a narrower band of air at the window.
export function carAudio() {
  let audio, output, rolling;
  let muted = true;

  function unlock() {
    if (muted || !window.AudioContext) return;
    if (audio) {
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      return;
    }
    audio = new AudioContext();
    output = audio.createGain();
    output.connect(audio.destination);
    rolling = audio.createGain();
    rolling.gain.value = 0;
    rolling.connect(output);
    const noise = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = audio.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    for (const [type, hz, volume] of [['lowpass', 180, .51], ['bandpass', 720, .072]]) {
      const filter = audio.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      const gain = audio.createGain();
      gain.gain.value = volume;
      source.connect(filter).connect(gain).connect(rolling);
    }
    source.start();
  }

  function note(from, to, length, volume, wait = 0) {
    if (!audio || muted) return;
    const start = audio.currentTime + wait;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + .006);
    gain.gain.exponentialRampToValueAtTime(.0001, start + length);
    oscillator.connect(gain).connect(output);
    oscillator.start(start);
    oscillator.stop(start + length);
  }

  return {
    unlock,
    toggle() {
      muted = !muted;
      unlock();
      if (audio) output.gain.setTargetAtTime(muted ? 0 : 1, audio.currentTime, .012);
      return !muted;
    },
    drive(moving) {
      if (audio) rolling.gain.setTargetAtTime(moving ? 1 : 0, audio.currentTime, .12);
    },
    step: () => note(275, 76, .08, .062),
    jump: () => note(255, 830, .23, .069),
    cue: () => note(1046, 1046, .28, .075),
    miss: () => note(164, 37, .35, .26),
    land(won) {
      note(153, 63, .16, .15);
      const chime = won ? [523, 659, 784, 1046] : [659, 988];
      chime.forEach((hz, i) => note(hz, hz, .42, .08, i * .102));
    },
  };
}
