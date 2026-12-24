import { earth, insertion, phaseOf, polar, rad, radii, speed, trace, unit } from './flight.js';

const cyan = '#59fff2';
const amber = '#ffb355';
const red = '#ff6554';
const white = '#e4f3ff';
const tau = Math.PI * 2;
const point = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const shift = (a, x, y) => ({ x: a.x + x, y: a.y + y });

export async function loadArt() {
  const art = {};
  await Promise.all(['earth', 'moon', 'lander', 'beacon'].map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

// The portrait camera looks down the Earth–Moon axis. Both views use
// the same world, including the exact same launch windows and LOS tests.
export function camera(width, height) {
  const tall = height > width * 1.08;
  const scale = tall ? Math.min(width / 3.66, height / 4.64) : Math.min(width / 4.84, height / 3.59);
  const origin = {
    x: width / 2 + (tall ? 0 : .47) * scale,
    y: height / 2 + (tall ? .49 : 0) * scale,
  };
  return {
    tall, origin, scale,
    screen: p => shift(origin, (tall ? -p.y : p.x) * scale, (tall ? p.x : p.y) * scale),
    world(x, y) {
      const u = (x - origin.x) / scale;
      const v = (y - origin.y) / scale;
      return tall ? { x: v, y: -u } : { x: u, y: v };
    },
  };
}

export class Scope {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.art = art;
    this.ctx = canvas.getContext('2d');
    this.resize();
  }

  resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    const ratio = Math.min(2, window.devicePixelRatio);
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.view = camera(width, height);
    this.width = width;
    this.height = height;
  }

  aim(event) {
    const rect = this.canvas.getBoundingClientRect();
    return this.view.world(event.clientX - rect.left, event.clientY - rect.top);
  }

  line(a, b, color, width = 1, dash = []) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.setLineDash(dash);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
    c.setLineDash([]);
  }

  arc(p, radius, color, width = 1, start = 0, end = tau) {
    const c = this.ctx;
    c.beginPath();
    c.arc(p.x, p.y, radius, start, end);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  glow(p, radius, color) {
    const c = this.ctx;
    const grad = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(.19, color + '73');
    grad.addColorStop(.52, color + '23');
    grad.addColorStop(1, color + '00');
    c.fillStyle = grad;
    c.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
  }

  tag(p, text, color, align = 'center') {
    const c = this.ctx;
    const size = this.view.scale < 86 ? 9 : this.view.scale < 140 ? 10 : 12;
    c.font = '600 ' + size + 'px RelayMono, monospace';
    c.textAlign = align;
    c.textBaseline = 'middle';
    const w = c.measureText(text).width;
    const x = align === 'center' ? p.x - w / 2 : align === 'left' ? p.x : p.x - w;
    c.fillStyle = '#030a13df';
    c.fillRect(x - 4, p.y - size * .79, w + 8, size * 1.58);
    c.fillStyle = color;
    c.fillText(text, p.x, p.y);
  }

  sprite(name, p, width, angle = 0, foot = false) {
    const c = this.ctx;
    const image = this.art[name];
    const height = width * image.height / image.width;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(angle);
    c.drawImage(image, -width / 2, foot ? -height : -height / 2, width, height);
    c.restore();
  }

  rings(flight, preview) {
    const { scale, origin, tall } = this.view;
    for (let i = 0; i < radii.length; i++) {
      const selected = flight.canLaunch && i === flight.track;
      this.arc(origin, radii[i] * scale, selected ? '#ffc272b3' : '#b6d7f94d', selected ? 1.2 : .85);
    }
    for (let i = 0; i < 360; i += scale > 100 ? 3 : 6) {
      const tick = i % 30 === 0;
      this.line(this.view.screen(polar(i, 1.56)), this.view.screen(polar(i, tick ? 1.61 : 1.576)),
        tick ? '#d2eaffab' : '#b1d9fc57');
    }
    if (!preview?.arc) return;
    const { arc } = preview;
    const axis = (arc.phase + (tall ? 270 : 180)) * rad;
    this.arc(origin, scale * radii[flight.track], '#60f2d384', 3, axis - arc.half * rad, axis + arc.half * rad);
  }

  planets(flight) {
    const { screen, scale, origin } = this.view;
    const sun = shift(origin, -.843 * scale, -.54 * scale);
    this.glow(sun, scale * .8, '#9acbff');
    this.sprite('moon', origin, scale * 2, flight.rotation * rad);
    const globe = screen(earth);
    this.glow(globe, scale * .69, '#2970ff');
    this.glow(globe, scale * .47, '#66c9ff');
    this.sprite('earth', globe, scale * .57);
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'lighter';
    this.glow(sun, scale * .2, '#e2f5ff');
    this.ctx.translate(sun.x, sun.y);
    this.ctx.scale(6, .15);
    this.glow({ x: 0, y: 0 }, scale * .12, '#9ddaff');
    this.ctx.restore();
  }

  beam(a, b, time) {
    const c = this.ctx;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const [w, color] of [[15, '#00eaff0b'], [7, '#00ffc123'], [3, '#00f9db86'], [1.35, '#dfffff']]) {
      this.line(a, b, color, w);
    }
    this.glow(a, 10, '#15ffe4');
    this.glow(b, 10, '#15ffe4');
    if (time) this.glow(point(a, b, time * .93 % 1), 7, '#caffef');
    c.restore();
  }

  marker(p, color) {
    this.glow(p, 19, color);
    this.arc(p, 6, '#16121b', 5);
    for (const sign of [1, -1]) {
      this.line(shift(p, -4, -4 * sign), shift(p, 4, 4 * sign), color, 2);
    }
  }

  path(flight, links, preview, time) {
    const { screen, scale } = this.view;
    let live = true;
    const route = links.length ? [...links] : [trace(earth, flight.lander, Infinity)];
    if (preview) route.push(preview);
    if (preview?.downlink) route.push(preview.downlink);
    for (const link of route) {
      if (link === preview) live = false;
      let a = screen(link.from);
      const b = screen(link.to);
      if (link.from === earth) a = point(a, b, scale * .265 / Math.hypot(a.x - b.x, a.y - b.y));
      const end = screen(point(link.from, link.to, link.fraction));
      if (live) this.beam(a, end, time);
      else this.line(a, end, link.reason ? red : cyan, 1.5, [3, 4]);
      if (link.reason) {
        if (link.reason === 'Horizon') {
          const back = trace(link.to, link.from, Infinity);
          this.line(screen(point(back.from, back.to, back.fraction)), b, red, 1.4, [4, 4]);
        } else this.line(end, b, red, 1.5, [4, 4]);
        this.marker(end, red);
        live = false;
      }
    }
  }

  stations(flight, time) {
    const { screen, scale, tall } = this.view;
    const globe = screen(earth);
    const angle = (phaseOf(flight.lander) + (tall ? 0 : -90)) * rad;
    const base = screen(polar(phaseOf(flight.lander), .99));
    const size = Math.max(21, scale * .29);
    const lander = screen(flight.lander);
    const linked = flight.hold > 0;
    const color = linked ? cyan : red;
    this.sprite('lander', base, size, angle, true);
    this.glow(lander, size * .45, color);
    this.arc(lander, size * (.45 + .13 * Math.sin(4 * time)), color + '9b');
    const earthTag = tall ? shift(globe, scale * .46, 0) : shift(globe, 0, scale * .42 + 5);
    const align = tall ? 'left' : 'center';
    this.tag(earthTag, 'EARTH', white, align);
    if (scale > 100) this.tag(shift(earthTag, 0, 17), 'UPLINK', cyan, align);
    const target = tall
      ? { x: this.width - 12, y: this.height - 22 }
      : { x: this.width - 12, y: Math.min(this.height - 24, lander.y + scale * .62) };
    const elbow = shift(target, scale > 100 ? -62 : -26, 0);
    this.line(lander, elbow, color + 'a0');
    this.line(elbow, target, color + 'a0');
    this.tag(shift(target, 0, -8), linked ? 'LOCK' : 'SOS', color, 'right');
    if (scale > 100) this.tag(shift(target, 0, 10), 'LANDER', white, 'right');
  }

  satellite(flight, beacon, i, preview, time) {
    const { scale, screen, tall, origin } = this.view;
    const p = screen(flight.position(beacon));
    const angle = flight.angle(beacon, flight.time);
    const radius = radii[beacon.track];
    const orientation = (angle + (tall ? 0 : -90)) * rad;
    const size = Math.max(20, scale * .25);
    const burn = unit((beacon.arrival - flight.time) / insertion);
    const c = this.ctx;
    if (preview) {
      const ahead = angle + 8 * speed(flight.mission, beacon.track);
      const next = screen(polar(ahead, radius));
      const facing = (ahead + (tall ? 0 : -90)) * rad;
      const start = orientation - Math.PI / 2;
      const end = facing - Math.PI / 2;
      this.arc(origin, radius * scale, amber, 2.5, Math.min(start, end), Math.max(start, end));
      c.save();
      c.translate(next.x, next.y);
      c.rotate(facing + (flight.mission.direction < 0 ? Math.PI : 0));
      this.line({ x: -5, y: -4 }, { x: 2, y: 0 }, amber, 2);
      this.line({ x: -5, y: 4 }, { x: 2, y: 0 }, amber, 2);
      c.restore();
      this.glow(p, size, '#f98b30');
      for (let j = 0; j < 4; j++) {
        const mid = j * Math.PI / 2 + Math.PI / 4;
        this.arc(p, size * .64, amber, 1.9, mid - .42, mid + .42);
      }
    } else if (burn && time) {
      const tail = screen(flight.position(beacon, flight.time - .19));
      this.line(p, tail, '#ffc27290', 4);
      this.glow(tail, size * .45, '#ffc07d');
    }
    this.sprite('beacon', p, size, orientation);
    const label = screen(polar(angle, Math.min(1.68, radius + size * .64 / scale + .05)));
    this.tag(label, '0' + (i + 1), preview ? amber : white);
  }

  draw(flight, links, preview, time) {
    if (this.view.scale < 1) return;
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.rings(flight, preview);
    this.planets(flight);
    this.path(flight, links, preview, time);
    this.stations(flight, time);
    flight.beacons.forEach((beacon, i) => this.satellite(flight, beacon, i, false, time));
    if (flight.canLaunch) {
      const { phase, track, time: arrival } = flight;
      this.satellite(flight, { phase, track, arrival }, flight.beacons.length, true, time);
    }
  }
}
