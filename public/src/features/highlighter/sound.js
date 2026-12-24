export function createSound() {
  let context, master, paper;
  let on = false, quiet = false, lastInk = -1;
  const active = new Set();

  function output() {
    if (!context) return;
    const silent = quiet || !on;
    master.gain.value = silent ? 0 : .4;
    if (silent) {
      for (const source of active) source.stop();
      active.clear();
    } else if (context.state !== 'running') context.resume().catch(() => {});
  }

  function toggle() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      context = new Audio();
      master = context.createGain();
      master.connect(context.destination);
      paper = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const samples = paper.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
    }
    on = !on;
    output();
    if (on) play('enabled');
    return on;
  }

  function note(start, end, length, volume, delay = 0, type = 'sine') {
    const when = context.currentTime + delay;
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, when);
    gain.gain.exponentialRampToValueAtTime(volume, when + length * .18);
    gain.gain.exponentialRampToValueAtTime(.0001, when + length);
    gain.connect(master);
    let source, pitch;
    if (type === 'paper') {
      source = context.createBufferSource();
      source.buffer = paper;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = .78;
      pitch = filter.frequency;
      source.connect(filter).connect(gain);
    } else {
      source = context.createOscillator();
      source.type = type;
      pitch = source.frequency;
      source.connect(gain);
    }
    pitch.setValueAtTime(start, when);
    pitch.exponentialRampToValueAtTime(end, when + length);
    source.start(when);
    source.stop(when + length);
    active.add(source);
    source.onended = () => active.delete(source);
  }

  function play(event, data) {
    if (!on || quiet) return;
    switch (event) {
      case 'stroke': {
        const now = context.currentTime;
        if (now - lastInk < .068) return;
        lastInk = now;
        const pitch = (data.bright ? 1140 : 870) + Math.sin(now * 37) * 120;
        note(pitch, pitch * 1.25, .12, .06);
        note(2600, 1300, .15, .23, 0, 'paper');
        break;
      }
      case 'wriggle':
        note(300, 410, .13, .045);
        note(460, 360, .1, .035, .09);
        break;
      case 'fact':
        note(220, 95, .09, .36, 0, 'triangle');
        note(1900, 380, .12, .29, .05, 'paper');
        note(660, 660, .24, .25, .09);
        note(990, 990, .41, .19, .17);
        break;
      case 'soak': case 'blocked':
        note(430, 83, .31, .32);
        note(93, 210, .17, .35, .12);
        break;
      case 'blot':
        note(900, 3700, .38, .32, 0, 'paper');
        note(300, 750, .18, .22);
        break;
      case 'flip': case 'lost':
        note(4100, 840, .26, .33, 0, 'paper');
        note(540, 2400, .54, .51, .12, 'paper');
        note(360, 100, .24, .42, .49, 'paper');
        if (event === 'lost') [440, 370, 246].forEach((f, i) => note(f, f * .95, .5, .27, .32 + i * .18));
        break;
      case 'won':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => {
          note(f, f, .56, .21, .27 + i * .105, 'triangle');
          note(f / 2, f / 2, .61, .15, .27 + i * .105);
        });
        break;
      case 'enabled': case 'ink': note(500, 830, .2, .23); break;
      case 'tick': note(1450, 730, .06, .19, 0, 'triangle'); break;
    }
  }

  return {
    play, toggle,
    pause(value) { quiet = value; output(); },
    reset() { quiet = true; output(); quiet = false; output(); lastInk = -1; },
  };
}
