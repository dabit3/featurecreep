import { clamp, planet } from './flight.js';
import { bloom, disk, glint, gradient, mix, smooth, surface, tau } from './light.js';

function sky(c, art, scene) {
  const { w, h, portrait, cx, cy, ux, uy, moon } = scene;
  const span = Math.max(w, h * 1.45) * 1.04;
  const left = (w - span) * (portrait ? .62 : .5);
  c.fillStyle = '#030c15';
  c.fillRect(0, 0, w, h);
  c.globalAlpha = .8;
  c.drawImage(art.stars, left, -.04 * h, span, span * art.stars.height / art.stars.width);
  c.globalAlpha = 1;
  c.drawImage(art.satellite, moon.x - moon.r, moon.y - moon.r, 2 * moon.r, 2 * moon.r);
  c.save();
  c.translate(cx, cy);
  c.scale(ux, uy);
  const r = planet.radius;
  const air = c.createRadialGradient(0, 0, r - .04, 0, 0, r + .21);
  c.fillStyle = gradient(air, [[0, '#77cafa'], [.14, '#6eb1e5b3'], [.2, '#388ce89c'],
    [.34, '#3378d452'], [.6, '#185a9433'], [1, '#1d66a400']]);
  c.fillRect(-1, -r - .21, 2, .49);
  c.restore();
}

function terrain(c, art, scene) {
  const { w, h, cover, cx, cy, ux, uy, sun } = scene;
  const r = planet.radius;
  c.save();
  c.translate(cx, cy);
  c.scale(ux, uy);
  c.rotate(scene.city.longitude);
  // The limb plate is a cylindrical panorama preprojected onto a circular
  // sector. Its upper edge includes 80 texels of atmospheric falloff.
  c.drawImage(art.limb, -1, -r - 80 / 2048, 2, .75);
  c.restore();

  // The land rotates through the terminator; the light is fixed in space.
  c.save();
  c.beginPath();
  c.ellipse(cx, cy, ux * r, uy * r, 0, 0, tau);
  c.clip();
  const shadow = c.createLinearGradient(sun.x - .09 * w, sun.y, sun.x + .47 * w, sun.y - h * .07);
  c.fillStyle = gradient(shadow, [[0, '#ff9b4e33'], [.18, '#a65c5422'], [.52, '#03142e66'], [1, '#000c22b5']]);
  c.fillRect(0, cy - r * uy, w, h);
  c.restore();
  const size = Math.min(h, .76 * w);
  bloom(c, sun.x, sun.y, size * .62, size * .46, '#ff6935', .68);
  bloom(c, sun.x, sun.y, size * .47, size * .1, '#ff9a31', .57);
  bloom(c, sun.x, sun.y, size * .112, size * .112, '#ffc355');
  glint(c, sun.x, sun.y, size * .099);
  disk(c, sun.x, sun.y, size * (.022 + cover * .008), '#fffef7');
  bloom(c, sun.x, sun.y + size * .004, size * .65, size * .006, '#ffab59', .68);
  bloom(c, sun.x, sun.y + size * .009, size * .45, size * .012, '#ff5d28', .66);
}

export function space(c, art, scene, time) {
  const { w, h, cover } = scene;
  // The atmosphere and star field stay fixed while the ground rotates.
  // On the title even the planet is stationary, so bake it into the plate.
  if (cover > 0 && cover < 1) {
    sky(c, art, scene);
  } else {
    const { width, height } = c.canvas;
    const key = [w, h, width, height, cover].join(':');
    if (art.plateKey !== key) {
      art.plateKey = key;
      art.plate = surface(width, height);
      const ctx = art.plate.getContext('2d', { alpha: false });
      ctx.scale(width / w, height / h);
      sky(ctx, art, scene);
      if (cover) terrain(ctx, art, scene);
    }
    c.drawImage(art.plate, 0, 0, w, h);
  }
  for (let i = 1; i < 76; i++) {
    const x = w * ((.79117 * i + time * .0009) % 1);
    const y = h * (.58 * ((.3654 * i) % 1));
    const sparkle = Math.sin(29 * i + time * .82);
    disk(c, x, y, .67 + sparkle * .38, '#bbdcf9a8');
  }
  if (cover !== 1) terrain(c, art, scene);
}

