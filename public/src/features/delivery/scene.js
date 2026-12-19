import { clamp, fullRadius, throat } from './run.js';

const tau = 2 * Math.PI;
const mix = (a, b, t) => a + (b - a) * t;

export function inFlightView(distance, origin, length, margin, portrait) {
  const position = portrait ? origin - distance : origin + distance;
  return position > -margin && position < length + margin;
}

function ease(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

async function sprite(name) {
  const image = new Image();
  image.src = new URL('./art/' + name + '.webp', import.meta.url);
  await image.decode();
  return image;
}

function bloom(color) {
  const glow = document.createElement('canvas');
  glow.width = glow.height = 192;
  const paint = glow.getContext('2d');
  const gradient = paint.createRadialGradient(96, 96, 0, 96, 96, 96);
  for (const [distance, alpha] of [[0, 'ff'], [.1, 'b0'], [.35, '57'], [.65, '16'], [1, '00']]) {
    gradient.addColorStop(distance, color + alpha);
  }
  paint.fillStyle = gradient;
  paint.fillRect(0, 0, 192, 192);
  return glow;
}

function postage() {
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = 128;
  const p = stamp.getContext('2d');
  p.translate(64, 64);
  p.fillStyle = '#fff6d6';
  p.fillRect(-54, -54, 108, 108);
  p.setLineDash([8, 7.43]);
  p.strokeStyle = '#fff6d6';
  p.lineWidth = 12;
  p.strokeRect(-54, -54, 108, 108);
  p.setLineDash([]);
  const foil = p.createLinearGradient(0, -45, 10, 38);
  foil.addColorStop(0, '#fff063');
  foil.addColorStop(.54, '#ffc127');
  foil.addColorStop(1, '#ff8f10');
  p.fillStyle = foil;
  p.fillRect(-48, -48, 96, 96);
  p.fillStyle = '#67350f';
  p.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 17 : 39;
    p.lineTo(Math.sin(i * tau / 10) * r, -Math.cos(i * tau / 10) * r);
  }
  p.fill();
  return stamp;
}

