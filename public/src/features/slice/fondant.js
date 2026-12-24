// A fondant badge, drawn here so a missing system emoji font never gives
// the centrepiece a blank square.
export function fondant(ctx, emoji, size) {
  ctx.save();
  ctx.scale(size / 100, size / 100);
  const ink = '#502315';
  function oval(x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function path(d, color, stroke = false) {
    const shape = new Path2D(d);
    if (stroke) {
      ctx.strokeStyle = color;
      ctx.stroke(shape);
    } else {
      ctx.fillStyle = color;
      ctx.fill(shape);
    }
  }
  oval(0, 3, 49, 49, '#ca6219');
  const gold = ctx.createRadialGradient(-17, -22, 2, -5, -4, 55);
  gold.addColorStop(0, '#fff581');
  gold.addColorStop(.69, '#ffcf31');
  gold.addColorStop(1, '#ff951a');
  oval(0, 0, 49, 49, gold);
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  if (emoji === '😎') {
    path('M-45-16 Q-24-23 0-15 Q24-23 45-16 V-10 L41-9 Q36 12 17 5 Q7 3 5-9 H-5 Q-7 3-17 5 Q-36 12-41-9 L-45-10Z', '#271f2b');
    path('M-31-12L-21-14 M15-12L24-14', '#98c1d6', true);
  } else {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 20, -9);
      if (emoji === '😍') {
        ctx.rotate(side * .28);
        path('M0 15 C-22-1-18-16-8-16 Q-2-16 0-10 Q3-16 8-16 C18-16 22-1 0 15Z', '#d01638');
      } else if (emoji === '🤩') {
        path('M0-19L6-6 19-5 9 4 12 17 0 10-12 17-9 4-19-5-6-6Z', '#b12f0f');
      } else if (emoji === '😜' && side === 1) {
        oval(0, -1, 14, 16, 'white');
        oval(0, 1, 7, 8, ink);
      } else path('M-9 2 Q0-12 9 2', ink, true);
      ctx.restore();
    }
  }
  if (emoji === '🥰') {
    path('M-21 12 Q0 36 21 12', ink, true);
    for (const [x, y] of [[-36, 21], [32, 23], [35, -36]]) {
      ctx.save();
      ctx.translate(x, y);
      path('M0 12C-26-4-7-17 0-7C7-17 26-4 0 12', '#e11c40');
      ctx.restore();
    }
  } else {
    path('M-26 11 Q0 18 26 11 C21 41-21 41-26 11Z', ink);
    path('M-20 15 Q0 19 20 15 L16 20 Q0 23-16 20Z', '#fffcda');
    if (emoji === '😜' || emoji === '😋') {
      path('M-6 27 Q6 22 18 25 V32 C17 48-4 48-6 33Z', '#ff6176');
    }
  }
  ctx.restore();
}
