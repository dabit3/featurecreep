export function plazaSound() {
  let context, master, air, wind, nextClick;

  function note(source, duration, volume, delay = 0) {
    const start = context.currentTime + delay;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + .005);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    source.connect(envelope).connect(master);
    return [start, start + duration];
  }

  function ring(pitch, length, volume, delay, type = 'sine', end = pitch) {
    const tone = context.createOscillator();
    tone.type = type;
    const [start, stop] = note(tone, length, volume, delay);
    tone.frequency.setValueAtTime(pitch, start);
    tone.frequency.exponentialRampToValueAtTime(end, stop);
    tone.start(start);
    tone.stop(stop);
  }

  function noise(pitch, length, volume, delay) {
    const source = context.createBufferSource();
    source.buffer = air;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = pitch;
    source.connect(band);
    const [start, stop] = note(band, length, volume, delay);
    source.start(start, Math.random());
    source.stop(stop);
  }

  function start() {
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = .55;
    master.connect(context.destination);
    nextClick = 0;
    air = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const data = air.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const breeze = context.createBufferSource();
    breeze.buffer = air;
    breeze.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    const swell = context.createOscillator();
    swell.frequency.value = .18;
    const range = context.createGain();
    range.gain.value = 170;
    swell.connect(range).connect(filter.frequency);
    wind = context.createGain();
    wind.gain.value = 0;
    breeze.connect(filter).connect(wind).connect(master);
    breeze.start();
    swell.start();
  }

  return {
    toggle() {
      if (context) {
        context.close();
        context = null;
        return false;
      }
      if (!window.AudioContext) return false;
      start();
      context.resume();
      ring(659, .25, .16, 0);
      return true;
    },
    ambient(active) {
      if (!context) return;
      if (active) context.resume();
      wind.gain.setTargetAtTime(active ? .095 : 0, context.currentTime, .12);
    },
    crank() {
      if (!context || context.currentTime < nextClick) return;
      nextClick = context.currentTime + .045;
      noise(2100, .065, .24, 0);
      ring(570, .045, .09, 0, 'triangle', 160);
      ring(1810, .09, .033, .016);
    },
    tread(hot) {
      if (!context) return;
      noise(1100, .16, .19, 0);
      noise(3600, .095, .05, .025);
      ring(142, .1, .08, 0, 'sine', 73);
      if (hot) {
        noise(6400, .34, .22, 0);
        ring(680, .13, .085, .08, 'sine', 1880);
      }
    },
    bell() {
      if (!context) return;
      for (const [i, pitch] of [659, 988, 1318].entries()) {
        ring(pitch, 1.5, .17, i * .145);
        ring(pitch * 2.73, .42, .045, i * .145);
      }
    },
  };
}
