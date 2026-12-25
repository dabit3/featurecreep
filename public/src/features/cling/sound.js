export function makeSound() {
  let context, output, motor, drive, noise;
  let muted = false;

  function gain(to, level) {
    const node = context.createGain();
    node.gain.value = level;
    node.connect(to);
    return node;
  }

  function hiss(to, cutoff, type) {
    const node = context.createBufferSource();
    node.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = cutoff;
    node.connect(filter).connect(to);
    return node;
  }

  function unlock() {
    if (muted) return;
    if (!context) {
      try { context = new AudioContext(); } catch { return; }
      output = gain(context.destination, 0);
      motor = gain(output, 0);
      const rate = context.sampleRate;
      noise = context.createBuffer(1, rate * 2, rate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const cloth = hiss(gain(motor, .45), 384, 'lowpass');
      cloth.loop = true;
      cloth.start();
      drive = context.createOscillator();
      drive.type = 'triangle';
      drive.frequency.value = 73;
      drive.connect(gain(motor, .087));
      drive.start();
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function envelope(delay, level, duration) {
    const at = context.currentTime + delay;
    const amp = gain(output, 0);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(level, at + .007);
    amp.gain.exponentialRampToValueAtTime(.0001, at + duration);
    return { amp, at };
  }

  function tone(hz, end, length, level, delay = 0, type = 'sine') {
    const { amp, at } = envelope(delay, level, length);
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    osc.frequency.exponentialRampToValueAtTime(end, at + length);
    osc.connect(amp);
    osc.start(at);
    osc.stop(at + length);
  }

  function rustle(delay, level, length, hz) {
    const { amp, at } = envelope(delay, level, length);
    const source = hiss(amp, hz, 'bandpass');
    source.start(at, Math.random());
    source.stop(at + length);
  }

  function event(name) {
    if (!output || muted || !output.gain.value) return;
    switch (name) {
      case 'start': case 'cycle':
        tone(147, 93, .18, .24);
        tone(700, 700, .24, .09, .09);
        break;
      case 'land': case 'thud':
        tone(118, 38, .21, name === 'land' ? .18 : .082);
        rustle(0, .13, .16, 650);
        break;
      case 'cling': case 'shake':
        for (let i = 0; i < 8; i++) rustle(i * .017, .25, .034, 1500 + Math.random() * 3200);
        if (name === 'shake') {
          rustle(.06, .63, .44, 980);
          tone(710, 91, .39, .12, .02, 'triangle');
        } else tone(640, 1290, .1, .05);
        break;
      case 'slip':
        tone(405, 75, .42, .18, 0, 'triangle');
        break;
      case 'match': case 'win':
        (name === 'match' ? [523, 659, 784] : [784, 988, 1175, 1568]).forEach((hz, i) =>
          tone(hz, hz, .55, .13, .09 * i));
        break;
      case 'buzzer':
        for (const hz of [109, 115]) tone(hz, hz * .96, .88, .12, 0, 'sawtooth');
        break;
      case 'tick':
        tone(880, 830, .094, .065);
        break;
    }
  }

  function sync(game, quiet) {
    if (!output) return;
    output.gain.value = quiet || muted ? 0 : .84;
    motor.gain.value = game.phase === 'playing' ? .78 + .22 * Math.sin(game.rotation * 8) : 0;
    drive.frequency.value = 58 + game.cycle.pace * 21;
  }

  return {
    unlock, sync, event,
    toggle() {
      muted = !muted;
      unlock();
      return muted;
    },
  };
}
