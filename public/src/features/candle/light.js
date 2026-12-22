import { DOME_RADIUS, height, inDome, sheltered, ledges, POUR_TIME } from './climb.js';

const TAU = 2 * Math.PI;
export const clamp = v => Math.max(0, Math.min(1, v));

export function oval(c, x, y, w, h, color) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, TAU);
  c.fillStyle = color;
  c.fill();
}

export function glow(c, x, y, r, color) {
  const bloom = c.createRadialGradient(x, y, 0, x, y, r);
  bloom.addColorStop(0, color);
  bloom.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = bloom;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

export function glint(c, x, y, r, color = '#ffe6a2') {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - r);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    c.quadraticCurveTo(x, y, x + r * Math.cos(a), y + r * Math.sin(a));
  }
  c.fill();
}

function gradient(c, x0, y0, x1, y1, colors) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

export function pose(s, time, end, reduced) {
  const walk = s.grounded && s.vx && !reduced ? Math.sin(time * 19) : 0;
  const spring = s.landed && !reduced ? clamp(1 - (s.time - s.landed) * 6) : 0;
  const h = height(s.wax) * (s.duck ? .57 : 1) - spring * 4;
  const gust = s.phase === 'blown' ? clamp(end * 4) : 0;
  const lean = (s.duck ? .22 : .09) * s.vx / 260 + (s.pour ? .14 : 0) - gust * .36;
  const bob = Math.abs(walk) * 3;
  const power = ['air', 'melted', 'blown'].includes(s.phase) ? clamp(1 - end * 3) :
    (.15 + .85 * s.air) * (sheltered(s) ? .75 : 1);
  const shimmer = reduced ? 1 : 1 + .04 * Math.sin(13 * time) + .022 * Math.cos(24 * time);
  const wick = h + 14;
  return {
    walk, h, lean, bob, power, shimmer, gust,
    x: s.x + wick * Math.sin(lean), y: -s.y - bob - wick * Math.cos(lean),
  };
}

function fire(c, p, time, wind) {
  const wave = Math.sin(time * 11) * 2 + Math.sin(time * 17) * 1.5;
  const tip = wave - wind * 11 - 29 * p.gust;
  c.save();
  c.translate(p.x, p.y);
  c.scale(.44 + p.power * .56, p.power * p.shimmer);
  glow(c, 0, -15, 82, '#ff861f9f');
  glow(c, 0, -15, 39, '#ffb02cea');
  c.fillStyle = gradient(c, 0, -38, 0, 3, ['#ff9a17', '#ffed75', '#fffedf', '#ffc467']);
  c.beginPath();
  c.moveTo(tip, -38);
  c.bezierCurveTo(tip + 1, -25, 13, -22, 11, -10);
  c.bezierCurveTo(9, 5, -11, 4, -11, -10);
  c.bezierCurveTo(-12, -22, tip - 5, -25, tip, -38);
  c.fill();
  c.beginPath();
  c.moveTo(tip * .45, -24);
  c.bezierCurveTo(1, -15, -12, -6, 0, 0);
  c.bezierCurveTo(10, -8, 4, -15, tip * .45, -24);
  c.fillStyle = '#fffff7';
  c.fill();
  c.restore();
}

function smoke(c, p, age) {
  c.save();
  c.translate(p.x, p.y);
  for (let i = 0; i < 24; i++) {
    const t = age - .16 - i / 35;
    if (t < 0 || t > 1) continue;
    const x = Math.sin(i * .68 + age * 7) * 11 * t - p.gust * 350 * t;
    c.globalAlpha = (1 - t) * .7;
    glow(c, x, -t * 119, 4 + t * 19, '#d9d8f973');
    if (i % 2 === 0) oval(c, x * 1.7, -t * (48 + 6 * i), 2, 1, '#ffab51');
  }
  c.restore();
}

