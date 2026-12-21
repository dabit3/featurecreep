import { teeth } from './voyage.js';

export function makeSound() {
  let audio, master, noise, sea, engine;
  let enabled = false;

  function wash(hz, type) {
    const source = audio.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    const volume = audio.createGain();
    volume.gain.value = 0;
    source.connect(filter).connect(volume).connect(master);
    source.start();
    return volume.gain;
  }

  function tone(hz, end, duration, level, delay = 0) {
    const at = audio.currentTime + delay;
    const gain = audio.createGain();
    const source = hz ? audio.createOscillator() : audio.createBufferSource();
    if (hz) {
      source.frequency.setValueAtTime(hz, at);
      source.frequency.exponentialRampToValueAtTime(end, at + duration);
    } else {
      source.buffer = noise;
    }
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + .003);
    gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    source.connect(gain).connect(master);
    source.start(at);
    source.stop(at + duration);
  }

  return {
    toggle() {
      if (!window.AudioContext) return false;
      if (!audio) {
        audio = new AudioContext();
        master = audio.createGain();
        master.connect(audio.destination);
        noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        sea = wash(1080, 'bandpass');
        engine = wash(154, 'lowpass');
      }
      enabled = !enabled;
      if (enabled) {
        audio.resume().catch(() => {});
        tone(659, 663, .32, .08);
      } else this.silence();
      master.gain.setTargetAtTime(enabled ? .82 : 0, audio.currentTime, .008);
      return enabled;
    },
    silence() {
      if (!audio) return;
      sea.setTargetAtTime(0, audio.currentTime, .02);
      engine.setTargetAtTime(0, audio.currentTime, .02);
    },
    update(run, prev, phase, clear) {
      if (!enabled) return;
      const now = audio.currentTime;
      const flow = run.running ? run.turn : 0;
      sea.setTargetAtTime(flow * (.105 + .035 * Math.sin(now * 4)), now, .1);
      engine.setTargetAtTime(run.drive ? .56 : 0, now, .04);
      if (Math.floor(prev * teeth) !== Math.floor(run.turn * teeth)) {
        const pitch = run.drive < 0 ? 1180 : 1570 + 100 * Math.cos(run.turn * teeth);
        tone(0, 0, .026, .087);
        tone(pitch, pitch * .53, .037, .062);
        tone(pitch * 2.81, pitch * 2.68, .05, .018);
      }
      if (phase === run.phase) {
        if (!clear && run.clear) {
          tone(784, 784, .36, .09);
          tone(1175, 1175, .38, .09, .08);
        }
        return;
      }
      if (run.phase === 'tow') {
        tone(0, 0, .07, .23);
        tone(311, 62, .12, .26);
        tone(1517, 1480, .42, .096, .046);
      } else if (run.phase === 'sailing') {
        for (let i = 0; i < 4; i++) tone(0, 0, .2, .085, i * .083);
        tone(175, 46, .4, .15);
      } else {
        const melody = run.phase === 'escaped' ? [392, 494, 587, 784, 1175] : [262, 220, 146];
        melody.forEach((hz, i) => tone(hz, hz, .72, .13, i * .13));
      }
    },
  };
}
