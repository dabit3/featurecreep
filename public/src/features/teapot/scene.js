import { CARGO, clamp, course, mix, sails } from './voyage.js';

const colours = ['#ffda83', '#92f4eb', '#ff9888'];
const tau = Math.PI * 2;
const wave = (t, n) => Math.sin(t + n * 18.73);

export async function artwork() {
  const images = {};
  const names = ['sound', 'vapour', 'fog', 'tower', 'spout', 'basalt', 'skerry', 'customs', 'sugar', 'pier', ...sails];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    images[name] = image;
  }));
  return images;
}

function ellipse(c, x, y, w, h, colour) {
  c.fillStyle = colour;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, tau);
  c.fill();
}

function glow(c, x, y, size, colour) {
  const light = c.createRadialGradient(x, y, 0, x, y, size);
  light.addColorStop(0, colour);
  light.addColorStop(1, colour.slice(0, 7) + '00');
  c.fillStyle = light;
  c.fillRect(x - size, y - size, size * 2, size * 2);
}

function lanternBeam(towerRatio) {
  const beam = document.createElement('canvas');
  beam.width = 496;
  beam.height = 176;
  const c = beam.getContext('2d');
  c.translate(0, beam.height / 2);
  const ray = c.createLinearGradient(0, 0, beam.width, 0);
  ray.addColorStop(0, '#ffcc776b');
  ray.addColorStop(1, '#ffda9400');
  c.fillStyle = ray;
  c.globalAlpha = .19;
  for (let i = 0; i < 9; i++) {
    const rise = 800 * (.046 + i * .008);
    c.beginPath();
    c.moveTo(0, -towerRatio * 38.4);
    c.lineTo(beam.width, -rise);
    c.lineTo(beam.width, rise);
    c.lineTo(0, towerRatio * 38.4);
    c.fill();
  }
  return beam;
}

function crystal(c, sugar, x, y, melt, heat, t) {
  c.save();
  c.translate(x, y);
  if (melt > 0) {
    ellipse(c, 0, 0, 37, 13, '#ffb760ce');
    ellipse(c, -12, -3, 14, 4, '#ffedc3');
  }
  c.scale(1 + melt * .18, 1 - melt * .85);
  c.rotate(melt * .15);
  c.drawImage(sugar, -34, -65, 68, 66);
  c.restore();
  if (heat > .65) {
    const drop = (t * 1.55 + x) % 1;
    ellipse(c, x + 10, y - 35 + drop * 56, 5, 8 * drop + 2, '#edffff');
  }
}

function cargo(c, sugar, ship, t) {
  const left = ship.docked ? ship.aboard : CARGO - ship.melt;
  for (let i = 0; i < Math.ceil(left); i++) {
    const x = 183 + (i % 3 - 1) * 65;
    const y = 339 - Math.floor(i / 3) * 61;
    crystal(c, sugar, x, y, clamp(1 - (left - i)), ship.heat, t);
  }
  c.fillStyle = '#773e20';
  c.fillRect(75, 326, 214, 19);
  c.fillStyle = '#efb474';
  c.fillRect(76, 326, 212, 4);
  for (const x of [78, 271]) {
    c.fillStyle = '#b87647';
    c.fillRect(x, 299, 13, 48);
    ellipse(c, x + 6, 334, 5, 5, '#34262a');
  }
  if (ship.docked) return;
  if (ship.melt) {
    for (let i = 0; i < 3; i++) {
      const x = 122 + i * 59;
      const length = 16 + 35 * (.5 + .5 * wave(t * 2, i));
      c.fillStyle = '#e8a050d9';
      c.fillRect(x, 361, 8, length);
      ellipse(c, x + 4, 361 + length, 6, 9, '#ffca76');
    }
  }
  if (ship.heat > .7) {
    glow(c, 175, 280, 183, ship.heat > 1 ? '#ff661db0' : '#ffa1306b');
    for (let i = 0; i < 9; i++) {
      const life = (i * .37 + t * .92) % 1;
      ellipse(c, 155 + 88 * wave(t, i), 270 - life * 147, 6, 7, '#ffe2baaa');
    }
  } else {
    const f = Math.max(0, wave(t * 3, ship.index)) ** 8;
    c.fillStyle = '#fff';
    c.fillRect(118 - 35 * f, 215, 70 * f, 5);
    c.fillRect(115, 215 - 35 * f, 5, 70 * f);
  }
}

