// Short envelopes: wood impact, resonant brass and a filtered paper rasp.
export function officeSounds(button) {
  let ctx, noise;
  const audible = () => button.getAttribute('aria-pressed') === 'true';
  function toggle() {
    if (!ctx) {
      ctx = new AudioContext();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    button.setAttribute('aria-pressed', String(!audible()));
    if (audible()) {
      ctx.resume();
      play('ding');
    } else {
      ctx.suspend();
    }
  }
  if (!window.AudioContext) button.hidden = true;
  button.addEventListener('click', toggle);

  function note(from, to, volume, duration, delay = 0, type = 'sine') {
    const start = ctx.currentTime + delay;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + .006);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    gain.connect(ctx.destination);
    let source, pitch;
    if (type === 'paper') {
      source = ctx.createBufferSource();
      source.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      source.connect(filter).connect(gain);
      pitch = filter.frequency;
    } else {
      source = ctx.createOscillator();
      source.type = type;
      source.connect(gain);
      pitch = source.frequency;
    }
    pitch.setValueAtTime(from, start);
    pitch.exponentialRampToValueAtTime(to, start + duration);
    source.start(start);
    source.stop(start + duration);
  }
  function thunk(strength) {
    note(134, 48, strength, .24);
    note(1350, 180, strength, .16, 0, 'paper');
    note(790, 640, strength * .18, .14, .02, 'triangle');
  }
  function play(type) {
    if (!audible()) return;
    switch (type) {
      case 'jump':
        note(450, 4600, .16, .27, 0, 'paper');
        note(155, 463, .055, .2);
        break;
      case 'land': thunk(.085); break;
      case 'catch':
        thunk(.22);
        note(1200, 1200, .12, .32, .04);
        note(1800, 1800, .06, .29, .045);
        break;
      case 'signed':
        for (let i = 0; i < 3; i++) note(6000, 780, .22, .13, i * .05, 'paper');
        note(784, 784, .12, .27, .1);
        break;
      case 'warn':
        for (const t of [0, .34]) note(630, 599, .08, .17, t, 'triangle');
        break;
      case 'fire':
        thunk(.33);
        note(1020, 86, .075, .7, 0, 'sawtooth');
        note(4400, 260, .12, .7, 0, 'paper');
        break;
      case 'hit':
        note(120, 44, .13, .38, 0, 'sawtooth');
        note(2800, 360, .38, .31, 0, 'paper');
        break;
      case 'tick': note(1300, 980, .085, .07); break;
      case 'closed':
        for (let i = 0; i < 6; i++) note(600, 390, .25, .15, i * .05, 'paper');
        note(170, 38, .4, .54, .29);
        note(2600, 100, .45, .28, .29, 'paper');
        break;
      case 'filed':
        thunk(.28);
        [523, 659, 784, 1046].forEach((f, i) => note(f, f, .115, .63, .13 * i, 'triangle'));
        break;
      case 'ding':
        note(1130, 1130, .105, .48);
        note(2825, 2825, .04, .21);
        break;
    }
  }
  return play;
}
