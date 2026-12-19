import * as THREE from '../galaxy/vendor/three.module.js';

const TAU = Math.PI * 2;
const X = [0, 0, Math.PI / 2], Z = [Math.PI / 2, 0, 0];
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

function joint(parent, name, x = 0, y = 0, z = 0) {
  const node = new THREE.Group();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Fine grit and short streaks in the powder coat. A repeatable tile needs no image loader.
function scuffedPaint() {
  const size = 128, data = new Uint8Array(size * size * 4);
  let seed = 382;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < data.length; i += 4) {
    const value = 238 + random() * 17;
    data[i] = data[i + 1] = data[i + 2] = value;
    data[i + 3] = 255;
  }
  for (let i = 0; i < 185; i++) {
    const x = random() * size, y = random() * size, angle = random() * TAU;
    const length = 1 + 12 * random() ** 4;
    for (let j = 0; j < length; j++) {
      const u = Math.floor(x + j * Math.sin(angle)) & (size - 1);
      const v = Math.floor(y + j * Math.cos(angle)) & (size - 1);
      const k = (v * size + u) * 4;
      data[k] = data[k + 1] = data[k + 2] = 106 + random() * 135;
    }
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Cross sections run from bottom to top: height, half-width, half-depth, forward offset.
function housing(rows, sides, exponent) {
  const points = [], indices = [];
  const curve = t => Math.sign(t) * Math.pow(Math.abs(t), exponent);
  rows.forEach(([y, w, d, z = 0], ring) => {
    for (let i = 0; i < sides; i++) {
      const angle = TAU * i / sides;
      points.push(w * curve(Math.sin(angle)), y, z + d * curve(Math.cos(angle)));
      const a = ring * sides + i, b = ring * sides + (i + 1) % sides;
      if (ring) indices.push(a - sides, b - sides, a, b - sides, b, a);
    }
  });
  // Duplicate the rims so flat end caps don't bend the normals of the side walls.
  for (const ring of [0, rows.length - 1]) {
    const edge = points.length / 3, offset = ring * sides * 3;
    points.push(...points.slice(offset, offset + sides * 3));
    for (let i = 1; i < sides - 1; i++) {
      if (ring) indices.push(edge, edge + i, edge + i + 1);
      else indices.push(edge, edge + i + 1, edge + i);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// Bake the separate castings, seals and hardware down to one mesh per finish per joint.
function tooling() {
  const batches = new Map();
  function add(parent, [tint, material], geo, x, y, z, rotation) {
    if (!batches.has(parent)) batches.set(parent, new Map());
    const finishes = batches.get(parent);
    if (!finishes.has(material)) finishes.set(material, { positions: [], normals: [], colors: [], indices: [] });
    const { positions, normals, colors, indices } = finishes.get(material);
    if (rotation) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)));
    geo.translate(x, y, z);
    const first = positions.length / 3;
    const { position, normal } = geo.attributes;
    positions.push(...position.array);
    normals.push(...normal.array);
    const color = new THREE.Color(tint), lit = material.emissive.getHex() !== 0;
    for (let i = 0; i < position.count; i++) {
      const shade = lit ? 1 : .91 + .09 * normal.getY(i);
      colors.push(color.r * shade, color.g * shade, color.b * shade);
    }
    for (const index of geo.index.array) indices.push(first + index);
  }
  function finish() {
    for (const [parent, finishes] of batches) {
      for (const [material, data] of finishes) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
        g.setIndex(data.indices);
        if (material.map) {
          const uv = [];
          for (let i = 0; i < data.positions.length; i += 3) {
            const z = data.positions[i + 2];
            uv.push(2 * data.positions[i] + z, 2 * data.positions[i + 1] - 1.4 * z);
          }
          g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        }
        const mesh = new THREE.Mesh(g, material);
        mesh.castShadow = mesh.receiveShadow = true;
        parent.add(mesh);
      }
    }
    batches.clear();
  }
  return {
    finish,
    shell: (p, m, x, y, z, rows, rot, sides = 24, power = .54) =>
      add(p, m, housing(rows, sides, power), x, y, z, rot),
    box: (p, m, x, y, z, w, h, d, rot) => add(p, m, new THREE.BoxGeometry(w, h, d), x, y, z, rot),
    drum: (p, m, x, y, z, r, h, rot, n = 16) => add(p, m, new THREE.CylinderGeometry(r, r, h, n), x, y, z, rot),
    ball: (p, m, x, y, z, r) => add(p, m, new THREE.SphereGeometry(r, 12, 8), x, y, z),
    hose: (p, m, r, path) => add(p, m, new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(path.map(v => vec(...v))), 12, r, 6, false), 0, 0, 0),
  };
}

