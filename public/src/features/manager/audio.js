export function breakroom() {
  let ctx, master, noise, enabled = false;

  function envelope(source, volume, duration, delay, output = source) {
    const start = ctx.currentTime + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    output.connect(gain).connect(master);
    source.start(start);
    source.stop(start + duration);
  }

  function tone(from, to, duration, volume, delay = 0, type = 'sine') {
    const source = ctx.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(from, ctx.currentTime + delay);
    source.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + delay + duration * .86);
    envelope(source, volume, duration, delay);
  }

  function rustle(frequency, duration, volume, delay = 0) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    source.connect(filter);
    envelope(source, volume, duration, delay, filter);
  }

  function play(cue) {
    if (!enabled) return;
    switch (cue) {
      case 'tick':
        tone(1120, 650, .035, .055);
        rustle(3400, .038, .08);
        break;
      case 'file': case 'pry':
        rustle(850, .21, .26);
        tone(370, 110, .135, .12, .03, 'triangle');
        break;
      case 'scratch':
        for (let i = 0; i < 4; i++) rustle(2400 + i * 345, .087, .085, i * .055);
        break;
      case 'stamp':
        rustle(380, .16, .92);
        rustle(2800, .086, .48);
        tone(190, 43, .26, .63);
        tone(220, 112, .08, .21, .09);
        break;
      case 'ring':
        [1670, 2530, 3800].forEach((n, i) => tone(n, n, .5 - i * .08, .13, i * .035));
        break;
      case 'refuse':
        tone(235, 166, .17, .19, .04, 'square');
        tone(160, 120, .25, .15, .19, 'square');
        break;
      case 'lettuce': case 'kraut': case 'pickles': case 'knife':
        for (let i = 0; i < 9; i++) rustle(1300 + i * 550, .09, .43, .18 + i * .023);
        break;
      case 'mustard': case 'oil': case 'dressing': case 'tomato':
        for (let i = 0; i < 7; i++) tone(310 - i * 23, 86 + i * 33, .14, .24, .14 + i * .042, 'triangle');
        break;
      case 'jar':
        tone(161, 715, .13, .4, .32);
        rustle(1100, .12, .45, .32);
        break;
      case 'time':
        [440, 415, 370, 294].forEach((n, i) => tone(n, n, .42, .28, .18 * i, 'triangle'));
        break;
      case 'quit':
        for (const delay of [.09, .102, .118]) rustle(1350, .18, .95, delay);
        tone(170, 66, .18, .55, .09);
        tone(720, 1390, .27, .22, .28);
        tone(1390, 167, .84, .35, .48);
        break;
      case 'won':
        [659, 830, 988, 1318].forEach((n, i) => {
          tone(n, n, 1.1, .23, i * .145);
          tone(n * 2.74, n * 2.74, .54, .052, i * .145);
        });
        break;
      default:
        rustle(500, .2, .31, .32);
        tone(111, 47, .2, .31, .35);
    }
  }

  function toggle() {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    enabled = !enabled;
    master.gain.value = enabled ? .65 : 0;
    if (enabled) {
      ctx.resume();
      play('ring');
    }
    return enabled;
  }
  return { play, toggle };
}
