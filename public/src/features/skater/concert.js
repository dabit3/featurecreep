const audience = ['cough', 'throat', 'chair', 'sneeze'];
const url = name => new URL('./art/' + name + '.mp3', import.meta.url);

// A short lookahead keeps the comb on beat across uneven display frames.
export function concert() {
  const files = audience.map(name =>
    fetch(url(name)).then(res => res.arrayBuffer()).catch(() => null));
  const samples = {};
  let ctx, bus, grit, room, dust, current, cursor;

  function unlock() {
    if (!window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      grit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const noise = grit.getChannelData(0);
      for (let i = 0; i < noise.length; i++) noise[i] = Math.random() * 2 - 1;
      room = ctx.createConvolver();
      const impulse = ctx.createBuffer(2, ctx.sampleRate * 1.5, ctx.sampleRate);
      for (let c = 0; c < 2; c++) {
        const channel = impulse.getChannelData(c);
        for (let i = 0; i < channel.length; i++) {
          channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length) ** 4;
        }
      }
      room.buffer = impulse;
      const wet = ctx.createGain();
      wet.gain.value = .22;
      room.connect(wet).connect(ctx.destination);
      files.forEach(async (file, i) => {
        const data = await file;
        if (data) samples[audience[i]] = await ctx.decodeAudioData(data).catch(() => null);
      });
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function hush() {
    if (!bus) return;
    bus.gain.setTargetAtTime(0, ctx.currentTime, .007);
    dust.stop();
    bus = current = null;
  }

  function wind() {
    if (!ctx || bus) return;
    bus = ctx.createGain();
    bus.gain.value = .74;
    bus.connect(ctx.destination);
    bus.connect(room);
    // Low surface hiss with occasional sharp static in the lacquer.
    dust = ctx.createBufferSource();
    const hiss = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const y = hiss.getChannelData(0);
    for (let i = 1; i < y.length; i++) {
      const n = Math.random() - .5;
      y[i] = .6 * y[i - 1] + n * (Math.random() < .0007 ? .16 : .012);
    }
    dust.buffer = hiss;
    dust.loop = true;
    dust.connect(bus);
    dust.start();
  }

  function tone(t, hz, gain, attack, length, fall = 1) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(hz, t);
    if (fall !== 1) o.frequency.exponentialRampToValueAtTime(hz * fall, t + length);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t + length);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + length);
  }

  function scrape(t, low, high, gain, length) {
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(low, t);
    filter.frequency.exponentialRampToValueAtTime(high, t + length);
    s.buffer = grit;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + .015);
    g.gain.exponentialRampToValueAtTime(.0001, t + length);
    s.connect(filter).connect(g).connect(bus);
    s.start(t, Math.random());
    s.stop(t + length);
  }

  function strike({ kind, pitch }, t) {
    const hz = 440 * 2 ** ((pitch - 69) / 12);
    if (kind === 'note' || kind === 'pin') {
      const gain = kind === 'note' ? .21 : .058;
      tone(t, hz, gain, .005, 1.48);
      tone(t, hz * 2.006, gain * .35, .003, .54);
      tone(t, hz * 4.13, gain * .14, .002, .21);
      tone(t, hz * 6.27, gain * .07, .002, .078);
    } else if (kind === 'bass') {
      tone(t, hz, .16, .022, 1.7);
      tone(t, hz * 2, .052, .008, .68);
      tone(t, hz * 3, .021, .006, .39);
    } else if (kind === 'bow') {
      tone(t, hz, .043, .11, 1.24);
      tone(t, hz * 1.006, .023, .08, .82);
      tone(t, hz * 2.003, .016, .108, .62);
    } else if (kind === 'hop') {
      tone(t, 187, .33, .004, .18, .29);
      scrape(t, 2200, 210, .16, .2);
      tone(t + .17, 420, .105, .001, .087, .3);
    } else if (samples[kind]) {
      const sample = ctx.createBufferSource();
      sample.buffer = samples[kind];
      sample.connect(bus);
      sample.start(t);
    } else {
      // Still give a distinct warning if the recording failed to download.
      const f = { cough: 490, throat: 310, sneeze: 1940, chair: 811 }[kind];
      scrape(t, f, f * 2, .82, .45);
      scrape(t + .12, f * 1.6, f * .63, .57, .37);
      tone(t, f / 2, .16, .014, .3, .64);
    }
  }

  function update(take) {
    if (!ctx) return;
    wind();
    const score = take.phase === 'skate' ? take.original : take.edit;
    if (take.phase === 'cue') {
      if (current !== 'cue') strike({ kind: 'hop' }, ctx.currentTime);
      current = 'cue';
      return;
    }
    if (current !== score) {
      current = score;
      cursor = 0;
      while (score.events[cursor]?.at < take.elapsed - .05) cursor++;
    }
    while (score.events[cursor]?.at <= take.elapsed + .14) {
      const ev = score.events[cursor++];
      strike(ev, ctx.currentTime + Math.max(0, ev.at - take.elapsed));
    }
  }

  function jump(length) {
    if (!bus) return;
    const t = ctx.currentTime;
    scrape(t, 900, 6900, .15, .46);
    tone(t, 1200, .045, .018, .23, 2.2);
    scrape(t + length - .055, 7300, 1500, .34, .43);
    tone(t + length, 2630, .063, .003, .46);
  }

  return { unlock, hush, update, jump };
}
