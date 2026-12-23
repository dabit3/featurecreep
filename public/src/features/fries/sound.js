// The same short, filtered noise source plays chalk, potato flakes and chair legs.
export function classroomAudio() {
  let ctx, output, noise;
  let on = false;
  let suspended = false;
  let next = 0;

  function connect() {
    if (ctx) return;
    ctx = new AudioContext();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  function sync() {
    if (!ctx) return;
    output?.disconnect();
    output = null;
    if (!on || suspended) {
      ctx.suspend().catch(() => {});
    } else {
      ctx.resume().catch(() => {});
      output = ctx.createGain();
      output.gain.value = .4;
      output.connect(ctx.destination);
      next = 0;
    }
  }

  function sound(type, hz, end, seconds, volume, delay = 0) {
    if (!output) return;
    const time = ctx.currentTime + delay;
    const amp = ctx.createGain();
    let source, pitch;
    if (type === 'noise') {
      source = ctx.createBufferSource();
      source.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2;
      source.connect(filter).connect(amp);
      pitch = filter.frequency;
    } else {
      source = ctx.createOscillator();
      source.type = type;
      source.connect(amp);
      pitch = source.frequency;
    }
    pitch.setValueAtTime(hz, time);
    pitch.exponentialRampToValueAtTime(end, time + seconds);
    amp.gain.setValueAtTime(.001, time);
    amp.gain.linearRampToValueAtTime(volume, time + .008);
    amp.gain.exponentialRampToValueAtTime(.001, time + seconds);
    amp.connect(output);
    source.start(time);
    source.stop(time + seconds);
  }

  function bell(frequency, delay = 0) {
    sound('sine', frequency, frequency, .62, .29, delay);
    sound('sine', 2.71 * frequency, 2.7 * frequency, .28, .09, delay);
  }

  function cue(event) {
    if (!output) return;
    next = ctx.currentTime;
    switch (event) {
      case 'on': bell(783); break;
      case 'turning':
        sound('sine', 110, 51, .36, .55);
        sound('noise', 250, 140, .13, .45, .16);
        break;
      case 'glint': bell(1661); bell(2217, .065); break;
      case 'crunch':
        for (let i = 0; i < 8; i++) {
          sound('noise', 5000 - 390 * i, 670, .075, .8, i * .026);
        }
        sound('triangle', 410, 90, .14, .23);
        next += .32;
        break;
      case 'raise':
        sound('noise', 520, 3500, .24, .7);
        sound('triangle', 230, 790, .21, .27);
        break;
      case 'ahem':
        for (const [delay, f, end] of [[0, 149, 225], [.165, 177, 108]]) {
          sound('triangle', f, end, .235, .42, delay);
          sound('triangle', 3 * f, 3 * end, .22, .12, delay);
          sound('noise', 1050, 440, .23, .3, delay);
        }
        next += .55;
        break;
      case 'finger': sound('sine', 480, 810, .11, .3); break;
      case 'moving':
        bell(880); bell(1175, .12);
        sound('noise', 190, 820, .74, .9, .28);
        sound('triangle', 340, 90, .45, .14, .35);
        sound('noise', 265, 54, .29, 1, .87);
        break;
      case 'wrong':
      case 'caught':
        sound('sawtooth', 220, 166, .35, .19);
        sound('sawtooth', 166, 70, .6, .19, .28);
        break;
      case 'gold':
        [523, 659, 784, 1046, 784, 1046, 1318].forEach((hz, i) => {
          bell(hz, .144 * i);
          sound('triangle', hz / 2, hz / 2, .4, .26, .144 * i);
        });
        break;
      case 'honor':
      case 'stealth':
        for (let i = 0; i < 6; i++) bell(i % 2 ? 1023 : 995, .094 * i);
        break;
    }
  }

  function tick(run) {
    if (!output || ctx.currentTime < next) return;
    if (run.bite || run.phase === 'question') {
      sound('noise', 950, 325, .17, .49);
      sound('sine', 190, 104, .165, .15);
      next = ctx.currentTime + .36;
    } else if (run.phase === 'writing') {
      const f = 2650 + Math.random() * 1700;
      sound('noise', f, f * .72, .16, .18);
      sound('triangle', f * .55, f * .48, .09, .014);
      next = ctx.currentTime + .12 + Math.random() * .19;
    }
  }

  return {
    cue, tick,
    toggle() {
      try {
        connect();
        on = !on;
        sync();
        if (on) cue('on');
      } catch { on = false; }
      return on;
    },
    pause(value) {
      suspended = value;
      sync();
    },
  };
}
