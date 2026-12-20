import { clamp, castTime, flipAt } from './catch.js';
import { mix, smooth } from './effects.js';

export function frame(w, h) {
  const tall = w <= .97 * h;
  const unit = Math.min(w, h);
  const x = w * (tall ? .685 : .755);
  const y = h * (tall ? .759 : .782);
  const height = tall ? Math.min(.212 * h, .39 * w) : Math.min(.345 * h, .285 * w);
  const target = Math.max(w * (tall ? .255 : .592), x - height * 1.01);
  const surface = h * (tall ? .408 : .192);
  const lens = Math.min(w * .87, h * .63);
  return { w, h, tall, x, y, unit, height, target, surface, lens };
}

export function perspective(game) {
  if (game.phase === 'cast') return clamp((game.age - flipAt) / (castTime - flipAt));
  if (game.phase === 'throw') return 1 - clamp((game.age - .47) / .98);
  return ['shore', 'released'].includes(game.phase) ? 0 : 1;
}

// The shore and the diver's view meet edge-on, halfway through a single roll.
// Zoom far enough into the turn to keep even the long edge of a phone covered.
export function camera(ctx, f, game, time, reduced) {
  const { w, h, target, surface } = f;
  const roll = smooth(perspective(game));
  const deep = roll >= .5;
  const angle = Math.PI * (deep ? roll - 1 : roll);
  const sin = Math.abs(Math.sin(angle));
  const cos = Math.abs(Math.cos(angle));
  const spanX = cos * w + sin * h;
  const spanY = cos * h + sin * w;
  const chase = game.phase === 'cast' ? smooth((game.age - .26) / 1.12) * (1 - smooth(roll * 2 - 1)) :
    game.phase === 'throw' ? smooth(game.age / .77) * (1 - smooth((game.age - 1.04) / .99)) : 0;
  const swim = deep ? .016 * game.power + .008 * Math.sin(time * 2.2) : 0;
  const zoom = Math.max(1.017 + swim + .39 * chase, spanX / w, spanY / h) + .64 * sin;
  const center = (n, point, span) => {
    const margin = span * .5 / zoom;
    return Math.max(margin, Math.min(n - margin, mix(n / 2, point, chase * .9)));
  };
  if (!reduced) {
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angle);
    ctx.scale(zoom, zoom);
    ctx.translate(-center(w, deep ? w / 2 : target, spanX),
      -center(h, deep ? h * .36 : surface, spanY));
  }
  return deep;
}
