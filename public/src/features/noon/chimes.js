// A short attack and individually decaying, slightly inharmonic partials
// give the station bells a different sound from the escapement and spring.
export class Chimes {
  enabled = false;
  suspended = false;
  sources = new Set();

  toggle() {
    if (!this.context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      this.context = new Audio();
      this.output = this.context.createGain();
      this.output.gain.value = .52;
      this.output.connect(this.context.destination);
    }
    this.enabled = !this.enabled;
    this.pause(this.suspended);
    if (this.enabled) this.bell(880, .12, .42);
    return this.enabled;
  }

  pause(value) {
    this.suspended = value;
    if (!this.context) return;
    if (value || !this.enabled) {
      this.stop();
      this.context.suspend().catch(() => {});
    } else this.context.resume().catch(() => {});
  }

  stop() {
    this.whir = null;
    for (const node of this.sources) node.stop();
    this.sources.clear();
  }

  oscillator(frequency, type, gain) {
    const osc = this.context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.connect(gain);
    this.sources.add(osc);
    osc.onended = () => this.sources.delete(osc);
    return osc;
  }

  note(frequency, volume, length, delay = 0, end = frequency, type = 'sine') {
    if (!this.enabled || this.suspended) return;
    const time = this.context.currentTime + delay;
    const gain = this.context.createGain();
    gain.connect(this.output);
    const osc = this.oscillator(frequency, type, gain);
    osc.frequency.setValueAtTime(frequency, time);
    osc.frequency.exponentialRampToValueAtTime(end, time + length);
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, time + length);
    osc.start(time);
    osc.stop(time + length);
  }

  bell(root, volume, length, delay = 0) {
    for (const [ratio, amp, decay] of [[1, 1, 1], [2.01, .53, .81], [2.39, .31, .52],
      [3.02, .19, .48], [4.05, .27, .65], [5.43, .14, .26]]) {
      this.note(root * ratio, volume * amp, length * decay, delay);
    }
  }

  tick(beat) {
    this.note(beat % 2 ? 1800 : 1300, .095, .05, 0, 650, 'triangle');
    this.note(4200, .065, .026, .008, 3100);
  }

  jump() {
    this.note(260, .22, .32, 0, 1090, 'triangle');
    this.note(520, .11, .21, .025, 1990);
    this.note(1770, .14, .095, .02, 810);
  }

  brake(on) {
    if (!this.enabled || this.suspended || on === !!this.whir) return;
    const time = this.context.currentTime;
    if (on) {
      const gain = this.context.createGain();
      gain.connect(this.output);
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(.07, time + .14);
      const gear = this.oscillator(322, 'triangle', gain);
      gear.frequency.exponentialRampToValueAtTime(102, time + .45);
      const teeth = this.context.createGain();
      teeth.gain.value = .025;
      teeth.connect(gain.gain);
      const pulse = this.oscillator(24, 'sine', teeth);
      gear.start();
      pulse.start();
      this.whir = { gain, gear, pulse };
    } else {
      const { gain, gear, pulse } = this.whir;
      gain.gain.setTargetAtTime(0, time, .012);
      gear.stop(time + .08);
      pulse.stop(time + .08);
      this.whir = null;
    }
  }

  land(bill) {
    if (bill.saved) {
      [659, 988, 1318].forEach((f, i) => this.bell(f, .14, 1.6, i * .09));
    } else this.bell(bill.cost === 1 ? 740 : 277, .18, .72);
  }

  finish(phase) {
    if (phase === 'won') {
      [392, 494, 587, 784, 659, 784, 988, 1175].forEach((f, i) => this.bell(f, .15, 2.1, .16 * i));
    } else if (phase === 'noon') {
      this.bell(110, .38, 5);
      this.bell(82.4, .33, 5, .92);
    } else {
      this.note(366, .38, .45, 0, 58, 'triangle');
      this.note(2200, .16, .3, .07, 80);
    }
  }
}
