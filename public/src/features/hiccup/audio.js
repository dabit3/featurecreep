export function createAudio(button) {
  let ctx, master;
  let enabled = false;

  function tone(start, end, length, delay = 0, level = .12, type = 'sine') {
    const t = ctx.currentTime + delay;
    const voice = ctx.createOscillator();
    const volume = ctx.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(start, t);
    voice.frequency.exponentialRampToValueAtTime(end, t + length);
    volume.gain.setValueAtTime(.0001, t);
    volume.gain.exponentialRampToValueAtTime(level, t + .01);
    volume.gain.exponentialRampToValueAtTime(.0001, t + length);
    voice.connect(volume).connect(master);
    voice.start(t);
    voice.stop(t + length + .01);
  }

  function play(event, charged) {
    if (!enabled) return;
    switch (event) {
      case 'tick':
        tone(670, 510, .11, 0, .08);
        tone(220, 90, .15, 0, .1);
        break;
      case 'feed':
        for (let i = 0; i < 3; i++) tone(400 + i * 90, 960, .1, i * .12, .09, 'triangle');
        break;
      case 'hic':
        tone(charged ? 96 : 165, 740, .19, 0, .28, 'triangle');
        tone(charged ? 190 : 290, 110, .23, .11, .2);
        if (charged) tone(60, 300, .31, 0, .23);
        break;
      case 'window':
        [523, 659, 784, 1046].forEach((f, i) => tone(f, f, .65, i * .077, .1));
        break;
      case 'vase':
        for (let i = 0; i < 20; i++) {
          const f = 900 + Math.random() * 2990;
          tone(f, f * .68, .27, Math.random() * .31, .035, 'triangle');
        }
        tone(181, 60, .3, 0, .19);
        break;
      case 'short':
      case 'wall':
        tone(180, 77, .39, 0, .27, 'triangle');
        break;
      case 'won':
        [523, 659, 784, 1046, 1319, 1568].forEach((f, i) => tone(f, f, 1.3, i * .104, .12));
        break;
      case 'lost':
        [294, 247, 196].forEach((f, i) => tone(f, f * .93, .6, i * .175));
        break;
    }
  }

  function toggle(on = !enabled) {
    if (on && !ctx) {
      try {
        ctx = new AudioContext();
        master = ctx.createGain();
        master.connect(ctx.destination);
      } catch {
        button.title = 'Sound unavailable';
        button.disabled = true;
        return;
      }
    }
    enabled = on;
    button.setAttribute('aria-pressed', String(on));
    if (!ctx) return;
    master.gain.value = on ? .65 : 0;
    if (on) {
      ctx.resume();
      play('tick');
    }
  }

  return { play, toggle };
}
