// Local units are hundredths of a suited climber's reach, measured from the grip.
export function drawExplorer(ctx, { x, y, size, pose = 'idle', phase = 0, second = false }) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const rail = pose === 'rail', ladder = pose === 'ladder', zip = pose === 'zip';
  const drop = pose === 'drop', saved = pose === 'saved', moving = rail || ladder;
  const sway = moving ? 3 * c : 1.6 * s;
  const stride = s * Math.abs(s);
  const chestX = (drop ? -17 : zip ? -11 : ladder ? -8 : -2) + sway;
  const chestY = 35 - (moving ? 3 * s * s : saved ? 2 + 2 * s : zip ? 2 + c : 0.9 * c);
  const hipX = chestX + (zip ? 6 : ladder ? -4 : drop ? -3 : sway), hipY = chestY + 23;
  const ink = '#14142d', seal = '#343554', light = '#fff7db';
  const shell = ['#ffdaa0', '#ffffef', '#f3e7cf', '#c3b8ab', '#777595', '#454670', '#b8b1ff'];
  const shade = ['#ebd4b6', '#aba8b9', '#585675', '#2a2946', '#8e84bc'];
  const metal = ['#676783', '#b3b6c2', '#454464', '#242440', '#7778ae'];
  const trim = second ? ['#a2ffec', '#2de3d8', '#029996', '#105270', '#534e91']
                      : ['#ffe3a3', '#ff9835', '#ff5420', '#a62f21', '#804170'];
  const accent = trim[2];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);

  function stops(g, colors) {
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  const linear = (x1, y1, x2, y2, colors) => stops(ctx.createLinearGradient(x1, y1, x2, y2), colors);
  const radial = (a, b, r, colors) => stops(ctx.createRadialGradient(a, b, 0, a, b, r), colors);
  function paint(color) {
    ctx.fillStyle = color;
    ctx.fill();
  }
  function box(a, b, w, h, r, color) {
    ctx.beginPath();
    ctx.roundRect(a, b, w, h, r);
    paint(color);
  }
  function oval(a, b, w, h, color, tilt = 0) {
    ctx.beginPath();
    ctx.ellipse(a, b, w, h, tilt, 0, 2 * Math.PI);
    paint(color);
  }
  function plate(color, a, b, ...points) {
    ctx.beginPath();
    ctx.moveTo(a, b);
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    paint(color);
  }

  function limb([x1, y1], [x2, y2], w, near, band, raised = false) {
    const length = Math.hypot(x2 - x1, y2 - y1);
    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(Math.atan2(x1 - x2, y2 - y1));
    const r = w / 2, key = raised ? -r : r;
    const wrap = colors => linear(-key, 0, key, 0, colors);
    box(-r - 0.6, -r, w + 1.2, length + w, r, ink);
    box(-r, -r + 0.6, w, length + w - 1, r, wrap(metal));
    const cuff = length * 0.77;
    ctx.beginPath();
    ctx.moveTo(-r, cuff);
    ctx.bezierCurveTo(-r - 1, cuff - 2, -r - 1.4, 2, -r + 1, 0);
    ctx.quadraticCurveTo(0, -2, r - 1, 0);
    ctx.bezierCurveTo(r + 1, 1, r + 0.4, cuff - 2, r, cuff);
    paint(wrap(near ? shell : shade));
    plate('#211f4355', -r,2, r,1, r,5, 0,4, -r,6, 1,3);
    plate('#fff4d682', -r,3, r - 1,2, -r,4, -r,6, 0,5, -r,7);
    box(-r, length * 0.72, w, 1.2, 0.4, ink);
    box(-r - 0.5, length * 0.48, w + 1, length * 0.24, 0.7, band ? wrap(trim) : '#36345044');
    box(-r, length * 0.43, w, 0.6, 0.3, near ? light : '#e1deee66');
    ctx.restore();
  }

  function leg(near) {
    const side = near ? -1 : 1;
    const hip = [hipX + side * 4, hipY];
    const step = side * (moving ? stride : 0.3 * c);
    const lift = Math.max(0, step);
    const reach = zip ? 19 : ladder ? 9 : drop ? 11 : saved ? -9 : -4;
    const height = zip ? 30 - side * 5 : saved ? 29 - side * 5 : 34 - side * 1.5;
    const ankle = [hipX + side * 9 + reach + 2.5 * step + (rail ? 5 * s : 0),
      hipY + height - (ladder ? 16 : 10) * lift];
    // Bend the knee forward as the boot comes up to the next rung.
    const dx = ankle[0] - hip[0], dy = ankle[1] - hipY;
    const bend = Math.sqrt(Math.max(0, 19.4 ** 2 / (dx * dx + dy * dy) - 0.25));
    const knee = [hip[0] + dx / 2 + dy * bend, hipY + dy / 2 - dx * bend];
    limb(hip, knee, 11, near, true);
    limb(knee, ankle, 9, near, false);
    oval(...knee, 4.9, 4.6, ink);
    box(knee[0] - 4.4, knee[1] - 4.1, 9, 8.5, 2.6,
      linear(knee[0] - 4, knee[1] - 3, knee[0] + 4, knee[1] + 3, near ? trim : metal));
    oval(knee[0] - 1.4, knee[1] - 1.9, 2, 0.6, '#fff6debb', -0.4);
    ctx.save();
    ctx.translate(...ankle);
    ctx.rotate((zip ? -0.6 : ladder ? 0.05 : 0.35) + 0.24 * step - side * 0.12);
    box(-4.5, -4, 9, 8, 1, ink);
    box(-4, -3, 8, 3, 1, linear(-4, 0, 4, 0, metal));
    box(-5, -1, 15, 7, 2, ink);
    plate(near ? '#aaaabd' : '#706e94', -4,0, 2,-2, 8,0, 9,3, 4,2, -4,2);
    plate(accent, -5,-1, -3,-1, -2,3, -5,3);
    plate('#b6b4c9', -5,4, 10,4, 11,7, 8,5, 5,5, 4,7, 3,5, 0,5, -1,7, -2,5, -4,7);
    ctx.restore();
  }

  function arm(near) {
    const side = near ? -1 : 1;
    let hand = [side * 2, near ? 0 : 3];
    if (rail) hand = [side * s * 14, 7 * Math.max(0, side * c) ** 2];
    const rung = (near ? 10 : 18) * Math.max(0, side * stride);
    if (ladder) hand = [rung, rung + 2 * side * c];
    if (zip) hand = [side * 3, near ? 3 : 0];
    if (drop) hand = [0, near ? chestY + 11 : 0];
    if (saved && !near) hand = [chestX + 25 + 5 * c, chestY - 23 - 7 * s];
    const shoulder = [chestX + side * 7, chestY + 1];
    const across = near && moving ? Math.max(0, -stride) : 0;
    const elbow = drop && near ? [chestX - 4, chestY + 18] : [
      (shoulder[0] + hand[0]) / 2 + side * (zip && near ? 13 : 9),
      (shoulder[1] + hand[1]) / 2 + (saved && !near ? 6 : zip && near ? -4 : -12 * across),
    ];
    limb(shoulder, elbow, 8.5, near, false, !(drop && near));
    limb(elbow, hand, 7.5, near, true, true);
    oval(...shoulder, 5.6, 5.6, linear(shoulder[0] - 5, chestY - 3, shoulder[0] + 5, chestY + 5, trim));
    box(shoulder[0] - 3, chestY, 5, 2, 0.7, light);
    ctx.save();
    ctx.translate(...hand);
    ctx.rotate(drop ? -0.8 : ladder ? 0.55 : zip ? -0.45 : 0);
    box(-4, -3.8, 8, 8, 3, ink);
    box(-3.6, -3.4, 7, 5.5, 2, linear(0, -3, 0, 3, near ? shell : shade));
    plate('#201b3566', -2,-3, -1,-1, 0,-3, 0,1, -1,0, -2,1);
    oval(2, 1.5, 2.4, 1.5, linear(1, 0, 3, 4, trim), -0.5);
    ctx.restore();
  }

  arm(false);
  leg(false);
  ctx.save();
  ctx.translate(chestX, chestY);
  ctx.rotate(Math.atan2(chestX - hipX, 23));
  box(-20, -5, 14, 27, 3, ink);
  box(-18, -10, 1, 8, 0.5, '#b9b7c9');
  oval(-17.5, -10, 1, 1, trim[1]);
  for (const a of [-19, -14]) {
    box(a, -4, 6, 24, 3, linear(a, 0, a + 6, 0, shell));
    box(a, 0, 6, 4, 1, linear(a, 0, a + 6, 0, trim));
    box(a, 14, 6, 3, 0.5, linear(a, 0, a + 6, 0, metal));
    box(a + 1, 5, 1, 7, 0.5, '#ffffea');
  }
  box(-20.5, 10, 12, 2, 0.6, ink);
  box(-19, 10, 5, 1, 0.4, trim[1]);
  box(-14, -3, 7, 23, 2, linear(-14, 0, -9, 0, ['#15102900', '#151029c0']));
  box(-11, -3, 22, 29, 7, ink);
  box(-10, -2, 20, 26, 6, linear(-10, 1, 10, 5, shell));
  box(-10, 0, 21, 10, 3, linear(-10, 0, 11, 0, trim));
  plate('#31233866', -10,9, 10,10, 9,14, -5,11, -10,13);
  plate('#fff9dc9e', -9,11, 3,13, -7,14);
  plate(ink, -8,2, -5,1, 4,17, 1,17);
  box(1, 4, 11, 9, 1.5, ink);
  box(2, 4, 9, 8, 1.5, linear(2, 4, 8, 13, metal));
  box(3, 5, 7, 2, 0.5, '#95fff5');
  box(3, 8, 2, 2, 0.5, trim[1]);
  box(6, 8, 4, 1, 0.5, ink);
  box(-10, 16, 20, 5, 1, ink);
  box(-9, 16, 7, 6, 1, linear(-9, 16, -9, 22, metal));
  box(4, 16, 5, 4, 1, linear(4, 16, 8, 21, shell));
  box(5, 17, 3, 2, 0.5, ink);
  box(-8, -5, 17, 7, 3, ink);
  oval(1, 0, 10, 3, '#22192f77');
  ctx.restore();
  leg(true);
  arm(true);

  ctx.translate(chestX + 1.5, chestY - 11);
  ctx.scale(0.93, 0.93);
  ctx.rotate((ladder ? 0.24 : zip || saved ? -0.28 : 0) + 0.08 * s);
  oval(0, 0, 12.6, 12.2, ink);
  oval(0, -0.5, 12, 11.4, radial(-6, -8, 21, shell));
  plate(accent, -11,-5, -8,-9, 0,-11.8, -4,-9, -6,-3);
  oval(-6.3, -9.5, 3.3, 0.5, light, -0.57);
  oval(3, 0, 10.6, 9.6, linear(0, -9, 0, 10, metal));
  oval(3.6, -0.5, 9.7, 8.8, ink);
  oval(4, -0.6, 8.9, 8, linear(2, -9, 5, 8,
    ['#fff4a5', '#fba827', '#ad5617', '#321321', '#050c19', '#030a1b', '#18183e', '#978cdc']));
  plate('#ffc147', -4.6,-2, -1,-3, 0,-2, 3,-4, 5,-2, 9,-3, 12.7,-0.5, 6,-0.4, 0,-1);
  plate('#240f20', -4,-1, 2,-2, 4,-1, 6,-1.5, 11,0, 7,2);
  oval(0.6 * s, -5, 3.7, 1.2, light, -0.53);
  oval(-2.7 + 0.6 * s, -2.4, 0.7, 0.7, '#ffffff');
  oval(10, 2.3, 0.6, 2.5, '#fee181', 0.45);
  oval(0, 4.6, 3.2, 0.5, '#8873ca', 0.5);
  plate('#c7c6e6', -10,3, -3,7, 6,9, 2,10, -6,8);
  oval(-8, 0, 4, 4.6, ink);
  oval(-8.4, -0.5, 3.5, 3.6, linear(-11, -3, -6, 2, trim));
  oval(-8.4, -0.5, 1.6, 1.6, seal);
  oval(-8.8, -1, 0.8, 0.8, light);
  box(5, -11, 7, 5.5, 1.5, ink);
  box(6, -10.5, 5.8, 4, 1, '#ffbb59');
  oval(12, -9, 18, 18, radial(12, -9, 18, ['#ffffdb', '#ffbd5a40', '#ffad3400']));
  oval(13, -9, 13, 0.55, '#ffe9aa77');
  oval(11, -9, 2.6, 2.1, '#fffef3');
  ctx.restore();
}