export function drawCandle(c, img, s, p, time, end, reduced) {
  c.save();
  c.translate(s.x, -s.y - p.bob);
  c.rotate(p.lean);
  c.scale(s.facing, 1);
  const body = p.h;
  const scale = Math.min(.275, body / 198);
  const y = -body - 4;
  const foot = gradient(c, 0, -12, 0, 0, ['#ffd091', '#ce5934', '#752635']);
  for (const side of [-1, 1]) {
    const stride = side * p.walk;
    oval(c, side * 10 + stride * 6, -4 - (s.grounded ? 0 : side * 3), 8, 5.4, foot);
  }
  // Keep the wick and face intact as the striped lower section is consumed.
  const head = 154 * scale;
  const width = img.width * scale;
  c.drawImage(img, 0, 0, img.width, 196, -84 * scale, y - 42 * scale, width, head + 42 * scale);
  c.drawImage(img, 0, 196, img.width, img.height - 196, -84 * scale, y + head - .5, width, body - head + .5);
  if (!reduced && !sheltered(s) && p.power) {
    const t = (time * .73) % 1;
    const drop = y + body * (.14 + .91 * t);
    oval(c, -12, drop, 2.3, 4.2, '#fec38a');
    oval(c, -12.6, drop - .4, .7, 1.3, '#ffffdd');
  }
  c.restore();
  if (!reduced && end > 0 && end < 2 && s.phase !== 'won') smoke(c, p, end);
  if (p.power > 0) {
    fire(c, p, time, s.vx / 260);
    if (!reduced && p.power > .45) {
      for (let n = 0; n < 8; n++) {
        const t = (time * .79 + n / 8) % 1;
        const x = p.x + Math.sin(14 * n + t * 6) * (9 + t * 15) - t * s.vx * .23;
        c.globalAlpha = 1 - t;
        oval(c, x, p.y - t * 69 - 14, 1.3, 1.9, '#ffd16e');
      }
      c.globalAlpha = 1;
    }
  }
}

function airRing(c, air, unit) {
  const color = air < .32 ? '#ff876f' : '#99f7ff';
  c.save();
  c.scale(unit, unit);
  oval(c, 0, 0, 29, 29, '#140f2bea');
  c.beginPath();
  c.arc(0, 0, 26, 0, TAU);
  c.lineWidth = 4;
  c.strokeStyle = '#4e4563';
  c.stroke();
  c.beginPath();
  c.arc(0, 0, 26, -Math.PI / 2, TAU * air - Math.PI / 2);
  c.strokeStyle = color;
  c.stroke();
  c.textAlign = 'center';
  c.font = '800 11px SUSE, sans-serif';
  c.fillStyle = color;
  c.fillText('AIR', 0, -3);
  c.fillStyle = 'white';
  c.font = '800 15px SUSE, sans-serif';
  c.fillText(Math.ceil(air * 100) + '%', 0, 13);
  c.restore();
}

