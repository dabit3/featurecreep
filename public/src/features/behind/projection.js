import { WIDTH, HEIGHT } from './chase.js';

// The two overhead plates have different stone borders. Rotate only the
// camera: a resize must not modify or re-sample five seconds of history.
export function projection(width, height) {
  const tall = height >= width;
  const aspect = tall ? Math.max(0.47, Math.min(0.69, width / height))
    : Math.max(1.32, Math.min(2.04, width / height));
  const w = Math.min(width, height * aspect);
  const h = w / aspect;
  const left = (width - w) / 2;
  const top = (height - h) / 2;
  const x = left + w * (tall ? 0.104 : 0.09);
  const y = top + h * (tall ? 0.163 : 0.13);
  const dx = w * (tall ? 0.792 / HEIGHT : 0.82 / WIDTH);
  const dy = h * (tall ? 0.675 / WIDTH : 0.76 / HEIGHT);
  const unit = Math.sqrt(dx * dy);
  return {
    tall, left, top, w, h, x, y, unit,
    wide: (tall ? HEIGHT : WIDTH) * dx / unit,
    deep: (tall ? WIDTH : HEIGHT) * dy / unit,
    point(p) {
      return {
        x: (tall ? HEIGHT - p.y : p.x) * dx / unit,
        y: (tall ? p.x : p.y) * dy / unit,
      };
    },
    direction(angle) { return tall ? angle + Math.PI / 2 : angle; },
    keys(x, y) { return tall ? { x: y, y: -x } : { x, y }; },
    target(clientX, clientY) {
      const u = (clientX - x) / dx;
      const v = (clientY - y) / dy;
      return tall ? { x: v, y: HEIGHT - u } : { x: u, y: v };
    },
  };
}
