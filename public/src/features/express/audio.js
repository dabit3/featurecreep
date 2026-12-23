export function stationSounds() {
  let audio, master, noise;
  let enabled = false;
  let hushed = false;

  function volume() {
    if (master) master.gain.setTargetAtTime(enabled && !hushed ? .48 : 0, audio.currentTime, .008);
  }

  function tone(from, to, length, gain, type = 'sine', delay = 0, attack = .004) {
    const start = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    const envelope = audio.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(gain, start + attack);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + length);
    oscillator.connect(envelope).connect(master);
    oscillator.start(start);
    oscillator.stop(start + length);
  }

  function rustle(hz, seconds, gain) {
    const source = audio.createBufferSource();
    source.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = hz;
    const envelope = audio.createGain();
    envelope.gain.setValueAtTime(gain, audio.currentTime);
    envelope.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + seconds);
    source.connect(filter).connect(envelope).connect(master);
    source.start();
    source.stop(audio.currentTime + seconds);
  }

  function play(cue, day) {
    if (!enabled || hushed) return;
    if (cue === 'pop') {
      tone(410, 1490, .095, .32, 'triangle');
      tone(1620, 1420, .18, .11, 'sine', .04);
      rustle(3350, .27, .2);
    } else if (cue === 'thump') {
      tone(143, 51, .34, .51);
      tone(310, 130, .12, .17, 'triangle', .03);
      rustle(780, .26, .68);
    } else if (cue === 'erase') {
      rustle(5900, .95, .22);
      for (let i = 0; i < 13; i++) {
        const note = 2150 * .87 ** i;
        tone(note, note * .58, .43, .12, 'sine', i * .05, .036);
      }
    } else if (cue === 'step' || cue === 'land') {
      rustle(cue === 'step' ? 920 : 560, .106, .25);
      tone(180, 82, .1, cue === 'step' ? .09 : .25);
    } else if (cue === 'stamp') {
      const hz = [262, 294, 330, 392, 440, 523, 659][day];
      tone(hz, hz, .42, .16);
      tone(hz * 2, hz * 2, .2, .07);
    } else if (cue === 'whistle') {
      rustle(2200, 1.35, .17);
      for (const hz of [392, 493, 586, 802]) {
        tone(hz * .94, hz * 1.015, .44, .16, 'triangle', .03, .076);
        tone(hz, hz * .93, 1.4, .21, 'triangle', .34, .16);
      }
    } else if (cue === 'hop' || cue === 'undo') {
      tone(305, cue === 'hop' ? 765 : 1260, .19, .23, 'triangle');
    } else if (cue === 'latch') {
      tone(215, 152, .13, .17, 'square');
    }
  }

  function toggle() {
    if (!audio) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      audio = new Context();
      master = audio.createGain();
      master.gain.value = 0;
      master.connect(audio.destination);
      noise = audio.createBuffer(1, audio.sampleRate * 1.5, audio.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    enabled = !enabled;
    if (enabled) audio.resume();
    volume();
    play('pop');
    return enabled;
  }

  return { toggle, play, hush(value) { hushed = value; volume(); } };
}