export async function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  const [mars, courier, lens, ...rocks] =
    await Promise.all(['mars', 'courier', 'lens', 'rock0', 'rock1', 'rock2'].map(sprite));
  const amber = bloom('#ff913b');
  const blue = bloom('#49cbff');
  const white = bloom('#fff7ce');
  const stamp = postage();
  const particles = [];
  const dust = Array.from({ length: 84 }, (_, i) => ({
    x: (i * .64198) % 1, y: (i * .43234 + Math.cos(i) * .13 + 1) % 1,
    z: .1 + .9 * Math.pow(Math.sin(i * 7.12), 4),
  }));
  let w, h, unit, portrait, portraitMars, clock = 0, reduced = false;

  function resize(playing) {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    portrait = h >= w;
    unit = portrait ? Math.min(w * .96, h * .55) : Math.min(h * .79, w * .615);
    // Keep the detailed cover at higher resolution than the moving flight layer.
    const budget = playing ? 1440000 : 2600000;
    const pixels = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (w * h)));
    canvas.width = Math.round(w * pixels);
    canvas.height = Math.round(h * pixels);
    ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
  }

  function draw(image, x, y, width, height = width) {
    ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
  }

  function light(image, x, y, width, height = width, strength = 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= strength;
    draw(image, x, y, width, height);
    ctx.restore();
  }

  function spark(x, y, r) {
    light(blue, x, y, r * 4);
    ctx.fillStyle = '#eeffff';
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r * .67);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r * .67);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.fill();
  }

  function dustField(run) {
    const vertical = run && portrait;
    const distance = (clock * .003 + (reduced ? 0 : (run?.distance || 0) * .16));
    const warp = run && !reduced ? Math.sin(run.transit * Math.PI) : 0;
    for (let i = 0; i < dust.length; i++) {
      const p = dust[i];
      const x = w * (vertical ? p.x : (p.x - distance * p.z + 100) % 1);
      const y = h * (vertical ? (p.y + distance * p.z) % 1 : p.y);
      const size = 1 + p.z * 1.6;
      const len = size + (1 + 65 * warp) * p.z;
      ctx.globalAlpha = (.43 + .33 * Math.sin(clock * 1.8 + i)) * p.z * (run ? .68 : 1);
      if (i % 19 === 1 && !warp) spark(x, y, size * 6);
      else {
        ctx.fillStyle = '#b6e8ff';
        ctx.fillRect(x, y, vertical ? size : len, vertical ? len : size);
      }
    }
    ctx.globalAlpha = 1;
  }

  function wormhole(x, y, r, active = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-.32 + .025 * Math.sin(clock));
    const scale = r * (1 + .025 * Math.sin(clock * 2.4));
    draw(lens, 0, 0, scale * 1536 / 190, scale * 1160 / 190);
    light(blue, -r * 1.01, 0, r * 3, .16 * r);
    light(white, -r * 1.01, 0, .48 * r);
    light(blue, r * 1.03, 0, r * 2.1, 1.3 * r);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 42; i++) {
      const t = (i * .34 + clock * .26) % 1;
      const a = i * 17 + t * 2;
      ctx.strokeStyle = i % 3 ? '#6cdcff' : '#c58aff';
      ctx.globalAlpha = Math.sin(t * Math.PI) * (active ? .85 : .53);
      ctx.lineWidth = Math.max(1, r * .012);
      ctx.beginPath();
      ctx.arc(0, 0, scale * (1.07 + (1 - t) ** 2 * 1.48), a, a + .033 + .19 * t);
      ctx.stroke();
    }
    ctx.restore();
  }

  function exhaust(x, y, width, force) {
    const flicker = .96 + .04 * Math.sin(47 * clock);
    const length = width * (.32 + .65 * force) * flicker;
    light(blue, x, y, length * 1.84, width * .8);
    light(blue, x - .43 * length, y, length * 1.55, width * .27);
    light(white, x - .15 * length, y, length * .8, width * .16);
    ctx.fillStyle = '#e1ffff';
    ctx.beginPath();
    ctx.moveTo(x, y - .044 * width);
    ctx.lineTo(x, y + .044 * width);
    ctx.lineTo(x - length * .73, y);
    ctx.fill();
    for (let i = 0; i < 12; i++) {
      const t = (i * .172 + clock * 1.85) % 1;
      ctx.fillStyle = i % 3 ? '#7deaff' : '#fff8cb';
      ctx.fillRect(x - t * length * 1.3, y + Math.sin(i * 9) * width * (.04 + .13 * t), length * .11 * (1 - t), width * .011);
    }
  }

  function pilot(x, y, width, angle, force) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const height = width * courier.height / courier.width;
    ctx.translate(-width * .968, -height * .42);
    exhaust(width * .0733, height * .3346, width, force);
    ctx.drawImage(courier, 0, 0, width, height);
    ctx.restore();
  }

  function parcel(x, y, radius, tilt, pressure, heat) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    const size = radius * 2.12;
    draw(mars, 0, 0, size);
    if (pressure > 0) {
      const hot = heat > .73;
      const color = hot ? '#ff7751' : '#7cedff';
      ctx.globalAlpha = pressure;
      ctx.lineWidth = Math.max(1.8, radius * .032);
      ctx.strokeStyle = color;
      for (let side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.114, side * Math.PI / 2 - .83, side * Math.PI / 2 + .83);
        ctx.stroke();
        light(hot ? amber : blue, 0, side * radius, radius * 2.75, radius * .96);
      }
    }
    ctx.restore();
  }

  function cover() {
    const bob = Math.sin(clock * 1.2) * (portrait ? 3 : 7);
    const r = portrait ? Math.min(w * .29, h * .156) : Math.min(w * .193, h * .306);
    const x = w * (portrait ? .543 : .718);
    const y = h * (portrait ? .532 : .478) + bob;
    const lensX = portrait ? x + r * 1.09 : .906 * w;
    const lensY = portrait ? y - r * .77 : h * .227;
    const shade = portrait ? ctx.createLinearGradient(0, 0, 0, h) : ctx.createLinearGradient(0, 0, w * .68, 0);
    shade.addColorStop(0, '#03071a99');
    shade.addColorStop(.55, portrait ? '#060d2100' : '#03071861');
    shade.addColorStop(1, portrait ? '#030718c9' : '#04092300');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    for (const [i, px, py, scale] of [[0, .497, .22, .12], [1, .96, .72, .21], [2, .42, .91, .07],
      [1, .92, .63, .041], [0, .8, .88, .135], [2, .515, .19, .035], [0, .985, .87, .64]]) {
      ctx.save();
      ctx.translate(portrait ? (.54 + (px - .7) * 1.52) * w : px * w, portrait ? .51 * h + (py - .5) * r * 3.12 : py * h);
      ctx.rotate(clock * .037 + px * 13);
      ctx.globalAlpha = scale > .4 ? .9 : .78;
      draw(rocks[i], 0, bob * .8, scale * r * 1.75);
      ctx.restore();
    }
    wormhole(lensX, lensY, r * .327);
    light(amber, x - .64 * r, y - .5 * r, r * 2.97, r * 2.82, .63);
    light(blue, x + .76 * r, y - .43 * r, r * 2.93, r * 3.2, .8);
    parcel(x, y, r, Math.sin(clock * .84) * .021, 0, 0);
    const angle = (portrait ? -.61 : -.74) + Math.sin(clock * 1.6) * .018;
    pilot(x - Math.cos(angle) * r * .97, y - Math.sin(angle) * r * .97,
      r * .83, angle + .115 + .033 * Math.sin(clock * 1.58), .27);
    spark(x + r * .739, y - r * .67, r * .15);
  }

  function asteroid(gate, x, scale) {
    const y = gate.lane * scale;
    for (const rock of gate.rocks) {
      const cy = y + rock.offset * scale;
      const radius = rock.radius * scale;
      ctx.save();
      ctx.translate(x, cy);
      ctx.rotate((rock.offset < 0 ? Math.PI : 0) + .11 * Math.sin(clock + x * .003));
      draw(rocks[rock.art], 0, 0, 2.32 * radius);
      for (let i = 0; i < 3; i++) {
        const s = radius * [.145, .06, .083][i];
        draw(rocks[i], (i === 1 ? -1 : 1) * radius * (1.1 + .115 * i), radius * (.16 - .41 * i), s);
      }
      ctx.restore();
    }
    if (gate.hit || gate.stamped) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((portrait ? Math.PI / 2 : 0) - .2 + .13 * Math.sin(clock * 2.1));
    const width = Math.max(24, scale * .09);
    light(amber, 0, 0, width * 2.8);
    draw(stamp, 0, 0, width);
    spark(width * .39, -width * .42, width * (.31 + .11 * Math.sin(clock * 3)));
    ctx.restore();
  }

  function burst(x, y, radius, color) {
    if (reduced) return;
    for (let i = 0; i < 26; i++) {
      const angle = i * 2.399;
      const v = (.55 + .12 * (i % 7)) * radius;
      particles.push({ x, y, dx: Math.cos(angle) * v, dy: Math.sin(angle) * v, age: 0, color });
    }
  }

  // Feed the globe through the throat slice by slice. The nose stretches first;
  // the trailing hemisphere stays round until it reaches the lens.
  function feed(x, y, holeX, holeY, r, fraction) {
    // In portrait the whole flight path is rotated, not the label on Mars.
    if (portrait && !portraitMars) {
      portraitMars = document.createElement('canvas');
      portraitMars.width = portraitMars.height = 768;
      const p = portraitMars.getContext('2d');
      p.translate(768, 0);
      p.rotate(Math.PI / 2);
      p.drawImage(mars, 0, 0, 768, 768);
    }
    const surface = portrait ? portraitMars : mars;
    const span = r * 2.12;
    const length = holeX - x + span / 2;
    const pull = ease(fraction * 5);
    const stretched = mix(span, length, pull);
    const count = clamp(Math.ceil(stretched / 2.5), 20, 192);
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const pinch = ease((u - .46) / .55);
      const height = span * (1 - pinch * .72 * pull);
      const left = x - span / 2 + stretched * u;
      const top = mix(y, holeY, u * pull) - height / 2;
      ctx.drawImage(surface, u * surface.width, 0, surface.width / count, surface.height,
        left, top, stretched / count + .68, height);
    }
  }

  function flight(run, dt) {
    const length = portrait ? h : w;
    const cross = portrait ? w : h;
    const remaining = run.end - run.distance;
    const dock = ease((1.12 - remaining) / .68);
    const warp = ease(run.transit);
    // Fit both the throat and the courier between the two rows of phone controls.
    const zoom = Math.min(portrait ? Math.max(unit, (h - 310) / .84) : length * 1.01, cross * 1.35);
    const scale = mix(unit, zoom, dock);
    const origin = portrait
      ? clamp(h - 186 - scale * .29, h * .51, h * mix(.615, .586, dock))
      : length * mix(.236, .31, dock);
    const center = cross * (portrait ? .5 : .48) - dock * scale * run.lane * .3;
    const y = run.lane * scale;
    const x = remaining * scale;
    const target = run.mouth * scale;
    const radius = scale * run.radius;
    const shake = !reduced && run.flash > .75 ? (run.flash - .75) * 17 : 0;
    ctx.save();
    if (portrait) {
      ctx.translate(center, origin);
      ctx.rotate(-Math.PI / 2);
    } else ctx.translate(origin, center);
    ctx.translate(shake * Math.sin(clock * 65), shake * Math.sin(clock * 74));

    for (const gate of run.gates) {
      const gx = (gate.at - run.distance) * scale;
      if (inFlightView(gx, origin, length, scale * .4, portrait)) asteroid(gate, gx, scale);
    }
    if (inFlightView(x, origin, length, scale * .4, portrait)) {
      const aperture = throat * scale * (1 + (reduced ? 0 : 1.08 * warp));
      wormhole(x, target, aperture, !!dock);
      if (dock > .6 && !run.transit) {
        ctx.save();
        ctx.globalAlpha = dock * .74;
        ctx.setLineDash([5, 9]);
        ctx.lineWidth = 2;
        ctx.strokeStyle = run.aligned ? '#8eeaff' : '#ffcf56';
        ctx.beginPath();
        ctx.moveTo(0, target);
        ctx.lineTo(x - aperture, target);
        ctx.stroke();
        ctx.restore();
      }
    }

    const leaning = clamp(run.velocity * .46, -.38, .38);
    const rotation = portrait ? Math.PI / 2 : 0;
    const squeeze = run.squeeze;
    const f = .8 * run.fed + .2 * warp;
    const px = x * f;
    const py = mix(y, target, f);
    const r = mix(radius, scale * fullRadius * (1 - .23 * squeeze), dock) * (1 - f);
    const power = .25 + .65 * squeeze;
    if (run.flash > .74) light(amber, px, py, r * 4, r * 4, .9);
    if (run.fed > 0 && r > 1) {
      feed(px, py, x, target, r, f);
      const rim = x - throat * scale;
      light(blue, rim, target, scale * .37, scale * .25, .62);
      light(white, rim, target, scale * .12, scale * .042, ease(f * 6) * .8);
    } else if (r > 1) parcel(px, py, r, rotation + leaning * .5, squeeze, run.heat);

    const size = mix(Math.max(r * .84, unit * .099), scale * .102, dock);
    const angle = leaning + .036 * Math.sin(clock * 3);
    const hand = px - r * .96 - warp * scale * .23;
    pilot(hand, py + .14 * r, size, angle, power);
    if (run.heat > .05 && !run.fed) {
      const extent = Math.max(r + 11, 23);
      ctx.beginPath();
      ctx.strokeStyle = run.heat > .73 ? '#ff5e3b' : '#ffcd2c';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.arc(px, py, extent, -Math.PI * .61, -Math.PI * .61 + run.heat * Math.PI * 1.23);
      ctx.stroke();
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= .6) { particles.splice(i, 1); continue; }
      const t = p.age / .6;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x + t * p.dx, p.y + t * p.dy, 4 + 4 * (1 - t), 4);
    }
    ctx.restore();
    if (!reduced && run.transit) {
      ctx.fillStyle = 'rgba(148,228,255,' + (.45 * Math.sin(warp * Math.PI)) + ')';
      ctx.fillRect(0, 0, w, h);
    }
  }

  return {
    get portrait() { return portrait; },
    get unit() { return unit; },
    resize,
    sparkles(run, hit) { burst(0, run.lane * unit, unit * .29, hit ? '#ff6642' : '#ffdd52'); },
    draw(run, dt, reduce) {
      reduced = reduce;
      clock = reduced ? 0 : clock + dt;
      ctx.clearRect(0, 0, w, h);
      dustField(run);
      if (run) flight(run, dt);
      else cover();
    },
  };
}
