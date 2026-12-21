import { bounds, patrons } from './concert.js';

export function orchestra() {
  const names = ['violin', 'stand', 'glass', 'clap', 'splash', 'discord', 'rustle',
    ...patrons.flatMap(p => [p.seat, p.cheer])];
  const samples = new Map();
  const sources = new Set();
  const positions = new Map([['violin', -.32], ['stand', -.23], ['discord', .36], ['splash', .21]]);
  patrons.forEach(({ seat, cheer }, i) => {
    const pan = [-.65, -.39, .39, .65][i];
    positions.set(seat, pan);
    positions.set(cheer, pan);
  });
  let ctx, master, room;
  let enabled = true;
  let generation = 0;
  let note = -1;
  let ending = false;

  if (window.AudioContext) {
    for (const name of names) {
      samples.set(name, fetch(new URL('./sound/' + name + '.mp3', import.meta.url))
        .then(r => r.ok ? r.arrayBuffer() : null).catch(() => null));
    }
  }

  function unlock() {
    if (!enabled || !window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = .78;
      master.connect(ctx.destination);
      const impulse = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate);
      for (let i = 0; i < 2; i++) {
        const channel = impulse.getChannelData(i);
        for (let j = 0; j < channel.length; j++) {
          channel[j] = (Math.random() * 2 - 1) * (1 - j / channel.length) ** 4;
        }
      }
      room = ctx.createConvolver();
      room.buffer = impulse;
      const wet = ctx.createGain();
      wet.gain.value = .26;
      room.connect(wet).connect(master);
      for (const [name, pending] of samples) {
        samples.set(name, pending.then(data => data && ctx.decodeAudioData(data)).catch(() => null));
      }
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function stop() {
    generation++;
    for (const source of sources) source.stop();
    sources.clear();
    note = -1;
    ending = false;
  }

  async function play(name, volume, rate = 1, delay = 0, length, pan = positions.get(name)) {
    if (!ctx || !enabled) return;
    const ticket = generation;
    const sample = await samples.get(name);
    if (ticket !== generation || !sample) return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    const start = ctx.currentTime + delay;
    source.buffer = sample;
    source.playbackRate.value = rate;
    source.connect(gain);
    if (pan && ctx.createStereoPanner) {
      const position = ctx.createStereoPanner();
      position.pan.value = pan;
      gain.connect(position).connect(master);
    } else gain.connect(master);
    gain.connect(room);
    if (length) {
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + .045);
      gain.gain.setTargetAtTime(0, start + length - .055, .045);
    } else gain.gain.value = volume;
    sources.add(source);
    source.onended = () => sources.delete(source);
    source.start(start);
    if (length) source.stop(start + length + .18);
  }

  function cue({ exhibit, phase, time, act, finale }) {
    if (!enabled) return;
    const { root, notes } = exhibit;
    const pitch = n => 2 ** ((root + n - 3) / 12);
    if (phase === 'playing') {
      const { open } = bounds(exhibit);
      const interval = open / notes.length;
      const i = Math.floor(time / interval);
      if (i === note) return;
      note = i;
      if (i < notes.length) {
        play('violin', i % 2 ? .25 : .34, pitch(notes[i]), 0, interval / 1000);
        if (i % 2 === 0) play('violin', .13, pitch(i === 6 ? -5 : -12), 0, interval / 550);
      } else if (i === notes.length) play('glass', .39, 1.25);
    } else if (phase === 'swap' && !ending) {
      stop();
      ending = true;
      // On unmute, schedule only the part of the handoff still to come.
      function at(ms, name, volume, rate, length, pan) {
        if (ms >= finale) play(name, volume, rate, (ms - finale) / 1000, length, pan);
      }
      if (!act.missed) at(0, 'rustle', .36, .68);
      if (act.fell) at(400, 'stand', .69, 1.15);
      if (act.saved) at(920, 'glass', .58, .98);
      else at(1080, 'splash', .85, .87);
      if (act.finished) {
        at(640, 'violin', .31, pitch(7), .28, .32);
        at(940, 'violin', .36, pitch(12), .84, .32);
        at(940, 'violin', .2, pitch(0), .84, .32);
      } else at(730, 'discord', .28, .86);
      act.cheers.forEach((p, i) => {
        at(2100 + i * 320, p.cheer, .86, p.seat === 'cat' ? 1.18 : 1.05);
        at(2320 + i * 170, 'clap', .73, i ? .93 : 1.1, undefined, positions.get(p.seat));
      });
    }
  }

  return {
    unlock, stop, cue,
    whisper(patron) {
      stop();
      play('rustle', .28);
      play(patron.seat, .94, patron.seat === 'bird' ? 1.23 : 1, .08);
    },
    toggle() {
      enabled = !enabled;
      if (enabled) unlock();
      else stop();
      return enabled;
    },
    pause(paused) {
      if (!ctx) return;
      if (paused) ctx.suspend().catch(() => {});
      else unlock();
    },
  };
}
