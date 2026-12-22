// No audio context (or pending notes) until the player opts in.
export function createSound() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  let ctx, output, bed, burner, noise;
  let clickAt = -1;

  function envelope(peak, duration, time, attack = .008) {
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(peak, time + attack);
    amp.gain.exponentialRampToValueAtTime(.00001, time + duration);
    amp.connect(output);
    return amp;
  }

  function tone(hz, volume, length, delay = 0) {
    if (!output) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.frequency.value = hz;
    osc.connect(envelope(volume, length, t));
    osc.start(t);
    osc.stop(t + length);
  }

  function bell(hz, delay = 0) {
    tone(hz, .17, 1.6, delay);
    tone(hz * 2.005, .063, .8, delay);
    tone(hz * 3.93, .026, .34, delay);
  }

  function air(hz, type) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    source.connect(filter);
    return { source, filter };
  }

  function hush() {
    bed?.stop();
    burner?.stop();
    bed = burner = null;
    output?.disconnect();
    output = null;
  }

  return {
    available: !!Audio,
    unlock() {
      if (!ctx) {
        ctx = new Audio();
        noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
        const data = noise.getChannelData(0);
        let crackle = 0;
        for (let i = 0; i < data.length; i++) {
          crackle = Math.random() < .00012 ? .9 : crackle * .997;
          data[i] = (Math.random() * 2 - 1) * (.12 + crackle);
        }
      }
      if (!output) {
        output = ctx.createGain();
        output.gain.value = .54;
        output.connect(ctx.destination);
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    },
    hush,
    oven() {
      if (bed || !output) return;
      const hum = ctx.createGain();
      hum.gain.value = .055;
      hum.connect(output);
      burner = ctx.createOscillator();
      burner.frequency.value = 87;
      burner.connect(hum);
      burner.start();
      const { source, filter } = air(950, 'lowpass');
      bed = source;
      bed.loop = true;
      filter.connect(output);
      bed.start();
    },
    heat(temp) {
      if (burner) burner.frequency.setTargetAtTime(62 + (temp - 100) * .32, ctx.currentTime, .25);
    },
    slide(hours) {
      if (!output || ctx.currentTime - clickAt < .045) return;
      clickAt = ctx.currentTime;
      tone(475 + hours * 45, .11, .09);
      tone(2175, .05, .055);
    },
    mist() {
      if (!output) return;
      const { source, filter } = air(6300, 'bandpass');
      const t = ctx.currentTime;
      filter.frequency.exponentialRampToValueAtTime(1700, t + .42);
      filter.connect(envelope(3, .57, t, .05));
      source.start(t);
      source.stop(t + .57);
      tone(350, .1, .085);
    },
    bloom(count) {
      tone([784, 880, 988, 1175, 1319, 1568][(count - 1) % 6], .048, .46);
    },
    bell: () => bell(659.25),
    finish(win) {
      if (win) [523.25, 659.25, 784, 1046.5].forEach((hz, i) => bell(hz, .15 * i));
      else {
        tone(349, .12, .72);
        tone(262, .14, .96, .17);
      }
    },
  };
}
