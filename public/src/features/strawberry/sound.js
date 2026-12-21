// A struck bell has inharmonic partials; the escapement has two alternating teeth.
export function cue(ctx, output, kind, at, note = 0) {
  function tone(hz, end, delay, length, level, wave = 'sine') {
    const osc = ctx.createOscillator();
    const volume = ctx.createGain();
    const start = at + delay;
    osc.type = wave;
    osc.frequency.setValueAtTime(hz, start);
    osc.frequency.exponentialRampToValueAtTime(end, start + length);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(level, start + .004);
    volume.gain.exponentialRampToValueAtTime(.0001, start + length);
    osc.connect(volume).connect(output);
    osc.start(start);
    osc.stop(start + length);
  }
  function tooth(time, pitch, level) {
    tone(2600 * pitch, 710 * pitch, time, .032, level, 'triangle');
    tone(465 * pitch, 202 * pitch, time + .013, .055, level * .66);
  }
  function bell(time, hz) {
    for (const [ratio, vol, length] of [[1, .14, 2], [2.01, .065, 1.1], [2.71, .048, .72], [4.16, .032, .46]]) {
      tone(hz * ratio, hz * ratio * .999, time, length, vol);
    }
  }

  if (kind === 'tick') tooth(0, note % 2 ? .9 : 1.2, .049);
  if (kind === 'pluck') {
    const hz = 523 * 2 ** ([0, 2, 4, 7, 9, 12][note % 6] / 12);
    tone(228, 1050, 0, .115, .25);
    tone(hz, hz * 1.01, .048, .41, .125);
    tone(340, 1060, .025, .22, .072, 'triangle');
    tooth(.084, 1.1, .15);
    tooth(.168, .73, .14);
  }
  if (kind === 'drop') {
    tone(634, 84, 0, .31, .16, 'triangle');
    tone(141, 32, .22, .45, .32);
    for (let i = 0; i < 7; i++) tooth(.22 + i * .038, 1.34 - i * .11, .14);
  }
  if (kind === 'closed') {
    for (let i = 0; i < 6; i++) bell(i * .54, 293.66);
    tone(95, 37, .6, .55, .32, 'triangle');
  }
  if (kind === 'won') [523.25, 659.25, 784, 1046.5].forEach((hz, i) => bell(i * .135, hz));
  if (kind === 'start') { tooth(0, .63, .16); bell(.08, 659.25); }
}

export class ShopSound {
  enabled = false;

  toggle() {
    if (this.enabled) {
      this.silence();
      this.enabled = false;
      return;
    }
    this.ctx ??= new AudioContext();
    const c = this.ctx;
    c.resume();
    this.enabled = true;
    this.output = c.createGain();
    this.output.connect(c.destination);

    // Modulate filtered air noise rather than looping a pitched buzz.
    const noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = (Math.random() - .5) * (1 + .78 * Math.sin(i * 2 * Math.PI * 28 / c.sampleRate));
    }
    this.wind = c.createBufferSource();
    this.wind.buffer = noise;
    this.wind.loop = true;
    this.filter = c.createBiquadFilter();
    this.filter.type = 'bandpass';
    this.level = c.createGain();
    this.level.gain.value = 0;
    this.wind.connect(this.filter).connect(this.level).connect(this.output);
    this.wind.start();
    this.play('start');
  }

  play(kind, note) {
    if (this.enabled) cue(this.ctx, this.output, kind, this.ctx.currentTime, note);
  }

  fly(speed) {
    if (!this.enabled) return;
    const now = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(390 + 320 * speed, now, .05);
    this.level.gain.setTargetAtTime(speed * .095, now, .045);
  }

  silence() {
    if (!this.enabled) return;
    this.wind.stop();
    this.output.disconnect();
  }

  reset() {
    if (!this.enabled) return;
    this.fly(0);
    // Let a retry cut off the closing peal without restarting the wing source.
    this.output.disconnect();
    this.level.disconnect();
    this.output = this.ctx.createGain();
    this.output.connect(this.ctx.destination);
    this.level.connect(this.output);
  }
}
