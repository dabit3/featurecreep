import { across, clamp, dawn, lift, reach, smooth } from './round.js';

const tau = 2 * Math.PI;
const sprites = ['cow', 'truck', 'lake', 'tractor', 'hay', 'milk', 'barn', 'mill', 'pine', 'ranger', 'boots'];
const lights = { 5: '#fff0c3', 10: '#ffc54a', 40: '#6cffff', 150: '#ff92dd' };

export function loadArt(planet) {
  const names = [...sprites, planet.id, planet.id + '-night', planet.terrain];
  return Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL('./art/' + name + '.webp', import.meta.url).href;
    await image.decode();
    return [name, image];
  })).then(Object.fromEntries);
}

// Cache the facets and soft outer light once, rather than blurring every crystal every frame.
function crystal(color) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.translate(80, 80);
  const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 80);
  halo.addColorStop(0, color + 'ea');
  halo.addColorStop(0.35, color + '70');
  halo.addColorStop(1, color + '00');
  ctx.fillStyle = halo;
  ctx.fillRect(-80, -80, 160, 160);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#fff9e1';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(22, -3);
  ctx.lineTo(0, 32);
  ctx.lineTo(-22, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fffef3';
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(6, -5);
  ctx.lineTo(-22, -3);
  ctx.fill();
  ctx.fillStyle = '#532a592f';
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.lineTo(6, -5);
  ctx.lineTo(22, -3);
  ctx.fill();
  return canvas;
}

function ellipse(c, x, y, w, h, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, tau);
  c.fill();
}

