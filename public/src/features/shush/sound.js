const samples = ['audience', 'boom', 'crunch', 'engine', 'foil', 'gulp', 'rip', 'shh', 'thunder', 'whisper'];
const soundtrack = { chase: 'engine', blast: 'boom', storm: 'thunder', whisper: 'whisper' };

export class CinemaSound {
  constructor() {
    this.enabled = false;
    this.clips = {};
    this.sources = new Set();
    this.suspended = false;
  }

  start() {
    if (!this.enabled || !window.AudioContext) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 7;
      this.master.connect(limiter).connect(this.ctx.destination);
      for (const name of samples) this.load(name);
    }
    this.ctx.resume().catch(() => {});
    this.master.gain.setTargetAtTime(0.85, this.ctx.currentTime, 0.015);
  }

  async load(name) {
    try {
      const response = await fetch(new URL('./audio/' + name + '.mp3', import.meta.url));
      this.clips[name] = await this.ctx.decodeAudioData(await response.arrayBuffer());
    } catch { /* The visual cues work even without audio. */ }
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) this.start();
    else if (this.ctx) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.012);
  }

  pause(value) {
    if (!this.ctx || value === this.suspended) return;
    this.suspended = value;
    if (value) this.ctx.suspend().catch(() => {});
    else this.ctx.resume().catch(() => {});
  }

  stop() {
    for (const source of this.sources) source.stop();
    this.sources.clear();
    this.foil = this.film = this.hiss = null;
  }

  connect(source, volume) {
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(this.master);
    this.sources.add(source);
    source.onended = () => {
      this.sources.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    return { source, gain: gain.gain };
  }

  sample(name, volume, rate = 1, loop = false, delay = 0) {
    if (!this.clips[name]) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.clips[name];
    source.playbackRate.value = rate;
    source.loop = loop;
    const track = this.connect(source, volume);
    source.start(this.ctx.currentTime + delay);
    return track;
  }

  tone(hz, volume, duration, delay = 0, type = 'sine', attack = 0.005) {
    const source = this.ctx.createOscillator();
    source.type = type;
    source.frequency.value = hz;
    const { gain } = this.connect(source, 0);
    const when = this.ctx.currentTime + delay;
    gain.setValueAtTime(0, when);
    gain.linearRampToValueAtTime(volume, when + attack);
    gain.exponentialRampToValueAtTime(0.0001, when + duration);
    source.start(when);
    source.stop(when + duration);
  }

  stopFilm() {
    this.film?.source.stop();
    this.film = null;
    // During a shot only the score uses oscillators, including scheduled notes.
    for (const source of this.sources) {
      if (source instanceof OscillatorNode) source.stop();
    }
  }

  cut(g) {
    this.stopFilm();
    const fx = soundtrack[g.shot];
    this.film = fx && this.sample(fx, 0.28);
    if (g.shot === 'clock') {
      for (let i = 0; i < g.duration * 2; i++) this.tone(i % 2 ? 1490 : 1160, 0.067, 0.09, i / 2, 'triangle');
    } else if (g.scene.quiet) {
      this.tone(116.5, 0.033, g.duration, 0, 'triangle', g.duration * 0.51);
    } else {
      const root = g.shot === 'blast' ? 73.4 : g.shot === 'chase' ? 55 : 65.4;
      for (const harmonic of [1, 2, 2.997, 4, 4.757, 6.01, 8]) {
        this.tone(root * harmonic, 0.115 / harmonic, g.duration, 0, 'triangle', g.duration * 0.73);
      }
      for (let i = 0; i < 8; i++) {
        this.tone(root * [4, 6, 7.12, 9.51][i % 4], 0.026 + i * 0.003,
          g.duration * 0.19, i * g.duration / 8, 'triangle', 0.035);
      }
    }
  }

  mix(g, events) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (!g.done && !this.foil) this.foil = this.sample('foil', 0, 1, true);
    if (this.foil) {
      const level = g.active && g.phase !== 'bite' ? g.tension : 0;
      this.foil.gain.setTargetAtTime(level * (2.8 + g.noise * 2), now, 0.027);
      this.foil.source.playbackRate.setTargetAtTime(0.8 + 0.32 * level + g.anger * 0.38, now, 0.04);
    }
    for (const event of events) {
      if (event === 'cut') this.cut(g);
      if (event === 'shush') {
        this.hiss = this.sample('shh', 0.56, g.covered ? 0.91 : 1.08);
        this.hiss?.source.stop(now + g.hiss);
        this.sample('shh', 0.12, 1.17, false, 0.055)?.source.stop(now + g.hiss);
        this.sample('audience', 0.67);
      }
      if (event === 'open') {
        this.stopFilm();
        this.hiss?.gain.setTargetAtTime(0, now + 0.25, 0.15);
        this.sample('rip', 1.5);
        this.tone(96, 0.39, 0.28);
        this.tone(550, 0.12, 0.15, 0.04, 'triangle');
      }
      if (event === 'crunch') this.sample('crunch', 1.8, 0.84 + (g.progress - 1.4) * 0.81);
      if (event === 'swallow') this.sample('gulp', 1.22);
      if (event === 'out' || event === 'won') {
        this.stopFilm();
        this.foil?.source.stop();
        if (event === 'out') {
          this.tone(1800, 0.28, 0.04, 0.35, 'square');
          this.tone(560, 0.16, 0.08, 0.397, 'square');
        }
        const notes = event === 'won' ? [330, 494, 660, 988] : [220, 207.7, 146.8];
        notes.forEach((hz, i) => this.tone(hz, 0.15, 0.73, 0.45 + i * 0.152, 'triangle'));
      }
    }
    this.film?.gain.setTargetAtTime(g.hiss ? 0.06 : g.scene.quiet ? 0.22 : 0.51 * g.movie, now, 0.05);
  }
}
