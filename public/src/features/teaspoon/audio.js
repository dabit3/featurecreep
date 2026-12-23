export function kitchen() {
  let context, master, noise;
  let enabled = false;

  function init() {
    context = new AudioContext();
    master = context.createGain();
    master.connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  function envelope(node, delay, duration, volume) {
    const time = context.currentTime + delay;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(volume, time + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    node.connect(gain);
    gain.connect(master);
    return time;
  }

  function tone(start, end, duration, volume, delay = 0) {
    const oscillator = context.createOscillator();
    const time = envelope(oscillator, delay, duration, volume);
    oscillator.frequency.setValueAtTime(start, time);
    oscillator.frequency.exponentialRampToValueAtTime(end, time + duration * .75);
    oscillator.start(time);
    oscillator.stop(time + duration);
  }

  function scrape(frequency, duration, volume, delay) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    source.connect(filter);
    const time = envelope(filter, delay, duration, volume);
    source.start(time);
    source.stop(time + duration);
  }

  function ceramic(pitch, delay) {
    for (const multiplier of [1, 2.42, 3.83]) {
      tone(pitch * multiplier, pitch * multiplier * .99, .38, .14 / multiplier, delay);
    }
  }

  function play(event) {
    if (!enabled) return;
    if (event === 'slide') {
      scrape(1900, .23, .13, 0);
      tone(1790, 1750, .19, .06, .06);
      tone(2900, 2870, .16, .035, .055);
    } else if (event === 'tick') {
      tone(1560, 730, .046, .085);
      scrape(3470, .05, .16, .018);
    } else if (event === 'bank') {
      tone(320, 145, .098, .15);
    } else if (event === 'brace') {
      tone(880, 880, .23, .13);
      tone(1318, 1318, .32, .1, .08);
    } else if (event === 'spill') {
      scrape(490, .77, .5, .04);
      ceramic(650, .16);
      ceramic(510, .26);
      ceramic(920, .37);
      scrape(980, .5, .26, .49);
      tone(322, 70, .48, .18, .54);
    } else if (event === 'plop') {
      tone(160, 620, .12, .2, .15);
      tone(240, 95, .18, .16, .2);
      [659, 784, 988, 1318].forEach((hz, i) => tone(hz, hz, .54, .12, .25 + i * .094));
    } else if (event === 'undo') {
      tone(420, 640, .16, .11);
    }
  }

  function hush(paused) {
    if (master) master.gain.setTargetAtTime(!paused && enabled ? .7 : 0, context.currentTime, .01);
  }

  function toggle() {
    if (!window.AudioContext) return false;
    if (!context) init();
    enabled = !enabled;
    if (enabled) context.resume().catch(() => {});
    hush(false);
    play('slide');
    return enabled;
  }

  return { play, toggle, hush };
}
