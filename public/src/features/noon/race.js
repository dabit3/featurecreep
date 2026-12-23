// Angles run clockwise from XII. Travel is counterclockwise, in degrees.
export const towers = [
  { name: 'Station Concourse', scene: 'station', start: 240, rate: 4.8, lap: 54, air: 1.16, brake: .045 },
  { name: 'Grand Belfry', scene: 'belfry', start: 210, rate: 6, lap: 50, air: .96, brake: .065 },
  { name: 'Royal Observatory', scene: 'observatory', start: 270, rate: 7.5, lap: 46, air: .76, brake: .09 },
];

export const hands = [
  { name: 'Second', cost: 1, label: '+1s', speed: 6, start: 0 },
  { name: 'Minute', cost: 60, label: '+1m', speed: .1, start: -18 },
  { name: 'Hour', cost: 3600, label: '+1h', speed: 1 / 120, start: -1.5 },
];

export const deadline = 180;
const finish = 720;
const epsilon = 1e-8;
const wrap = angle => (angle % 360 + 360) % 360;

export function clockTime(elapsed) {
  const seconds = Math.floor(11 * 3600 + 57 * 60 + elapsed + epsilon);
  const pad = n => String(n).padStart(2, '0');
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(':');
}

export function toll(cleared) {
  const sorted = [...cleared].sort((a, b) => b.cost - a.cost);
  const fastest = sorted.at(-1);
  return { hands: sorted, cost: fastest.cost, label: fastest.label, saved: sorted[0].cost - fastest.cost };
}

export class Race {
  constructor(index = 0) {
    this.index = index;
    this.tower = towers[index];
    this.phase = 'ready';
    this.time = 0;
    this.distance = 0;
    this.age = 0;
    this.brake = false;
    this.airborne = 0;
    this.cleared = [];
    this.saves = 0;
    this.triples = 0;
    this.lastJump = null;
    this.hit = null;
  }

  get angle() { return this.tower.start - this.distance; }
  get pace() { return 360 * this.tower.rate / this.tower.lap; }
  get slowing() { return this.phase === 'running' && this.brake && !this.airborne; }
  get remaining() { return Math.max(0, deadline - this.time); }
  get lap() { return this.distance >= 360 ? 2 : 1; }
  get height() { return Math.sin(this.airborne / this.tower.air * Math.PI); }

  handAngle(hand) {
    return hand.start + hand.speed * this.time;
  }

  // Time to the next crossing, not proximity: no double hits on landing.
  approach(hand, speed = this.pace) {
    const gap = wrap(this.angle - this.handAngle(hand));
    return (gap < epsilon ? 360 : gap) / (speed + hand.speed * this.tower.rate);
  }

  jump() {
    if (this.phase === 'ready') this.phase = 'running';
    if (this.phase !== 'running' || this.airborne) return false;
    this.airborne = this.tower.air;
    return true;
  }

  land() {
    this.airborne = 0;
    if (!this.cleared.length) return;
    const bill = toll(this.cleared);
    this.lastJump = { ...bill, at: this.age };
    this.cleared = [];
    this.time += bill.cost;
    if (bill.saved) this.saves++;
    if (bill.hands.length === 3) this.triples++;
  }

  advance(seconds) {
    if (this.phase !== 'running') return;
    const { rate, brake } = this.tower;
    // Split precisely at landings, the finish line, noon and ground hits.
    // All hands passed during one flight share one bill, even at the finish.
    while (seconds > epsilon && this.phase === 'running') {
      const speed = this.pace * (this.slowing ? brake : 1);
      let dt = Math.min(seconds, this.remaining / rate, (finish - this.distance) / speed,
        this.airborne || Infinity);
      for (const hand of hands) {
        const crossing = this.approach(hand, speed);
        if (crossing > dt + epsilon) continue;
        if (this.airborne) {
          if (!this.cleared.includes(hand)) this.cleared.push(hand);
        } else {
          dt = crossing;
          this.hit = hand;
        }
      }
      this.age += dt;
      this.time += dt * rate;
      this.distance += dt * speed;
      seconds -= dt;
      const finished = this.distance >= finish - epsilon;
      if (this.airborne) {
        this.airborne -= dt;
        if (this.airborne <= epsilon || finished) this.land();
      }
      if (this.remaining <= epsilon) this.phase = 'noon';
      else if (this.hit) this.phase = 'tripped';
      else if (finished) {
        this.distance = finish;
        this.phase = 'won';
      }
    }
  }

  // Compare two projected crossings in the same jump, rather than requiring
  // the tips to occupy exactly the same angle at a particular frame.
  guide() {
    const [second, minute, hour] = hands.map(hand => this.approach(hand));
    const { air, rate, brake } = this.tower;
    const first = Math.min(second, minute, hour);
    if (this.phase !== 'running' || this.airborne || first * this.pace > finish - this.distance) return '';
    const aligned = second <= air && hour <= air;
    if (aligned && minute <= air && second <= air * .86) return 'triple';
    if (first === second && second <= air * .88) return aligned ? 'pair' : 'jump';
    if (first === minute && minute <= air * .88) return 'jump';
    const meet = wrap(this.handAngle(hands[2]) - this.handAngle(hands[0])) /
      ((hands[0].speed - hands[2].speed) * rate);
    // How much running time can we spend before braking for the next XII?
    const ratio = (this.pace * brake + rate / 120) / (this.pace + rate / 120);
    const lead = (hour - meet * ratio) / (1 - ratio);
    if (hour * this.pace <= finish - this.distance && meet > hour && lead > 0 && meet * rate < this.remaining) {
      if (lead <= air * .4 + .25) return this.slowing ? 'wait' : 'slow';
      if (first === hour) return this.slowing ? 'release' : '';
    }
    // Even after missing exact alignment, red can still enter the far end
    // of the jump arc before the braking courier reaches the hour hand.
    if (first === hour && hour <= air) {
      if (aligned) return minute <= air ? 'triple' : 'pair';
      // Keep the brake cue until the player has slowed enough to react
      // to a replacement jump cue, even when the triple is out of reach.
      const reaction = .45;
      if (!this.slowing && hour <= reaction) return 'slow';
      const slow = this.pace * brake;
      const untilInReach = this.approach(hands[0], slow) * (1 - air / second);
      const takeoff = untilInReach + reaction;
      if (takeoff < this.approach(hands[2], slow) && (takeoff + air) * rate + 1 < this.remaining) {
        return this.slowing ? 'wait' : 'slow';
      }
    }
    if (first <= air * .88 && (minute <= air || aligned)) return aligned ? 'pair' : 'jump';
    return this.slowing ? 'release' : '';
  }
}
