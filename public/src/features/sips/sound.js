export function sodaSound() {
  let ctx, output, noise;
  let enabled = false;
  let trickle = 0, crackle = 0;

  function toggle() {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      ctx = new Audio();
      output = ctx.createGain();
      output.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    enabled = !enabled;
    ctx.resume().catch(() => {});
    output.gain.setTargetAtTime(enabled ? .5 : 0, ctx.currentTime, .012);
    if (enabled) play('seal');
    return enabled;
  }

  function grain(at, from, to, length, gain, foam = 0) {
    const amp = ctx.createGain();
    const source = foam ? ctx.createBufferSource() : ctx.createOscillator();
    const voice = foam ? ctx.createBiquadFilter() : source;
    if (foam) {
      source.buffer = noise;
      source.connect(voice);
      voice.type = 'bandpass';
      voice.Q.value = foam;
    }
    voice.frequency.setValueAtTime(from, at);
    voice.frequency.exponentialRampToValueAtTime(to, at + length);
    const peak = at + (foam ? length * .21 : .003);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(gain, peak);
    amp.gain.exponentialRampToValueAtTime(.0001, at + length);
    voice.connect(amp).connect(output);
    source.start(at);
    source.stop(at + length);
  }

  function glass(at, root, gain) {
    // Short, inharmonic partials of a glass rim struck by ice.
    for (const [ratio, tail] of [[1, .63], [2.68, .34], [4.76, .19], [6.91, .09]]) {
      grain(at, root * ratio, root * ratio * .997, tail, gain / ratio);
    }
    grain(at, 5000, 2400, .052, gain * .82, 1.5);
  }

  function play(name) {
    if (!enabled) return;
    const now = ctx.currentTime;
    const pop = (delay, hz, gain) => grain(now + delay, hz, hz * 2.9, .093, gain);
    switch (name) {
      case 'sip':
        grain(now, 380, 2130, .95, .36, 3);
        grain(now, 2300, 890, .59, .13, 1.2);
        for (let i = 0; i < 12; i++) pop(.04 * i, 132 + Math.random() * 370, .075);
        break;
      case 'stuck': glass(now, 784, .24); break;
      case 'bend': glass(now, 1175, .15); glass(now + .075, 1568, .12); break;
      case 'skim': pop(0, 540, .19); break;
      case 'send': grain(now, 270, 1440, .26, .08); break;
      case 'seal': pop(0, 305, .26); pop(.066, 618, .22); break;
      case 'wrap': grain(now, 1200, 340, .29, .18); pop(.12, 405, .11); break;
      case 'pop': pop(0, 794, .24); grain(now, 2900, 910, .12, .13, 1); break;
      case 'rest': grain(now, 1320, 280, .33, .16, 2); break;
      case 'drop': grain(now, 920, 160, .39, .18); break;
      case 'splash':
        grain(now, 830, 3800, .42, .65, .8);
        grain(now + .08, 4600, 470, .59, .47, 1.2);
        for (let i = 0; i < 13; i++) pop(.032 * i, 85 + Math.random() * 260, .11);
        break;
      case 'empty': glass(now, 660, .17); glass(now + .24, 392, .18); break;
      case 'win':
        pop(0, 376, .35);
        [784, 988, 1175, 1568, 2349].forEach((hz, i) => glass(now + .102 * i, hz, .22));
        grain(now, 700, 4200, .8, .2, 1);
        break;
    }
  }

  function tick(g) {
    if (!enabled || g.result) return;
    const now = ctx.currentTime;
    if (g.pressure && now >= trickle) {
      grain(now, 750 + g.velocity * 8, 680, .31, .07, 3.8);
      grain(now, 220 + Math.random() * 320, 880, .07, .034);
      trickle = now + .13 + Math.random() * .13;
    }
    if (g.melting && now >= crackle) {
      grain(now, 2900, 6500, .14, .11, 1.5);
      grain(now + .02, 1700 + Math.random() * 1300, 610, .025, .078);
      crackle = now + .06 + Math.random() * .12;
    }
  }

  return { toggle, play, tick };
}