export function cityLights(day) {
  const canvas = surface(880, Math.round(880 * day.height / day.width));
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  let previous = -1;
  return progress => {
    const step = Math.round(progress * 120);
    if (step === previous) return canvas;
    previous = step;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(day, 0, 0, width, height);
    const edge = mix(0, .64, progress);
    const mask = ctx.createLinearGradient(0, 0, width, 0);
    gradient(mask, [
      [clamp(.5 - edge), '#0000'], [clamp(.64 - edge, 0, .5), '#000'],
      [clamp(.36 + edge, .5, 1), '#000'], [clamp(.5 + edge), '#0000'],
    ]);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    return canvas;
  };
}

function wake(c, size, strength, time) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = strength;
  c.fillStyle = '#ffb054';
  for (let i = 1; i < 120; i++) {
    const t = (i * .0691 + .044 * time) % 1;
    const x = Math.sin(i * 32.17) * (.16 + .30 * t);
    c.globalAlpha = strength * (1 - t) * (.42 + .4 * Math.sin(time * 2 + i));
    c.fillRect(x * size, (.005 + .23 * t) * size, (.007 + t * .025) * size, 1);
  }
  c.restore();
}

export function skyline(c, art, scene, time) {
  const { city, lit, contact, sunrise, cover } = scene;
  const { x, y, angle, width: w } = city;
  const h = w * art.night.height / art.night.width;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(w, h);
  disk(c, 0, 0, .5, gradient(c.createRadialGradient(0, 0, 0, 0, 0, .5),
    [[0, '#030d23ed'], [.51, '#030d2377'], [1, '#030d2300']]));
  c.scale(1 / w, 1 / h);
  bloom(c, 0, -h * .33, w, h * 1.2, '#5eafff', .38 * (1 - lit));
  const heat = lit * .6 + .29 * contact + .25 * sunrise;
  bloom(c, 0, -.25 * h, w * 1.27, h * 1.48, '#ff6920', heat);
  bloom(c, 0, -.16 * h, w * .65, h * .96, '#ffba56', heat);
  if (sunrise > 0) {
    const dawnY = -h * (.18 + .28 * sunrise);
    c.save();
    c.translate(0, dawnY);
    c.globalAlpha = sunrise;
    for (let i = 0; i < 22; i++) {
      const height = h * (.9 + Math.sin(i * 7.32) * .33);
      c.rotate(tau / 22 + .11 * Math.sin(i * 5.9));
      bloom(c, 0, height * .48, height * (.032 + .015 * Math.cos(i * 3.7)), height * .76, '#ffdb8e', .22);
    }
    c.restore();
    bloom(c, 0, dawnY, w * .55, w * .55, '#ffba56', sunrise);
    disk(c, 0, dawnY, h * sunrise * .26, '#fff4d4');
    bloom(c, 0, dawnY, w * .91, w * .035, '#ffad55', .6 * sunrise);
  }
  // The lower waterfront picks up a compressed reflection of the towers.
  if (lit > 0) {
    c.save();
    c.scale(1, -.43);
    c.globalAlpha = .29 * lit;
    c.drawImage(art.dawn, -.5 * w, -.84 * h, w, h);
    c.restore();
    wake(c, w, lit, time);
  }
  c.drawImage(art.night, -.5 * w, -.84 * h, w, h);
  if (lit > 0) c.drawImage(lit === 1 ? art.dawn : art.lights(lit), -.5 * w, -.84 * h, w, h);
  bloom(c, 0, -h * .03, w * .88, h * .23, '#ff8c3c', heat);
  bloom(c, 0, -h * .3, w * .52, h * .99, '#ffc355', contact * .37);
  if (lit > 0) {
    for (let i = -6; i <= 6; i++) {
      const intensity = smooth(lit * 7 - Math.abs(i));
      if (intensity) glint(c, i * .063 * w, -h * (.074 + .045 * Math.sin(i * 14.3)),
        w * intensity * (.044 + .021 * Math.cos(i + time)));
    }
  }
  if (sunrise) {
    c.save();
    c.globalAlpha = sunrise * (1 - cover);
    for (let i = 0; i < 85; i++) {
      const t = (time * .17 + .618 * i) % 1;
      const x = Math.sin(i * 16.8) * w * (.35 + t * .26);
      disk(c, x, -t * h * 1.36, (.4 + i % 4 * .24) * (1 - t), '#ffda88');
    }
    c.restore();
  }
  c.restore();
}
