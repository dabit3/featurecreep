// A single continuous pen line per lowercase letter, in a 32-unit hand.
// Unlike an outline font, the very line we draw is a course we can sail.
const letters = {
  a: '12 13 8 10 2 15 1 22 6 22 13 11 9 22 13 22 18 18',
  b: '6 12 13 0 7 2 0 23 6 14 12 11 13 16 7 23 1 20 12 21 17 18',
  c: '10 13 9 10 4 12 1 18 2 23 9 22 15 18',
  d: '12 13 6 10 1 16 2 23 8 21 18 0 8 22 14 22 18 18',
  e: '9 15 9 10 3 12 0 19 4 23 10 22 15 18',
  f: '8 9 13 0 9 0 1 31 0 33 7 29 6 16 13 18',
  g: '12 13 6 10 0 17 2 23 7 22 14 10 6 31 1 34 -3 30 6 24 18 18',
  h: '8 10 13 0 9 2 0 23 10 12 14 10 10 22 14 22 19 18',
  i: '6 11 2 21 5 23 11 18',
  j: '8 10 2 30 -3 34 -6 30 3 24 13 18',
  k: '7 8 11 0 8 2 0 23 9 12 14 10 13 15 6 17 10 23 17 18',
  l: '8 9 11 1 7 1 0 18 1 23 8 22 13 18',
  m: '5 10 1 23 9 11 13 11 9 22 18 11 21 11 17 21 20 23 26 18',
  n: '6 10 1 23 11 11 14 11 10 21 13 23 19 18',
  o: '11 12 7 10 1 14 1 22 7 23 13 13 9 10 10 17 17 18',
  p: '7 10 -1 32 6 16 13 10 15 14 9 22 5 20 13 22 18 18',
  q: '12 13 8 10 1 14 1 22 7 22 14 10 7 32 5 33 20 18',
  r: '6 13 7 10 4 13 13 12 9 21 12 23 17 18',
  s: '9 9 6 13 9 20 4 23 0 20 8 22 15 18',
  t: '8 6 12 3 1 21 3 23 11 19 16 13 1 12 14 13 17 18',
  u: '5 11 1 22 6 22 15 10 10 22 15 22 20 18',
  v: '4 11 4 21 7 23 16 10 12 10 14 16 20 18',
  w: '6 10 1 22 5 23 14 10 10 21 13 23 23 10 19 10 20 17 27 18',
  x: '6 11 9 21 14 23 17 19 13 11 1 22 13 12 18 18',
  y: '6 10 0 23 7 22 15 10 8 30 3 34 -1 30 9 23 20 18',
  z: '6 11 13 12 2 22 12 19 10 28 1 34 -1 29 17 18',
};

export function writeName(text) {
  const name = text.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '').slice(0, 12);
  if (!name) return [];
  let line = [{ x: -18, y: 21 }, { x: -9, y: 26 }, { x: 0, y: 18 }];
  for (const letter of name) {
    const offset = line.at(-1).x;
    const path = letters[letter].split(' ').map(Number);
    for (let i = 0; i < path.length; i += 2) line.push({ x: path[i] + offset, y: path[i + 1] });
  }
  const end = line.at(-1).x;
  line.push({ x: end + 5, y: 13 }, { x: end + 11, y: 24 }, { x: end + 23, y: 16 });
  for (let pass = 0; pass < 2; pass++) {
    const smooth = [line[0]];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      for (const t of [.25, .75]) smooth.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
    line = [...smooth, line.at(-1)];
  }
  const scale = Math.min(8.5, 778 / (end + 41));
  return [line.map(({ x, y }) => ({
    x: 500 + (x - (end + 5) / 2) * scale,
    y: 230 + (y - 16) * scale,
  }))];
}
