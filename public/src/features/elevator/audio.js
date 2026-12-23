// The cab makes sound only after an explicit request. Suspending the context
// keeps the arrival bell and the collapse on the same timeline as the cab.
export function elevatorAudio() {
  let ctx, master, noise;
  let enabled = false;

  function start() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = .42;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  function tone(from, to, duration, volume, delay = 0, wave = 'sine', attack = .008) {
    const time = ctx.currentTime + delay;
    const source = wave === 'air' ? ctx.createBufferSource() : ctx.createOscillator();
    const gain = ctx.createGain();
    let pitch;
    if (wave === 'air') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .9;
      pitch = filter.frequency;
      source.buffer = noise;
      source.connect(filter).connect(gain);
    } else {
      source.type = wave;
      pitch = source.frequency;
      source.connect(gain);
    }
    pitch.setValueAtTime(from, time);
    pitch.exponentialRampToValueAtTime(to, time + duration);
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    gain.connect(master);
    source.start(time);
    source.stop(time + duration);
  }

  function bell(note, delay) {
    tone(note, note, 1.35, .26, delay);
    tone(note * 2.01, note * 2, .8, .08, delay);
    tone(note * 3.93, note * 3.93, .38, .035, delay);
  }

  function play(effect, delay = 0) {
    if (!enabled) return;
    if (effect === 'ride') {
      tone(54, 81, delay + .15, .29, 0, 'triangle', delay * .5);
      tone(97, 133, delay, .12, 0, 'sine', delay * .6);
      bell(784, delay);
      tone(3200, 110, .78, .66, delay + .05, 'air', .19);
      tone(143, 36, .64, .34, delay + .09, 'sine', .08);
    } else if (effect === 'porter') {
      tone(162, 110, .2, .28, 0, 'triangle', .06);
      tone(138, 240, .32, .25, .14, 'triangle', .1);
      tone(370, 482, .29, .06, .16, 'sine', .08);
    } else if (effect === 'mop') {
      tone(480, 1280, .19, .12, .23);
      tone(1120, 520, .23, .09, .4);
      bell(1174, .57);
    } else if (effect === 'win') {
      [523, 659, 784, 1047, 1319].forEach((n, i) => bell(n, .13 * i));
    } else if (effect === 'climb') {
      [330, 440, 554].forEach((n, i) => tone(n, n, .32, .16, .12 + i * .16, 'triangle'));
    } else if (effect === 'bell') {
      bell(988, 0);
    } else if (effect === 'lost') {
      tone(330, 220, .55, .19, 0, 'triangle');
    } else {
      tone(1600, 250, .055, .34, 0, 'air');
      tone(520, 95, .095, .24, .015, 'triangle');
    }
  }

  return {
    play,
    toggle() {
      if (!globalThis.AudioContext) return false;
      if (!ctx) start();
      enabled = !enabled;
      if (enabled) {
        ctx.resume();
        play('bell');
      } else this.clear();
      return enabled;
    },
    clear() {
      if (!ctx) return;
      master.disconnect();
      master = ctx.createGain();
      master.gain.value = .42;
      master.connect(ctx.destination);
    },
    pause(paused) {
      if (!enabled) return;
      if (paused) ctx.suspend();
      else ctx.resume();
    },
  };
}
