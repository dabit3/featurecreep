export function makeSound() {
  let context, bus, breeze, noise;
  let enabled = false;
  let lastStep = 0;
  let lastHorn = 0;

  function start() {
    context = new AudioContext();
    bus = context.createGain();
    bus.gain.value = .48;
    bus.connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    const wind = context.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    const rustle = context.createBiquadFilter();
    rustle.type = 'lowpass';
    rustle.frequency.value = 620;
    const sway = context.createOscillator();
    sway.frequency.value = .15;
    const depth = context.createGain();
    depth.gain.value = 340;
    sway.connect(depth).connect(rustle.frequency);
    breeze = context.createGain();
    breeze.gain.value = .105;
    wind.connect(rustle).connect(breeze).connect(bus);
    wind.start();
    sway.start();
  }

  function voice(kind, hz, to, duration, gain, delay = 0) {
    if (!enabled) return;
    const t = context.currentTime + delay;
    const env = context.createGain();
    env.gain.setValueAtTime(.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + Math.min(.04, duration * .2));
    env.gain.exponentialRampToValueAtTime(.0001, t + duration);
    env.connect(bus);
    let node, frequency;
    if (kind === 'noise') {
      node = context.createBufferSource();
      node.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .85;
      frequency = filter.frequency;
      node.connect(filter).connect(env);
    } else {
      node = context.createOscillator();
      node.type = kind;
      frequency = node.frequency;
      node.connect(env);
    }
    frequency.setValueAtTime(hz, t);
    frequency.exponentialRampToValueAtTime(to, t + duration);
    node.start(t);
    node.stop(t + duration);
  }
  function chime(notes) {
    notes.forEach((hz, i) => {
      voice('sine', hz, hz, .6, .29, i * .09);
      voice('sine', hz * 2.02, hz * 2, .24, .07, i * .09);
    });
  }
  function horn() {
    for (const f of [311, 392]) {
      voice('triangle', f, f * .94, .67, .26);
      voice('triangle', f, f * .88, .85, .2, .32);
    }
  }
  function play(type) {
    if (!enabled) return;
    switch (type) {
      case 'turn':
      case 'shoo':
        for (let i = 0; i < 3; i++) voice('noise', 1500, 280, .23, .34, i * .115);
        break;
      case 'warning':
      case 'freeze':
      case 'stolen':
        for (const delay of type === 'freeze' ? [0] : [0, .32]) {
          voice('sawtooth', 580, 259, .34, .083, delay);
          voice('triangle', 593, 271, .34, .17, delay);
          voice('noise', 946, 551, .31, .2, delay);
        }
        break;
      case 'throw':
      case 'recall':
        voice('noise', type === 'throw' ? 580 : 2300, type === 'throw' ? 2300 : 580, .6, .42);
        break;
      case 'pickup':
        voice('noise', 650, 220, .22, .32);
        break;
      case 'harvest':
        voice('noise', 5700, 1130, .16, .64);
        voice('triangle', 260, 840, .21, .38, .04);
        break;
      case 'deposit': chime([523, 659, 784]); break;
      case 'won': chime([523, 659, 784, 1046, 1318, 1568]); break;
      case 'late': horn(); break;
    }
  }

  return {
    toggle() {
      if (!context) start();
      enabled = !enabled;
      if (enabled) {
        context.resume();
        bus.gain.value = .48;
        chime([659, 784]);
      } else {
        bus.gain.value = 0;
        context.suspend();
      }
      return enabled;
    },
    pause(paused) {
      if (enabled) breeze.gain.setTargetAtTime(paused ? 0 : .105, context.currentTime, .08);
    },
    update(s, events, remaining) {
      if (!enabled) return;
      if (s.steps < lastStep) lastStep = 0;
      if (s.walking && s.steps - lastStep > 3) {
        lastStep = s.steps;
        voice('noise', 2200, 350, .17, .23);
        voice('sine', 134, 55, .1, .15);
      }
      if (remaining !== lastHorn && [10, 3].includes(remaining)) horn();
      lastHorn = remaining;
      for (const e of events) play(e.type);
    },
  };
}