export function createPartner() {
  const root = new THREE.Group();
  root.name = 'Dock partner';
  const body = joint(root, 'Turntable', 0, 1.15, 0);
  const head = joint(body, 'Optical bench', 0, 1.137, .055);
  const { shell, box, drum, ball, hose, finish } = tooling();
  const finishType = (roughness, metalness) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  const enamel = finishType(.36, .17), alloy = finishType(.34, .69), rubber = finishType(.74, .06);
  enamel.map = scuffedPaint();
  const ivory = [0xe8e4d7, enamel], ash = [0x9ea7a6, enamel], amber = [0xf49830, enamel];
  const steel = [0x849198, alloy], gun = [0x394550, alloy], seal = [0x19212a, rubber];
  const darkSteel = [0x1c2630, alloy], pad = [0x657178, rubber];
  const glass = [0x0b1a27, finishType(.15, .42)];
  const light = color => [0xffffff, new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 1.5, vertexColors: true,
  })];
  const mint = light(0x91ebca), signal = light(0x91ebca);
  const sides = [-1, 1];

  // Recessed lock ring, jack rails and exposed service loop.
  drum(root, seal, 0, .034, 0, .46, .068, null, 32);
  shell(root, gun, 0, 0, 0, [
    [.055, .46, .46], [.082, .46, .46], [.126, .42, .42], [.144, .31, .31],
  ], null, 32, 1);
  for (let i = 0; i < 10; i++) {
    const a = (i + .5) * TAU / 10;
    const x = .375 * Math.sin(a), z = .375 * Math.cos(a);
    drum(root, seal, x, .136, z, .03, .009, null, 12);
    drum(root, steel, x, .144, z, .021, .02, null, 6);
    drum(root, gun, x, .155, z, .011, .004, null, 6);
  }
  drum(root, amber, 0, .155, 0, .317, .036, null, 24);
  drum(root, gun, 0, .229, 0, .315, .116, null, 24);
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24;
    box(root, i % 6 ? seal : amber, .312 * Math.sin(a), .23, .312 * Math.cos(a),
      .034, .062, .009, [0, a, .24, 'YXZ']);
  }
  drum(root, steel, 0, .294, 0, .273, .033, null, 24);
  drum(root, seal, 0, .618, 0, .169, .626);
  for (let i = 0; i < 8; i++) drum(root, gun, 0, .353 + .07 * i, 0, .184, .042);
  for (const s of sides) {
    drum(root, steel, s * .202, .613, 0, .047, .637);
    drum(root, gun, s * .202, .44, 0, .071, .285);
    drum(root, amber, s * .202, .581, 0, .072, .035);
    drum(root, gun, s * .202, .871, 0, .061, .15);
    hose(root, seal, .024, [[s * .13, .26, -.1], [s * .26, .47, -.16],
      [s * .29, .76, -.14], [s * .15, .98, -.08]]);
  }
  shell(root, ash, 0, 0, .173, [
    [.3, .128, .066], [.33, .142, .082], [.786, .107, .046], [.852, .078, .03],
  ]);
  box(root, seal, 0, .489, .242, .127, .206, .023, [-.076, 0, 0]);
  for (let i = 0; i < 4; i++) box(root, i === 3 ? mint : steel, 0, .437 + i * .036, .262 - i * .003, .084, .014, .008);
  for (const s of sides) drum(root, gun, s * .066, .717, .222, .014, .016, Z, 6);
  box(root, gun, 0, .658, .233, .133, .011, .012);
  box(root, amber, 0, .633, .235, .09, .012, .012);
  drum(root, gun, 0, .954, 0, .267, .11, null, 24);
  drum(root, steel, 0, 1.026, 0, .237, .044, null, 24);
  drum(root, seal, 0, 1.09, 0, .215, .095, null, 24);
  drum(body, amber, 0, -.051, 0, .24, .029, null, 24);
  shell(body, ivory, 0, 0, 0, [
    [-.04, .219, .19], [-.016, .253, .214], [.052, .267, .219], [.084, .239, .186],
  ]);
  box(body, gun, 0, .022, .216, .18, .066, .023);
  box(body, steel, 0, .022, .235, .126, .038, .017);

  // Floating breastplate above a ribbed abdominal bellows.
  drum(body, seal, 0, .225, 0, .166, .318);
  for (let i = 0; i < 4; i++) {
    const w = .169 + .013 * i;
    shell(body, gun, 0, .112 + i * .067, 0, [[0, w, .15], [.037, w + .023, .18], [.052, w, .175]]);
  }
  for (const s of sides) {
    drum(body, steel, s * .184, .218, .028, .028, .318, [0, 0, -s * .16]);
    hose(body, seal, .026, [[s * .161, .062, .078], [s * .241, .195, .11], [s * .19, .417, .054]]);
    hose(body, amber, .011, [[s * .152, .057, .126], [s * .193, .243, .164], [s * .159, .413, .116]]);
  }
  shell(body, seal, 0, 0, 0, [
    [.303, .198, .156], [.42, .23, .174], [.72, .302, .207], [.833, .218, .15],
  ]);
  shell(body, ash, 0, 0, -.004, [
    [.349, .211, .182], [.378, .241, .206], [.451, .271, .219], [.466, .253, .197],
  ]);
  shell(body, gun, 0, 0, 0, [
    [.455, .257, .197], [.485, .263, .209], [.538, .258, .209],
  ]);
  shell(body, ivory, 0, 0, .005, [
    [.486, .262, .217], [.51, .281, .235], [.645, .331, .254], [.77, .329, .229],
    [.85, .213, .173], [.863, .177, .149],
  ], null, 32, .61);
  shell(body, gun, 0, 0, -.222, [
    [.416, .124, .051], [.453, .164, .082], [.745, .161, .073], [.795, .127, .046],
  ]);
  for (let i = 0; i < 7; i++) box(body, seal, 0, .502 + i * .033, -.3, .193, .019, .015);
  for (const s of sides) {
    hose(body, seal, .023, [[s * .118, .655, -.25], [s * .255, .766, -.229],
      [s * .378, .743, -.169], [s * .425, .71, -.063]]);
    const rake = [0, s * .19, s * .31];
    box(body, gun, s * .176, .577, .236, .174, .024, .02, rake);
    box(body, amber, s * .134, .563, .253, .048, .013, .007, rake);
    for (let i = 0; i < 3; i++) box(body, seal, s * (.154 + .03 * i), .77, .226 - i * .005,
      .014, .055, .024, [-.4, s * .19, -s * .34]);
    drum(body, gun, .248 * s, .697, .22, .02, .02, Z, 12);
    drum(body, steel, .248 * s, .697, .232, .012, .008, Z, 6);
    drum(body, gun, .342 * s, .736, 0, .122, .136, X);
    drum(body, steel, .363 * s, .736, 0, .13, .028, X);
    drum(body, steel, .169 * s, .411, .187, .015, .022, Z, 6);
    box(body, seal, s * .088, .418, .204, .086, .012, .014);
  }
  drum(body, gun, 0, .648, .26, .088, .035, Z, 12);
  drum(body, steel, 0, .648, .28, .067, .012, Z, 12);
  drum(body, seal, 0, .648, .29, .054, .012, Z, 12);
  drum(body, signal, 0, .648, .299, .033, .01, Z, 12);
  for (let i = 0; i < 4; i++) drum(body, steel, .054 * Math.sin(Math.PI / 4 + i * TAU / 4),
    .648 + .054 * Math.cos(Math.PI / 4 + i * TAU / 4), .298, .006, .008, Z, 6);
  drum(body, gun, 0, .857, 0, .168, .058);
  drum(body, steel, 0, .919, .014, .101, .09);
  drum(body, gun, 0, .919, .014, .11, .022);
  drum(body, seal, 0, .965, .026, .119, .055);

  // A continuous smoked optical shield under an overhanging ceramic brow.
  shell(head, seal, 0, 0, -.027, [
    [-.162, .113, .117], [-.092, .183, .162], [.047, .205, .171], [.14, .19, .163],
  ]);
  shell(head, ash, 0, 0, -.124, [
    [-.108, .115, .07], [-.074, .17, .09], [.09, .193, .096], [.129, .176, .086],
  ]);
  shell(head, ivory, 0, 0, -.008, [
    [.113, .225, .222], [.136, .229, .225], [.174, .21, .206],
    [.216, .153, .155], [.229, .095, .105],
  ], null, 32, .74);
  shell(head, glass, 0, 0, .073, [
    [-.094, .161, .121], [-.062, .195, .144], [.042, .22, .16], [.1, .216, .148],
    [.113, .202, .138],
  ], null, 32, .67);
  shell(head, ivory, 0, 0, .062, [
    [-.177, .087, .095], [-.154, .125, .117], [-.096, .166, .128], [-.094, .147, .122],
  ]);
  for (const s of sides) {
    drum(head, gun, .217 * s, .027, -.024, .105, .061, X, 20);
    drum(head, ivory, .248 * s, .027, -.024, .087, .027, X, 20);
    drum(head, amber, .265 * s, .027, -.024, .052, .015, X);
    drum(head, gun, .276 * s, .027, -.024, .033, .011, X, 8);
    box(head, gun, s * .161, -.078, .033, .043, .148, .088, [-.54, 0, -s * .46]);
    const lens = [Math.PI / 2, s * .13, 0, 'YXZ'];
    drum(head, gun, .085 * s, .021, .225, .049, .015, lens, 24);
    drum(head, glass, .085 * s, .021, .235, .042, .012, lens, 24);
    drum(head, mint, .085 * s, .021, .243, .023, .009, lens, 20);
    box(head, mint, .114 * s, .021, .239, .069, .012, .012, [0, s * .13, 0]);
    for (const h of sides) drum(head, steel, .265 * s, .027 + h * .066, -.024, .009, .01, X, 6);
    drum(head, gun, .098 * s, .214, .119, .013, .021, [.55, 0, -.35 * s], 8);
  }
  for (let i = -2; i <= 2; i++) box(head, gun, i * .022, -.12, .188, .011, .032, .009, [.19, 0, 0]);
  box(head, gun, 0, .09, .222, .076, .026, .014);
  box(head, mint, 0, .091, .231, .05, .008, .006);
  box(head, ash, 0, .229, -.018, .09, .007, .165);
  box(head, amber, 0, .234, -.018, .052, .006, .165);

  const upperLength = .404, lowerLength = .389;
  const arms = sides.map(s => {
    const shoulder = vec(.451 * s, .736, 0);
    const upper = joint(body, 'Humeral drive', ...shoulder.toArray());
    const lower = joint(body, 'Radial drive');
    const hand = joint(body, 'Glove');
    const index = joint(hand, 'Index', 0, 0, .131);
    const grip = joint(hand, 'Grip', 0, 0, .131);
    const tips = joint(grip, 'Distal joints', 0, 0, .075);
    const thumb = joint(hand, 'Thumb', -.062 * s, -.009, .061);

    ball(body, seal, shoulder.x, .736, 0, .137);
    shell(body, gun, .465 * s, .736, 0, [
      [-.043, .137, .14], [-.025, .153, .155], [.008, .149, .154],
    ], [0, 0, -.19 * s]);
    shell(body, ivory, .465 * s, .736, 0, [
      [-.021, .154, .157], [.018, .167, .163], [.104, .149, .141],
      [.15, .095, .11], [.157, .053, .069],
    ], [0, 0, -.19 * s]);
    drum(body, gun, s * .583, .727, 0, .102, .048, X, 20);
    drum(body, ash, s * .609, .727, 0, .083, .02, X, 20);
    drum(body, gun, s * .623, .727, 0, .05, .011, X, 12);
    drum(body, steel, s * .631, .727, 0, .027, .012, X, 6);
    box(body, amber, s * .474, .783, .154, .103, .037, .014, [.18, .09 * s, -.17 * s]);
    box(body, gun, s * .506, .777, .162, .012, .034, .007, [.18, .09 * s, .2 * s]);
    drum(body, gun, s * .412, .797, .144, .012, .017, Z, 6);

    drum(upper, gun, 0, -.214, 0, .074, .335);
    drum(upper, steel, 0, -.295, 0, .086, .074);
    shell(upper, ivory, 0, 0, .012, [
      [-.295, .077, .082], [-.276, .097, .095], [-.159, .112, .111], [-.124, .096, .092],
    ]);
    box(upper, gun, 0, -.211, .111, .033, .136, .014, [.12, 0, 0]);
    drum(upper, steel, 0, -.244, .117, .01, .01, Z, 6);
    drum(upper, steel, s * .086, -.346, 0, .023, .126);
    hose(upper, seal, .016, [[.064 * s, -.065, -.025], [.115 * s, -.142, -.072],
      [.113 * s, -.275, -.078], [.063 * s, -.382, -.012]]);
    hose(upper, amber, .009, [[.076 * s, -.105, -.009], [.119 * s, -.171, -.036],
      [.111 * s, -.283, -.049], [.063 * s, -.362, -.014]]);
    drum(upper, gun, 0, -upperLength, 0, .093, .187, X, 20);
    drum(upper, steel, .098 * s, -upperLength, 0, .073, .019, X);
    drum(upper, seal, .111 * s, -upperLength, 0, .057, .011, X);
    drum(upper, amber, .118 * s, -upperLength, 0, .032, .009, X, 8);

    drum(lower, gun, 0, -.18, 0, .07, .297);
    shell(lower, ivory, 0, 0, .012, [
      [-.324, .067, .069], [-.304, .08, .082], [-.146, .105, .103],
      [-.091, .103, .106], [-.067, .076, .087],
    ]);
    shell(lower, amber, 0, 0, .012, [
      [-.295, .083, .086], [-.266, .087, .09],
    ]);
    box(lower, gun, 0, -.167, .113, .086, .145, .015, [.13, 0, 0]);
    for (let i = 0; i < 3; i++) box(lower, steel, 0, -.202 + i * .035, .117 + .005 * i,
      .06, .012, .012, [.13, 0, .18]);
    drum(lower, steel, 0, -.331, 0, .072, .034);
    for (const edge of sides) drum(lower, gun, .097 * edge, -.156, .012, .032, .022, X, 8);
    if (s < 0) {
      box(lower, gun, 0, -.271, .103, .109, .073, .046, [.12, 0, 0]);
      box(lower, signal, 0, -.31, .105, .074, .011, .018, [.12, 0, 0]);
    }
    drum(lower, darkSteel, 0, -.359, 0, .063, .025);
    ball(lower, gun, 0, -lowerLength, 0, .058);

    // The hand points along +Z; the knuckle plate sits on the +Y side.
    drum(hand, steel, 0, 0, .042, .061, .032, Z);
    shell(hand, seal, 0, 0, 0, [
      [.024, .049, .035], [.068, .076, .045], [.132, .081, .039], [.15, .069, .029],
    ], Z, 12);
    box(hand, steel, 0, .041, .093, .127, .025, .078, [-.04, 0, 0]);
    box(hand, gun, 0, .056, .092, .078, .012, .051);
    box(hand, signal, 0, .064, .094, .051, .007, .018);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * s * .039;
      const knuckle = i ? grip : index;
      const tip = i ? tips : index;
      const length = [.078, .073, .062, .043][i];
      const start = i ? 0 : .075;
      drum(knuckle, seal, x, 0, .015, .02, .036, X, 8);
      box(knuckle, seal, x, 0, .047, .033, .037, .061);
      box(knuckle, pad, x, .019, .048, .029, .007, .042);
      drum(tip, seal, x, 0, start, .018, .033, X, 8);
      box(tip, seal, x, -.003, start + length * .5, .031, .032, length, [.1, 0, 0]);
      box(tip, pad, x, .013, start + length * .54, .026, .006, length * .59, [.1, 0, 0]);
      drum(tip, seal, x, -.006, start + length, .015, .03, X, 8);
    }
    drum(thumb, seal, 0, 0, .036, .024, .082, Z, 10);
    drum(thumb, seal, .01 * s, -.013, .092, .02, .059, [.4 + Math.PI / 2, .45 * s, 0, 'YXZ'], 10);
    return { s, shoulder, upper, lower, hand, index, grip, tips, thumb };
  });
  finish();

  const target = vec(), aim = vec(), goal = vec(), reach = vec(), bend = vec();
  const up = vec(0, 1, 0), upperY = vec(), lowerY = vec(), hinge = vec(), front = vec();
  const basis = new THREE.Matrix4();
  function orient(node, axis) {
    front.crossVectors(hinge, axis);
    node.quaternion.setFromRotationMatrix(basis.makeBasis(hinge, axis, front));
  }

  // Two fixed-length links, with a low, outboard elbow even for high targets.
  function solve({ shoulder, upper, lower, hand, s }) {
    reach.subVectors(hand.position, shoulder);
    const distance = Math.min(reach.length(), upperLength + lowerLength - .005);
    reach.normalize();
    hand.position.copy(shoulder).addScaledVector(reach, distance);
    const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
    bend.set(.42 * s, -1, -.29);
    bend.addScaledVector(reach, -bend.dot(reach)).normalize();
    lower.position.copy(shoulder).addScaledVector(reach, along)
      .addScaledVector(bend, Math.sqrt(upperLength ** 2 - along ** 2));
    upperY.subVectors(shoulder, lower.position).normalize();
    lowerY.subVectors(lower.position, hand.position).normalize();
    hinge.crossVectors(lowerY, upperY).normalize();
    orient(upper, upperY);
    orient(lower, lowerY);
  }

  function pose(x, y, z, activity, time, module) {
    const relay = module === 'relay';
    const work = THREE.MathUtils.clamp(activity, 0, 1);
    const sweep = Math.sin(time * 2.65) * work;
    const idle = Math.sin(time * 1.64) * (1 - work);
    const turn = Math.atan2(x, z) * (.32 + .12 * work);
    body.rotation.y = turn;
    target.set(x, y - body.position.y, z).applyAxisAngle(up, -turn);
    aim.subVectors(target, head.position);
    head.rotation.set(-Math.atan2(aim.y, Math.hypot(aim.x, aim.z)) + idle * .017,
      Math.atan2(aim.x, aim.z), -.053 + idle * .029 + work * .049, 'YXZ');
    signal[1].color.setHex(relay ? 0xf49830 : 0x91ebca);
    signal[1].emissive.copy(signal[1].color);
    signal[1].emissiveIntensity = 1.1 + work + .32 * sweep;
    for (const arm of arms) {
      const { s, shoulder, hand, index, grip, tips, thumb } = arm;
      const pointing = s < 0;
      hand.position.set(s * .373, (pointing ? .227 : .299) + s * idle * .013, .348);
      if (pointing) {
        goal.subVectors(target, shoulder).normalize().multiplyScalar(relay ? .602 : .67).add(shoulder);
        goal.y -= .117;
        goal.x += .074 * sweep;
        goal.z += .031 * sweep;
      } else {
        goal.set(relay ? .18 : .305, (relay ? .527 : .395) - .037 * sweep, .478);
      }
      hand.position.lerp(goal, work);
      solve(arm);
      aim.subVectors(target, hand.position);
      const pitch = -Math.atan2(aim.y, Math.hypot(aim.x, aim.z));
      const yaw = Math.atan2(aim.x, aim.z);
      hand.rotation.set(
        THREE.MathUtils.lerp(.19, pointing ? pitch : -.24 - .1 * sweep, work),
        THREE.MathUtils.lerp(-s * .34, pointing ? yaw : -.64 + yaw * .24, work),
        pointing ? .98 - .19 * work : -1.28 - work * (relay ? 1.61 : .72), 'YXZ',
      );
      index.rotation.x = .54 * (1 - work) + (pointing ? 0 : .24 * work);
      grip.rotation.x = .65 + work * (pointing ? .43 : -.42);
      tips.rotation.x = .72 + work * (pointing ? .47 : -.39);
      thumb.rotation.set(.43 + work * .19, -s * (.59 - work * (pointing ? .75 : .21)), 0);
    }
  }

  pose(-1.55, 1.55, 1.85, 0, 0, 'scanner');
  return { root, pose };
}
