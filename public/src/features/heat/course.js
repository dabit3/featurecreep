import { clamp, travel } from './race.js';
import { Tape } from './tape.js';

export const colors = ['#e73516', '#0351c6', '#ffbd14', '#018373'];
const axis = .673;

export async function loadArt() {
  const names = ['playa', 'paddock', 'winch', 'plume', 'spray', 'racer-1', 'racer-2', 'racer-3', 'racer-4'];
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  art.rockets = colors.map((_, i) => art['racer-' + (i + 1)]);
  return art;
}

export function fit(canvas, width, height, ratio) {
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const c = canvas.getContext('2d');
  c.scale(ratio, ratio);
  return c;
}

function bloom(c, x, y, rx, ry, core, halo) {
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  const light = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, core);
  light.addColorStop(.42, halo);
  light.addColorStop(1, 'transparent');
  c.fillStyle = light;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function shadow(image) {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 220;
  const c = canvas.getContext('2d');
  c.filter = 'blur(8px)';
  c.drawImage(image, 20, 20, 680, 180);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = '#291c30a3';
  c.fillRect(0, 0, 720, 220);
  return canvas;
}

export class Course {
  constructor(canvas, lanes, art) {
    this.art = art;
    this.shadows = art.rockets.map(shadow);
    this.tape = new Tape();
    this.canvas = canvas;
    this.lanes = lanes;
    this.back = document.createElement('canvas');
    this.back.id = 'dh-salt';
    canvas.before(this.back);
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    const lane = this.lanes.clientHeight / 4;
    const start = this.lanes.offsetTop;
    const unit = Math.min(w * .112, lane);
    const portrait = w < 641 && h > w * .65;
    // The outermost grip must stay inside the column of timing displays.
    const zero = w * (portrait ? .62 : .666);
    const readout = this.lanes.querySelector('.dh-gap').getBoundingClientRect().left;
    const reach = Math.min(w * (portrait ? .11 : .136), readout - zero - Math.max(26, unit * .4));
    const scale = Math.max(w * .074, reach) / travel;
    const length = Math.min(w * (portrait ? .295 : .255), lane * 3.15);
    const ratio = Math.min(devicePixelRatio, 2.6, Math.max(1, Math.sqrt(3800000 / (w * h))));
    this.layout = { w, h, start, lane, unit, zero, scale, length, portrait };
    this.c = fit(this.canvas, w, h, ratio);
    this.terrain(fit(this.back, w, h, ratio));
  }

  terrain(c) {
    const { w, h, start, lane, unit, zero, portrait } = this.layout;
    const end = start + lane * 4;
    const vista = this.art.playa;
    const viewWidth = Math.min(vista.width, vista.height * Math.max(1.04, w / h));
    c.drawImage(vista, (vista.width - viewWidth) * .5, 0, viewWidth, vista.height, 0, 0, w, h);
    const pits = this.art.paddock;
    const pitH = Math.min(h * .083, w * .085);
    const pitW = pitH * pits.width / pits.height;
    const pitX = portrait ? -pitW * .12 : .045 * w;
    const pitY = h * .3;
    bloom(c, pitX + pitW / 2, pitY - 1, pitW * .62, pitH * .11, '#433440aa', '#62423755');
    c.drawImage(pits, pitX, pitY - pitH, pitW, pitH);
    for (let i = 0; i <= 4; i++) {
      const y = start + lane * i;
      const edge = i === 0 || i === 4;
      c.fillStyle = edge ? '#a84a2da6' : '#816e5b59';
      c.fillRect(0, y, w, edge ? Math.max(unit * .03, 2) : Math.max(1, unit * .015));
      c.fillStyle = '#fffdf3b8';
      c.fillRect(0, y - 1, w, 1);
      if (edge) {
        c.fillStyle = '#a2442a91';
        c.fillRect(0, y + (i === 0 ? -1 : 1) * unit * .06, w, 1.2);
      }
      if (i === 4) break;
      const track = c.createLinearGradient(0, y, 0, y + lane);
      track.addColorStop(0, '#fff0');
      track.addColorStop(.27, '#a471401a');
      track.addColorStop(.54, '#fff8d61a');
      track.addColorStop(.77, '#9c61321c');
      track.addColorStop(1, '#fff0');
      c.fillStyle = track;
      c.fillRect(0, y, w, lane);
      for (let j = 0; j < 16; j++) {
        c.fillStyle = j % 3 === 0 ? '#784f3015' : '#fffffa42';
        c.fillRect(0, y + lane * (.5 + Math.sin(i * 6 + j * 48) * .34), w, unit * .01);
      }
    }
    const stripe = clamp(unit * .11, 6, 18);
    for (let i = 0; i * stripe < end - start; i++) {
      c.fillStyle = '#352b2940';
      c.fillRect(zero - (i % 2) * stripe, start + i * stripe, stripe, stripe);
    }
    c.fillStyle = '#861f084d';
    c.fillRect(zero - 1, start, 2, end - start);
    for (const y of [start - lane * .08, end + lane * .08]) {
      const size = Math.min(h * .115, w * .109);
      bloom(c, zero + size * .27, y + size * .38, size * .69, size * .185, '#1b1724d4', '#22122185');
    }
  }

