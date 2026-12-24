export const columns = 1920;
export const dash = 1.7;
export const shoots = [
  { name: 'Golden Park', art: 'park', pan: 'Steady', speed: 205, goal: 125, bursts: [] },
  { name: 'Sunset Pier', art: 'pier', pan: 'Brisk', speed: 295, goal: 160, bursts: [] },
  { name: 'Postcard Bay', art: 'bay', pan: 'Variable', speed: 235, goal: 185,
    bursts: [[630, 990], [1140, 1420]] },
];

// Project the opaque parts of one animation cel onto the film axis. Only
// paws reach the band below the belly. Cast shadows aren't in the sprite.
export function silhouette({ data, width, height }, pawLine) {
  const paw = new Uint8Array(width);
  let tail = width;
  let nose = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 128) continue;
      tail = Math.min(tail, x);
      nose = Math.max(nose, x);
      if (y >= pawLine) paw[x] = 1;
    }
  }
  const legs = [];
  for (let x = 0; x < width; x++) {
    if (!paw[x]) continue;
    if (!paw[x - 1]) legs.push({ start: x, end: x });
    legs.at(-1).end = x;
  }
  return { tail, nose, paw, legs };
}

export class Panorama {
  constructor(shoot, poses) {
    this.shoot = shoot;
    this.poses = poses;
    this.x = 0;
    this.time = 0;
    this.dog = 112;
    this.speed = 0;
    this.launch = null;
    this.frame = 0;
    this.first = -1;
    this.last = -1;
    this.legs = [];
    this.nose = false;
    this.cmPerColumn = 80 / (poses[0].nose - poses[0].tail + 1);
  }

  get done() { return this.x === columns; }
  get length() { return this.first < 0 ? 0 : Math.round((this.last - this.first + 1) * this.cmPerColumn); }
  get complete() { return this.nose && this.legs.length === 4; }
  get won() { return this.done && this.complete && this.length >= this.shoot.goal; }
  get pace() { return this.shoot.bursts.some(([from, to]) => this.x >= from && this.x < to) ? dash : 1; }
  get tip() { return Math.round(this.dog) + this.poses[this.frame].nose; }

  // The clock ticks once per exposed column, NOT once per rendered frame.
  // Even a slow frame or a mid-pan speed change leaves no holes in the print.
  advance(seconds, target, expose) {
    this.time += seconds;
    while (!this.done) {
      const dt = 1 / (this.shoot.speed * this.pace);
      if (this.time < dt) break;
      this.time -= dt;
      if (target && this.launch === null) this.launch = this.x - Math.round(this.dog);
      const step = dt * (target === 0 ? 16 : 10);
      this.speed += Math.max(-step, Math.min(step, target - this.speed));
      this.dog += this.speed * this.shoot.speed * dt;
      const stride = this.poses.length - 1;
      this.frame = this.speed && stride ? 1 + Math.floor(this.dog / 112 * stride) % stride : 0;

      const local = this.x - Math.round(this.dog);
      const pose = this.poses[this.frame];
      expose(this.x, this.frame, local);
      if (local >= pose.tail && local <= pose.nose) {
        if (this.first === -1) this.first = this.x;
        this.last = this.x;
        this.nose = local === pose.nose;
        if (pose.paw[local]) {
          const leg = this.legs.at(-1);
          if (leg?.end === this.x - 1) leg.end = this.x;
          else this.legs.push({ start: this.x, end: this.x });
        }
      }
      this.x++;
    }
  }
}

export function cue(shot, input) {
  const here = shot.x - shot.dog;
  const paws = shot.poses[0].legs;
  if (shot.nose) return 'Nose in! Stay still';
  if (shot.tip >= columns) return 'Out of frame!';
  if (shot.tip >= columns * .875) return input ? 'Release now!' : 'Stay still for the nose';
  if (here <= paws[1].end) return input ? 'Too soon! Release' : 'Wait for both back paws';
  if (here >= paws[2].start) return 'Stay still for the nose';
  if (shot.pace === dash) return input === dash ? 'Hold Dash' : 'Dash now!';
  if (input === dash) return 'Switch to Trot';
  return input ? 'Keep trotting' : 'Hold Trot now!';
}

export function verdict(shot) {
  if (!shot.length) return ['Invisible dog', 'Wait for the line to reach your belly before you move.'];
  if (shot.legs.length > 4) {
    const paws = shot.poses[0].legs;
    const hint = shot.launch <= paws[1].end ? 'You started on the back legs. Wait for the second paw to clear.'
      : shot.launch >= paws[2].start ? 'You started on the front legs. Hold Trot sooner, just after paw two.'
      : shot.shoot.bursts.length ? 'Use Dash only on the orange stripes. Keep the line on your belly.'
      : 'You passed the line again. Hold Trot, not Dash, on your belly.';
    return ['Too many paws!', hint];
  }
  if (!shot.nose) return ['Snout of frame!', 'Let go sooner, as your nose enters the finish zone.'];
  if (shot.legs.length < 4) return ['Missing paws', 'Let the line scan both pairs of legs while you stand still.'];
  if (!shot.won) return ['Pocket sausage', 'Hold Trot on your belly for ' +
    (shot.shoot.goal - shot.length) + ' cm more.'];
  return [shot.length >= 200 ? 'Double metre dog!' : 'What a stretch!',
    'Four legs, one nose and a very long belly.'];
}
