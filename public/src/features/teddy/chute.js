// The two halves of the mouth straddle the bear. Only the clear wall changes height.
const scale = 1.5, pad = 18, width = 250 + pad * 2;
const mouths = [];
let hardware;

function plate(top, height, draw) {
  const image = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(width * scale, height * scale)
    : Object.assign(document.createElement('canvas'), {width: width * scale, height: height * scale});
  const c = image.getContext('2d');
  c.scale(scale, scale);
  c.translate(pad, -top);
  c.lineJoin = c.lineCap = 'round';
  function shade(g, colors) {
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  const h = (a, b, ...colors) => shade(c.createLinearGradient(a, 0, b, 0), colors);
  const v = (a, b, ...colors) => shade(c.createLinearGradient(0, a, 0, b), colors);
  function path(d, fill, stroke, weight = 1) {
    const p = typeof d === 'string' ? new Path2D(d) : d;
    if (fill) { c.fillStyle = fill; c.fill(p, 'evenodd'); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.stroke(p); }
  }
  function box(x, y, w, height, r, ...style) {
    const p = new Path2D();
    p.roundRect(x, y, w, height, r);
    path(p, ...style);
  }
  function glow(x, y, rx, ry, color) {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    box(-1, -1, 2, 2, 0, shade(c.createRadialGradient(0, 0, 0, 0, 0, 1), [color, color.slice(0, 7) + '00']));
    c.restore();
  }
  draw({c, h, v, path, box, glow});
  return image;
}

function mouth(lit, front) {
  return plate(-60, 210, ({c, h, v, path, box, glow}) => {
    const tube = new Path2D(front
      ? 'M5 0 Q1 11 17 11 H233 Q249 11 245 0'
      : 'M5 0 L25 -27 Q29 -33 41 -33 H209 Q221 -33 225 -27 L245 0');
    if (!front) {
      // Only the mouth is dark; the toy pile shows through the acrylic below.
      path('M5 0 L26 -31 H224 L245 0 L237 13 H13Z',
        v(-31, 14, '#267c7e', '#142036', '#0e0b22', '#110a1d'));
      box(27, 12, 196, 138, 0, v(12, 132, '#100c20e6', '#28163480', '#160d27dd'));
      path('M6 0 L28 -29 V150 H6Z', h(6, 29, '#f9a6cf72', '#4a254825', '#4d365f55'));
      path('M244 0 L222 -29 V150 H244Z', h(221, 244, '#23697f70', '#17224092', '#6ff9dc99'));
      path('M28 -23 V150 M222 -23 V150', null, v(-26, 115, '#aafffa99', '#78506700'), 1.5);
      glow(118, -29, 109, 21, lit ? '#49ffe4aa' : '#5bf6e54d');
      if (lit) glow(160, -20, 108, 39, '#30eddb7b');
    } else {
      // A pair of edge-on sheets flanking the clear window.
      box(2, 10, 246, 140, 4, h(1, 249, '#ffc4d848', '#ffeab809', '#87ecfe0b', '#8afbec38'));
      path('M3 3 L28 -28 V150 H3Z', h(3, 28, '#f789aea6', '#facce042', '#a2efe52e', '#b8edd585'));
      path('M3 4 V150 M247 4 V150', null, h(1, 249, '#ff898d', '#5fffd4'), 6);
      path('M2 6 V150 M249 6 V150 M27 -26 V150', null, v(0, 133, '#fffee2', '#bbfbff5e', '#ffdfed'), 1.5);
      path('M8 10 V150 M241 7 V150', null, '#311f45aa', 2);
      path('M28 15 H82 L30 110 V84 L61 15 M93 15 H99 L31 138 V125Z', v(15, 133, '#ffe3ec0b', '#ffe3ec23', '#ffe3ec03'));
      path('M238 22 L168 150 H129 L202 20Z', v(17, 149, '#b4fff918', '#9febf900'));
      path('M9 22 L24 4 V20 L9 38Z M9 44 L24 26 V30 L9 50Z', '#fff3ed91');
      box(3, 15, 244, 42, 0, v(15, 57, lit ? '#1affcc98' : '#1fccbb56', '#67ffe400'));
      glow(121, 10, 137, 50, lit ? '#69ffd559' : '#7debc80d');
      glow(19, 20, 34, 75, '#facdb948');
      glow(231, 28, 35, 83, lit ? '#63ffdf90' : '#58ffda46');
      glow(4, 52, 12, 34, '#ffb99dc4');
      path('M2 33 L3.4 50 L11 51 L3.4 52 L2 66 L1 52 L-5 51 L1 50Z', '#fff3d4c4');
    }
    // Rolled chrome channel, neon diffuser and its narrow specular line.
    for (let i = 1; i <= 8; ++i) {
      c.globalAlpha = i * (lit ? 0.021 : 0.006);
      path(tube, null, '#22ffd1', 39 - 3.5 * i);
    }
    c.globalAlpha = 1;
    c.translate(0, front ? 6 : 3);
    path(tube, null, '#17132b', front ? 12 : 9);
    path(tube, null, h(0, 250, '#e77791', '#fee4c0', '#4f3151', '#658d99', '#23485a', '#29888a', '#d3fff5'), front ? 8 : 6);
    c.translate(0, front ? -6 : -3);
    path(tube, null, h(0, 250, '#ffbcba', '#fff7cd', '#6dffff', '#c9ffe7'), front ? 11 : 8);
    path(tube, null, lit ? '#14ffd3' : '#11a397', front ? 9 : 6);
    path(tube, null, lit ? '#f3fff0' : '#99ffde', lit ? 5 : 3);
    c.translate(0, -2);
    path(tube, null, '#fffce7e8', 1.3);
    if (front) {
      path('M12 19 H234', null, h(14, 235, '#ffc9c7', '#787eb9', '#6ddec8'), 1.6);
      for (const x of [22, 228]) {
        const brass = v(7, 24, '#fff6c1', '#da8658', '#fff6c1', '#bf8056', '#512742', '#f3ac6d');
        box(x - 5, 7, 10, 18, 3, brass, '#582339');
        box(x - 3, 7, 1.5, 16, 1, '#fff2bd88');
        box(x - 1.6, 19, 3.2, 3.2, 1.6, '#f0c184', '#713636');
      }
      glow(32, 12, 47, 20, '#fffdb576');
      glow(204, 11, 55, 17, '#c6fff989');
    }
    if (lit) {
      c.translate(front ? 19 : 210, front ? 8 : -31);
      glow(0, 0, 27, 20, '#fffccdcd');
      c.rotate(front ? 0.18 : -0.18);
      path('M-18 0 Q-3 0 -2 -2 Q0 -3 0 -15 Q0 -3 2 -2 Q3 0 18 0 Q3 0 2 2 Q0 3 0 15 Q0 3 -2 2 Q-3 0 -18 0', '#fffef2');
    }
  });
}

function enamel({c, h, v, path, box, glow}) {
  box(14, 0, 222, 89, 11, '#400f29', '#160e23', 3);
  box(15, 0, 220, 86, 10, v(0, 86, '#650f28', '#ff4c50', '#ba2340', '#b71235', '#680f29'),
    h(15, 235, '#ffae91', '#ff4c4b', '#ff7670', '#c8b7a9'), 2);
  box(20, 5, 210, 76, 7, null, v(5, 81, '#ffb289', '#ffc38a', '#f89754'), 1.6);
  glow(50, 25, 50, 47, '#ff999657');
  glow(212, 45, 24, 51, '#64e3ee34');
  path('M21 34 V14 Q21 6 32 6 H218 Q228 6 228 16 V20 Q154 12 21 34', '#fff3ce26');
  // Hand-lettered raised enamel badge.
  const letters = new Path2D(
    'M0 35V3Q0 0 4 0H17Q30 0 30 12Q30 24 17 24H11V35Z M11 8V16H15Q20 16 20 12Q20 8 15 8Z' +
    'M34 35V0H51Q64 0 64 12Q64 19 58 21L66 35H53L47 23H45V35Z M45 8V16H49Q54 16 54 12Q54 8 49 8Z' +
    'M69 0H90V8H85V27H90V35H69V27H74V8H69Z M94 0H123V8L108 26H123V35H93V27L108 9H94Z' +
    'M128 0H155V9H139V13H153V21H139V26H156V35H128Z');
  c.save();
  c.transform(1, 0, -0.075, 1, 48, 19);
  path(letters, '#51112d', '#641127', 4);
  c.translate(0, -2);
  path(letters, '#e69759', '#a63f26', 1.2);
  c.translate(0, -2);
  path(letters, v(0, 35, '#fffdea', '#fff5cc', '#ffdb8e'), '#fff2c7', 0.9);
  c.restore();
  for (const x of [33, 217]) path(`M${x} 24q1 9 8 10q-7 1 -8 10q-1 -9 -8 -10q7 -1 8 -10`, '#ffdf8b');
  path('M43 64L97 63L101 67Z M207 64L153 63L149 67Z', '#f9ad66');
  const arrow = 'M108 61 L125 70 L142 61';
  path(arrow, null, '#710f29', 10);
  path(arrow, null, '#fff1b4', 6.5);
}

function fittings() {
  const door = plate(0, 90, enamel);
  const shine = plate(0, 32, ({glow}) => glow(125, 16, 110, 16, '#fff8c78f'));
  const tray = plate(490, 110, ({box, path, v}) => {
    box(1, 490, 248, 110, 8, '#110d20');
    path('M12 594 L36 576 H214 L238 594Z', v(576, 594, '#170e27', '#63334a', '#240e27'));
    path('M22 587 H228 M29 582 H221', null, '#facf914d');
  });
  const edge = plate(0, 10, ({box, v}) => {
    box(21, 0, 208, 9, 4, v(0, 9, '#f6bd82', '#fff4cc', '#a15c57', '#592942', '#1a1324'));
  });
  const frame = plate(480, 120, ({c, h, v, box, path, glow}) => {
    const trim = h(0, 250, '#ffe2ba', '#fa858b', '#834455', '#fff4bf', '#94716d', '#bcfff0');
    const rim = new Path2D();
    rim.roundRect(0, 490, 250, 119, 14);
    rim.roundRect(13, 502, 224, 91, 10);
    path(rim, h(0, 250, '#bb203f', '#611132', '#b92341', '#5a1732', '#862444'), trim, 2.5);
    box(0, 489, 250, 11, 5, v(489, 500, '#ffe7b8', '#f37c6e', '#b61a33', '#551738'));
    box(4, 490, 242, 2, 1, trim);
    box(13, 503, 224, 90, 10, v(503, 593, '#190828af', '#51103400', '#31183200', '#37092b00', '#ef77592e'));
    box(11, 501, 228, 94, 12, null, '#381329', 3);
    for (const x of [6, 244]) {
      box(x - 1, 514, 2, 66, 1, v(514, 580, '#ff958400', '#ffb17191', '#d8617500'));
      box(x - 3, 550, 6, 6, 3, v(550, 556, '#fbf8c8', '#be7874', '#572742'), '#65243d');
    }
    for (const x of [47, 203]) {
      c.save();
      c.translate(x, 502);
      box(-19, -16, 38, 24, 5, '#29162e');
      box(-18, -17, 36, 22, 5, h(-18, 18, '#af6257', '#f7c77d', '#9d5054'), '#ffdfa7');
      for (const s of [-11, 11]) {
        box(s - 3, -15, 6, 6, 3, v(-15, -9, '#fff6ce', '#c78e67'), '#773f37');
        path(`M${s - 1.3} -11l2.6 -2`, null, '#5b3025', 1.2);
      }
      box(-23, -4, 46, 10, 5, '#29162e');
      box(-22, -5, 44, 8, 4, v(-5, 3, '#fffef0', '#c48d67', '#66506d'));
      const gold = v(-7, 6, '#9c6459', '#fff7b8', '#ffc568', '#864237', '#4c1e2e', '#ed9751');
      for (const a of [-19, -8, 10]) box(a, -7, a === -8 ? 17 : 10, 13, 2, gold, '#602d37');
      glow(-10, -5, 18, 8, '#ffe7857f');
      c.restore();
    }
  });
  return {door, shine, tray, edge, frame};
}

export function drawChute(ctx, wallX, lipY, flap, lit, front) {
  const key = (lit ? 2 : 0) + (front ? 1 : 0);
  const glass = mouths[key] ??= mouth(lit, front);
  const {door, shine, tray, edge, frame} = hardware ??= fittings();
  const height = 500 - lipY + 60;
  ctx.save();
  ctx.translate(wallX, 0);
  ctx.scale((1194 - wallX) / 250, 1);
  const smooth = ctx.imageSmoothingEnabled;
  const resample = smooth && ctx.getTransform().d !== scale;
  ctx.imageSmoothingEnabled = resample;
  if (!front) ctx.drawImage(tray, -pad, 490, width, 110);
  ctx.drawImage(glass, 0, 0, width * scale, height * scale, -pad, lipY - 60, width, height);
  if (front) {
    ctx.imageSmoothingEnabled = smooth;
    const angle = Math.max(0, Math.min(1, flap)) * Math.PI / 2;
    const drop = 4 + 86 * Math.cos(angle);
    const gleam = drop * 0.48 * Math.sin(2 * angle);
    ctx.drawImage(door, -pad, 502, width, drop);
    if (gleam > 1) ctx.drawImage(shine, -pad, 502 + drop * (0.65 - flap * 0.64), width, gleam);
    ctx.drawImage(edge, -pad, 499 + drop, width, 4 + 5 * Math.sin(angle));
    ctx.imageSmoothingEnabled = resample;
    ctx.drawImage(frame, -pad, 480, width, 120);
  }
  ctx.restore();
}
