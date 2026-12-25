const tau = 2 * Math.PI;

function synthesize(context, length, sample) {
  const clip = context.createBuffer(1, Math.ceil(context.sampleRate * length), context.sampleRate);
  const channel = clip.getChannelData(0);
  for (let n = 0; n < channel.length; n++) {
    const t = n / context.sampleRate;
    channel[n] = sample(t) * Math.min(1, t * 550, (length - t) * 70);
  }
  return clip;
}

const noise = () => Math.random() * 2 - 1;
const tone = (t, hz) => Math.sin(t * hz * tau);
const bell = (t, hz) => (tone(t, hz) + 0.42 * tone(t, 2.76 * hz) * Math.exp(-8 * t)) * Math.exp(-4 * t);

function library(context) {
  const clip = (length, sample) => synthesize(context, length, sample);
  const metal = clip(.16, t => (bell(t, 836) * .35 + bell(t, 1450) * .22 +
    noise() * Math.exp(-140 * t)) * Math.exp(-21 * t));
  // Each tin has a distinct arrival, pitch and first bounce. Mix once, not
  // 400 live nodes per display when the first pyramid comes down.
  const spill = clip(1.65, () => 0);
  const wave = spill.getChannelData(0);
  const ping = metal.getChannelData(0);
  for (let i = 0; i < 200; i++) {
    const time = .04 + Math.random() ** 2 * 1.03;
    const pitch = .46 + Math.random() * .83;
    for (const delay of [0, .05 + .18 * Math.random()]) {
      const start = Math.floor((time + delay) * context.sampleRate);
      const volume = (delay ? .042 : .09) * (1.7 - time);
      for (let n = 0; n * pitch < ping.length; n++) {
        wave[start + n] += ping[Math.floor(n * pitch)] * volume;
      }
    }
  }
  return {
    metal, spill,
    caster: clip(.118, t => {
      const phase = t * (1220 + 55 * Math.sin(34 * t)) + .3 * tone(t, 18);
      return (.23 * tone(phase, 1) + .04 * noise()) * Math.sin(t * 26);
    }),
    thud: clip(.23, t => (tone(t, 151 - 350 * t) + .63 * noise() * Math.exp(-77 * t)) * Math.exp(-26 * t)),
    blip: clip(.104, t => .6 * tone(t, 1280) + .1 * tone(t, 2560)),
    chime: clip(1.1, t => bell(t, 659) * .71),
  };
}

export class MarketSound {
  constructor(muted) {
    this.muted = muted;
    this.paused = false;
    this.nextRoll = this.nextTin = this.nextSqueak = 0;
  }

  unlock() {
    if (this.muted || !window.AudioContext) return;
    try {
      if (!this.context) {
        const ctx = new AudioContext();
        this.output = ctx.createGain();
        this.analyser = ctx.createAnalyser();
        this.output.connect(this.analyser).connect(ctx.destination);
        this.clips = library(ctx);
        this.context = ctx;
        this.mix();
      }
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    } catch {
      this.muted = true;
    }
  }

  mix(paused = this.paused) {
    this.paused = paused;
    if (!this.context) return;
    this.output.gain.value = paused || this.muted ? 0 : .46;
    if (this.bus) this.bus.disconnect();
    this.bus = this.context.createGain();
    this.bus.connect(this.output);
  }

  play(name, volume = 1, rate = 1, delay = 0) {
    if (this.paused || this.muted || !this.context) return;
    const source = this.context.createBufferSource();
    source.buffer = this.clips[name];
    source.playbackRate.value = rate;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(this.bus);
    source.start(this.context.currentTime + delay);
  }

  effect(event, count) {
    switch (event.type) {
      case 'spill':
        this.play('thud', .85, .65);
        this.play('spill', .95, .94 + Math.random() * .1);
        break;
      case 'kick': this.play('metal', .32, .5); break;
      case 'bump': this.play('thud', .69, .79); break;
      case 'drop':
        this.play('thud', .86, 1.28 - event.item.weight * .11, .31);
        this.play('chime', .55, [1, 1.12, 1.25, 1.5, 2][count - 1], .34);
        break;
      case 'won':
        this.play('blip');
        this.play('blip', .77, 1.33, .135);
        this.play('chime', .72, 1.5, .32);
        this.play('chime', .55, 2, .44);
        break;
      case 'closed':
        this.play('chime', .93);
        this.play('chime', .92, .75, .42);
        this.play('chime', .6, .5, .88);
        break;
    }
  }

  roll({ cart, stats, cans }) {
    if (this.paused || this.muted || !this.context) return;
    const now = this.context.currentTime;
    const speed = Math.hypot(cart.vx, cart.vy);
    if (speed > 30 && now >= this.nextRoll) {
      this.play('metal', .05 + speed / 4100, .6 + .15 * noise());
      this.nextRoll = now + .049 + 10 / speed;
    }
    if (speed > 42 && now >= this.nextSqueak) {
      this.play('caster', .48, 1.16 - .025 * stats.mass + noise() * .07);
      this.nextSqueak = now + 1 / stats.frequency;
    }
    if (cans.length && now >= this.nextTin) {
      this.play('metal', .08 + .12 * Math.random(), .49 + Math.random());
      this.nextTin = now + .042 + Math.random() * .085;
    }
  }
}
