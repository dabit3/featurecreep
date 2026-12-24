import { clamp, exit, laser, sight, sounds, wings } from './heist.js';

const heights = { statue: 188, muse: 173, clock: 91, gramophone: 116, cat: 76, rope: 60, alarm: 88, diamond: 146 };
const mint = '#77ffe0';
const gold = '#ffe6a2';
const red = '#ff6157';
const tau = Math.PI * 2;

export function artUrl(name) {
  return new URL('./art/' + name + '.webp', import.meta.url).href;
}

export async function createMuseum(canvas, reduced) {
  const art = {};
  const names = ['hall', 'gallery', 'rotunda', 'statue', 'cat', 'gramophone', 'alarm', 'clock', 'rope',
    'vitrine', 'empty', 'thief', 'thief-walk', 'thief-step', 'thief-reach',
    'guard', 'guard-walk', 'guard-step', 'guard-frisk', 'guard-pat', 'guard-happy'];
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = artUrl(name);
    await image.decode();
    art[name] = image;
  }));
  const ctx = canvas.getContext('2d', { alpha: false });
  const rings = [];
  let w, h, sx, sy, unit, scale, textSize;

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    sx = w / 1000;
    sy = h / 600;
    unit = Math.min(w / 735, h / 493, Math.sqrt(sx * sy) * 1.1);
    textSize = clamp(16 * unit, 11, 24);
    scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = 'high';
  }

  function place(button, o) {
    const top = o === exit ? exit.y * sy - button.firstChild.offsetHeight / 2 : o.y * sy - heights[o.id] * unit - button.firstChild.offsetHeight - 4;
    const half = button.offsetWidth / 2 + 3;
    button.style.left = clamp(o.x * sx, half, w - half) + 'px';
    button.style.top = (Math.max(3, top) + button.offsetHeight) + 'px';
  }

  function hit(event, game) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const object = game.objects.find(o => {
      const height = heights[o.id] * unit;
      const image = art[o.id === 'diamond' ? 'vitrine' : o.id === 'muse' ? 'statue' : o.id];
      return Math.abs(x - o.x * sx) < Math.max(20, height * image.width / image.height / 2) &&
        y > o.y * sy - height && y < o.y * sy + 8;
    });
    if (object) return game.walk(object, object);
    if (Math.abs(x - exit.x * sx) < Math.max(24, 49 * unit) && Math.abs(y - exit.y * sy) < 38 * unit) {
      return game.walk(exit, exit);
    }
    if (Math.abs(x - game.player.x * sx) < 38 * unit && Math.abs(y - game.player.y * sy + 52 * unit) < 60 * unit) {
      return game.interact(game.player);
    }
    game.walk({ x: x / sx, y: y / sy });
  }

  function oval(x, y, width, height, fill, stroke, weight = 1.5) {
    ctx.beginPath();
    ctx.ellipse(x, y, width, height, 0, 0, tau);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = weight;
      ctx.stroke();
    }
  }

  function glow(x, y, radius, color, squash = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, squash);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color.slice(0, 7) + '00');
    ctx.fillStyle = gradient;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function bubble(x, y, text, color, back = '#051619e8') {
    ctx.font = '700 ' + textSize + 'px "Museum Outfit", sans-serif';
    const width = ctx.measureText(text).width + textSize * 1.25;
    x = clamp(x, width / 2 + 3, w - width / 2 - 3);
    y = clamp(y, textSize, h - textSize);
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - textSize * .85, width, textSize * 1.7, textSize * .45);
    ctx.fillStyle = back;
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function sprite(name, x, y, height, face = 1, bob = 0, tilt = 0) {
    const image = art[name];
    const width = height * image.width / image.height;
    ctx.save();
    ctx.translate(x, y - bob);
    ctx.scale(face, 1);
    ctx.rotate(tilt);
    ctx.save();
    ctx.scale(1, -.4);
    ctx.globalAlpha = .14;
    ctx.drawImage(image, -width / 2, -height, width, height);
    ctx.restore();
    glow(0, 0, width * .66, '#000000f5', .34);
    oval(0, 0, width * .36, height * .058, '#05050880');
    ctx.drawImage(image, -width / 2, -height, width, height);
    ctx.restore();
  }

  function room(game, t) {
    const image = art[wings[game.index].room];
    const width = Math.max(w, h * 1.36);
    ctx.drawImage(image, (w - width) / 2, 0, width, h);
    ctx.fillStyle = '#02141738';
    ctx.fillRect(0, 0, w, h);
    const color = game.carrying ? mint : gold;
    const x = exit.x * sx;
    const y = exit.y * sy;
    glow(x, y, 78 * unit, color + '6a', .65);
    oval(x, y, 55 * unit, 27 * unit, '#051c1abf', color);
    oval(x, y, 49 * unit, 22 * unit, null, color + '9a', 1);
    if (game.items.alarm) {
      const safe = game.items.alarm.sound === 'Purr';
      const beam = safe ? '#61ffdf' : red;
      const lx = laser * sx;
      const light = ctx.createLinearGradient(lx - 20 * unit, 0, lx + 20 * unit, 0);
      light.addColorStop(0, beam + '00');
      light.addColorStop(.5, beam + '99');
      light.addColorStop(1, beam + '00');
      ctx.fillStyle = light;
      ctx.fillRect(lx - 20 * unit, 183 * sy, 40 * unit, 382 * sy);
      ctx.lineWidth = Math.max(1.6, 2.2 * unit);
      ctx.strokeStyle = safe ? '#caffef' : '#ffb39f';
      if (safe) ctx.setLineDash([7 * unit, 10 * unit]);
      ctx.beginPath();
      ctx.moveTo(lx, 183 * sy);
      ctx.lineTo(lx, 565 * sy);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const point of [183, 565]) {
        oval(lx, point * sy, 12 * unit, 6 * unit, '#312322', gold);
        glow(lx, point * sy, 24 * unit, beam);
        oval(lx, point * sy, 5 * unit, 3 * unit, '#fff5e1');
      }
      glow(lx, (374 + 187 * Math.sin(t * 1.55)) * sy, 15 * unit, '#fff2b7');
    }
    for (const g of game.guards) {
      if (g.mode !== 'patrol' && g.mode !== 'investigate') continue;
      ctx.save();
      ctx.scale(sx, sy);
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      const beam = ctx.createRadialGradient(0, 0, 0, 0, 0, sight.length);
      const color = g.exposure > .08 ? red : '#ffe197';
      beam.addColorStop(0, color + 'df');
      beam.addColorStop(.86, color + '38');
      beam.addColorStop(1, color + '1f');
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, sight.length, -sight.angle, sight.angle);
      ctx.closePath();
      ctx.fillStyle = beam;
      ctx.fill();
      ctx.strokeStyle = color + '80';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
    if (game.path.length) {
      ctx.beginPath();
      ctx.moveTo(game.player.x * sx, game.player.y * sy);
      for (const o of game.path) ctx.lineTo(o.x * sx, o.y * sy);
      ctx.strokeStyle = '#a2fff3bf';
      ctx.lineWidth = Math.max(2, unit * 3);
      ctx.setLineDash([3 * unit, 9 * unit]);
      ctx.stroke();
      ctx.setLineDash([]);
      const goal = game.path.at(-1);
      oval(goal.x * sx, goal.y * sy, 21 * unit, 10 * unit, '#40ffd336', mint);
    }
  }

  function exhibit(o, game, t) {
    const x = o.x * sx;
    const y = o.y * sy;
    const height = heights[o.id] * unit;
    const warm = o.id === 'statue' || o.id === 'muse';
    const gem = o.id === 'diamond';
    const name = warm ? 'statue' : gem ? (game.carrying ? 'empty' : 'vitrine') : o.id;
    if (warm || gem) {
      const light = warm ? '#ffe294' : '#59e7ff';
      const pool = ctx.createLinearGradient(0, 0, 0, y);
      pool.addColorStop(0, light + '00');
      pool.addColorStop(.85, light + '23');
      pool.addColorStop(1, light + '44');
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.moveTo(x - unit * 26, 0);
      ctx.lineTo(x + unit * 26, 0);
      ctx.lineTo(x + unit * 77, y);
      ctx.lineTo(x - unit * 77, y);
      ctx.fill();
      glow(x, y, 108 * unit, light + 'bf', .48);
      oval(x, y, 77 * unit, 31 * unit, light + '24');
    }
    sprite(name, x, y, height, 1, 0, o.id === 'cat' ? .016 * Math.sin(t * 2.6) : 0);
    if (gem && !game.carrying) {
      glow(x, y - height * .66, height * .49, '#54eaff69');
      if (game.sleeping) bubble(x + height * .29, y - height * .78, 'Zzz', sounds.Lullaby);
    }
    if (o.id === 'alarm') {
      glow(x, y - height * .65, 66 * unit, (o.sound === 'Purr' ? mint : red) + '85');
    }
  }

  function actor(a, game, t) {
    const x = a.x * sx;
    const y = a.y * sy;
    const thief = a === game.player;
    const frisk = a.mode === 'frisk';
    const nap = a.mode === 'doze';
    const walk = thief ? a.moving : !frisk && !nap;
    const pace = reduced.matches || !walk ? 0 : a.stride / 11;
    const step = Math.sin(pace) > .38 ? '-step' : Math.sin(pace) < -.38 ? '-walk' : '';
    const pat = reduced.matches ? 0 : Math.sin(t * 13);
    const bob = unit * (4.5 * Math.abs(Math.sin(pace)) + (frisk ? 2 * pat : 0));
    if (thief) {
      glow(x, y, 66 * unit, '#49ffc287', .41);
      oval(x, y, 38 * unit, 15 * unit, '#12363177', mint, 2);
      const pose = game.reachTime ? 'thief-reach' : 'thief' + step;
      sprite(pose, x, y, 117 * unit, a.face, bob, Math.sin(pace) * .024);
      if (game.carrying) {
        const size = 48 * unit;
        const glass = art.vitrine;
        glow(x, y - 128 * unit, 42 * unit, '#4ceaff');
        ctx.save();
        ctx.translate(x, y - 130 * unit);
        ctx.beginPath();
        ctx.moveTo(-size / 2, 0);
        ctx.lineTo(-size * .3, -size * .2);
        ctx.lineTo(size * .3, -size * .2);
        ctx.lineTo(size / 2, 0);
        ctx.lineTo(0, size * .45);
        ctx.clip();
        ctx.drawImage(glass, 29, 73, 181, 130, -size / 2, -size * .2, size, size * .68);
        ctx.restore();
      }
    } else {
      const happy = nap || a.smile > 0 && a.mode !== 'chase';
      const pose = happy ? 'guard-happy' : frisk ? (pat > 0 ? 'guard-pat' : 'guard-frisk') : 'guard' + step;
      sprite(pose, x, y, 136 * unit, a.face, bob, frisk ? pat * .05 : 0);
      if (frisk && !happy) {
        const o = game.items[a.heard.source];
        const color = sounds[a.heard.sound];
        const ankleX = o.x * sx + 36 * unit;
        const ankleY = o.y * sy - 37 * unit;
        for (let i = 0; i < 3; i++) {
          const angle = i * .75 - 2.28;
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1.6, 3 * unit);
          ctx.beginPath();
          ctx.moveTo(ankleX + Math.cos(angle) * 12 * unit, ankleY + Math.sin(angle) * 12 * unit);
          ctx.lineTo(ankleX + Math.cos(angle) * (23 + pat * 6) * unit, ankleY + Math.sin(angle) * (23 + pat * 6) * unit);
          ctx.stroke();
        }
      } else if (!happy) {
        glow(x + a.face * 63 * unit, y - unit * 65 - bob, 34 * unit, '#ffe9b0da');
      }
    }
  }

  function draw(game, dt) {
    if (!w || !h) return;
    const t = reduced.matches ? 0 : game.time;
    room(game, t);
    for (const pulse of rings) {
      pulse.age += dt;
      const life = pulse.age / pulse.duration;
      const color = sounds[pulse.sound] || red;
      for (let i = 0; i < 3; i++) {
        const amount = reduced.matches ? .2 + i * .1 : life - i * .105;
        if (amount < 0) continue;
        ctx.globalAlpha = Math.max(0, 1 - life);
        const radius = (pulse.loud ? w * .87 : 153 * unit) * amount + 19 * unit;
        oval(pulse.x * sx, pulse.y * sy, radius, radius * .51, null, color, Math.max(1.7, 3.5 * unit));
      }
      ctx.globalAlpha = 1;
    }
    const scene = [...game.objects, ...game.guards, game.player].sort((a, b) => a.y - b.y);
    for (const item of scene) {
      if (item.id && item !== game.player) exhibit(item, game, t);
      else actor(item, game, t);
    }
    for (const pulse of rings) {
      const progress = pulse.age / pulse.duration;
      if (progress > .9) continue;
      const x = pulse.x * sx;
      const y = pulse.y * sy;
      const shift = reduced.matches ? 0 : 22 * unit * progress;
      const color = sounds[pulse.sound] || red;
      bubble(x, y + 19 * unit + shift, pulse.text, color);
    }
    while (rings.length && rings[0].age > rings[0].duration) rings.shift();
    for (const g of game.guards) {
      if (!g.reaction) continue;
      const frisk = g.mode === 'frisk';
      const x = g.x * sx + (frisk ? 57 : 0) * unit;
      const y = g.y * sy - (frisk ? 134 : 149) * unit;
      bubble(x, y, g.reaction, '#231a13', g.mode === 'chase' ? '#ff8974' : '#fff3ce');
    }
    if (game.phase === 'alert' || game.phase === 'caught') {
      ctx.strokeStyle = '#ff55498a';
      ctx.lineWidth = 16;
      ctx.strokeRect(0, 0, w, h);
    }
  }
  return {
    draw, resize, place, hit,
    clear() { rings.length = 0; },
    ring({ source, sound, text, loud }) {
      rings.push({ x: source.x, y: source.y, age: 0, sound, text, loud, duration: loud ? 1.65 : 1.3 });
    },
  };
}