function glow(c, x, y, r, color) {
  const light = c.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = light;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

export function createView(canvas, reduced) {
  const c = canvas.getContext('2d', { alpha: false });
  const gems = Object.fromEntries(Object.entries(lights).map(([v, color]) => [v, crystal(color)]));
  let w, h, art, cameraX = 0, cameraY = 0, scale, ground, skyTime = 0;
  let effects = [], exhaust = [];
  let pixelBudget = 2400000, slowFrames = 0;

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(pixelBudget / (w * h)));
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function sprite(name, x, y, width, rotation = 0, flip = false, pivot = 0.5) {
    if (x < -width || x > w + width) return;
    const image = art[name];
    const height = width * image.height / image.width;
    c.save();
    c.translate(x, y);
    c.rotate(rotation);
    if (flip) c.scale(-1, 1);
    c.drawImage(image, -width / 2, -height * pivot, width, height);
    c.restore();
  }

  function sky(planet, night, altitude, offset) {
    const image = art[planet.id];
    const width = Math.max(w, h * image.width / image.height) * (offset === null ? 1 : 1.12);
    const height = width * image.height / image.width;
    const x = clamp(w * 0.74 - width * (planet.id === 'ember' ? 0.665 : 0.735) + (offset || 0), w - width, 0);
    const y = (h - height) * (0.53 - altitude * 0.52);
    if (night < 1) c.drawImage(image, x, y, width, height);
    if (night > 0) {
      c.globalAlpha = night;
      c.drawImage(art[planet.id + '-night'], x, y, width, height);
      c.globalAlpha = 1;
    }
    if (night < 1 && planet.id !== 'tide') {
      glow(c, x + width * (planet.id === 'ember' ? 0.91 : 0.87),
        y + height * (planet.id === 'ember' ? 0.44 : 0.54), h * 0.32,
        '#ffb456' + Math.round(76 * (1 - night)).toString(16).padStart(2, '0'));
    }
    if (night > 0.1 && !reduced.matches) {
      const u = (skyTime % 7) / 1.4;
      if (u < 1) {
        const sx = w * (0.86 - 0.7 * u), sy = h * (0.08 + 0.3 * u);
        const g = c.createLinearGradient(sx, sy, sx + w * 0.14, sy - h * 0.06);
        g.addColorStop(0, '#eefffe');
        g.addColorStop(1, '#b6efff00');
        c.globalAlpha = Math.sin(u * Math.PI) * night;
        c.strokeStyle = g;
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(sx + w * 0.14, sy - h * 0.06);
        c.stroke();
        c.globalAlpha = 1;
      }
    }
  }

  function motes(t) {
    if (reduced.matches) return;
    for (let i = 1; i <= 53; i++) {
      const x = (i * 839.5 + t * (3 + i % 7)) % w;
      const y = h - (h * 0.89 * (0.5 + 0.5 * Math.sin(i * 142 + t * 0.043)));
      c.globalAlpha = 0.28 + 0.25 * Math.sin(i * 11.7 + t);
      ellipse(c, x, y, 0.55 + i % 3 * 0.5, 0.8, '#fff6bb');
    }
    c.globalAlpha = 1;
  }

  function title(planet, dt) {
    skyTime += reduced.matches ? 0 : dt;
    const t = skyTime;
    const portrait = w < h * 0.93;
    const s = Math.min(h, w * 0.7);
    sky(planet, 0, 0, null);
    function float(name, x, y, size, tilt, phase, near = false, flip = false) {
      const bob = Math.sin(t * 0.72 + phase);
      const sway = Math.sin(t * 0.41 + phase);
      if (!near) c.globalAlpha = 0.86;
      sprite(name, x * w + s * 0.012 * sway, y * h + s * 0.018 * bob, size * s, tilt + 0.06 * sway, flip);
      c.globalAlpha = 1;
    }
    if (portrait) {
      float('truck', 0.86, 0.38, 0.35, -0.25, 0.4);
      float('lake', 0.16, 0.61, 0.54, 0.07, 5);
      float('hay', 0.105, 0.32, 0.12, -0.33, 3);
      float('cow', 0.335, 0.455, 0.76, 0.15, 2.1, true, true);
      float('ranger', 0.765, 0.54, 0.43, -0.25, 4, true, true);
    } else {
      float('hay', 0.14, 0.23, 0.08, -0.43, 3);
      float('truck', 0.885, 0.355, 0.235, -0.22, 0.4);
      float('milk', 0.275, 0.705, 0.055, -0.57, 5);
      float('lake', 0.085, 0.77, 0.39, 0.04, 5);
      float('cow', 0.166, 0.477, Math.min(0.49, 0.302 * w / s), 0.13, 2.1, true, true);
      float('ranger', 0.788, 0.66, 0.294, -0.27, 4, true, true);
    }
    motes(t);
  }

  const screenX = x => w / 2 + across(x, cameraX) * scale;
  const screenY = y => ground - y * scale;

  function field(planet, night) {
    if (ground > h + scale * 6) return;
    const buildingScale = scale * 0.56;
    const width = 50 * buildingScale;
    const origin = ((-cameraX * buildingScale + w / 2) % width) - width;
    for (let x = origin; x < w; x += width) {
      const y = ground - scale * 0.5;
      if (planet.id === 'vesper') {
        sprite('pine', x + width * 0.76, y, 6.4 * buildingScale, 0, false, 1);
        sprite('pine', x + width * 0.65, y, 4.8 * buildingScale, 0, true, 1);
      }
      sprite('barn', x + width * 0.13, y, 6.8 * buildingScale, 0, false, 1);
      sprite('mill', x + width * 0.248, y, 3.4 * buildingScale, 0, false, 1);
    }
    const strip = art[planet.terrain];
    const length = scale * 30;
    const edge = ground - scale * 0.86;
    for (let i = Math.floor((cameraX - w / 2 / scale) / 30), x = w / 2 + i * length - cameraX * scale;
      x < w; i++, x += length) {
      c.save();
      c.translate(x, edge);
      if (i % 2) { c.translate(length, 0); c.scale(-1, 1); }
      c.drawImage(strip, -0.5, 0, length + 1, Math.max(6 * scale, h - edge + 1));
      c.restore();
    }
    if (night) {
      c.globalAlpha = 0.63 * night;
      const shade = c.createLinearGradient(0, edge - 4 * scale, 0, ground);
      shade.addColorStop(0, '#09194000');
      shade.addColorStop(1, '#061635');
      c.fillStyle = shade;
      c.fillRect(0, edge - 4 * scale, w, h);
      c.globalAlpha = 1;
    }
  }

  function danger(body, x, y, targeted) {
    const radius = body.radius * scale;
    const top = Math.max(0, y);
    const bottom = Math.min(ground + 6, h);
    const color = targeted ? '#ff3227' : '#ed4a27';
    const grad = c.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, color + '14');
    grad.addColorStop(1, color + (targeted ? 'b0' : '66'));
    c.fillStyle = grad;
    c.fillRect(x - radius, top, 2 * radius, bottom - top);
    c.save();
    c.setLineDash([7, 6]);
    c.beginPath();
    for (const edge of [x - radius, x + radius]) {
      c.moveTo(edge, top);
      c.lineTo(edge, bottom);
    }
    c.strokeStyle = targeted ? '#8b2217' : '#962b17be';
    c.lineWidth = targeted ? 4 : 3;
    c.stroke();
    c.strokeStyle = targeted ? '#fff1b7' : '#ffcb88';
    c.lineWidth = targeted ? 2 : 1.2;
    c.stroke();
    c.restore();
    if (targeted) {
      const step = Math.min(radius * 0.48, 14);
      c.fillStyle = '#ffe69e';
      c.beginPath();
      c.moveTo(x - step, top + 10);
      c.lineTo(x, top + step + 10);
      c.lineTo(x + step, top + 10);
      c.lineTo(x + step, top + 17);
      c.lineTo(x, top + step + 17);
      c.lineTo(x - step, top + 17);
      c.fill();
    }
    c.fillStyle = color;
    c.fillRect(x - radius, bottom - 5, radius * 2, 5);
    for (let p = -radius + 3; p < radius - 8; p += 13) {
      c.beginPath();
      c.moveTo(x + p, bottom - 7);
      c.lineTo(x + p + 5, bottom - 14);
      c.lineTo(x + p + 10, bottom - 14);
      c.lineTo(x + p + 5, bottom - 7);
      c.fill();
    }
  }

  function objects(round, night) {
    const atRisk = round.phase === 'dawn' && round.hazard;
    for (const body of round.bodies) {
      const { x, y, width, kind, tilt } = body;
      const px = screenX(x), py = screenY(y);
      const size = scale * width;
      if (px < -size || px > w + size) continue;
      const height = size * art[kind].height / art[kind].width;
      const contact = 1 / (1 + y * 0.45);
      c.globalAlpha = 0.65 * contact;
      ellipse(c, px - size * 0.1, ground, size * 0.64, size * 0.055, '#100b13');
      c.globalAlpha = 1;
      if (body.radius && round.phase === 'dawn') danger(body, px, py, body === atRisk);
      const center = py - height * (kind === 'lake' ? 0.31 : 0.46);
      sprite(kind, px, center, size, tilt);
      if (night && kind === 'truck') {
        c.globalAlpha = night;
        glow(c, px - size * 0.42, center, size * 0.26, '#ffcb71a8');
        c.globalAlpha = 1;
      }
      if (kind === 'lake' && y > 1 && !reduced.matches) {
        for (let i = 0; i < 14; i++) {
          const u = (i * 0.73 + skyTime * 0.5) % 1;
          const dx = Math.sin(i * 11) * size * 0.39;
          c.globalAlpha = 1 - u;
          ellipse(c, px + dx, center + height * 0.23 + dx * tilt + u * u * scale * 1.8,
            scale * 0.043, scale * 0.082, '#a8faff');
        }
        c.globalAlpha = 1;
      }
    }
  }

  function treasure(round) {
    for (const gem of round.loot) {
      if (gem.height === undefined || gem.until > round.t) continue;
      const x = screenX(gem.x), y = screenY(gem.height);
      if (x < -45 || x > w + 45 || y < -40 || y > h + 40) continue;
      const oscillation = reduced.matches ? 0 : Math.sin(2.7 * skyTime + gem.x * 3);
      const size = Math.max(15, scale * 0.53) * (gem.value >= 40 ? 3.6 : 2.6);
      const width = size * (0.9 + 0.1 * oscillation);
      c.drawImage(gems[gem.value], x - width / 2, y - size / 2, width, size);
    }
  }

  function player(round, dt) {
    const x = screenX(round.x), y = screenY(round.y);
    const flying = round.y > 0 || round.vy > 0;
    const name = flying ? 'ranger' : 'boots';
    const height = Math.max(34, scale * 1.92);
    const width = height * art[name].width / art[name].height;
    const sign = round.facing;
    const angle = reduced.matches ? 0 : round.vx * 0.04;
    const bob = !flying && !reduced.matches ? Math.abs(Math.sin(round.x * 2.1)) * 0.1 * scale : 0;
    const center = y - height * 0.5 - bob;
    const nozzleX = -sign * width * 0.062, nozzleY = -height * 0.02;
    const jetX = x + Math.cos(angle) * nozzleX - Math.sin(angle) * nozzleY;
    const jetY = center + Math.sin(angle) * nozzleX + Math.cos(angle) * nozzleY;
    if (flying && round.airborne && !reduced.matches && dt) {
      exhaust.unshift({ x: round.x + (jetX - x) / scale, y: round.y + (y - jetY) / scale,
        direction: angle + sign * 0.23, age: 0 });
    }
    exhaust = exhaust.filter(p => (p.age += dt) < 0.52);
    for (const p of exhaust) {
      c.globalAlpha = (1 - p.age / 0.52) * 0.48;
      const r = scale * (0.13 + p.age * 0.3);
      ellipse(c, screenX(p.x - 4 * Math.sin(p.direction) * p.age),
        screenY(p.y - 4 * Math.cos(p.direction) * p.age), r, r, p.age < 0.1 ? '#a2feff' : '#ffebce');
    }
    c.globalAlpha = 1;
    if (round.y < 2) ellipse(c, x, ground, scale * 0.7, scale * 0.11, '#110f1ea3');
    if (flying && round.airborne) glow(c, jetX, jetY + scale * 0.25, scale * 0.6, '#67ebffdf');
    if (round.phase === 'dawn' && round.hazard) glow(c, x, center, height, '#fff6a688');
    sprite(name, x, center, width, angle, sign < 0);
  }

  function feedback(dt) {
    for (const e of effects) {
      const u = e.age / e.duration;
      const x = screenX(e.x), y = screenY(e.y);
      c.globalAlpha = 1 - u;
      if (e.type === 'pulse') {
        c.lineWidth = 1.5 + (1 - u) * 3;
        c.strokeStyle = '#aeffff';
        c.beginPath();
        c.arc(x, y, scale * reach * (1 - (1 - u) ** 3), 0, tau);
        c.stroke();
      } else {
        if (!reduced.matches) {
          for (let i = 0; i < 9; i++) {
            const theta = i * tau / 9;
            const dx = Math.cos(theta) * e.radius * scale * u;
            const dy = Math.sin(theta) * scale * u;
            const r = Math.max(0.6, (1 - u) * (e.points ? 2.4 : scale * 0.21));
            ellipse(c, x + dx, y + (e.points ? dy : -2 * Math.abs(dy) * (1 - u)), r, r, e.color);
          }
        }
        if (e.points) {
          c.font = '800 ' + clamp(scale * 0.55, 15, 23) + 'px Nunito, sans-serif';
          c.textAlign = 'center';
          c.lineWidth = 3;
          c.strokeStyle = '#091323';
          c.fillStyle = e.color;
          const top = y - scale * (0.6 + (reduced.matches ? 0 : u * 1.7));
          c.strokeText('+' + e.points, x, top);
          c.fillText('+' + e.points, x, top);
        }
      }
      e.age += dt;
    }
    effects = effects.filter(e => e.age < e.duration);
    c.globalAlpha = 1;
  }

  function game(round, dt) {
    // Preserve simulation time and crisp DOM labels on slower canvas implementations.
    if (dt > 0.028) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames >= 26 && canvas.width * canvas.height > 1000000) {
      pixelBudget = Math.max(950000, canvas.width * canvas.height * 0.7);
      slowFrames = 0;
      resize();
    }
    const { t, planet } = round;
    const night = smooth(lift + 2, 19, t) * (1 - smooth(40, dawn + 3, t));
    const morning = smooth(dawn - 3, dawn, t);
    skyTime += dt;
    const damping = reduced.matches ? 1 : 1 - Math.exp(-dt * 7);
    cameraX += (round.x + (reduced.matches ? 0 : round.vx * 0.33) - cameraX) * damping;
    cameraY += (round.y - cameraY) * damping;
    const anchor = h - clamp(h * 0.21, 66, 156);
    const close = Math.min(w / 14, Math.max(21, h / 18.5));
    const wide = Math.min(close, w / 18, (anchor - Math.min(90, h * 0.22)) / 19);
    scale = close + (wide - close) * morning;
    ground = anchor + Math.max(0, cameraY * scale - h * 0.31) * (1 - morning);
    sky(planet, night, cameraY / 17, -w * Math.sin(cameraX * 0.026) * 0.045);
    field(planet, night);
    objects(round, night);
    motes(skyTime);
    treasure(round);
    player(round, dt);
    feedback(dt);
  }

  function event(e) {
    if (e.type === 'catch' || e.type === 'pulse') {
      effects.push({ ...e, age: 0, duration: e.points ? 0.73 : 0.48, radius: 1.15, color: lights[e.value] });
    }
    if (e.type === 'impact') {
      effects.push({ x: e.body.x, y: 0, radius: e.body.width, age: 0, duration: 0.56,
        color: e.body.kind === 'lake' ? '#affaff' : '#f5ca90' });
    }
  }

  resize();
  return {
    resize, title, game, event,
    setArt(images) { art = images; },
    target(x, y) { return { x: cameraX + (x - w / 2) / scale, y: (ground - y) / scale - 0.9 }; },
    reset() { cameraX = cameraY = skyTime = 0; effects = []; exhaust = []; },
  };
}
