import { clamp } from './race.js';

// One strip of the checked weave, lit across the warp. Rotating each span
// separately keeps the weft perpendicular as the tape changes shape.
function weave([cloth, check, edge]) {
  const strip = document.createElement('canvas');
  strip.width = strip.height = 64;
  const c = strip.getContext('2d');
  c.fillStyle = cloth;
  c.fillRect(0, 0, 64, 64);
  c.fillStyle = check;
  c.fillRect(0, 0, 32, 32);
  c.fillRect(32, 32, 32, 32);
  for (let j = 0; j < 64; j += 4) {
    c.fillStyle = '#0012252b';
    c.fillRect(j, 0, 2, 64);
    c.fillStyle = '#ffffff2a';
    c.fillRect(0, j, 64, 2);
  }
  const shine = c.createLinearGradient(0, 0, 64, 0);
  shine.addColorStop(0, '#05182999');
  shine.addColorStop(.15, '#ffffff44');
  shine.addColorStop(.32, '#fff1');
  shine.addColorStop(.72, '#020e1d33');
  shine.addColorStop(.92, '#ffedc838');
  shine.addColorStop(1, '#081320ba');
  c.fillStyle = shine;
  c.fillRect(0, 0, 64, 64);
  c.fillStyle = edge;
  c.fillRect(0, 0, 5, 64);
  c.fillRect(59, 0, 5, 64);
  return strip;
}

const shades = [
  ['#fff', '#112132', '#ed6324'],
  ['#ffd759', '#924019', '#ff9313'],
  ['#ff9627', '#a13c05', '#ff6805'],
  ['#ff2813', '#b50009', '#ff1f00'],
];

export class Tape {
  constructor() {
    this.strips = shades.map(weave);
  }

  draw(c, race, { zero, start, lane, scale, unit }, time, still) {
    const size = clamp(unit * .19, 11, 28);
    const cut = race.tear;
    const nodes = [0, ...race.pull, 0].map((offset, i) => ({
      x: zero + offset * scale,
      y: start + lane * (i === 0 ? -.08 : i === 5 ? 4.08 : i - .5),
    }));
    if (cut !== -1) {
      const recoil = still ? 1 : 1 - (1 - clamp(race.after / 440, 0, 1)) ** 3;
      for (let i = 1; i < 5; i++) {
        const side = i <= cut ? -1 : 1;
        const swing = still ? 0 : Math.sin(recoil * 4 + i) * Math.sin(recoil * Math.PI);
        nodes[i].x += (zero - nodes[i].x + lane * (.8 * swing + side * .2)) * recoil;
        nodes[i].y += (start + (side > 0 ? lane * 4 : 0) - nodes[i].y) * recoil * .74;
      }
    }

    for (let i = 0; i < 5; i++) {
      const a = nodes[i], b = nodes[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y;
      const strain = race.strain[i];
      const shade = strain >= 1 ? 3 : strain >= .85 ? 2 : strain >= .55 ? 1 : 0;
      const span = Math.hypot(dx, dy);
      const width = size * (1 - Math.min(strain, 1.5) * .1);
      c.save();
      c.translate(a.x, a.y);
      c.rotate(-Math.atan2(dx, dy));
      if (cut === i) {
        const length = Math.min(lane * .2, span * .21);
        for (let j = 0; j < 2; j++) {
          c.fillStyle = '#bf210e';
          c.fillRect(-width / 2, 0, width, length);
          for (let n = 0; n <= 14; n++) {
            const x = width * (n / 14 - .5);
            const offset = Math.sin(n * 13 + (still ? 0 : time * .02));
            c.beginPath();
            c.moveTo(x, length - 1);
            c.quadraticCurveTo(x + offset * width, length * 2, x * 4, length * (2.3 + .75 * Math.sin(n)));
            c.strokeStyle = n % 3 === 0 ? '#ff995d' : '#ed2212';
            c.lineWidth = width / 13;
            c.stroke();
          }
          c.translate(0, span);
          c.rotate(Math.PI);
        }
      } else {
        const beat = still ? 0 : Math.sin(time * .087 + i * 3);
        const flutter = beat * clamp((strain - .3) * 3.8, 0, 4);
        const pitch = width * (1 + Math.min(1, strain) * .5);
        c.fillStyle = shade === 3 ? '#ff220534' : '#28111a35';
        c.fillRect(-width * .34, width * .35, width * 1.04, span);
        if (shade === 3) {
          c.fillStyle = '#ff31173d';
          c.fillRect(-width, 0, 2 * width, span);
        }
        for (let y = 0; y < span; y += pitch) {
          const h = Math.min(pitch, span - y);
          const x = flutter * Math.sin(y / span * Math.PI);
          c.drawImage(this.strips[shade], 0, 0, 64, 64 * h / pitch,
            x - width / 2, y, width, h + .62);
        }
        for (let n = 0; n < 6; n++) {
          const side = n % 2 ? 1 : -1;
          const x = side * width * (.45 + .027 * n);
          const bow = side * (n / 8 + Math.min(1.6, strain) * width * n / 12);
          const wave = still ? 0 : Math.cos(time * .048 + n) * strain * width * .29;
          c.beginPath();
          c.moveTo(x, 0);
          c.bezierCurveTo(x + bow + wave, span * .3, x + bow - wave, span * .7, x, span);
          c.lineWidth = n > 3 ? .75 : 1.3;
          c.strokeStyle = n === 2 ? '#fff5c7' : shades[shade][2];
          c.stroke();
        }
      }
      c.restore();
    }
  }
}
