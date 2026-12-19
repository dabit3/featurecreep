// Radii are in kilometers. The flight scene uses 1 world unit = 100 km.
// Interplanetary distances are deliberately compressed; the globe is not a map tile service.
export const planets = [
  { id: 'mercury', name: 'Mercury', code: 'SOL I', radius: 2439.7, color: '#a49b90', type: 'ROCKY WORLD', tagline: 'A QUIETER KIND OF EXTREME', atmosphere: '#ab9885', seed: 11 },
  { id: 'venus', name: 'Venus', code: 'SOL II', radius: 6051.8, color: '#d7ad73', type: 'CLOUD WORLD', tagline: 'BEAUTIFUL. FROM A DISTANCE.', atmosphere: '#e4b96a', seed: 23 },
  { id: 'earth', name: 'Earth', code: 'SOL III', radius: 6371, color: '#438fba', type: 'OUR HOME WORLD', tagline: 'OUR PALE BLUE DOT', atmosphere: '#408dff', seed: 37 },
  { id: 'mars', name: 'Mars', code: 'SOL IV', radius: 3389.5, color: '#bd6d42', type: 'ROCKY WORLD', tagline: 'THE NEXT SMALL STEP', atmosphere: '#e4804b', seed: 41 },
  { id: 'jupiter', name: 'Jupiter', code: 'SOL V', radius: 69911, color: '#d4b293', type: 'GAS GIANT', tagline: 'THINK A LITTLE BIGGER', atmosphere: '#d1a77b', seed: 59, gas: true },
  { id: 'saturn', name: 'Saturn', code: 'SOL VI', radius: 58232, color: '#d5be8b', type: 'RINGED GAS GIANT', tagline: 'PUT A RING ON THE UNIVERSE', atmosphere: '#d8c496', seed: 67, gas: true, rings: true },
  { id: 'uranus', name: 'Uranus', code: 'SOL VII', radius: 25362, color: '#9bd5d7', type: 'ICE GIANT', tagline: 'TAKE THE SCENIC ROUTE', atmosphere: '#80d4d6', seed: 79, gas: true },
  { id: 'neptune', name: 'Neptune', code: 'SOL VIII', radius: 24622, color: '#3b70d9', type: 'ICE GIANT', tagline: 'THE EDGE OF FAMILIAR', atmosphere: '#437dff', seed: 89, gas: true },
];

export function seededRandom(seed) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
}

export function sectorBand(altitude, gas = false) {
  if (altitude < 2 && !gas) return 'surface';
  if (altitude < 180) return 'atmosphere';
  return 'orbit';
}

export function safeAltitude(position, center, radius) {
  return Math.max(0, Math.hypot(position.x - center.x, position.y - center.y, position.z - center.z) * 100 - radius);
}

export function terrainElevation(x,y) {
  const r = Math.hypot(x, y);
  const edge = Math.max(0, Math.min(1, (r - .43) * 2.2));
  const ridges = Math.sin(x * 2.3 + y) * Math.cos(y * 1.7 - x * .55)
    + Math.cos(x * 6.2 - y * 3.4) * .28 + Math.sin(x * 13 + y * 17) * .08;
  return edge * (.044 * ridges + .009 * Math.cos(r * 24) - .034);
}

// Includes the small procedural roughness and the landing-pad top.
export function surfaceClearance(x,y) {
  return Math.max(.085,terrainElevation(x,y)+.06);
}
