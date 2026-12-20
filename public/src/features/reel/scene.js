import { frame, camera, perspective } from './camera.js';
import { Current, smooth } from './effects.js';
import { Water } from './water.js';
import { shore } from './shore.js';
import { dive } from './dive.js';

export class Scene {
  current = new Current();
  reduced = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(stage, ocean, art) {
    this.canvas = stage;
    this.ctx = stage.getContext('2d');
    this.water = new Water(ocean, art.ripples);
    this.art = art;
    this.resize();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(2304000 / (w * h)));
    this.f = frame(w, h);
    for (const canvas of [this.water.canvas, this.canvas]) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    this.canvas.parentNode.style.setProperty('--view', this.f.lens + 'px');
  }

  paint(game, clock) {
    const { f, ctx, art, water, canvas, current } = this;
    const { w, h, tall, unit } = f;
    const reduced = this.reduced.matches;
    const time = reduced ? 0 : clock;
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    const deep = camera(ctx, f, game, time, reduced);
    const plate = deep ? (tall ? art.reef : art.inverted) : (tall ? art.tall : art.vista);
    const aspect = plate.width / plate.height;
    const spanX = Math.max(w, h * aspect);
    const spanY = Math.max(h, w / aspect);
    ctx.save();
    ctx.translate((w - spanX) * .5, (h - spanY) * .5);
    ctx.scale(spanX, spanY);
    water.draw(ctx, plate, time, deep, tall);
    ctx.restore();

    current.drift(ctx, w, h, time, deep, game.power);
    if (deep) dive(ctx, f, game, art, time, reduced, current);
    else shore(ctx, f, game, art, time, reduced);
    ctx.restore();

    const roll = perspective(game);
    if (roll > 0 && roll < 1) {
      ctx.save();
      ctx.globalAlpha = smooth(1 - Math.abs(roll - .5) * 3.4) * (reduced ? .44 : 1);
      ctx.fillStyle = '#9cecf8';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      if (!reduced) current.burst(ctx, w / 2, h / 2, Math.max(unit, w * .61), roll);
    }
    if (game.phase === 'photo' && game.age < .32 && !reduced) {
      ctx.save();
      ctx.globalAlpha = 1 - smooth(game.age / .32);
      ctx.fillStyle = '#fff9e6';
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // Crop the exact viewfinder at shutter time, including the WebGL plate beneath the sprites.
  print(photo, game, clock) {
    this.paint(game, clock);
    const { w, h, lens } = this.f;
    const ctx = photo.getContext('2d');
    const scale = this.canvas.width / w;
    const side = lens * scale;
    const x = (w * .5 - lens / 2) * scale;
    const y = (h * .458 - lens / 2) * scale;
    ctx.fillStyle = '#fff7d8';
    ctx.fillRect(0, 0, photo.width, photo.height);
    ctx.drawImage(this.water.canvas, x, y, side, side, 32, 32, 720, 720);
    ctx.drawImage(this.canvas, x, y, side, side, 32, 32, 720, 720);
    game.shoot();
    ctx.fillStyle = '#133751';
    ctx.font = '700 70px Caveat, cursive';
    ctx.fillText('Devin, ' + game.cm + ' cm', 50, 846);
    for (let n = 0; n < 3; n++) {
      ctx.save();
      ctx.translate(541 + n * 83, 820);
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const radius = k % 2 ? 17 : 37;
        const angle = (k / 5 - .5) * Math.PI;
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      ctx.closePath();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.fillStyle = game.stars > n ? '#ff9938' : '#fff6da';
      ctx.strokeStyle = '#133751';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}