  gantry(c, race, time, still) {
    const { zero, w, h, start, lane } = this.layout;
    const height = Math.min(h * .115, w * .109);
    const width = height * this.art.winch.width / this.art.winch.height;
    const alarm = race.load >= 1;
    this.tape.draw(c, race, this.layout, time, still);
    for (const y of [start - lane * .08, start + lane * 4.08]) {
      c.drawImage(this.art.winch, zero - width / 2, y - height * .55, width, height);
      if (alarm || race.running) {
        const r = height * (still ? .25 : .27 + .05 * Math.sin(time * .015));
        bloom(c, zero, y - height * .465, r, r, '#fff9bc', alarm ? '#ff1600d1' : '#ffb00c9e');
      }
    }
  }

  gauge(c, race) {
    const { lane, zero, scale, start } = this.layout;
    if (!race.grip || lane < 66) return;
    const y = start + lane * (race.lane + .82);
    const target = zero - race.engines[race.lane].gap * scale;
    const here = zero + race.pull[race.lane] * scale;
    c.save();
    c.fillStyle = '#0b2039b8';
    c.fillRect(zero - travel * scale, y, 2 * travel * scale, 2);
    for (let i = -travel; i <= travel; i += 100) {
      c.fillRect(zero + i * scale, y - 2, 1, 6);
    }
    c.fillStyle = race.gap(race.lane) === 0 ? '#009765' : '#ff4b0b';
    c.strokeStyle = '#fff';
    c.fillRect(here, y - 1, target - here, 4);
    c.beginPath();
    c.moveTo(target - 6, y + 9);
    c.lineTo(target, y);
    c.lineTo(target + 6, y + 9);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#102436';
    c.fillRect(here - 1.5, y - 6, 3, 10);
    c.restore();
  }

