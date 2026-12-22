export function createSound() {
  let ctx, output, grain, motor, motorGain, scrapeAt = 0;
  let enabled = false;

  function start() {
    ctx = new AudioContext();
    grain = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = grain.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  function silence() {
    if (!output) return;
    output.disconnect();
    motor.stop();
    output = null;
  }

  function play() {
    if (!enabled || output) return;
    ctx.resume().catch(() => {});
    output = ctx.createGain();
    output.gain.value = .55;
    output.connect(ctx.destination);
    motor = ctx.createOscillator();
    motor.type = 'triangle';
    motor.frequency.value = 71;
    motorGain = ctx.createGain();
    motorGain.gain.value = 0;
    motor.connect(motorGain).connect(output);
    motor.start();
    scrapeAt = 0;
  }

  function envelope(source, when, duration, volume) {
    const voice = ctx.createGain();
    voice.gain.setValueAtTime(.0001, when);
    voice.gain.linearRampToValueAtTime(volume, when + Math.min(.025, duration * .28));
    voice.gain.exponentialRampToValueAtTime(.0001, when + duration);
    source.connect(voice).connect(output);
  }

  function note(hz, duration, volume, delay = 0, shape = 'sine', end = hz) {
    const when = ctx.currentTime + delay;
    const tone = ctx.createOscillator();
    tone.type = shape;
    tone.frequency.setValueAtTime(hz, when);
    tone.frequency.exponentialRampToValueAtTime(end, when + duration);
    envelope(tone, when, duration, volume);
    tone.start(when);
    tone.stop(when + duration);
  }

  function noise(hz, end, volume, duration, delay = 0) {
    const when = ctx.currentTime + delay;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(hz, when);
    filter.frequency.exponentialRampToValueAtTime(end, when + duration);
    const source = ctx.createBufferSource();
    source.buffer = grain;
    source.connect(filter);
    envelope(filter, when, duration, volume);
    source.start(when, Math.random() * (2 - duration));
    source.stop(when + duration);
  }

  function sound(key) {
    if (!output) return;
    switch (key) {
      case 'horn':
        for (const [delay, pitch] of [[0, 349], [.17, 440]]) {
          note(pitch * .95, .42, .26, delay, 'triangle', pitch * 1.15);
          note(pitch * 1.26, .34, .105, delay, 'triangle');
          note(pitch * 2, .26, .05, delay);
        }
        break;
      case 'flip':
        noise(400, 2250, .45, 1.35);
        noise(1760, 130, .4, 1.25, .35);
        for (let i = 0; i < 12; i++) {
          note(425 + 64 * i, .2, .037, i * .06, 'sine', 715 + 109 * i);
        }
        note(1568, 1.4, .09, .15);
        note(2352, 1, .045, .19);
        break;
      case 'settle':
        noise(340, 88, .65, 1.22);
        noise(1550, 145, .24, .62, .08);
        break;
      case 'break':
        noise(1480, 77, .78, 1.04);
        note(136, .6, .26, .04, 'triangle', 48);
        break;
      case 'arrival':
        for (const [i, hz] of [659, 784, 1046].entries()) {
          note(hz, 1.5, .17, i * .16);
          note(hz * 2.02, .73, .055, i * .16);
        }
        break;
      case 'clear':
      case 'signal':
        note(659, .5, .12);
        note(key === 'clear' ? 880 : 1318, .66, .125, .11);
        break;
      case 'warning':
        note(202, .36, .2, 0, 'triangle', 162);
        break;
      default:
        note(key === 'lower' ? 550 : 330, .23, .125, 0, 'triangle', key === 'lift' ? 720 : 240);
    }
  }

  return {
    sound,
    toggle() {
      if (!ctx) start();
      enabled = !enabled;
      if (enabled) {
        play();
        sound('signal');
      } else silence();
      return enabled;
    },
    silence,
    update(g) {
      if (!enabled) return;
      play();
      const now = ctx.currentTime;
      const rolling = g.phase === 'drive';
      motor.frequency.setTargetAtTime((rolling ? 96 : 64) + 2 * Math.sin(now * 29), now, .04);
      motorGain.gain.setTargetAtTime(g.turn || g.result || g.safe ? 0 : rolling ? .075 : .033, now, .065);
      if (g.time - g.scrapeAt < .085 && now >= scrapeAt) {
        noise(1700, 490, .21, .18);
        noise(2600 + 1400 * Math.random(), 830, .125, .09, .035);
        scrapeAt = now + .07;
      }
    },
  };
}
