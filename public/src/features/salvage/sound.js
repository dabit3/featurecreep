export function soundboard(toggle) {
  let audio, noise;
  function chime(frequency, seconds, gain, end = frequency, delay = 0) {
    if (!audio || toggle.getAttribute('aria-pressed') !== 'true') return;
    const when = audio.currentTime + delay;
    const envelope = audio.createGain();
    envelope.gain.setValueAtTime(.001, when);
    envelope.gain.exponentialRampToValueAtTime(gain, when + .01);
    envelope.gain.exponentialRampToValueAtTime(.001, when + seconds);
    envelope.connect(audio.destination);
    const src = frequency ? audio.createOscillator() : audio.createBufferSource();
    if (frequency) {
      src.frequency.setValueAtTime(frequency, when);
      src.frequency.exponentialRampToValueAtTime(end, when + seconds);
    } else {
      src.buffer = noise;
    }
    src.connect(envelope);
    src.start(when);
    src.stop(when + seconds);
  }

  toggle.hidden = !window.AudioContext;
  toggle.onclick = () => {
    if (!audio) {
      audio = new AudioContext();
      noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 1; i < data.length; i++) data[i] = .83 * data[i - 1] + .17 * (Math.random() * 2 - 1);
    }
    audio.resume();
    toggle.setAttribute('aria-pressed', toggle.getAttribute('aria-pressed') !== 'true');
    chime(660, .28, .1);
  };

  return {
    fit() {
      chime(192, .18, .16, 84);
      chime(0, .1, .36);
      chime(1470, .17, .04, 1380, .05);
    },
    launch() {
      chime(0, .83, .65);
      chime(140, .44, .28, 40);
      chime(190, .32, .075, 760);
    },
    boost(id) {
      chime(0, id === 'fan' ? .95 : .5, .46);
      if (id === 'toaster') chime(110, .36, .2, 1130);
      if (id === 'fan') chime(98, .85, .16, 160);
      if (id === 'kettle') chime(1050, .31, .05, 790);
    },
    plan(n) {
      const note = [0, 587, 740, 880][n];
      chime(note, .42, .12);
      chime(note * 2, .17, .06);
    },
    bounce() { chime(140, .26, .25, 480); },
    finish(won) {
      if (won) {
        [440, 587, 740, 880, 1175].forEach((note, i) => chime(note, .8, .1, note, .08 * i));
      } else {
        chime(0, .46, .55);
        chime(146, .6, .19, 52);
      }
    },
  };
}
