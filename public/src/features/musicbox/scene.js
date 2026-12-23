import { capacity, clamp, ease, mix, stroke, wind } from './tide.js';

const tau = Math.PI * 2;
const { sin, cos, min, max } = Math;
const gold = '#ffdf91';

function surface(canvas) {
  const g = canvas.getContext('2d');
  const scale = min(2, devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  g.setTransform(scale, 0, 0, scale, 0, 0);
  return { g, w, h };
}

function circle(g, x, y, radius, fill) {
  g.beginPath();
  g.arc(x, y, radius, 0, tau);
  g.fillStyle = fill;
  g.fill();
}

function glow(g, x, y, radius, color) {
  const light = g.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  g.fillStyle = light;
  g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function line(g, x, y, dx, dy, width, color) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(dx, dy);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function pivot(g, x, y, r) {
  const metal = g.createLinearGradient(x - r, y, x + r, y + r);
  for (const [p, color] of [[0, '#6b3a14'], [.32, '#fff3c5'], [.68, '#bb7334'], [1, '#4e270d']]) {
    metal.addColorStop(p, color);
  }
  circle(g, x, y, r, '#412509');
  circle(g, x, y, r * .91, metal);
  circle(g, x, y, r * .62, '#563111');
  circle(g, x, y, r * .51, metal);
  line(g, x - .28 * r, y + .28 * r, x + .28 * r, y - .28 * r, r * .1, '#63350d');
}

function orbit(w, h, note) {
  const fraction = note / 7;
  const along = fraction * 2 - 1;
  const narrow = clamp((600 - w) / 200) * clamp((h - 220) / 70);
  const x = w * (.5 + (.173 - .012 * narrow) * along);
  const y = h * (.251 - .105 * along ** 2 + fraction * .077 + narrow * (.13 - .059 * fraction));
  return { x, y, r: min(.075 * w, .15 * h) * (.75 + .45 * fraction) };
}

function orrery(g, w, h, art, moon, pulse, fraction) {
  const { x, y, r } = moon;
  const cx = w / 2;
  const a = max(2, min(w * .005, h * .013));
  // A curved engraved rail with a pin at each of the eight orbital stops.
  for (const [width, color] of [[a * 1.8, '#160d0bcc'], [a, '#a66b30'], [a * .32, '#ffe196']]) {
    g.beginPath();
    for (let i = 0; i <= 56; i++) {
      const p = orbit(w, h, i / 8);
      g.lineTo(p.x, p.y);
    }
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const p = orbit(w, h, i);
    pivot(g, p.x, p.y, a * 2.15);
  }
  line(g, cx, 0, x, y, a * 2.9, '#653713');
  line(g, cx, 0, x, y, a * 2, '#cc8d41');
  line(g, cx - a * .54, 0, x - a * .54, y, a * .56, '#fff8ca');
  pivot(g, cx, 0, a * 5.8);
  pivot(g, mix(cx, x, .31), y * .31, a * 1.7);
  g.save();
  g.globalCompositeOperation = 'lighter';
  glow(g, x, y, r * (2.7 + pulse), '#85beff77');
  glow(g, x, y, r * 1.45, '#fff4b99c');
  g.restore();
  circle(g, x, y, r + a * .55, '#f7dda2');
  g.drawImage(art.moon, x - r, y - r, r * 2, r * 2);
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  const shade = g.createRadialGradient(x - r * .4, y - r * .23, r * .52, x, y, r);
  shade.addColorStop(0, '#fff6d521');
  shade.addColorStop(1, 'rgba(25,45,84,' + (.62 - fraction * .42) + ')');
  g.fillStyle = shade;
  g.fill();
}

function glints(g, x, y, w, h, t, color, count) {
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const p = (i + .5) / count;
    const dx = w * (.16 + .85 * p) * (sin(47 * i + t) + cos(i * 174 + t / 2));
    const dy = h * p + sin(i * 3 + t * 3) * h * .022;
    g.globalAlpha = .4 + .35 * sin(t * 2.8 + i * 53);
    g.fillRect(x + dx, y + dy, w * (.1 + .14 * sin(i)) * (1 + p), max(.75, h * .009));
  }
  g.globalAlpha = 1;
}

function beacon(g, img, x, y, height, t, side) {
  const w = height * img.width / img.height;
  const lamp = x - w * .047;
  const top = y - .977 * height;
  const cy = top + height * .175;
  const sweep = cos(t * .49 + side * .8);
  const tip = lamp - height * 1.45 * sweep;
  const beam = g.createLinearGradient(lamp, cy, tip, cy);
  beam.addColorStop(0, '#fff8c047');
  beam.addColorStop(1, '#ffe5ad00');
  g.beginPath();
  g.moveTo(lamp, cy);
  g.lineTo(tip, cy - height * .12);
  g.lineTo(tip, cy + height * .14);
  g.fillStyle = beam;
  g.fill();
  g.drawImage(img, x - w * .502, top, w, height);
  glow(g, lamp, cy, height * .21, '#ffb84678');
  glow(g, lamp, cy, height * .095, '#fffbcfca');
  glints(g, x, y, w * .22, height * .45, t, '#ffd097', 24);
}

function waterline(h, tide) {
  return h * (.875 - tide * .0024);
}

function bank(g, img, w, h, bar, tide, t) {
  const y = waterline(h, bar.level);
  const x = bar.x * w;
  const length = w * bar.width;
  const height = min(h * .19, length * .4);
  const submerge = clamp((tide - bar.level + 20) / 32);
  g.save();
  g.globalAlpha = 1 - submerge * .79;
  g.drawImage(img, x - length / 2, y - height * .12, length, height);
  g.globalAlpha = 1 - submerge * .66;
  g.beginPath();
  g.ellipse(x, y + height * .44, length * .51, height * .41 + sin(t * 2) * 2, -.04, 0, tau);
  g.lineWidth = 1.3;
  g.strokeStyle = '#b1e9ec8c';
  g.setLineDash([length * .17, 6, 4, 13]);
  g.lineDashOffset = t * 3;
  g.stroke();
  g.restore();
}

function vessel(g, ship, x, y, size, roll, wake) {
  const width = size * ship.width / ship.height;
  g.save();
  g.translate(x, y);
  g.rotate(roll);
  g.globalAlpha = .26;
  g.scale(1, -.32);
  g.drawImage(ship, -width * .48, -size * .92, width, size);
  g.restore();
  g.save();
  g.translate(x, y);
  g.rotate(roll);
  g.drawImage(ship, -width * .48, -size * .92, width, size);
  glow(g, -width * .42, -size * .12, size * .19, '#ffad347d');
  g.restore();
  g.beginPath();
  g.ellipse(x, y + size * .054, width * .43, .03 * size, 0, 0, tau);
  g.fillStyle = '#0a1c2e69';
  g.fill();
  if (wake) {
    for (let i = 0; i < 16; i++) {
      const p = ((i * .145) % 1);
      const px = x - width * (.34 + p * .9);
      const py = y + size * (i % 2 ? -.06 : .15) * p;
      g.globalAlpha = wake * (1 - p);
      line(g, px, py, px - width * .15, py + sin(i) * size * .03, 1.6, '#deffff');
    }
    g.globalAlpha = 1;
  }
}

function arch(g, img, w, h, gate, shipHeight) {
  const x = gate.x * w;
  const width = w * .256;
  const vault = waterline(h, gate.level) - .94 * shipHeight;
  const height = (h * .855 - vault) / .7;
  const top = vault - height * .30;
  g.drawImage(img, x - width / 2, top, width, height);
  for (const side of [-1, 1]) {
    glow(g, x + side * width * .945 / 2, top + height * .073, height * .19, '#fcaa439e');
  }
}

function particles(g, x, y, size, progress, impact) {
  for (let i = 0; i < 24; i++) {
    const angle = i * 78;
    const p = progress ** .68 * (.55 + .5 * sin(i * 7));
    const dx = x + size * p * cos(angle);
    const dy = y + size * (p * sin(angle) - progress * .4);
    g.globalAlpha = 1 - progress;
    circle(g, dx, dy, (1 - progress) * size * .02 + .4, impact ? '#ffa373' : gold);
  }
  g.globalAlpha = 1;
}

// Keep the houses in proportion on a tall lid: give the sky more velvet
// rather than stretching the whole coastline to fill the glass.
function backdrop(canvas, image, horizon) {
  const layer = document.createElement('canvas');
  const w = layer.width = canvas.width;
  const h = layer.height = canvas.height;
  const g = layer.getContext('2d', { alpha: false });
  const viewHeight = max(h * .67, min(h * 1.2, w * image.height / image.width));
  const start = h * .575 - viewHeight * horizon;
  const end = start + viewHeight;
  g.fillStyle = '#030d22';
  g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'medium';
  g.drawImage(image, 0, start, w, viewHeight);
  if (start > 0) {
    const blend = g.createLinearGradient(0, start, 0, start + h * .16);
    blend.addColorStop(0, '#030d22');
    blend.addColorStop(1, '#030d2200');
    g.fillStyle = blend;
    g.fillRect(0, start - 1, w, h * .16 + 1);
  }
  if (end < h) {
    const sea = image.height * .15;
    g.drawImage(image, 0, image.height - sea, image.width, sea,
      0, end - viewHeight * .15, w, h - end + viewHeight * .15);
  }
  return layer;
}

function miniature(image, height) {
  const model = document.createElement('canvas');
  model.width = Math.round(height * image.width / image.height);
  model.height = Math.round(height);
  const g = model.getContext('2d');
  g.imageSmoothingQuality = 'medium';
  g.drawImage(image, 0, 0, model.width, model.height);
  return model;
}

function paint({ g, w, h, coast, ship, tower }, art, harbor, level, pose, t, reduced) {
  if (!w || !h) return;
  const { frame, tide, age } = pose;
  const pulse = reduced ? 0 : sin(Math.PI * clamp(age / stroke));
  const scene = coast[level] ??= backdrop(g.canvas, art['shore' + (level + 1)], [.57, .695, .658][level]);
  const moon = orbit(w, h, pose.orbit);
  moon.y += h * .029 * pulse;
  moon.r *= 1 + .08 * pulse;
  const high = (tide - 18) / 100;
  const swell = high * .08 + pulse * .022;
  const far = h * (.575 - swell);
  g.drawImage(scene, 0, 0, w, h);
  const water = scene.height * .575;
  // The water rises separately from the village. Small horizontal strips
  // slide at different speeds to break up the reflections.
  g.save();
  g.beginPath();
  g.moveTo(0, .78 * h);
  g.bezierCurveTo(w * .35, .72 * h, moon.x - w * .2, far, moon.x, far);
  g.quadraticCurveTo(w * .78, far, w, .71 * h);
  g.lineTo(w, h);
  g.lineTo(0, h);
  g.clip();
  for (let i = 0; i < 32; i++) {
    const p = i / 32;
    const glimmer = sin(t * 1.3 + i * .62) * (1 + p) * (reduced ? 0 : h * .002);
    const dy = far + (h - far) * p;
    const sh = (scene.height - water) / 32;
    g.drawImage(scene, 0, water + i * sh, scene.width, sh + 1,
      -3 + glimmer, dy, w + 6, (h - far) / 32 + 1);
  }
  g.restore();
  for (let i = 0; i < 40; i++) {
    const x = (.5 + .49 * sin(i * 145)) * w;
    const y = (.17 + .16 * sin(i * 8)) * h;
    g.globalAlpha = .5 + .32 * sin(t * 1.5 + i);
    circle(g, x, y, .7 + .45 * cos(i), '#fce7b7');
  }
  g.globalAlpha = 1;
  orrery(g, w, h, art, moon, pulse, pose.orbit / 7);
  const crest = g.createRadialGradient(moon.x, far, 0, moon.x, far, h * .47);
  crest.addColorStop(0, '#8edcff82');
  crest.addColorStop(1, '#88dbff00');
  g.fillStyle = crest;
  g.beginPath();
  g.moveTo(0, far);
  g.bezierCurveTo(moon.x - .12 * w, far, moon.x, far - swell * h * .74, moon.x + .04 * w, far - swell * h * .49);
  g.quadraticCurveTo(moon.x + w * .14, far, w, far);
  g.lineTo(w, h);
  g.lineTo(0, h);
  g.fill();
  glints(g, moon.x, far - h * swell * .34, moon.r, h - far, t, '#cef2ff', 74);
  g.drawImage(art.jetty, w * .723, h * (.616 - high * .026), w * .32, h * .148);
  beacon(g, tower, w * .826, h * (.677 - high * .033), min(w * .234, h * .43), t, 1);
  if (harbor.twin) beacon(g, tower, w * .684, h * .615, min(w * .186, h * .36), t, -1);
  for (const bar of harbor.bars) bank(g, art.sand, w, h, bar, tide, t);

  const size = min(.163 * w, .315 * h);
  const grounded = pose.x < harbor.bars[0].x + harbor.bars[0].width * .5 && tide < harbor.bars[0].level;
  const x = pose.x * w;
  const bob = reduced || grounded ? 0 : sin(t * 2.2 + x * .02);
  const y = waterline(h, grounded ? mix(tide, harbor.bars[0].level, .75) : tide) + bob * size * .014;
  const jolt = pulse * (frame.impact ? 1 : 0);
  const roll = (grounded ? -.105 : bob * .036) + (jolt ? jolt * .17 * sin(age * .032) : 0);
  // The near parapet hides the mast only in the crossing, not on approach.
  const under = harbor.arch && Math.abs(pose.x - harbor.arch.x) < .063;
  if (harbor.arch && !under) arch(g, art.bridge, w, h, harbor.arch, size);
  vessel(g, ship, x + jolt * size * .24, y, size, roll, frame.impact ? 0 : pulse);
  if (under) arch(g, art.bridge, w, h, harbor.arch, size);
  if (!reduced && age < stroke && frame.note !== null) {
    particles(g, moon.x, moon.y, moon.r * 1.9, age / stroke, false);
    if (frame.impact) particles(g, x + size * .34, y - size * (frame.impact === 'arch' ? .85 : .08), size * .42, age / stroke, true);
  }
  if (!reduced && frame.won && age < 1250) {
    particles(g, x, y - size * .47, size * 1.5, age / 1250, false);
  }
}

function gauge({ g, w, h }, tide, target, forecast) {
  const r = w / 2;
  const angle = value => Math.PI * (.74 + 1.52 * value / 100);
  g.clearRect(0, 0, w, h);
  g.save();
  g.translate(r, r);
  g.lineCap = 'round';
  if (target) {
    g.beginPath();
    g.arc(0, 0, r * .636, angle(target.low), angle(target.high));
    g.strokeStyle = '#67e5ce';
    g.lineWidth = r * .07;
    g.stroke();
  }
  for (let k = 0; k <= 100; k += 5) {
    const a = angle(k);
    const length = r * (k % 25 ? .675 : .61);
    line(g, length * cos(a), length * sin(a), .71 * r * cos(a), .71 * r * sin(a), r * .018, '#ffde9f');
  }
  for (const value of [forecast, tide]) {
    if (value === null) continue;
    const a = angle(value);
    const x = .636 * r * cos(a);
    const y = .636 * r * sin(a);
    circle(g, x, y, r * .10, '#241d19');
    circle(g, x, y, r * .071, value === tide ? '#ffe1a2' : '#fff');
  }
  g.restore();
}

function cylinder({ g, w, h }, pins, slots, turn, elapsed) {
  g.clearRect(0, 0, w, h);
  const radius = h * .38;
  for (let col = 0; col < 36; col++) {
    for (let row = 0; row < 9; row++) {
      const phase = (row + col * .37 + turn * 1.8) * tau / 9;
      const front = cos(phase);
      if (front <= .01) continue;
      const x = w * (.0725 + col * .0244);
      const y = h * .51 + radius * sin(phase);
      const r = max(.75, h * .03 * front);
      circle(g, x, y + r * .75, r, '#4b290a95');
      circle(g, x, y, r * .75, '#ffe8a5bf');
    }
  }
  for (let i = 1; i < pins.length; i++) {
    const x = w * (.06 + .88 * (i - .5) / slots);
    const pin = pins[i];
    const y = h * (.83 - pin.note * .091);
    const phase = elapsed - pin.at;
    if (phase >= 0 && phase < stroke) glow(g, x, y, h * .7, '#fff89fba');
    pivot(g, x, y, h * .09);
  }
}

export async function diorama(root) {
  const art = {};
  const names = ['moon', 'ship', 'sand', 'bridge', 'beacon', 'jetty', 'shore1', 'shore2', 'shore3'];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  let harbor, dial, drum;
  const meter = root.querySelector('.mbx-meter strong');
  const key = root.querySelector('.mbx-winder');
  function resize() {
    harbor = surface(root.querySelector('.mbx-port'));
    harbor.coast = [];
    const { width, height } = harbor.g.canvas;
    harbor.ship = miniature(art.ship, min(.163 * width, .315 * height));
    harbor.tower = miniature(art.beacon, min(.234 * width, .43 * height));
    dial = surface(root.querySelector('.mbx-meter canvas'));
    drum = surface(root.querySelector('.mbx-drum canvas'));
  }
  resize();
  return {
    resize,
    render(level, site, song, pose, time, elapsed, reduced, forecast) {
      const target = site.legs[pose.frame.step];
      const winding = reduced ? 0 : ease(1 + elapsed / wind);
      paint(harbor, art, site, level, pose, reduced ? 0 : time / 1000, reduced);
      gauge(dial, pose.tide, target, forecast);
      const turn = reduced ? 0 : winding * 7 + pose.index - 1 + ease(pose.age / stroke);
      cylinder(drum, song.frames, capacity(site), turn, elapsed);
      const height = String(Math.round(pose.tide));
      if (meter.textContent !== height) meter.textContent = height;
      key.style.transform = reduced ? '' : 'rotate(' + (winding * 360 + ease(pose.age / stroke) * 180) + 'deg)';
    },
  };
}
