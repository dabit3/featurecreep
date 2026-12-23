export function createSound() {
  let audio, volume, noise, hiss;
  let muted = true;

  function init() {
    audio = new AudioContext();
    volume = audio.createGain();
    volume.gain.value = 0;
    volume.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    hiss = audio.createGain();
    hiss.gain.value = 0;
    hiss.connect(volume);
    const stream = audio.createBufferSource();
    stream.buffer = noise;
    stream.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2800;
    stream.connect(filter).connect(hiss);
    stream.start();
  }

  function note(start, end, duration, strength, delay = 0, type = 'sine') {
    const time = audio.currentTime + delay;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(strength, time + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    gain.connect(volume);
    const voice = audio.createOscillator();
    voice.type = type;
    voice.frequency.setValueAtTime(start, time);
    voice.frequency.exponentialRampToValueAtTime(end, time + duration);
    voice.connect(gain);
    voice.start(time);
    voice.stop(time + duration);
  }

  function play(event) {
    if (muted) return;
    if (event === 'splash') {
      const water = audio.createBufferSource();
      water.buffer = noise;
      const band = audio.createBiquadFilter();
      band.frequency.setValueAtTime(3200, audio.currentTime);
      band.frequency.exponentialRampToValueAtTime(250, audio.currentTime + .22);
      const fade = audio.createGain();
      fade.gain.setValueAtTime(.22, audio.currentTime);
      fade.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + .28);
      water.connect(band).connect(fade).connect(volume);
      water.start();
      water.stop(audio.currentTime + .3);
      note(480, 890, .12, .08, .03);
      note(670, 1200, .09, .04, .11);
    } else if (event === 'plug') {
      note(220, 990, .115, .37);
    } else if (event === 'lift') {
      note(760, 320, .12, .3);
    } else if (event === 'bell') {
      note(932, 928, .7, .23);
      note(1820, 1815, .36, .08);
    } else if (event === 'glug') {
      note(90, 300, .19, .21);
      note(155, 360, .13, .15, .1);
    } else if (event === 'won') {
      [392, 523, 659, 784, 1047].forEach((f, i) => {
        note(.98 * f, f, i === 4 ? .95 : .32, .22, i * .135, 'triangle');
        note(f * 1.5, f * 1.5, .42, .044, i * .135, 'sawtooth');
      });
    } else if (event === 'sunk') {
      for (let i = 0; i < 5; i++) note(350 - i * 54, 73, .55, .29, i * .155, 'triangle');
    }
  }

  function toggle() {
    if (!audio) init();
    muted = !muted;
    if (!muted) audio.resume();
    volume.gain.value = muted ? 0 : .55;
    play('bell');
    return !muted;
  }
  function pause(paused) {
    if (!audio) return;
    if (paused) audio.suspend();
    else if (!muted) audio.resume();
  }
  function flow(rate) {
    if (audio) hiss.gain.setTargetAtTime(rate * .003, audio.currentTime, .035);
  }
  return { play, toggle, pause, flow };
}