  racer(c, i, x, y, time, thrust, still) {
    const { length } = this.layout;
    const image = this.art.rockets[i];
    const height = length * image.height / image.width;
    const left = x - length * .998, top = y - height * axis;
    const exhaust = left + length * .015, mid = y;
    const wind = time * .001 + i * 47;
    const pulse = still ? 1 : 1 + .08 * Math.sin(wind * 43) + .053 * Math.sin(wind * 91);
    const fire = length * .73 * pulse * thrust;
    const diameter = height * .85 * pulse;
    const foot = top + height * 1.08;
    c.drawImage(this.shadows[i], left + height * .12, foot - height * .25, length * 1.04, height * .52);
    bloom(c, x - length * .49, foot + height * .08, length * .54, height * .185, '#230e1d82', '#35162356');
    for (let j = 0; j < 3; j++) {
      const t = still ? .3 : (wind * 2.1 + j / 3) % 1;
      const width = length * (1.1 + t * .6);
      const depth = height * (.67 + t * .85);
      c.globalAlpha = still ? .42 : Math.sin(t * Math.PI) * .82;
      c.drawImage(this.art.spray, left + length * (.55 - t * .5) - width,
        foot - depth * .56, width, depth);
    }
    c.globalAlpha = 1;
    bloom(c, exhaust - fire * .26, foot, fire, diameter * .32, '#ff790785', '#ffb63661');
    c.drawImage(this.art.plume, exhaust - fire, mid - diameter * .5, fire + 1, diameter);
    if (!still) {
      // Refract narrow moving strips of the hot plume.
      for (let j = 0; j < 8; j++) {
        const t = (wind * 4 + j / 8) % 1;
        const wave = Math.cos(wind * 41 + j) * diameter * .042 * t;
        const p = this.art.plume;
        c.drawImage(p, p.width * (1 - t), 0, p.width * .055, p.height,
          exhaust - fire * t, mid - diameter * .5 + wave, fire * .055, diameter);
      }
    }
    c.drawImage(image, left, top, length, height);
    bloom(c, exhaust, mid, diameter * .55, diameter * .27, '#fff', '#ffe8527a');
    if (!still) {
      const shine = (wind / 3.9) % 1;
      if (shine < .32) {
        c.globalAlpha = Math.sin(shine / .32 * Math.PI) * .84;
        const glint = left + length * (.33 + shine);
        bloom(c, glint, y - height * .12, length * .14, height * .028, '#fff', '#fffd');
        bloom(c, glint, y - height * .12, height * .14, height * .15, '#fff', '#fff9');
        c.globalAlpha = 1;
      }
    }
  }

  draw(race, time, still) {
    const { w, h, start, lane, unit, zero, scale, portrait } = this.layout;
    const c = this.c;
    c.clearRect(0, 0, w, h);
    const active = race.running || race.result && race.result !== 'snapped';
    if (active && !still) {
      for (let i = 0; i < 5; i++) {
        const spacing = unit * 2.8;
        const shift = (race.time + race.after) * unit * .007 % spacing;
        c.fillStyle = '#fffcf1bc';
        for (let x = -shift; x < w; x += spacing) {
          c.fillRect(x, start + lane * i - 1, spacing * .32, Math.max(2, unit * .024));
        }
      }
      for (let n = 0; n < 94; n++) {
        const phase = (n * .438 + (race.time + race.after) * (.00043 + n % 4 * .00014)) % 1;
        const y = start + lane * 4 * ((n * .61803) % 1);
        c.fillStyle = n % 6 ? '#fffff6a1' : '#76481540';
        c.fillRect(w * (1 - phase), y, unit * (.12 + n % 6 * .17), 1 + n % 2);
      }
    }
    // Follow the pack until it enters the camera's last 800 ms. Inside
    // that window each pixel of nose and tape travel uses the same scale.
    const staging = (zero - w * (portrait ? .415 : .396)) / scale;
    const approach = 800 + (race.remaining - 800) * (staging - 800) / (race.heat.duration - 800);
    const distance = race.remaining > 800 ? approach : race.remaining - (active && !still ? race.after : 0);
    this.gantry(c, race, time, still);
    race.engines.forEach(({ gap, thrust }, i) => {
      const x = zero - scale * (distance + gap);
      const y = start + lane * (i + .5);
      this.racer(c, i, x, y, time, thrust, still);
    });
    this.gauge(c, race);
    if (race.result === 'tie' && !still) {
      c.fillStyle = 'rgba(255,255,255,' + clamp(1 - race.after / 155, 0, .9) + ')';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 145; i++) {
        const t = race.after * .001;
        const x = zero + Math.sin(71 * i) * t * w * .83;
        const y = h * (.51 + .87 * t * t - t * (i % 17) * .086);
        c.save();
        c.translate(x, y);
        c.rotate(i + t * 12);
        c.fillStyle = colors[i % 4];
        c.fillRect(0, 0, 5 + Math.sin(i + t * 18) * 3, 13);
        c.restore();
      }
    }
  }
}
