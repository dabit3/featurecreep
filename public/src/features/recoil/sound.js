export function helmet() {
  let context, output, noise;
  let enabled = false;

  function envelope(source, delay, duration, level) {
    const at = context.currentTime + delay;
    const gain = context.createGain();
    gain.gain.setValueAtTime(.00001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + .006);
    gain.gain.exponentialRampToValueAtTime(.00001, at + duration);
    source.connect(gain).connect(output);
    return at;
  }

  function tone(from, to, length, level, delay = 0, type = 'sine') {
    const source = context.createOscillator();
    const at = envelope(source, delay, length, level);
    source.type = type;
    source.frequency.setValueAtTime(from, at);
    source.frequency.exponentialRampToValueAtTime(to, at + length);
    source.start(at);
    source.stop(at + length);
  }

  function hiss(frequency, length, level, delay = 0) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = .8;
    source.connect(filter);
    const at = envelope(filter, delay, length, level);
    source.start(at);
    source.stop(at + length);
  }

  function play(event, power = 1) {
    if (!enabled || document.hidden) return;
    switch (event) {
      case 'comms':
        hiss(1050, .38, .22);
        hiss(800, .21, .1, .22);
        tone(740, 740, .14, .08, .27);
        break;
      case 'select':
        tone(850, 520, .09, .06);
        break;
      case 'throw':
        tone(152, 37, .35, .22 + .12 * power);
        hiss(170, .24, .33);
        tone(1532, 1460, .19, .14, .036);
        tone(2286, 2280, .14, .055, .052);
        break;
      case 'near':
        tone(1174, 1174, .19, .1);
        tone(1174, 1174, .14, .07, .15);
        break;
      case 'caught':
        hiss(1100, .12, .48);
        tone(215, 67, .44, .42, 0, 'triangle');
        tone(842, 824, .38, .18, .045);
        hiss(430, 1.18, .4, .16);
        [523, 659, 784, 1046].forEach((pitch, i) => tone(pitch, pitch, .9, .14, .38 + i * .085));
        break;
      case 'fail':
        hiss(480, .48, .39);
        tone(258, 54, .6, .38, 0, 'triangle');
        break;
    }
  }

  function toggle() {
    if (!context) {
      context = new AudioContext();
      output = context.createGain();
      output.connect(context.destination);
      noise = context.createBuffer(1, context.sampleRate * 1.5, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    enabled = !enabled;
    output.gain.setTargetAtTime(enabled ? .65 : 0, context.currentTime, .005);
    if (enabled) {
      context.resume();
      play('comms');
    }
    return enabled;
  }

  document.addEventListener('visibilitychange', () => {
    if (!context) return;
    if (document.hidden) context.suspend();
    else if (enabled) context.resume();
  });
  return { toggle, play };
}
