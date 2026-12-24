export function baySound() {
  let ctx, output, air;
  let enabled = false;

  function silence() {
    if (!output) return;
    output.disconnect();
    output = null;
  }

  function toggle() {
    if (enabled) {
      enabled = false;
      silence();
    } else {
      try {
        ctx ??= new AudioContext();
        if (!air) {
          air = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
          const data = air.getChannelData(0);
          for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        ctx.resume().catch(silence);
        enabled = true;
        play('on');
      } catch { /* The board works without Web Audio. */ }
    }
    return enabled;
  }

  function play(effect) {
    if (!enabled) return;
    if (!output) {
      output = ctx.createGain();
      output.gain.value = .48;
      output.connect(ctx.destination);
    }
    const now = ctx.currentTime;
    function sweep(type, hz, end, volume, duration, delay = 0) {
      const t = now + delay;
      const gain = ctx.createGain();
      let src, filter;
      if (type === 'air') {
        src = ctx.createBufferSource();
        src.buffer = air;
        filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        src.connect(filter);
      } else {
        src = ctx.createOscillator();
        src.type = type;
        filter = src;
      }
      filter.frequency.setValueAtTime(hz, t);
      filter.frequency.exponentialRampToValueAtTime(end, t + duration);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + .005);
      gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      filter.connect(gain).connect(output);
      src.start(t);
      src.stop(t + duration + .01);
    }
    switch (effect) {
      case 'peel':
        sweep('air', 750, 5400, .35, .18);
        for (let i = 0; i < 4; i++) sweep('sine', 220 + i * 85, 610, .13, .04, i * .022);
        sweep('triangle', 540, 83, .42, .12, .086);
        sweep('triangle', 120, 480, .11, .22, .12);
        sweep('sine', 150, 55, .34, .14, .26);
        break;
      case 'land':
        sweep('air', 4200, 1400, .48, .074);
        sweep('triangle', 620, 186, .42, .087);
        sweep('sine', 1150, 1090, .11, .24);
        sweep('triangle', 440, 130, .25, .08, .068);
        break;
      case 'launch':
        sweep('air', 420, 3800, .62, .39);
        sweep('sine', 104, 1320, .41, .33);
        sweep('triangle', 230, 1920, .19, .25, .03);
        break;
      case 'drop':
        sweep('air', 3600, 180, .55, .38);
        sweep('sine', 450, 58, .2, .36);
        break;
      case 'dock':
        sweep('air', 2400, 640, .24, .64);
        [392, 523, 659, 784, 1046].forEach((f, i) => sweep('sine', f, f, .27, .72, i * .094));
        break;
      default:
        sweep('triangle', 440, 880, .21, .11);
        sweep('sine', 880, 880, .14, .22, .07);
    }
  }
  return { toggle, silence, play };
}
