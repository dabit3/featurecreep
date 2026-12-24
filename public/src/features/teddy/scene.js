import { at, clamp, ease, LENGTH } from './machine.js';
import { drawChute } from './chute.js';
import { drawRail, drawClaw } from './claw.js';

export async function loadArt() {
  const names = ['diner', 'pier', 'mall', 'watch', 'pile', 'honey', 'caught', 'surprise',
    'hang', 'soar', 'backseat', 'ride'];
  const art = {};
  await Promise.all(names.map(async name => {
    const image = new Image();
    image.src = new URL(`./art/${name}.webp`, import.meta.url);
    await image.decode();
    art[name] = image;
  }));
  return art;
}

function glow(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function sparkle(ctx, x, y, size, color) {
  if (size < 1) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -1.2);
  for (let i = 0; i < 4; ++i) {
    ctx.quadraticCurveTo(.08, -.06, 1.2, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}

function burst(ctx, x, y, t, color) {
  if (t > .62) return;
  for (let i = 0; i < 11; ++i) {
    const a = 2 * Math.PI * i / 11;
    const r = 12 + (44 + i % 3 * 25) * ease(t * 2.5);
    sparkle(ctx, x + r * Math.cos(a), y + r * Math.sin(a) + 44 * t * t,
      11 * Math.sin(Math.PI * t / .62), color);
  }
}

function guide(ctx, m, show) {
  const { shot, phase } = m;
  if (!shot || phase === 'drop' || (phase === 'swing' && !show)) return;
  const miss = phase === 'miss' || phase === 'bounce';
  const clear = shot.hit === 'chute';
  const ink = clear ? '#83ffcf' : miss ? '#ff9980' : '#ffe79d';
  const end = at(shot, shot.time);
  const count = Math.max(4, Math.ceil((Math.abs(shot.x - end.x) + Math.abs(shot.y - end.y)) / 21));
  ctx.save();
  ctx.strokeStyle = '#411127cf';
  ctx.lineWidth = 2.5;
  ctx.fillStyle = ink;
  for (let i = 1; i < count; ++i) {
    const { x, y } = at(shot, shot.time * i / count);
    ctx.beginPath();
    ctx.arc(x, y, 4.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fill();
  }
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (miss) {
    ctx.moveTo(end.x - 9, end.y - 9);
    ctx.lineTo(end.x + 9, end.y + 9);
    ctx.moveTo(end.x - 9, end.y + 9);
    ctx.lineTo(end.x + 9, end.y - 9);
  } else {
    ctx.arc(end.x, end.y, 11, 0, Math.PI * 2);
  }
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.restore();
}

function bear(ctx, art, m, clock, reduced) {
  const { phase, t, x, y } = m;
  ctx.save();
  ctx.translate(x, y);
  if (phase === 'swing') {
    // The paw pad in the hanging pose is at (415, 34); rotate around it, not the belly.
    const scale = LENGTH / Math.hypot(159, 231);
    ctx.translate(-LENGTH * Math.sin(m.angle), -LENGTH * Math.cos(m.angle));
    ctx.rotate(-m.angle - Math.atan2(159, 231));
    ctx.scale(scale, scale);
    ctx.drawImage(art.hang, -415, -34);
  } else {
    let pose = art.honey;
    let size = 216;
    if (phase === 'ready' && !reduced) {
      const breath = Math.sin(clock * 2.6);
      ctx.translate(0, breath * 2);
      ctx.scale(1 - breath * .008, 1 + breath * .013);
      ctx.rotate(.025 * Math.sin(clock * 1.7));
      if (clock % 6 > 5.72) pose = art.caught;
    } else if (phase === 'lower' && t > .96) {
      pose = art.caught;
      const squeeze = reduced ? 0 : Math.sin(Math.PI * clamp((t - .96) / .24));
      ctx.scale(1 + .06 * squeeze, 1 - .09 * squeeze);
    } else if (phase === 'lift') {
      pose = t < .16 ? art.caught : art.honey;
    } else if (phase === 'opening') {
      pose = art.surprise;
      if (!reduced) ctx.rotate(-.08 * ease(t / .2));
    } else if (phase === 'flight' || phase === 'drop') {
      pose = m.shot.hit === 'chute' ? art.soar : art.surprise;
      if (!reduced) ctx.rotate(phase === 'flight' ? .32 * ease(t * 4) : .32 + .55 * ease(t * 2));
      if (phase === 'drop') size -= 40 * ease(t * 3);
    } else if (phase === 'bounce' || phase === 'miss') {
      pose = phase === 'miss' ? art.surprise : art.caught;
      if (!reduced) {
        ctx.rotate(-.22 * (phase === 'bounce' ? ease(t * 5) : 1));
        if (phase === 'miss') {
          const sink = Math.sin(Math.PI * clamp(t * 3));
          ctx.translate(0, 11 * sink);
          ctx.scale(1 + .08 * sink, 1 - .12 * sink);
        }
      }
    }
    ctx.drawImage(pose, -size / 2, -size / 2, size, size);
  }
  ctx.restore();
}

function reflection(ctx, w, h, clock, reduced) {
  const pane = ctx.createLinearGradient(0, 0, w, 0);
  pane.addColorStop(0, '#ff654e7d');
  pane.addColorStop(.023, '#ffb66b0f');
  pane.addColorStop(.11, '#ffba8500');
  pane.addColorStop(.81, '#ec869900');
  pane.addColorStop(.99, '#82dcff1c');
  pane.addColorStop(1, '#78fafe6e');
  ctx.fillStyle = pane;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.transform(1, 0, -.38, 1, .02 * w, 0);
  for (const [start, width, opacity] of [[.11,.06,.045],[.18,.015,.06],[.88,.12,.04],[1.03,.026,.07]]) {
    ctx.fillStyle = `rgba(255,248,216,${opacity})`;
    ctx.fillRect(start * w, 0, width * w, h);
  }
  ctx.restore();
  if (reduced) return;
  for (let i = 1; i < 21; ++i) {
    const x = w * ((i * .618) % 1);
    const y = (h * i * .391 - clock * (2 + i % 5) % h + h) % h;
    ctx.fillStyle = `rgba(255,226,178,${.19 + .17 * Math.sin(i + clock)})`;
    ctx.beginPath();
    ctx.arc(x, y, 1 + i % 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function car(ctx, art, w, h, time, reduced) {
  const portrait = w / h < 1.1;
  const frame = portrait ? art.ride : art.backseat;
  const scale = Math.max(w / frame.width, h / frame.height);
  const width = frame.width * scale;
  const height = frame.height * scale;
  ctx.drawImage(frame, (w - width) / 2, (h - height) * (portrait ? .37 : .32), width, height);
  if (!reduced) {
    const lane = (time / 5) % 1;
    glow(ctx, (1.4 * lane - .2) * w, .23 * h, .24 * w, .61 * h, '#ffb35b30');
    ctx.fillStyle = `rgba(255,218,165,${1 - ease(time / .47)})`;
    ctx.fillRect(0, 0, w, h);
  }
}

function apron(ctx, w, floor, h) {
  const band = ctx.createLinearGradient(0, floor, 0, h);
  band.addColorStop(0, '#390e22');
  band.addColorStop(.22, '#6c1530');
  band.addColorStop(1, '#400d21');
  ctx.fillStyle = band;
  ctx.fillRect(0, floor, w, h - floor);
  for (let y = 0; y < h - floor; y += 58) {
    for (let x = (y % 116) + 32; x < w; x += 116) {
      sparkle(ctx, x, floor + y + 36, 12, '#ffca8531');
    }
  }
  const rim = ctx.createLinearGradient(0, floor, 0, floor + 24);
  rim.addColorStop(0, '#410f29');
  rim.addColorStop(.23, '#ff986d');
  rim.addColorStop(.4, '#ffdd89');
  rim.addColorStop(.49, '#f78b42');
  rim.addColorStop(.54, '#990e2d');
  rim.addColorStop(1, '#2c0e1b');
  ctx.fillStyle = rim;
  ctx.fillRect(0, floor, w, 24);
}

export function stage(canvas, art) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const room = document.createElement('canvas');
  const backdrop = room.getContext('2d', { alpha: false });
  let roomCabinet, watching;
  let w, h, offset, rise, floor, roomW, roomY, coinX;
  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio, 2, 2000 / width, 1900 / height);
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    room.width = canvas.width;
    room.height = canvas.height;
    roomCabinet = null;
    const aspect = width / height;
    w = aspect < 1.25 ? 860 : 1200;
    h = Math.max(600, w / aspect);
    offset = 1200 - w;
    floor = aspect < 1.25 ? Math.max(600, h - 316) : h;
    rise = floor - 600;
    roomW = Math.max(w, floor * 1.5);
    roomY = offset ? -floor * .08 : Math.min(0, (floor - roomW * 2 / 3) * .7);
    coinX = offset ? w + roomW * .032 - roomW * .123 : roomW * .123;
  }
  resize();
  for (const lit of [false, true]) {
    drawChute(ctx, 935, 425, 0, lit, false);
    drawChute(ctx, 935, 425, 0, lit, true);
  }

  // Flatten the room and pile once at display resolution after the coin goes in.
  function drawRoom(c, watch) {
    if (roomCabinet === c && watching === watch) return;
    roomCabinet = c;
    watching = watch;
    backdrop.setTransform(room.width / w, 0, 0, room.height / h, 0, 0);
    backdrop.fillStyle = '#341324';
    backdrop.fillRect(0, 0, w, h);
    backdrop.save();
    if (offset) {
      backdrop.translate(w + roomW * .032, 0);
      backdrop.scale(-1, 1);
    }
    backdrop.drawImage(art[c.art], 0, roomY, roomW, roomW * 2 / 3);
    if (watch) {
      backdrop.globalAlpha = watch;
      backdrop.drawImage(art.watch, 0, roomY, roomW * 672 / 1536, roomW * 2 / 3);
    }
    backdrop.restore();
    backdrop.translate(-offset, 0);
    const width = c.wall + 72;
    backdrop.drawImage(art.pile, -48, floor - 258, width, width * art.pile.height / art.pile.width);
    drawRail(backdrop);
  }

  function draw(m, clock, show, reduced) {
    const { cabinet: c, phase, t } = m;
    const clear = m.shot?.hit === 'chute' && (show || phase !== 'swing');
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    if (phase === 'won') {
      car(ctx, art, w, h, t, reduced);
      return;
    }

    drawRoom(c, phase === 'ready' ? 0 : phase === 'lower' ? ease(t * 3.5) : 1);
    ctx.drawImage(room, 0, 0, w, h);
    if (!reduced && phase === 'ready') {
      sparkle(ctx, coinX, roomY + roomW * .378, 6 + 9 * Math.sin(clock * 3.4), '#fffbb5');
    }
    ctx.save();
    ctx.translate(-offset, 0);
    glow(ctx, m.x, floor - 64, 120, 40, m.y < 365 ? '#3f0f2845' : '#3f0f28bd');
    const light = phase === 'opening' ? 'catch' :
      phase === 'swing' && clear ? 'held' : m.reason ? 'slip' : 'idle';
    const bob = !reduced && phase === 'ready' ? 5 * Math.sin(clock * 2) : 0;
    const lead = phase === 'ready' ? 1 : phase === 'lower' ? 1 - ease((t - .26) / .7) : 0;
    const clawY = m.clawY + rise * (1 - lead * .55) + bob;
    drawClaw(ctx, m.clawX, clawY, m.open, light, false);
    ctx.save();
    ctx.translate(0, rise);
    const flap = phase === 'drop' ? ease((t - .2) / .22) * (1 - ease((t - .56) / .26)) : 0;
    drawChute(ctx, c.wall, c.lip, flap, clear, false);
    guide(ctx, m, show);
    if (phase !== 'swing') bear(ctx, art, m, clock, reduced);
    ctx.restore();
    drawClaw(ctx, m.clawX, clawY, m.open, light, true);
    ctx.translate(0, rise);
    if (phase === 'swing') bear(ctx, art, m, clock, reduced);
    if (phase === 'opening') {
      const x = m.clawX + 106, y = m.clawY + 78;
      const pulse = reduced ? 0 : Math.sin(t * 12);
      glow(ctx, x, y, 56, 56, '#ffbc4099');
      ctx.strokeStyle = '#fff2aa';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, 27 + 3 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawChute(ctx, c.wall, c.lip, flap, clear, true);
    if (!reduced) {
      if (phase === 'opening') burst(ctx, m.clawX - 89, m.clawY + 70, t, '#ffdc8c');
      if (phase === 'swing') burst(ctx, m.clawX + 106, m.clawY + 78, t, '#fffbd7');
      if (phase === 'bounce' || phase === 'drop') {
        burst(ctx, m.contact.x, m.contact.y + 42, t, clear ? '#9bffdc' : '#ffd3a7');
      }
    }
    ctx.restore();
    reflection(ctx, w, h, clock, reduced);
    if (h > floor) apron(ctx, w, floor, h);
    if (phase === 'drop' && t > .58 && !reduced) {
      ctx.fillStyle = `rgba(255,218,165,${ease((t - .58) / .3)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
  return { draw, resize };
}