export function drawDome(c, floor, s, p, time, zoom) {
  const inside = sheltered(s) && floor === ledges[s.index];
  const fog = inside ? 1 - s.air : 0;
  const r = DOME_RADIUS;
  const beam = Math.max(-1, Math.min(1, (p.x - floor.dome) / 220));
  c.save();
  c.translate(floor.dome, -floor.y - 1);
  if (!inside && inDome(s) && floor === ledges[s.index]) {
    for (let i = 0; i < 14; i++) {
      const t = (i * .73 + time * .9) % 1;
      c.globalAlpha = Math.sin(t * Math.PI);
      const x = (i % 2 ? -1 : 1) * (69 + t * 27 + 4 * Math.sin(t * 8 + i));
      const y = -7 - t * 129;
      glow(c, x, y, 13, '#ff89308f');
      oval(c, x, y, 1.3, 3, '#ffbf54');
    }
    c.globalAlpha = 1;
  }
  const glass = new Path2D('M-92 0V-32C-92-142 92-142 92-32V0Q0 8-92 0Z');
  const rim = gradient(c, -r, -62, r, 0, ['#f5fbff', '#8ad5f2', '#fff6cb', '#90bcff', '#ffffff']);
  const knob = gradient(c, -15, -125, 15, -116, ['#ae733d', '#fff3ab', '#cc7339', '#70334c', '#e7b879']);
  oval(c, 0, -115, 9, 8, knob);
  oval(c, 0, -124, 14, 10, knob);
  oval(c, -4, -128, 5, 2.5, '#fff6d9');
  oval(c, 0, 1, 97, 6, '#150f263f');
  c.fillStyle = gradient(c, -r, -45, r, -45, ['#9eeaff78','#617cab5e','#a5c8dc26','#b7edff18','#7095d14d','#b8faff72']);
  c.fill(glass);
  c.save();
  c.clip(glass);
  c.fillStyle = gradient(c, 0, -120, 0, 0, ['#ecffff8a', '#9adbff1a', '#81aeee0b', '#4d76ab52']);
  c.fillRect(-r, -120, 2*r, 134);
  glow(c, beam * 80, -48, 60, '#ffd7752d');
  const reflection = Math.cos(time * 1.8) * 3;
  c.globalAlpha = (1 - Math.abs(beam)) * p.power;
  oval(c, beam * 76 + reflection, -81, 3.5, 8, '#ffedb9af');
  glow(c, beam * 76 + reflection, -81, 20, '#ffc052b6');
  c.globalAlpha = 1;
  c.translate(beam * 6, 0);
  c.fillStyle = '#ffffff91';
  c.fill(new Path2D('M-80-34Q-81-90-24-104Q-71-82-70-40Z'));
  c.fillStyle = '#dbf9ff61';
  c.fill(new Path2D('M-80-31L-70-37L-70-14L-80-11ZM-67-43Q-62-78-39-89Q-53-68-55-49ZM-67-40L-55-46L-55-23L-67-16Z'));
  c.fillStyle = '#fff8d772';
  c.fill(new Path2D('M78-18Q84-62 51-89Q88-68 85-15Z'));
  if (fog > 0) {
    c.globalAlpha = fog;
    c.fillStyle = gradient(c, 0, -110, 0, 6, ['#c2d4eef0', '#d8f4ff88', '#bfdef59f']);
    c.fillRect(-100, -120, 200, 130);
    for (let i = 0; i < 51; i++) {
      const x = (i * 59) % 173 - 86;
      const y = -112 + (i * 37) % 110 + fog * (i % 11);
      oval(c, x, y, 1.5, 1.8 + i % 3, '#46608a66');
      oval(c, x - .4, y - 1, .7, 1, '#fff');
    }
  }
  c.restore();
  c.strokeStyle = rim;
  c.lineWidth = 2;
  c.stroke(glass);
  c.lineWidth = 4;
  c.beginPath();
  c.ellipse(0, 0, 95, 5, 0, 0, TAU);
  c.stroke();
  c.lineWidth = 1.1;
  c.strokeStyle = '#575477';
  c.stroke();
  glint(c, -60, -86, 6 + 3 * Math.sin(time * 3), '#ffffff');
  glint(c, 83, -5, 5 - Math.sin(time * 3));
  if (inside) {
    c.translate(0, -154);
    airRing(c, s.air, Math.max(1, .88 / zoom));
  } else if (!inDome(s) && s.x < floor.dome) {
    c.strokeStyle = '#afebffce';
    c.lineCap = 'round';
    c.lineWidth = 3;
    c.translate(0, -56 + Math.sin(time * 2) * 3);
    c.stroke(new Path2D('M-11 0L0 10L11 0M-11 -11L0-1L11-11'));
  }
  c.restore();
}

export function drawPour(c, img, s, p) {
  const { block, start, y } = s.pour;
  const t = clamp((s.time - start) / POUR_TIME);
  const x = (block.left + block.right) / 2;
  const growth = clamp((t - .35) / .65);
  const h = 60 * (1 - (1 - growth) ** 2);
  glow(c, x, -y - h / 2, 70, '#ff9d3263');
  if (growth) c.drawImage(img, block.left - 3, -y - h + 2, 92, h);
  const from = 16 + p.x;
  for (let i = 0; i < 20; i++) {
    const t0 = t * 2.45 - .072 * i;
    if (t0 < 0 || t0 > 1) continue;
    const dx = from + t0 * (x - from);
    const dy = (p.y + 20) * (1 - t0) + t0 * (-y - h) - 160 * t0 * (1 - t0);
    oval(c, dx, dy, 6, 6, '#ffb543');
    oval(c, dx, dy - 2, 4, 3, '#fff7a1');
  }
}
