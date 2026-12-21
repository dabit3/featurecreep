import { LOCK } from './flight.js';

export class PilotAudio {
  enabled = false;
  nextPing = 0;

  start() {
    if (!this.enabled) return;
    try {
      if (!this.ctx) this.init();
      this.ctx.resume().catch(() => {});
      this.master.gain.setTargetAtTime(.45, this.ctx.currentTime, .02);
    } catch {
      this.enabled = false;
    }
  }

  init() {
    const c = this.ctx = new AudioContext();
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.master.connect(c.destination);

    this.hum = c.createGain();
    this.hum.gain.value = 0;
    this.hum.connect(this.master);
    for (const hz of [49, 49.3, 97.8]) {
      const osc = c.createOscillator();
      osc.frequency.value = hz;
      osc.connect(this.hum);
      osc.start();
    }
    const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = c.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    this.jet = c.createGain();
    this.jet.gain.value = 0;
    this.filter = c.createBiquadFilter();
    this.filter.type = 'bandpass';
    this.filter.frequency.value = 400;
    source.connect(this.filter).connect(this.jet).connect(this.master);
    source.start();
  }

  quiet() {
    if (!this.master) return;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, .025);
    this.hum.gain.value = this.jet.gain.value = 0;
  }

  tone(from, to, seconds, volume, delay = 0, wave = 'sine') {
    if (!this.enabled || !this.master) return;
    const c = this.ctx;
    const time = c.currentTime + delay;
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + seconds);
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(volume, time + .008);
    amp.gain.exponentialRampToValueAtTime(.0001, time + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(time);
    osc.stop(time + seconds);
  }

  play(event) {
    if (event === 'scan') {
      this.nextPing = 0;
      this.tone(190, 380, .32, .22);
    } else if (event === 'hide') {
      this.tone(784, 783, .32, .14);
      this.tone(523, 522, .48, .15, .08);
    } else if (event === 'bump') {
      this.tone(160, 36, .28, .6, 0, 'triangle');
    } else if (event === 'delivered') {
      this.tone(250, 45, .22, .7, 0, 'triangle');
      this.tone(134, 42, .38, .66, .11, 'triangle');
      [392, 493.88, 587.33, 784].forEach((hz, i) => this.tone(hz, hz, .85, .2, .32 + i * .105));
    } else if (event === 'caught') {
      this.tone(870, 520, .55, .32, 0, 'triangle');
      this.tone(870, 140, .95, .4, .37, 'triangle');
    } else if (event === 'missed') {
      this.tone(293.66, 146, .9, .35);
      this.tone(220, 110, .9, .3, .34);
    }
  }

  update(flight) {
    if (!this.enabled || !this.master) return;
    const now = this.ctx.currentTime;
    const thrust = flight.result ? 0 : flight.ship.thrust;
    const urgency = flight.exposed / LOCK;
    this.hum.gain.setTargetAtTime(flight.result ? 0 : .072 + .028 * urgency, now, .08);
    this.filter.frequency.setTargetAtTime(240 + 420 * thrust, now, .08);
    this.jet.gain.setTargetAtTime(thrust * (.26 + .05 * Math.sin(now * 24)), now, .046);
    if (urgency > 0 && !flight.result && now >= this.nextPing) {
      const hz = 460 + 720 * urgency;
      this.tone(hz, hz * 1.08, .15, .2, 0, urgency > .7 ? 'triangle' : 'sine');
      this.nextPing = now + .09 + .6 * (1 - urgency);
    }
  }
}
