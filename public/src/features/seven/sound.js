// No context, oscillators or sample generation until the sound switch is on.
export function sushiBar() {
  let audio, master, motor, noise;
  let enabled = false;

  function tone(hz, to, length, volume, delay = 0, type = 'sine') {
    const at = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(hz, at);
    oscillator.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    oscillator.connect(gain).connect(master);
    oscillator.start(at);
    oscillator.stop(at + length);
  }

  function swish(hz, length, volume, delay = 0) {
    const at = audio.currentTime + delay;
    const source = audio.createBufferSource();
    source.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(hz, at);
    filter.frequency.exponentialRampToValueAtTime(hz * .37, at + length);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    source.connect(filter).connect(gain).connect(master);
    source.start(at);
    source.stop(at + length);
  }

  function toggle() {
    if (!audio) {
      audio = new AudioContext();
      master = audio.createGain();
      master.connect(audio.destination);
      motor = audio.createGain();
      motor.gain.value = 0;
      motor.connect(master);
      for (const frequency of [64, 129]) {
        const hum = audio.createOscillator();
        hum.frequency.value = frequency;
        hum.connect(motor);
        hum.start();
      }
      noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const channel = noise.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
    }
    enabled = !enabled;
    if (enabled) {
      audio.resume();
      master.gain.setValueAtTime(1, audio.currentTime);
      tone(660, 660, .3, .08);
    } else {
      master.gain.setValueAtTime(0, audio.currentTime);
    }
    return enabled;
  }

  function belt(moving) {
    if (audio) motor.gain.setTargetAtTime(moving && enabled ? .016 : 0, audio.currentTime, .034);
  }

  function play(event) {
    if (!enabled) return;
    if (event === 'jump') {
      tone(225, 590, .18, .055);
      swish(2300, .19, .11);
    } else if (event === 'splash') {
      swish(5100, .31, .15);
      tone(206, 68, .15, .19);
      tone(1260, 1250, .38, .068, .03);
      tone(2850, 2840, .16, .02, .03);
    } else if (event === 'step') {
      for (const delay of [0, .215]) {
        swish(700, .09, .1, delay);
        tone(141, 68, .14, .12, delay);
      }
    } else if (event === 'order') {
      for (const partial of [1, 2.07, 2.95]) {
        tone(990 * partial, 990 * partial, 1.3 / partial, .118 / partial);
      }
    } else if (event === 'door') {
      [1047, 1319, 1568].forEach((hz, i) => tone(hz, hz, 1, .07, i * .09));
    } else if (event === 'river') {
      swish(4700, .9, .27);
      [523, 784, 988, 1175, 1568].forEach((hz, i) => tone(hz, hz, .63, .067, i * .072));
    } else if (event === 'lost') {
      swish(400, .31, .2);
      tone(310, 68, .55, .1, 0, 'triangle');
    }
  }

  return { toggle, belt, play };
}
