import { along, clamp, polar, smooth } from './flight.js';
import { planets } from './planets.js';

function texture(planet, name) {
  const prefix = planet === planets[0] ? '' : planet.name.toLowerCase() + '-';
  return new URL('./art/' + prefix + name + '.webp', import.meta.url).href;
}

export async function loadArt(planet = planets[0]) {
  const art = { planet, halo: light(...planet.color) };
  const files = ['plates', 'whole'];
  if (planet === planets[0]) files.push('mantle', 'needle', 'needle-small', 'shards');
  await Promise.all(files.map(async name => {
    const image = new Image();
    image.src = texture(planet, name);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function light(r, g, b) {
  const spot = document.createElement('canvas');
  spot.width = spot.height = 192;
  const ctx = spot.getContext('2d');
  const paint = ctx.createRadialGradient(96, 96, 0, 96, 96, 96);
  for (const [at, alpha] of [[0, 1], [.09, .84], [.23, .49], [.47, .18], [.73, .05], [1, 0]]) {
    paint.addColorStop(at, 'rgba(' + [r, g, b, alpha] + ')');
  }
  ctx.fillStyle = paint;
  ctx.fillRect(0, 0, 192, 192);
  return spot;
}

export const ice = light(51, 196, 255);
export const sun = light(255, 157, 53);
const melt = light(255, 64, 5);
const white = light(255, 255, 239);
export const shade = light(0, 4, 12);

export function glow(c, spot, x, y, radius, alpha = 1, ry = radius) {
  if (alpha <= 0) return;
  c.save();
  if (spot !== shade) c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= clamp(alpha);
  c.drawImage(spot, x - radius, y - ry, radius * 2, ry * 2);
  c.restore();
}

export function glint(c, x, y, size, tint = ice) {
  glow(c, tint, x, y, size);
  glow(c, white, x, y, size * 1.35, .98, size * .065);
  glow(c, white, x, y, size * .1, .92, size * .79);
}

export function stroke(c, width, color) {
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

export function silk(c, width, gold = false) {
  stroke(c, width * 2.2, '#02101e55');
  stroke(c, width * 5, gold ? '#ff8d201c' : '#00cdff1b');
  stroke(c, width * 2.6, gold ? '#ff912555' : '#12d5ff45');
  stroke(c, width * 1.23, gold ? '#ffe39c' : '#59eeff');
  stroke(c, width * .58, '#f4ffff');
}

export function globe(c, art, gap, time, healed, core) {
  const hot = (1 - healed) * (.75 + Math.cos(time * 2.8) * .12);
  const offset = 1020 / 944;
  const size = 2048 / 944;
  glow(c, art.halo, -.55 - gap, -.45, 1.34, .65);
  glow(c, ice, .36, .1, 2.2, healed * .61);
  if (healed < 1) {
    glow(c, melt, .03, 0, .68, hot, 1.68);
    c.save();
    c.rotate(time * .034);
    c.drawImage(art.mantle, -.924, -.924, 1.848, 1.848);
    c.restore();
    const w = art.plates.width / 2;
    const h = art.plates.height;
    c.drawImage(art.plates, 0, 0, w, h, -gap - offset, -offset, 1320 / 944, size);
    c.drawImage(art.plates, w, 0, w, h, gap - 292 / 944, -offset, 1320 / 944, size);
    glow(c, melt, -.06, 0, gap + .42, hot * .67, 1.73);
    for (let i = 0; i < 7; i++) {
      const y = -.84 + i * .28;
      const amp = .36 + Math.sin(i * 1.5 + time * 2.3) * .23;
      glow(c, sun, (i % 2 ? gap : -gap) - .04, y, .23, amp * hot, .5);
    }
  }
  if (healed > 0) {
    c.save();
    c.globalAlpha *= healed;
    c.drawImage(art.whole, -offset, -offset, size, size);
    if (core) {
      c.save();
      const r = .43 * smooth(healed);
      glow(c, shade, 0, 0, r * 2, 1);
      glow(c, melt, 0, 0, r * 2.15, .86);
      c.rotate(-time * .085);
      c.drawImage(art.mantle, -r, -r, r * 2, r * 2);
      glow(c, sun, 0, 0, r * 1.25, .92);
      c.restore();
    }
    c.restore();
  }
  const limb = polar(-2.32, 1);
  glint(c, limb.x - gap, limb.y, .21 + .018 * Math.cos(time * 2));
}

export function fragments(c, image, time, strength, foreground) {
  if (strength <= 0) return;
  const count = foreground ? 12 : 42;
  const size = image.width / 4;
  c.save();
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const angle = i * 2.39996 + .05 * Math.sin(time * .23 + i);
    const distance = 1.09 + .49 * Math.cos(i * 7.7) ** 2;
    const x = Math.sin(angle) * distance * (foreground ? .98 : 1.27);
    const y = Math.cos(angle) * distance;
    const scale = (foreground ? .072 : .012) + (.5 + .5 * Math.cos(1.07 + i * 4.7)) ** 3 * (foreground ? .23 : .1);
    c.save();
    c.translate(x + Math.sin(time * .23 + i * 4) * .07, y);
    c.rotate(Math.sin(time * .13 + i) * .47 * side);
    c.globalAlpha *= strength * (foreground ? .92 : .58);
    c.drawImage(image, (i % 4) * size, (i % 8 >> 2) * size, size, size,
      -scale / 2, -scale / 2, scale, scale);
    c.restore();
  }
  c.restore();
}

const center = .36;
const eye = .148;
export const tail = (ship, length) => along(ship, polar(ship.bearing, 1), (eye - center) * length);

export function needle(c, image, ship, length, time, power, tinted = false) {
  c.save();
  c.translate(ship.x, ship.y);
  c.rotate(ship.bearing);
  c.scale(length, length);
  const h = image.height / image.width;
  const pulse = .94 + .06 * Math.sin(38 * time);
  const light = tinted ? sun : ice;
  glow(c, shade, 0, .035, .73, 1, .3);
  for (const y of [-h * .4, h * .4]) {
    const x = .05 - center;
    const plume = (.13 + power * .36) * pulse;
    glow(c, light, x - plume * .27, y, plume, .78, .055);
    glow(c, white, x - plume * .19, y, plume * .55, .9, .013);
  }
  c.drawImage(image, -center, -h * .5, 1, h);
  glow(c, light, -.1, .01, .16, .18);
  for (const y of [-h * .4, h * .4]) glint(c, .05 - center, y, .066, light);
  glint(c, 1 - center - .01, 0, .045 + power * .067, light);
  c.beginPath();
  c.moveTo(eye - center - .125, .115);
  c.quadraticCurveTo(eye - center - .03, .076, eye - center, 0);
  silk(c, .008, tinted);
  c.restore();
}
