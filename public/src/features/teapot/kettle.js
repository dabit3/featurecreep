import { clamp } from './voyage.js';

export class Kettle {
  enabled = false;
  samples = {};
  loops = {};
  lastCreak = -10;

  unlock() {
    if (!this.enabled || !window.AudioContext) return;
    if (this.ctx) {
      this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const ctx = this.ctx = new AudioContext();
      this.out = ctx.createGain();
      this.out.gain.value = 0;
      this.out.connect(ctx.destination);
      for (const name of ['swell', 'boil', 'oak', 'seal', 'toll']) this.load(name);
      this.whistle = ctx.createOscillator();
      this.breath = ctx.createGain();
      this.breath.gain.value = 0;
      this.whistle.connect(this.breath).connect(this.out);
      this.whistle.start();
    } catch {
      this.enabled = false;
    }
  }

  async load(name) {
    try {
      const file = await fetch(new URL('./audio/' + name + '.mp3', import.meta.url));
      const data = await file.arrayBuffer();
      this.samples[name] = await this.ctx.decodeAudioData(data);
      if (name === 'swell' || name === 'boil') this.loops[name] = this.play(name, 0, 1, 0, true);
    } catch { /* Sound is optional, including offline or without a decoder. */ }
  }

  play(name, volume, rate = 1, delay = 0, loop = false) {
    if (!this.samples[name] || (!loop && !this.enabled)) return;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = this.samples[name];
    src.loop = loop;
    src.playbackRate.value = rate;
    gain.gain.value = volume;
    src.connect(gain).connect(this.out);
    src.start(this.ctx.currentTime + delay);
    return { src, gain };
  }

  tone(start, end, length, volume, offset = 0) {
    if (!this.enabled || !this.ctx) return;
    const time = this.ctx.currentTime + offset;
    const note = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    note.frequency.setValueAtTime(start, time);
    note.frequency.exponentialRampToValueAtTime(end, time + length);
    env.gain.setValueAtTime(0, time);
    env.gain.linearRampToValueAtTime(volume, time + .015);
    env.gain.exponentialRampToValueAtTime(.0001, time + length);
    note.connect(env).connect(this.out);
    note.start(time);
    note.stop(time + length);
  }

  event(name) {
    if (name === 'paid') {
      this.play('toll', .74);
      this.play('seal', .89, 1, .44);
    } else if (name === 'melt') {
      this.play('boil', .16, 2.8);
      for (let i = 0; i < 12; i++) this.tone(420 + i * 61, 1900, .09, .041, i * .032);
    } else if (name === 'warning') {
      this.tone(312, 241, .26, .08);
      this.tone(312, 241, .26, .08, .29);
    } else if (name === 'wreck') {
      this.play('oak', .94, .68);
      this.tone(128, 32, 1.3, .21);
    } else if (name === 'short') {
      this.tone(440, 213, .63, .1);
      this.tone(330, 141, .75, .09, .16);
    } else if (name === 'safe') {
      [392, 494, 587, 784].forEach((pitch, i) => this.tone(pitch, pitch, .8, .076, .55 + .135 * i));
    }
  }

  hush() {
    if (!this.out) return;
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, .025);
  }

  update(run, hit) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const pressure = run.result ? 0 : run.pressure;
    const { swell, boil } = this.loops;
    this.out.gain.setTargetAtTime(.77, t, .06);
    if (swell) swell.gain.gain.setTargetAtTime(.34, t, .12);
    if (boil) {
      boil.gain.gain.setTargetAtTime(.45 * pressure, t, .04);
      boil.src.playbackRate.setTargetAtTime(.77 + pressure * .58, t, .04);
    }
    this.breath.gain.setTargetAtTime(.033 * pressure ** 2, t, .08);
    this.whistle.frequency.setTargetAtTime(540 + 371 * pressure + 17 * Math.sin(t * 14), t, .065);
    if (hit && t - this.lastCreak > 4.5) {
      this.play('oak', .38, .89 + .22 * clamp(hit.wind));
      this.lastCreak = t;
    }
  }
}
