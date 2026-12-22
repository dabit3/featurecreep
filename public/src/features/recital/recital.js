// MIDI melody. The held middle note is a fermata: trim the height before the cadence.
function piece(name, beat, trim, tolerance, melody, harmony, chord) {
  const notes = [...melody, 60, chord.at(-1)].map((pitch, i) => ({
    pitch,
    partner: harmony[i],
    at: i <= melody.length ? i * beat : melody.length * beat + trim,
    duration: i < melody.length ? beat : trim,
    register: i === melody.length ? 'trim' : i > melody.length ? 'chord' :
      pitch < 60 ? 'bass' : 'treble',
  }));
  return { name, tolerance, notes, chord, duration: notes.at(-1).at };
}

export const pieces = [
  piece('Lake Nocturne', .86, 2.5, 8, [
    38, 45, 50, 53, 69, 74,
    34, 41, 50, 70, 65,
    33, 40, 49, 64, 69,
  ], [
    50, 53, 57, 50, 65, 69,
    46, 50, 53, 62, 58,
    45, 49, 52, 61, 64, 57,
  ], [38, 45, 53, 62, 69, 74]),
  piece('Waltz of Glass', .62, 1.8, 5, [
    33, 40, 48, 64, 69, 72,
    29, 36, 45, 72, 69, 65,
    31, 38, 71, 74, 41, 48,
    36, 67, 76, 40, 47, 52,
  ], [
    45, 48, 52, 60, 64, 64,
    41, 45, 48, 65, 60, 57,
    43, 47, 62, 67, 48, 53,
    48, 60, 67, 56, 52, 59, 52,
  ], [33, 45, 52, 60, 69, 76]),
  piece('Midnight Étude', .47, 1.35, 3.5, [
    28, 35, 40, 47, 71, 76, 79, 83,
    36, 43, 72, 79, 33, 40, 48, 76,
    31, 38, 67, 71, 74, 79, 30, 42,
    35, 78, 75, 42, 47, 51, 71, 83,
  ], [
    40, 43, 47, 52, 64, 67, 71, 76,
    48, 52, 64, 72, 45, 48, 52, 69,
    43, 47, 62, 67, 71, 74, 42, 45,
    47, 71, 66, 52, 54, 59, 63, 75, 54,
  ], [28, 40, 47, 55, 71, 76]),
];

export const target = 70;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const step = 1 / 120;

export class Recital {
  constructor(index = 0) {
    this.index = index;
    this.piece = pieces[index];
    this.time = this.cursor = this.jumps = 0;
    this.height = 8;
    this.velocity = this.strain = this.lift = this.rise = 0;
    this.turn = this.jump = 0;
    this.result = null;
  }

  get note() { return this.piece.notes[this.cursor]; }
  get aligned() { return Math.abs(this.height - target) <= this.piece.tolerance; }
  get clearances() {
    return [Math.max(0, this.lift - .25), Math.max(0, this.lift - .085) * .88, this.lift];
  }
  get feet() { return this.clearances.filter(height => !height).length; }

  get cue() {
    if (this.result) return 0;
    if (this.note.register === 'treble' || this.lift || this.strain > .64) return -1;
    const offset = this.height + .14 * this.velocity - target;
    if (this.note.register === 'bass') {
      if (offset < -1) return 1;
      return offset > this.piece.tolerance * .7 ? -1 : 0;
    }
    return Math.abs(offset) < this.piece.tolerance * .6 ? 0 : -Math.sign(offset);
  }

  // The sprung take-up drum couples the changing load to both ends of the rope.
  // The brake holds the drum, not the piano: treble still stretches a taut line.
  tick(input, sound) {
    if (this.result) return;
    const { register, pitch } = this.note;
    const bass = register === 'bass';
    const high = register === 'treble';
    const weight = bass ? 1 + (60 - pitch) / 48 : high ? 1 - (pitch - 55) / 44 : 1;
    const load = 1 - weight;
    const pull = input > 0 ? 1 : 0;
    const pay = input < 0 ? 1 : 0;
    const stretch = high ? 1.12 + .98 * load + this.index * .24 + pull * 1.5 - pay * 5 :
      bass ? load * 7 - pay * 2 : pull * 1.02 - pay * 4 - .31;
    this.strain = clamp(this.strain + stretch * step, 0, 1.65);

    // Ground reaction: one caster unloads first, then the case leaves the floor.
    const before = this.lift;
    this.rise += ((this.strain - .91) * 37 - this.rise * 6 - this.lift * 10) * step;
    this.lift = clamp(this.lift + this.rise * step, 0, 1);
    if (!this.lift || this.lift === 1) this.rise = 0;
    if (before && !this.lift && !this.jump) sound?.thump();
    if (this.lift > .045 && !this.jump) {
      this.jump = step;
      this.jumps++;
      sound?.jump();
    } else if (this.jump) {
      this.jump += step;
      if (this.jump >= .67 || !this.lift) {
        this.jump = 0;
        this.strain *= .35;
        this.rise = -4;
        this.velocity -= 43;
        sound?.thump();
      }
    }

    const gearing = 7.85 + this.index * 1.15;
    const drive = bass ? -load * 8 + pull * gearing - pay * 14 :
      high ? -load * 2 - pay * 3.75 + pull * 2 : input * 12;
    const speed = drive - this.lift * 9 - this.rise * 2.6;
    this.velocity += (speed - this.velocity) * (input ? 6.8 : 10) * step;
    this.height = clamp(this.height + this.velocity * step, 0, 100);
    if (!this.height || this.height === 100) this.velocity = 0;
    this.turn += (this.velocity * .105 + input * 1.7) * step;

    this.time += step;
    if (this.time + 1e-8 >= this.piece.notes[this.cursor + 1].at) {
      this.cursor++;
      if (this.note.register === 'chord') {
        this.result = this.feet !== 3 ? 'lifted' :
          this.aligned ? 'win' : this.height < target ? 'low' : 'high';
      }
    }
  }
}
