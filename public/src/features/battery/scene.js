import { bodyHeight, clamp, NOZZLE, point, rigs, socket } from './yard.js';
import { cell, glow, machine } from './machines.js';

const cyan = '#60fff4', amber = '#ffc14b', tau = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;

export async function artwork() {
  const art = {};
  const names = ['breaking', 'kiln', 'ferry', 'heap', 'wreck', 'deck', 'gate',
    'cutter', 'spring', 'span', ...Object.keys(rigs)];
  await Promise.all(names.map(async name => {
    const img = new Image();
    img.src = new URL('./art/' + name + '.webp', import.meta.url);
    await img.decode();
    art[name] = img;
  }));
  return art;
}

function disc(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

function chevron(c, x, y, size, color, down = false) {
  c.save();
  c.translate(x, y);
  if (down) c.rotate(Math.PI / 2);
  c.lineWidth = size * .5;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(-size * .38, -size);
  c.lineTo(size * .46, 0);
  c.lineTo(-size * .38, size);
  c.stroke();
  c.restore();
}

function stripes(c, x, y, width, color) {
  c.save();
  c.translate(x - width / 2, y);
  c.fillStyle = '#0e191deb';
  c.fillRect(0, -.11, width, .22);
  c.fillStyle = color;
  for (let u = 0; u < width - .24; u += .32) {
    c.beginPath();
    c.moveTo(u, .1);
    c.lineTo(u + .134, -.1);
    c.lineTo(u + .3, -.1);
    c.lineTo(u + .166, .1);
    c.fill();
  }
  c.restore();
}

function deck(c, art, slab, left, right, bottom, t) {
  const x = Math.max(slab.left, left), end = Math.min(slab.right, right), y = -slab.top;
  if (x >= end) return;
  c.save();
  c.beginPath();
  c.rect(x, y - .325, end - x, bottom - y + .325);
  c.clip();
  c.fillStyle = '#0a1218';
  c.fillRect(x, y, end - x, bottom - y);
  for (let u = slab.left + 9 * Math.floor((x - slab.left) / 9); u < end; u += 9) {
    c.drawImage(art.deck, u, y - .325, 9.005, 3);
  }
  const grad = c.createLinearGradient(0, y + .4, 0, y + 2.68);
  grad.addColorStop(0, '#08152100');
  grad.addColorStop(1, '#061018f7');
  c.fillStyle = grad;
  c.fillRect(x, y + .4, end - x, 2.3);
  c.fillStyle = '#091013ac';
  c.fillRect(slab.left, y - .32, .075, 3);
  c.fillRect(slab.right - .075, y - .32, .075, 3);
  for (let i = 0; i < 26; i++) {
    const r = (i * .47 + t * 1.66) % 1;
    const u = slab.left + (i * 3.451 + Math.floor(i * .47 + t * 1.66) * .836) % (slab.right - slab.left);
    if (u < x || u > end) continue;
    c.strokeStyle = 'rgba(227,241,240,' + .42 * (1 - r) + ')';
    c.lineWidth = .012;
    c.beginPath();
    c.ellipse(u, y - .23 + i * .127 % .5, .18 * r, .047 * r, 0, 0, tau);
    c.stroke();
  }
  c.restore();
}

function hardware(c, art, yard, t) {
  const { bay, loader, crawler, shield } = yard;
  const gate = bay.exit, y = -yard.floor(gate);
  glow(c, gate, y, 1.74, '#010b11df', .23);
  c.drawImage(art.gate, gate - 1.44, y - 2.64, 2.8, 2.68);
  const open = yard.actor === yard.devin && (yard.result || !bay.spring);
  glow(c, gate - .81, y - 2.39, .34, open ? '#7bff9af0' : '#ff5927e0');
  for (const x of [gate - .38, gate + .49]) {
    glow(c, x, y - 1.97, .57, '#ffe49a92');
    glow(c, x, y - .09, .69, '#ffbd365c', .18);
  }
  if (!bay.spring) {
    for (let i = 0; i < 3; i++) {
      c.globalAlpha = .76 + Math.sin(t * 4.5 - i) * .24;
      chevron(c, gate - .26 + .26 * i, y - .97, .18, '#17222c');
      chevron(c, gate - .26 + .26 * i, y - 1, .18, amber);
    }
    c.globalAlpha = 1;
  }
  let dock = loader;
  let x = bay.wall - 1.09;
  if (crawler && !crawler.bridge) {
    dock = crawler;
    x = bay.decks[0].right - .94;
  } else if (shield) {
    dock = shield;
    x = bay.beam - .18;
  }
  if (dock) {
    const parked = yard.docked(dock);
    stripes(c, x, .19, 1.9, parked ? cyan : amber);
    glow(c, x, .19, 1.15, parked ? '#33ffe568' : '#ffbc3d55', .15);
    if (!parked && yard.actor === dock && !bay.beam) {
      chevron(c, x, -.38 + .054 * Math.sin(t * 5), .215, amber, true);
    }
  }
  if (bay.spring) {
    const spring = bay.spring;
    const elapsed = yard.flight?.t ?? 0;
    const height = .44 + (elapsed > .12 ? Math.max(0, .52 - 2.4 * (elapsed - .12)) : 0);
    c.drawImage(art.spring, spring - 1, .32 - height, 2, height);
    glow(c, spring, 0, 1, yard.latched ? '#23fdeb99' : '#ffb53666', .19);
    stripes(c, gate, .14, 1.95, amber);
    if (!yard.result && !yard.flight) {
      c.globalAlpha = .52;
      c.drawImage(art.devin, gate - .56, -.72, 1.12, .72);
      c.globalAlpha = 1;
    }
    if (!yard.latched && !yard.result) chevron(c, spring, -.62, .2, amber, true);
  }
}

function cutter(c, art, yard, t) {
  const x = yard.bay.beam;
  const end = -yard.beamBottom;
  const hot = yard.covered ? '#ffac53' : '#ff562a';
  const flicker = .91 + .09 * Math.sin(98 * t);
  c.drawImage(art.cutter, x - .46, -NOZZLE - 3.04, .92, 3.08);
  c.globalCompositeOperation = 'lighter';
  glow(c, x, -NOZZLE, .65, '#ff482898');
  glow(c, x, end, .98, hot + 'b4', .55);
  glow(c, x, end, 1.54, '#ff873b86', .078);
  const aura = c.createLinearGradient(x - .45, 0, x + .45, 0);
  aura.addColorStop(0, '#ff310000');
  aura.addColorStop(.42, '#ff31035c');
  aura.addColorStop(.5, '#ffb24deb');
  aura.addColorStop(.58, '#ff31035c');
  aura.addColorStop(1, '#ff310000');
  c.fillStyle = aura;
  c.fillRect(x - .45, -NOZZLE, .9, end + NOZZLE);
  c.fillStyle = '#fff7d6';
  c.fillRect(x - .031, -NOZZLE, .062, end + NOZZLE);
  c.lineWidth = .018;
  c.strokeStyle = '#ffe097cf';
  c.beginPath();
  c.moveTo(x, -NOZZLE);
  for (let i = 1; i < 27; i++) {
    c.lineTo(x + Math.sin(t * 43 + i * 3.7) * .095, mix(-NOZZLE, end, i / 27));
  }
  c.stroke();
  for (let i = 0; i < 34; i++) {
    const age = (i * .137 + t * 1.27) % 1;
    const speed = .29 + i * .67 % 1.42;
    const u = x + Math.cos(i * 41) * age * speed;
    const v = end - Math.sin(age * Math.PI) * speed * .44 + age * age * .49;
    c.globalAlpha = 1 - age;
    disc(c, u, v, .011 + .019 * flicker, '#ffbc40');
  }
  c.globalAlpha = 1;
  disc(c, x, end, .13 * flicker, '#fffbd9');
  c.globalCompositeOperation = 'source-over';
}

function ring(c, x, y, radius, color, t) {
  c.lineWidth = radius * .09;
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2 + .33 * t;
    c.beginPath();
    c.arc(x, y, radius, angle, angle + 1.03);
    c.strokeStyle = '#071216be';
    c.lineWidth = radius * .19;
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = radius * .104;
    c.stroke();
  }
}

