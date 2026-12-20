// One trace is shown full size under the pen, then reduced onto the form.
function trace(c, points, color, width) {
  c.lineJoin = c.lineCap = 'round';
  c.beginPath();
  c.moveTo(...points[0]);
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    c.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  c.lineTo(...points.at(-1));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

export function signatures(canvas, waivers) {
  const c = canvas.getContext('2d');
  const { width, height } = canvas;
  c.clearRect(0, 0, width, height);
  waivers.forEach((stroke, i) => {
    const xs = stroke.map(([x]) => x);
    const ys = stroke.map(([, y]) => y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    const w = Math.max(...xs) - left;
    const h = Math.max(...ys) - top;
    const scale = Math.min(width * .42 / w, height * .77 / h);
    c.save();
    c.translate((i * .5 + .25) * width, height * .52);
    c.scale(scale, scale);
    c.translate(-left - w * .5, -top - h * .5);
    trace(c, stroke, '#143f7f', 5 / scale);
    c.restore();
  });
}

export function pen(canvas) {
  const c = canvas.getContext('2d');
  function resize() {
    const dpr = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function draw(points, valid) {
    canvas.classList.remove('bb-lifted');
    canvas.classList.toggle('bb-empty', !points);
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (!points) return;
    trace(c, points, '#081f34bb', 7);
    trace(c, points, valid ? '#9affd9' : '#fcf4ce', 3.6);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(...points.at(-1), 4, 0, Math.PI * 2);
    c.fill();
  }
  function lift(valid) {
    if (valid) canvas.classList.add('bb-lifted');
    else draw(null);
  }
  return { resize, draw, lift };
}
