// Short envelopes share one noise buffer. The air and water beds are gated
// independently so a paused run makes no sound, even mid-stroke.
export function workshop() {
  let ctx, master, noise, air, water;
  let audible = false;
  let nextLap = 0;
  let nextCreak = 0;

  function unlock() {
    if (!audible || !window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = .55;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      air = bed(4650, 'bandpass');
      water = bed(460, 'lowpass');
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function bed(hz, type) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    const vol = ctx.createGain();
    vol.gain.value = 0;
    source.connect(filter).connect(vol).connect(master);
    source.start();
    return vol.gain;
  }

  function play(type, start, end, volume, duration, delay = 0) {
    const at = ctx.currentTime + delay;
    const vol = ctx.createGain();
    vol.gain.setValueAtTime(0, at);
    vol.gain.linearRampToValueAtTime(volume, at + Math.min(.015, duration * .2));
    vol.gain.exponentialRampToValueAtTime(.0001, at + duration);
    vol.connect(master);
    const wind = type === 'noise';
    const source = wind ? ctx.createBufferSource() : ctx.createOscillator();
    const tone = wind ? ctx.createBiquadFilter() : source;
    if (wind) {
      source.buffer = noise;
      source.loop = true;
      source.connect(tone);
      tone.type = 'bandpass';
    } else source.type = type;
    tone.frequency.setValueAtTime(start, at);
    tone.frequency.exponentialRampToValueAtTime(end, at + duration);
    tone.connect(vol);
    source.start(at);
    source.stop(at + duration + .01);
  }

  function sound(event) {
    if (!audible || !ctx) return;
    switch (event) {
      case 'pump':
        play('noise', 650, 3200, .47, .38);
        play('sine', 140, 49, .27, .21, .09);
        play('triangle', 430, 196, .095, .09, .15);
        break;
      case 'vent':
        play('noise', 6600, 2600, .31, .45);
        play('triangle', 940, 650, .075, .093);
        break;
      case 'bounce':
        play('sine', 160, 45, .23, .14);
        for (let i = 0; i < 3; i++) {
          const pitch = 440 + 420 * Math.random();
          play('triangle', pitch, pitch * .69, .09, .085, .042 * i);
          play('noise', 1900, 900, .17, .09, .042 * i);
        }
        break;
      case 'roll':
        play('sine', 196, 392, .16, .3);
        break;
      case 'jam':
        play('noise', 280, 90, .45, .45);
        play('triangle', 197, 49, .32, .55);
        break;
      case 'free':
      case 'clean':
        play('sine', 784, 784, .18, .79);
        play('sine', 1175, 1175, .13, .84, .095);
        if (event === 'clean') play('sine', 1568, 1568, .12, 1, .19);
        break;
      case 'creak':
        for (let i = 0; i < 5; i++) {
          play('triangle', 140 + i * 22, 110 + 19 * i, .094, .23, i * .077);
        }
        play('noise', 300, 220, .28, .72);
        break;
      case 'lost':
        sound('creak');
        play('noise', 150, 802, .47, 1.32, .3);
        [392, 330, 294, 196].forEach((n, i) => play('triangle', n, n * .98, .16, 1.13, .42 + i * .25));
        break;
      case 'won':
        play('noise', 130, 2900, .36, 1.16);
        [196, 294, 392, 494, 587, 784, 988, 1175, 1568].forEach((n, i) => {
          play('sine', n, n, .21, 2.42, .11 * i);
          play('triangle', n * 2, n * 2.005, .041, 1.4, .11 * i);
        });
    }
  }

  function mix(run) {
    if (!ctx) return;
    const active = audible && run?.phase === 'playing';
    const t = ctx.currentTime;
    air.setTargetAtTime(active ? .009 + .106 * run.hiss : 0, t, .045);
    water.setTargetAtTime(active ? .044 + .00055 * run.tide : 0, t, .08);
    if (active && t > nextLap) {
      play('noise', 370, 1100, .12, .78);
      play('sine', 183, 320, .042, .13, .3);
      nextLap = t + .5 + Math.random() * 1.65;
    }
    if (active && run.tide > 72 && t > nextCreak) {
      sound('creak');
      nextCreak = t + 2.8;
    }
  }

  function mute() {
    audible = !audible;
    unlock();
    if (ctx) master.gain.setTargetAtTime(audible ? .55 : 0, ctx.currentTime, .02);
    if (audible) sound('clean');
    return audible;
  }

  return { unlock, sound, mix, mute };
}