function trajectory(c, path, scale, t) {
  const ink = path.locked ? cyan : amber;
  const count = Math.ceil(11 + Math.abs(path.end.x - path.start.x) * 2);
  for (let i = 1; i < count; i++) {
    const a = (i + t * 4 % 1) / count;
    const p = point(path, path.duration * a);
    disc(c, p.x, -p.y, Math.max(.049, 2.4 / scale), '#04141ab0');
    disc(c, p.x, -p.y, Math.max(.031, 1.55 / scale), ink);
  }
  if (!path.locked) ring(c, path.end.x, -path.end.y, .24, amber, t);
}

export class Scene {
  constructor(canvas, art) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.art = art;
    this.back = document.createElement('canvas');
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.particles = [];
    this.time = 0;
    this.resize();
  }

  resize() {
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2400000 / (this.width * this.height)));
    this.ratio = ratio;
    this.canvas.width = Math.round(this.width * ratio);
    this.canvas.height = Math.round(this.height * ratio);
    this.sky = null;
    this.center = null;
  }

  reset() {
    this.center = null;
    this.particles.length = 0;
    this.shake = 0;
  }

  aim(event) {
    return { x: this.left + event.clientX / this.scale, y: (this.base - event.clientY) / this.scale };
  }

  camera(yard, dt, selected, dragging) {
    const { width, height } = this;
    const { actor, bay, flight } = yard;
    const portrait = width < height * 1.2;
    const focus = flight?.from || actor;
    const target = flight?.target || selected;
    const self = yard.latched || flight?.self || yard.result === 'won';
    const minView = portrait ? 6.42 : 12.9;
    const view = Math.max(minView, self ? 11.15 : target ? Math.abs(focus.x - target.x) + 3.4 : 0);
    const viewHeight = bay.spring ? (portrait ? 10.6 : 9.5) : bay.wall ? 8.82 : 8.08;
    const scale = Math.min(width / view, height / viewHeight);
    const span = width / scale;
    this.base = height * (portrait ? .607 : .701);
    let center = focus.x + span * (actor === yard.devin ? .19 : .09);
    if (target) {
      center = clamp(center, Math.max(focus.x, target.x) - span / 2 + 1.44,
        Math.min(focus.x, target.x) + span / 2 - 1.44);
    }
    if (self) center = (bay.spring + bay.exit) / 2;
    const low = span / 2 - .87;
    const high = bay.exit + 1.85 - span / 2;
    center = low < high ? clamp(center, low, high) : (high + low) / 2;
    const f = this.center === null || this.reduced ? 1 : dragging ? 0 : 1 - Math.exp(-dt * 5);
    this.scale = mix(this.scale ?? scale, scale, f);
    this.center = mix(this.center ?? center, center, f);
    this.left = this.center - width / (2 * this.scale);
  }

  backdrop(yard, t) {
    const { c, back, center, canvas, ratio, width, height } = this;
    const sky = yard.bay.sky;
    const pan = .21 * width;
    if (this.sky !== sky) {
      this.sky = sky;
      back.width = canvas.width + Math.ceil(pan * ratio);
      back.height = canvas.height;
      const image = this.art[sky];
      const plate = back.getContext('2d');
      const size = Math.max(back.width / image.width, back.height / image.height);
      const x = (back.width - image.width * size) * (sky === 'breaking' ? .055 : .43);
      const y = (back.height - image.height * size) * .54;
      plate.drawImage(image, x, y, image.width * size, image.height * size);
      const haze = plate.createLinearGradient(0, 0, 0, back.height);
      haze.addColorStop(0, '#0a182300');
      haze.addColorStop(.54, '#f0d3aa20');
      haze.addColorStop(.68, '#8395a435');
      haze.addColorStop(1, '#13233788');
      plate.fillStyle = haze;
      plate.fillRect(0, 0, back.width, back.height);
    }
    const scroll = this.reduced ? .23 : clamp((center - 3.65) / yard.bay.exit, 0, 1);
    c.resetTransform();
    c.drawImage(back, -Math.round(pan * ratio * scroll), 0);
    c.scale(ratio, ratio);
    const mist = Math.sin(t * .16) * .14;
    glow(c, width * (.32 + mist), height * .55, width * .55, '#feeacf37', height * .14);
    const w = Math.min(width * .61, height * .94);
    c.globalAlpha = .78;
    c.drawImage(this.art.heap, -w * (.42 + scroll * .35), this.base - w * .31, w, w * .29);
    c.drawImage(this.art.wreck, width - w * (.31 + scroll * .39), this.base - w * .342, w, w * .335);
    c.globalAlpha = 1;
  }

  rain(t, title = false) {
    if (this.reduced) return;
    const { c, width, height, ratio } = this;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.min(270, Math.ceil(width * height / 4600));
    for (let layer = 0; layer < 3; layer++) {
      c.lineWidth = .65 + .28 * layer;
      c.strokeStyle = title ? '#e0f5ff24' : '#e0f5ff36';
      c.beginPath();
      for (let i = 0; i < count / (1 + layer); i++) {
        const r = (i * .8831 + .06 * layer + t * (.94 + layer * .34)) % 1;
        const x = (i * 379.1 + layer * 147 + r * .3 * height) % (width + 10) - 5;
        const y = r * (height + 52) - 40;
        const v = (i * 4.82 % 11 + 6) * (1 + layer * .8);
        c.moveTo(x, y);
        c.lineTo(x + v * .32, y + v);
      }
      c.stroke();
    }
  }

  title(dt) {
    this.time += dt;
    const { c, canvas } = this;
    c.resetTransform();
    c.clearRect(0, 0, canvas.width, canvas.height);
    this.rain(this.time, true);
  }

  burst({ type, x, y }) {
    const big = type === 'win' || type === 'lost';
    const powered = ['eject', 'catch', 'win', 'dock'].includes(type);
    const impact = type === 'collapse' || type === 'launch' || type === 'brace';
    if (!this.reduced && (big || impact)) this.shake = big ? .095 : .044;
    const count = this.reduced ? 2 : big ? 76 : powered || impact ? 23 : 8;
    for (let i = 0; i < count; i++) {
      const speed = (big ? 7 : 3.6) * Math.random();
      this.particles.push({
        x, y, vx: speed * Math.cos(i * 2.43), vy: speed * Math.sin(i * 2.43) + 2,
        life: (.22 + .31 * Math.random()) * (big ? 2 : 1),
        color: powered ? cyan : i % 2 ? amber : '#fff1a9', steam: impact && i % 3 === 0,
      });
    }
  }

  sparks(dt) {
    const { c, particles } = this;
    c.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= (p.steam ? 2 : 14) * dt;
      c.globalAlpha = clamp(p.life * 3, 0, 1);
      if (p.steam) {
        glow(c, p.x, -p.y, .59 - p.life, '#becbd04a');
        continue;
      }
      c.strokeStyle = p.color;
      c.lineWidth = .025;
      c.beginPath();
      c.moveTo(p.x, -p.y);
      c.lineTo(p.x - p.vx * .024, -p.y + p.vy * .024);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    this.particles = particles.filter(p => p.life > 0);
  }

  markers(yard, preview, target, t) {
    const { c, scale } = this;
    if (!yard.actor || yard.result) return;
    const actor = yard.actor;
    const s = clamp(1.52 / Math.sqrt(scale / 45), .89, 1.8);
    const top = -actor.y - bodyHeight(actor) - s * (.245 + .042 * Math.sin(t * 4.6));
    chevron(c, actor.x, top + .012, .151 * s, '#0b1823', true);
    chevron(c, actor.x, top, .123 * s, cyan, true);
    if (preview) trajectory(c, preview, scale, t);
    if (yard.latched) {
      const goal = yard.receiver;
      ring(c, goal.x, -goal.y, s * .32, preview?.locked ? cyan : amber, t);
      return;
    }
    if (target) {
      const pos = socket(target);
      const color = preview?.locked ? cyan : amber;
      const radius = s * .263;
      ring(c, pos.x, -pos.y, radius, color, t);
      if (preview) return;
      const font = clamp(scale * .18, 13, 20);
      c.save();
      c.translate(target.x, -target.y - bodyHeight(target) - .19);
      c.scale(1 / scale, 1 / scale);
      c.font = '700 ' + font + 'px Rajdhani, sans-serif';
      const label = rigs[target.kind].name.toUpperCase();
      const w = c.measureText(label).width + font;
      c.fillStyle = '#0c151bec';
      c.fillRect(-w / 2, -font * 1.55, w, font * 1.55);
      c.fillStyle = color;
      c.textAlign = 'center';
      c.fillText(label, 0, -font * .43);
      c.restore();
    }
  }

  frame(yard, dt, preview, target, dragging = false) {
    this.time += dt;
    const { c, art, ratio } = this;
    const t = this.reduced ? 0 : this.time;
    this.camera(yard, dt, target, dragging);
    const { scale, left, width, height, base } = this;
    const { bay, flight, actor } = yard;
    const shake = this.shake * Math.sin(t * 83);
    this.shake *= Math.exp(-dt * 16);
    this.backdrop(yard, t);
    c.setTransform(scale * ratio, 0, 0, scale * ratio, -left * scale * ratio, (base + shake * scale) * ratio);
    for (const slab of bay.decks) deck(c, art, slab, left, left + width / scale, (height - base) / scale, t);
    hardware(c, art, yard, t);
    for (const bot of yard.bots) {
      if (bot !== actor) machine(c, art, yard, bot, t);
    }
    if (bay.beam) cutter(c, art, yard, t);
    if (actor) machine(c, art, yard, actor, t);
    const pos = flight || socket(actor);
    if (yard.result !== 'lost') {
      const surface = bay.decks.find(d => pos.x >= d.left && pos.x < d.right);
      const floor = surface?.top;
      const distance = pos.y - floor;
      if (surface && distance >= 0 && distance < 3.8) {
        c.save();
        c.beginPath();
        c.rect(surface.left, -floor - .325, surface.right - surface.left, .65);
        c.clip();
        if (yard.crawler?.bridge && pos.x >= yard.crawler.x && pos.x < bay.decks[0].right) {
          c.globalAlpha = .35;
        }
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha *= clamp(1.22 - distance * .42, 0, 1);
        glow(c, pos.x, -floor, 1.4, '#00ebfb6b', .24);
        for (let i = 0; i < 11; i++) {
          const offset = Math.sin(i * 3.11 + t * 4);
          glow(c, pos.x + offset * .12, -floor + .032 * i, .3 + .21 * offset, '#20f2ff89', .021);
        }
        c.restore();
      }
      if (flight) {
        for (let i = 1; i < 12; i++) {
          if (flight.t < i * .014) break;
          const p = point(flight, flight.t - i * .014);
          c.globalAlpha = 1 - i / 12;
          glow(c, p.x, -p.y, .22, '#00edffdb');
        }
        c.globalAlpha = 1;
      }
      cell(c, pos, t, flight ? 1.22 : Math.max(.94, 44 / scale), flight ? flight.t * 14 : 0);
      if (yard.result === 'won') glow(c, pos.x, -pos.y, 2, '#18ffd978');
    }
    this.sparks(dt);
    this.markers(yard, preview, preview?.target || target, t);
    this.rain(t);
  }
}
