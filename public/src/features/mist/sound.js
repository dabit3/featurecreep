const chimes = [587.33, 739.99, 880, 1108.73, 1318.51];

export function lakeSound() {
  let context, master, wind, air;
  let enabled = false, paused = false;
  const notes = new Set();

  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    context = new Audio();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);

    // Filtered wind and a pair of slowly beating fifths under the water sounds.
    wind = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const noise = wind.getChannelData(0);
    for (let i = 0; i < noise.length; i++) noise[i] = 2 * Math.random() - 1;
    air = context.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = 430;
    const source = context.createBufferSource();
    source.buffer = wind;
    source.loop = true;
    const breeze = context.createGain();
    breeze.gain.value = .17;
    source.connect(air).connect(breeze).connect(master);
    source.start();
    for (const pitch of [146.83, 220, 220.16]) {
      const oscillator = context.createOscillator(), level = context.createGain();
      oscillator.frequency.value = pitch;
      level.gain.value = .019;
      oscillator.connect(level).connect(master);
      oscillator.start();
    }
    return true;
  }

  function sync() {
    if (!context) return;
    const audible = enabled && !paused;
    master.gain.setTargetAtTime(audible ? .55 : 0, context.currentTime, .008);
    if (audible) {
      if (context.state !== 'running') context.resume().catch(() => {});
    } else {
      for (const note of notes) note.stop();
      notes.clear();
    }
  }

  function tone(start, end, duration, volume, delay = 0, water = false) {
    const at = context.currentTime + delay;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + .022);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
    envelope.connect(master);
    let source, pitch;
    if (water) {
      source = context.createBufferSource();
      source.buffer = wind;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.7;
      pitch = filter.frequency;
      source.connect(filter).connect(envelope);
    } else {
      source = context.createOscillator();
      pitch = source.frequency;
      source.connect(envelope);
    }
    pitch.setValueAtTime(start, at);
    pitch.exponentialRampToValueAtTime(end, at + duration);
    notes.add(source);
    source.onended = () => notes.delete(source);
    source.start(at);
    source.stop(at + duration);
  }

  function play(name, count) {
    if (!enabled || paused) return;
    if (name === 'stroke') {
      const pitch = 335 + 75 * Math.sin(context.currentTime * 9);
      tone(pitch, pitch * 2.7, .18, .125);
      tone(2700, 530, .42, .29, 0, true);
      tone(1240, 1720, .32, .025, .085);
    } else if (name === 'star' || name === 'on') {
      const pitch = chimes[(count || 1) - 1];
      tone(pitch, pitch, 1.55, .28);
      tone(pitch * 2, pitch * 2, 1, .11, .025);
      tone(pitch * 1.5, pitch * 1.5, 1.2, .09, .14);
    } else if (name === 'bump') {
      tone(165, 78, .23, .18);
    } else if (name === 'lost') {
      tone(330, 293.66, 2, .18);
      tone(247, 220, 2, .19, .34);
    } else if (name === 'won') {
      chimes.forEach((pitch, i) => tone(pitch, pitch, 1.85, .19, .16 * i));
    }
  }

  return {
    toggle() {
      if (!context && !init()) return false;
      enabled = !enabled;
      sync();
      play('on');
      return enabled;
    },
    pause(value) {
      paused = value;
      sync();
    },
    dawn(progress) {
      if (air) air.frequency.setTargetAtTime(430 + 1200 * progress ** 3, context.currentTime, .3);
    },
    play,
  };
}