export class Harbour {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.art = art;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.bay = document.createElement('canvas');
  }

  resize(top, bottom) {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const scale = clamp(Math.sqrt(3300000 / (w * h)), 1, Math.min(2, devicePixelRatio));
    this.w = w;
    this.h = h;
    this.canvas.width = this.bay.width = Math.round(w * scale);
    this.canvas.height = this.bay.height = Math.round(h * scale);
    this.c.scale(scale, scale);
    const c = this.bay.getContext('2d');
    c.scale(scale, scale);
    const width = Math.max(w, h * 1.2);
    const sea = this.art.sound;
    const horizon = Math.min(top + (bottom - top) * .056, h * .164);
    c.drawImage(sea, 0, 0, sea.width, 255, (w - width) * .65, 0, width, horizon);
    c.drawImage(sea, 0, 255, sea.width, sea.height - 255, (w - width) * .65, horizon, width, h - horizon);
    const tint = c.createLinearGradient(0, 0, 0, h);
    tint.addColorStop(0, '#031021ef');
    tint.addColorStop(.16, '#18294339');
    tint.addColorStop(.29, '#03183490');
    tint.addColorStop(.69, '#0018316b');
    tint.addColorStop(.95, '#031020ef');
    tint.addColorStop(1, '#020d1b');
    c.fillStyle = tint;
    c.fillRect(0, 0, w, h);
    this.gap = Math.max(44, (bottom - top) / 3);
    this.unit = Math.min(this.gap * .86, w * .216);
    this.first = top + this.gap * .52 + this.unit * .22;
    this.start = w * .305 + this.unit * .17;
    this.end = w * .807;
    this.tower = Math.min(this.gap * 1.98, w * .244);
    this.beam = lanternBeam(this.tower / w);
    this.pivot = { x: w * .181, y: this.first + this.gap - this.unit * .34 };
    this.angle = null;
    this.swell = 0;
    this.clouds = [];
  }

  point(ship, x = ship.x, y = ship.y) {
    return { x: mix(this.start, this.end, x), y: this.first + (ship.index + y) * this.gap };
  }

  sail(ship) {
    const p = this.point(ship);
    return { x: p.x + .18 * this.unit, y: p.y - .39 * this.unit };
  }

  aim(ships, x, y) {
    const angle = Math.atan2(y - this.pivot.y, Math.max(1, x - this.pivot.x));
    let target = -1, nearest = Infinity;
    for (const ship of ships) {
      if (ship.docked) continue;
      const p = this.point(ship), s = this.sail(ship);
      const touch = Math.hypot(p.x - x, p.y - .25 * this.unit - y);
      const gap = Math.abs(Math.atan2(s.y - this.pivot.y, s.x - this.pivot.x) - angle);
      const direct = touch < Math.max(34, this.unit * .66);
      const score = direct ? touch / this.unit : 1 + gap;
      if ((direct || gap < .085) && score < nearest) {
        target = ship.index;
        nearest = score;
      }
    }
    return { target, angle };
  }

  water(t) {
    const { c, w, h, bay } = this;
    c.drawImage(bay, 0, 0, w, h);
    if (this.reduced.matches) return;
    const ratio = bay.height / h;
    c.globalAlpha = .36;
    for (let y = Math.round(h * .23); y < h * .95; y += 9) {
      const drift = Math.sin(y * .076 - t * 1.2) * 3 + Math.cos(y + t * 1.9);
      c.drawImage(bay, 0, y * ratio, bay.width, ratio * 4, Math.round(drift * ratio) / ratio, y, w, 4);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 120; i++) {
      const a = wave(t * 2.3, i);
      if (a < 0) continue;
      const x = w * ((i * .661 + t * .0018) % 1);
      const y = h * (.22 + .64 * ((i * .389) % 1));
      ellipse(c, x, y, (2 + i % 6) * a, .75, '#dbf5ff57');
    }
  }

  reflection(image, x, y, width, t) {
    const { c } = this;
    const stripe = image.height * .043;
    c.save();
    c.translate(x, y);
    c.scale(width / image.width, width / image.width);
    for (let i = 0; i < 13; i++) {
      c.globalAlpha = .31 * (1 - i / 13);
      c.drawImage(image, 0, image.height - stripe * (i + 1), image.width, stripe,
        -image.width / 2 + wave(t * 2.4, i) * (4 + 2 * i), i * stripe * .65, image.width, stripe * .62);
    }
    c.restore();
  }

  quay(t) {
    const { c, end, unit, first, gap, w, art } = this;
    const size = Math.min(w * .148, gap * 1.03);
    const x = end + unit * .26;
    const y = first + gap;
    const top = first - .1 * unit;
    const edge = w - .19 * size;
    c.save();
    c.translate(edge, top);
    c.rotate(Math.PI / 2);
    const length = gap * 2.18;
    c.beginPath();
    c.rect(0, -size, length, size * 2);
    c.clip();
    for (let i = 0; i < length; i += size * 1.24) {
      c.drawImage(art.pier, 153, 51, 395, 185, i, -size * .39, size * 1.25, size * .59);
    }
    c.restore();
    for (const dock of [first, first + 2 * gap]) {
      const width = Math.max(w - x + 1, .91 * unit);
      c.drawImage(art.pier, x, dock - width * .337, width, width * .429);
      glow(c, x + width * .061, dock - width * .268, width * .21, '#ff9901cb');
      for (let n = 0; n < 9; n++) {
        ellipse(c, x + width * .055 + 3 * wave(t * 2, n), dock + n * 5, 4 + 3 * wave(t, n), 1, '#ffbe548f');
      }
    }
    this.reflection(art.customs, x + .37 * size, y, size, t);
    c.drawImage(art.customs, x - .13 * size, y - .86 * size, size, size * .969);
    glow(c, x + .58 * size, y - .29 * size, size * .4, '#ff922358');
    glow(c, x - .05 * size, y - .21 * size, size * .19, '#ffbe45ad');
  }

  route(ship, t) {
    const { c, unit, gap } = this;
    c.save();
    c.lineCap = 'round';
    c.lineWidth = Math.max(1.5, unit * .014);
    c.strokeStyle = ship.wind > .1 ? '#ffefc798' : '#d9eeff88';
    c.setLineDash([unit * .041, unit * .081]);
    c.lineDashOffset = -t * 9;
    c.beginPath();
    for (let x = ship.x; x <= 1; x += .009) {
      const p = this.point(ship, x, course(ship, x));
      c.lineTo(p.x, p.y);
    }
    c.stroke();
    c.restore();
    for (const reef of ship.reefs) {
      const p = this.point(ship, reef.x, reef.y);
      const rock = reef.y < 0 ? this.art.skerry : this.art.basalt;
      const size = Math.min(unit * .72, (this.end - this.start) * .19);
      for (let n = 0; n < 3; n++) {
        const life = (t * .41 + n / 3) % 1;
        c.strokeStyle = n === 1 ? '#efffff70' : '#c4efff55';
        c.beginPath();
        c.ellipse(p.x, p.y, size * (.4 + life * .14), size * (.13 + life * .11), 0, life, life + 4);
        c.stroke();
      }
      c.save();
      c.translate(p.x, p.y);
      if (ship.index === 1) c.scale(-1, 1);
      c.drawImage(rock, -size / 2, -size * (reef.y < 0 ? .331 : .26), size, size * rock.height / rock.width);
      c.restore();
      if (ship.danger === reef) {
        glow(c, p.x, p.y, size, '#ff4e3480');
        c.strokeStyle = '#ffa08b';
        c.lineWidth = 2;
        c.beginPath();
        c.ellipse(p.x, p.y, size * .59, gap * .16, 0, 0, tau);
        c.stroke();
      }
    }
  }

  fog(ship, t) {
    const { c, unit, art } = this;
    const cover = (1 - ship.wind) ** 1.25;
    if (ship.docked || cover < .01) return;
    c.save();
    for (let i = 0; i < 5; i++) {
      const p = this.point(ship, ship.x + .087 * i + .03 * wave(t * .32, i), wave(t * .34, i + 1) * .1);
      if (p.x > this.end) break;
      const size = unit * (1.74 + .5 * wave(t * .3, i));
      c.globalAlpha = (.35 + .15 * Math.sin(i * .5)) * cover;
      c.drawImage(art.fog, p.x - size * .45, p.y - size * .32, size, size * .36);
    }
    c.restore();
  }

  cutter(ship, selected, t, now, wreck, below) {
    const { c, unit, art } = this;
    const { x, y } = this.point(ship);
    const bob = this.reduced.matches ? 0 : unit * .014 * wave(t * 2.5, ship.index);
    const boat = art[ship.sail];
    const colour = colours[ship.index];
    if (!ship.docked) {
      for (let n = 0; n < 38; n++) {
        const age = (n * .618 + t * .72) % 1;
        const offset = wave(t, n) * age;
        ellipse(c, x - unit * (.39 + age * (.23 + 6 * ship.speed)), y + unit * .12 * offset,
          unit * (.016 + .041 * age), unit * .009, '#c9efff8c');
      }
    }
    this.reflection(boat, x, y + bob, unit, t);
    ellipse(c, x, y + 1, unit * .51, unit * .073, '#010a17b8');
    if (selected || ship.danger) {
      c.strokeStyle = ship.danger ? '#ff7256' : colour;
      c.lineWidth = Math.max(1.5, unit * .016);
      c.beginPath();
      c.ellipse(x, y, unit * .55, unit * .098, 0, 0, tau);
      c.stroke();
    }
    c.save();
    c.translate(x, y + bob);
    c.rotate(wreck ? -.28 : ship.drift * .26 + bob / unit);
    c.scale(unit / 600, unit / 600);
    c.translate(-300, -435);
    c.save();
    const heel = .065 * ship.wind + .016 * wave(t * 3, ship.index);
    c.transform(1, 0, -heel, 1, 265 * heel, 0);
    c.drawImage(boat, 0, 0, 600, 265, 0, 0, 600, 265);
    c.restore();
    c.drawImage(boat, 0, 265, 600, 179, 0, 265, 600, 179);
    cargo(c, art.sugar, ship, t);
    glow(c, 80, 305, 105, '#ffae3a80');
    glow(c, 495, 309, 83, '#ffb64c91');
    c.restore();
    if (ship.docked && !this.reduced.matches) {
      for (let i = 0; i < 4; i++) {
        const f = (now - ship.dockedAt - i * .09) * 1.75;
        if (f < 0 || f > 1) continue;
        const size = unit * .17 * (1 - f * .42);
        const dx = unit * (f - .31);
        const dy = unit * (.37 - f * .3 + .46 * Math.sin(f * Math.PI));
        c.drawImage(art.sugar, x + dx, y - dy, size, size);
      }
    }
    const age = now - ship.lostAt;
    const warn = ship.danger || ship.heat >= .82;
    const label = wreck ? 'Wreck' : ship.docked ? 'Paid  ·  4' : age < .67 ? '−1 sugar' :
      ship.danger ? 'Reef!' : ship.heat >= 1 ? 'Melting!' : warn ? 'Hot!' : ship.name;
    const font = clamp(unit * .117, 12, 20);
    c.save();
    c.font = '700 ' + font + 'px Overpass, sans-serif';
    const length = c.measureText(label).width + font * 1.35;
    const height = font * 1.55;
    const tight = below && Math.abs(below.x - x) < unit * .66 && below.y - y < unit * .84 + height;
    c.translate(x - (tight ? unit * .56 : 0), y + unit * .089 + height / 2);
    c.fillStyle = warn || age < .67 || wreck ? '#842f23' : '#08182de8';
    c.strokeStyle = ship.docked ? '#95f2ca' : warn ? '#ff9d85' : colour;
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(-length / 2, -height / 2, length, height, height / 2);
    c.fill();
    c.stroke();
    c.fillStyle = warn || age < .67 ? '#fff2de' : ship.docked ? '#95f2ca' : colour;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, 0, 1);
    c.restore();
  }

  lighthouse(to, t, pressure, dt) {
    const { c, art, pivot, tower, w } = this;
    const origin = pivot.x - tower * .774;
    const top = pivot.y - tower * .653;
    const lampX = origin + tower * .528, lampY = top + tower * .295;
    c.save();
    c.translate(lampX, lampY);
    c.rotate(.17 * Math.sin(t * .45));
    c.drawImage(this.beam, 0, -w * .11, w * .62, w * .22);
    c.restore();
    c.drawImage(art.tower, origin, top, tower, tower * 1100 / 802);
    glow(c, lampX, lampY, tower * (.28 + pressure * .05), '#ffb74bb0');
    const bearing = Math.atan2(to.y - pivot.y, to.x - pivot.x);
    const turn = this.angle === null || this.reduced.matches ? 1 : 1 - Math.exp(-dt * 34);
    const angle = this.angle = mix(this.angle ?? bearing, bearing, turn);
    c.save();
    c.translate(pivot.x, pivot.y);
    c.rotate(angle);
    const size = tower * .49;
    c.drawImage(art.spout, -size * .1055, -size * .187, size, size * 196 / 480);
    c.restore();
    return { x: pivot.x + size * .8575 * Math.cos(angle), y: pivot.y + size * .8575 * Math.sin(angle) };
  }

  plume(from, to, pressure, t, dt) {
    const { c, unit, art } = this;
    if (!this.reduced.matches) {
      this.clouds = this.clouds.filter(p => t - p.born < .5);
      c.save();
      for (const puff of this.clouds) {
        const age = (t - puff.born) / .5;
        const width = puff.width + unit * age * .32;
        c.globalAlpha = .35 * (1 - age);
        c.drawImage(art.vapour, puff.x + unit * age * .19 - width / 2,
          puff.y - unit * age * .32 - width / 2, width, width);
      }
      c.restore();
    }
    if (pressure <= 0) return;
    const span = Math.hypot(to.x - from.x, to.y - from.y);
    const count = Math.min(46, Math.ceil(9 + span / (unit * .18)));
    this.swell = (this.swell + dt * clamp(unit * 4 / span, .72, 2.1)) % 1;
    c.save();
    const size = unit * (.55 + .5 * pressure);
    const flow = c.createLinearGradient(from.x, from.y, to.x, to.y);
    flow.addColorStop(0, '#fff6dbdf');
    flow.addColorStop(1, '#dcf1ff00');
    c.strokeStyle = flow;
    c.lineWidth = Math.max(2, unit * .06 * pressure);
    c.globalAlpha = Math.min(1, pressure * 3);
    c.beginPath();
    c.moveTo(from.x, from.y);
    c.quadraticCurveTo((from.x + to.x) / 2, (from.y + to.y) / 2 - size * .35, to.x, to.y);
    c.stroke();
    const trail = !this.reduced.matches && t - (this.clouds.at(-1)?.born ?? -1) > .1;
    for (let i = 0; i < count; i++) {
      const f = (i / count + this.swell) % 1;
      const lift = Math.sin(Math.PI * f);
      const radius = size * (.22 + .62 * f) * (1 + wave(t * 2.6, i) * .27);
      const a = mix(from.x, to.x, f) + radius * .22 * wave(t * 4, i);
      const b = mix(from.y, to.y, f) + radius * .26 * wave(t * 3, i + 8) - size * .19 * lift;
      c.globalAlpha = Math.min(1, pressure * 4) * (.33 + .63 * (1 - f));
      c.drawImage(art.vapour, a - radius / 2, b - radius / 2, radius, radius);
      if (trail && i % 9 === 0) this.clouds.push({ x: a, y: b, width: radius, born: t });
    }
    c.restore();
    glow(c, from.x, from.y, this.tower * .095, '#fff6d8cf');
  }

  draw(run, aim, open, clock, finishTime = 0) {
    const t = this.reduced.matches ? 0 : clock;
    const dt = clamp(t - (this.lastDraw ?? t), 0, .1);
    this.lastDraw = t;
    const target = run.ships[aim.target];
    const to = target ? this.sail(target) : {
      x: this.pivot.x + this.w * Math.cos(aim.angle),
      y: this.pivot.y + this.w * Math.sin(aim.angle),
    };
    this.water(t);
    this.quay(t);
    for (const ship of run.ships) {
      this.route(ship, t);
      this.fog(ship, t);
    }
    const pressure = run.result ? 0 : run.pressure;
    const from = this.lighthouse(to, t, pressure, dt);
    this.plume(from, to, pressure, t, dt);
    for (const ship of run.ships) {
      const below = run.ships[ship.index + 1];
      this.cutter(ship, ship === target && !ship.docked, t, run.time + finishTime, run.result === 'wreck' && ship === run.failed,
        below && this.point(below));
    }
    if (open && target && !target.docked) glow(this.c, to.x, to.y, this.unit * .45, '#fff3bf47');
  }
}
