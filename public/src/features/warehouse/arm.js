import * as THREE from '../galaxy/vendor/three.module.js';

const SHOULDER = 1.2, BOOM = 2.18, STICK = 2.1, WRIST = .58;
const LUG_X = 1.34, LUG_Y = -.26;
const AMBER = 0xf49830, OCHRE = 0xbc5919, IVORY = 0xeae4d6, MINT = 0x91ebca;
const STEEL = 0xa5b1b6, GUN = 0x43505c, RUBBER = 0x1b222c, BLACK = 0x0d141a;
const TAU = Math.PI * 2;

// A small linear mask for orange-peel enamel and short burnished scratches.
function enamel() {
  const size = 128, data = new Uint8Array(size * size * 4);
  let seed = 73;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function dab(x, y, value) {
    const i = 4 * (y * size + x % size);
    data[i] = data[i + 1] = data[i + 2] = value;
    data[i + 3] = 255;
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) dab(x, y, 226 + 29 * random());
  }
  for (let i = 0; i < 63; i++) {
    const x = Math.floor(random() * size), y = Math.floor(random() * size);
    const length = 1 + Math.floor(9 * random() ** 3);
    for (let j = 0; j < length; j++) dab(x + j, y, 64 + 139 * random());
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Bake each rigid assembly by surface finish. Paint colors share a draw call.
function foundry() {
  const finish = (metalness, roughness, emissive = 0) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, metalness, roughness, emissive, emissiveIntensity: 1.6 });
  const paint = finish(.16, .38), alloy = finish(.74, .31);
  const rubber = finish(.04, .72), lamp = finish(.1, .25, MINT);
  paint.map = paint.roughnessMap = enamel();
  const batches = new Map();

  function add(part, color, geo, x, y, z) {
    const material = color === MINT ? lamp : color === STEEL || color === GUN ? alloy :
      color === BLACK || color === RUBBER ? rubber : paint;
    if (!batches.has(part)) batches.set(part, new Map());
    const surfaces = batches.get(part);
    if (!surfaces.has(material)) surfaces.set(material, { positions: [], normals: [], colors: [], uvs: [], indices: [] });
    const { positions, normals, colors, uvs, indices } = surfaces.get(material);
    const base = positions.length / 3;
    const { position, normal, uv } = geo.attributes;
    const enamelPlate = material === paint && geo.type === 'ExtrudeGeometry';
    const tint = new THREE.Color(color);
    for (let i = 0; i < position.count; i++) {
      const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
      positions.push(x + position.getX(i), y + position.getY(i), z + position.getZ(i));
      normals.push(nx, ny, nz);
      if (material.map) uvs.push(uv.getX(i) + x, uv.getY(i) + y);
      // Rubbed edges on the chamfered enamel; darker paint on recessed returns.
      const bevel = enamelPlate && Math.abs(nz) > .1 && Math.abs(nz) < .95;
      const wear = bevel ? .09 + .07 * Math.sin(83 * position.getX(i) + 39 * position.getY(i)) : 0;
      const shade = 1 - wear + .11 * Math.min(ny, 0);
      colors.push(tint.r * shade + wear, tint.g * shade + wear, tint.b * shade + wear);
    }
    const index = geo.index;
    for (let i = 0; i < (index ? index.count : position.count); i++) indices.push(base + (index ? index.getX(i) : i));
  }

  function plate(part, color, x, y, z, outline, depth, bevel = .012) {
    const shape = new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u, v)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: depth - 2 * bevel, bevelEnabled: bevel > 0,
      bevelSegments: 1, bevelThickness: bevel, bevelSize: bevel,
    });
    add(part, color, geo, x, y, z - depth / 2 + bevel);
  }

  function box(part, color, x, y, z, w, h, d, angle = 0) {
    add(part, color, new THREE.BoxGeometry(w, h, d).rotateZ(angle), x, y, z);
  }

  function drum(part, color, x, y, z, radius, height, top = radius, segments = 32) {
    add(part, color, new THREE.CylinderGeometry(top, radius, height, segments), x, y, z);
  }

  function axle(part, color, x, y, z, radius, depth, segments = 32) {
    add(part, color, new THREE.CylinderGeometry(radius, radius, depth, segments).rotateX(TAU / 4), x, y, z);
  }

  function hose(part, color, radius, points) {
    const line = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    add(part, color, new THREE.TubeGeometry(line, points.length * 3, radius, 8), 0, 0, 0);
  }

  function cast() {
    for (const [part, surfaces] of batches) {
      for (const [material, data] of surfaces) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
        if (data.uvs.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
        geo.setIndex(data.indices);
        const mesh = new THREE.Mesh(geo, material);
        mesh.castShadow = mesh.receiveShadow = true;
        part.add(mesh);
      }
    }
    batches.clear();
  }
  return { plate, box, drum, axle, hose, cast };
}

function group(name, parent, x = 0, y = 0) {
  const part = new THREE.Group();
  part.name = name;
  part.position.set(x, y, 0);
  parent?.add(part);
  return part;
}

export function createArm() {
  const root = group('Payload arm');
  const turret = group('Slew', root);
  const boom = group('Shoulder', turret, 0, SHOULDER);
  const stick = group('Elbow', boom, BOOM);
  const ram = group('Counterbalance', turret, .5, .915);
  const piston = group('Piston', ram, 0, .81);
  const head = group('Tool center', root);
  const clamp = group('Clamp', head), vacuum = group('Vacuum', head);
  const fingers = [group('Left jaw', clamp), group('Right jaw', clamp)];
  const { plate, box, drum, axle, hose, cast } = foundry();

  // Anchored pedestal, turntable race and forked shoulder saddle.
  drum(root, RUBBER, 0, .035, 0, .72, .07, .72, 12);
  drum(root, GUN, 0, .102, 0, .73, .085, .709, 12);
  drum(root, OCHRE, 0, .205, 0, .57, .125, .51);
  drum(root, AMBER, 0, .335, 0, .51, .145, .486);
  drum(root, BLACK, 0, .438, 0, .497, .065);
  drum(root, STEEL, 0, .481, 0, .489, .027);
  box(root, GUN, 0, .325, .483, .326, .16, .061);
  box(root, BLACK, 0, .325, .515, .271, .115, .012);
  for (let i = 0; i < 3; i++) box(root, MINT, -.089 + i * .044, .332, .523, .018, .057, .01);
  axle(root, STEEL, .077, .323, .532, .043, .03, 6);
  axle(root, RUBBER, .077, .323, .55, .028, .023, 12);
  for (let i = 0; i < 12; i++) {
    const t = TAU * i / 12, x = .63 * Math.cos(t), z = .63 * Math.sin(t);
    drum(root, BLACK, x, .151, z, .05, .014, .05, 12);
    drum(root, STEEL, x, .176, z, .036, .044, .036, 6);
  }
  drum(turret, GUN, 0, .54, 0, .515, .092);
  drum(turret, MINT, 0, .592, 0, .509, .018);
  drum(turret, AMBER, 0, .683, 0, .499, .166, .46);
  drum(turret, RUBBER, 0, .789, 0, .398, .058);
  for (const s of [-1, 1]) {
    plate(turret, AMBER, 0, 0, s * .31, [
      [-.31, .742], [.295, .742], [.315, 1.22], [.19, 1.42], [-.19, 1.42], [-.33, 1.2],
    ], .147, .025);
    box(turret, GUN, -.012, .847, s * .389, .386, .075, .022);
    for (let i = -2; i <= 2; i++) box(turret, BLACK, i * .067, .85, s * .402, .036, .053, .013, -.28);
    plate(turret, GUN, 0, 0, s * .135, [
      [.238, .718], [.43, .718], [.577, .881], [.542, .978], [.375, .951], [.251, .862],
    ], .083);
    plate(boom, OCHRE, LUG_X, LUG_Y, s * .135, [
      [-.181, .131], [.155, .131], [.074, -.045], [-.058, -.057],
    ], .087);
  }

  // Gas spring between the slewing saddle and the moving underside lug.
  axle(ram, RUBBER, 0, 0, 0, .089, .37);
  axle(ram, STEEL, 0, 0, 0, .058, .404, 12);
  axle(boom, GUN, LUG_X, LUG_Y, 0, .07, .379);
  axle(boom, STEEL, LUG_X, LUG_Y, 0, .042, .396, 12);
  drum(ram, GUN, 0, .444, 0, .098, .783);
  drum(ram, RUBBER, 0, .133, 0, .111, .089);
  drum(ram, OCHRE, 0, .401, 0, .103, .434);
  drum(ram, AMBER, 0, .386, 0, .106, .372);
  drum(ram, IVORY, 0, .532, 0, .107, .036);
  drum(ram, STEEL, 0, .742, 0, .102, .041);
  drum(ram, RUBBER, 0, .806, 0, .113, .084, .085);
  drum(piston, STEEL, 0, .5, 0, .049, 1, .049, 20);
  hose(ram, BLACK, .019, [[0, .095, .08], [.099, .161, .105], [.11, .416, .101],
    [.102, .646, .089], [.06, .687, .043]]);

  // Concentric reducers, recessed inspection covers and socket bolts.
  function joint(part, x, r, half, cover) {
    axle(part, GUN, x, 0, 0, r, 2 * half);
    for (const s of [-1, 1]) {
      axle(part, RUBBER, x, 0, s * half * .822, r * 1.022, half * .224);
      axle(part, STEEL, x, 0, s * half * .922, r * 1.033, half * .041);
      const face = (color, radius, offset, depth, segments) =>
        axle(part, color, x, 0, s * (half + r * offset), r * radius, r * depth, segments);
      face(BLACK, .94, .035, .085);
      face(STEEL, .89, .097, .053);
      face(cover, .82, .165, .115);
      face(GUN, .5, .231, .034);
      face(RUBBER, .44, .258, .035);
      face(STEEL, .335, .29, .052, 12);
      face(GUN, .235, .326, .038, 6);
      box(part, MINT, x, 0, s * (half + .35 * r), r * .305, r * .074, .009);
      for (let i = 0; i < 6; i++) {
        const a = TAU * i / 6;
        axle(part, GUN, x + .667 * r * Math.cos(a), .667 * r * Math.sin(a),
          s * (half + .23 * r), .064 * r, .045 * r, 6);
      }
    }
  }
  joint(boom, 0, .355, .392, IVORY);
  joint(stick, 0, .294, .343, IVORY);
  joint(stick, STICK, .201, .21, AMBER);

  // Hollow box boom. The two cheeks carry the elbow on either side of the stick.
  plate(boom, GUN, 0, 0, 0, [
    [.09, -.213], [1.45, -.174], [1.67, -.092], [1.67, .154], [.45, .285], [.11, .241],
  ], .39, .026);
  for (const s of [-1, 1]) {
    plate(boom, AMBER, 0, 0, s * .224, [
      [.115, -.245], [.57, -.232], [1.17, -.172], [1.69, -.188], [2.04, -.236],
      [2.24, -.157], [2.24, .153], [2.02, .23], [1.6, .221], [.5, .312], [.105, .264],
    ], .119, .022);
    plate(boom, OCHRE, 0, 0, s * .287, [
      [.378, -.145], [1.558, -.092], [1.776, .068], [1.61, .155], [.48, .208], [.374, .129],
    ], .022, .008);
    plate(boom, AMBER, 0, 0, s * .3, [
      [.417, -.115], [1.54, -.065], [1.695, .061], [1.56, .124], [.505, .183], [.417, .113],
    ], .025, .008);
    box(boom, RUBBER, .697, .027, s * .317, .392, .148, .016, -.035);
    for (let i = 0; i < 5; i++) box(boom, GUN, .56 + .067 * i, .03, s * .329, .031, .114, .013, -.32);
    for (let i = 0; i < 3; i++) box(boom, IVORY, 1.27 + i * .09, .03, s * .315, .052, .135, .009, -.42);
    for (const [x, y] of [[.462, -.064], [.473, .113], [1.579, .048]]) {
      axle(boom, GUN, x, y, s * .315, .02, .012, 6);
    }
    box(boom, BLACK, 1.035, -.025, s * .314, .158, .062, .006);
    box(boom, IVORY, 1.009, -.016, s * .318, .078, .012, .004);
    box(boom, IVORY, 1.031, -.036, s * .318, .122, .007, .004);
    hose(boom, RUBBER, .045, [[.04, .234, s * .102], [.25, .435, s * .102], [.67, .391, s * .102],
      [1.23, .341, s * .102], [1.74, .355, s * .102], [BOOM - .06, .207, s * .102]]);
    for (const x of [.51, 1.42]) {
      box(boom, GUN, x, .405 - x * .07, s * .102, .085, .185, .126, -.071);
      box(boom, STEEL, x, .5 - x * .07, s * .102, .04, .014, .136, -.071);
    }
  }

  // Split forearm cowling, feed lines and raised service spine.
  plate(stick, RUBBER, 0, 0, 0, [
    [.111, -.177], [1.89, -.102], [1.92, .119], [.21, .204],
  ], .28, .018);
  plate(stick, AMBER, 0, 0, 0, [
    [.11, -.2], [.533, -.223], [1.374, -.156], [1.468, -.073], [1.468, .132],
    [1.316, .177], [.37, .227], [.114, .194],
  ], .31, .021);
  plate(stick, IVORY, 0, 0, 0, [
    [1.526, -.112], [1.944, -.146], [2.124, -.088], [2.119, .12], [1.526, .143],
  ], .32, .016);
  for (const s of [-1, 1]) {
    plate(stick, OCHRE, 0, 0, s * .158, [
      [.351, -.108], [1.211, -.093], [1.361, .02], [1.268, .083], [.481, .125], [.351, .054],
    ], .017, .005);
    plate(stick, GUN, 0, 0, s * .169, [
      [.39, -.077], [1.187, -.061], [1.292, .017], [.5, .094], [.39, .042],
    ], .019, .007);
    box(stick, BLACK, .8, .009, s * .181, .52, .062, .012, -.035);
    box(stick, MINT, .737, .011, s * .189, .352, .026, .007, -.035);
    for (let i = 0; i < 3; i++) box(stick, GUN, 1.59 + i * .067, .02, s * .163, .031, .157, .014, -.27);
    hose(stick, s > 0 ? RUBBER : GUN, .032, [[.04, .193, s * .075], [.267, .347, s * .075],
      [.7, .303, s * .075], [1.39, .248, s * .075], [1.71, .269, s * .075], [STICK - .08, .121, s * .075]]);
  }
  for (const x of [.51, 1.335]) box(stick, GUN, x, .296 - x * .079, 0, .087, .167, .234, -.07);
  for (let i = 0; i < 5; i++) box(stick, RUBBER, .731 + i * .084, .228 - i * .004, 0, .047, .019, .207, -.053);
  box(stick, GUN, 1.72, .166, 0, .169, .047, .241);
  box(stick, MINT, 1.72, .192, 0, .093, .011, .126);

  // World-level wrist. Both tool assemblies share the top-of-payload origin.
  drum(head, GUN, 0, .426, 0, .137, .202);
  drum(head, BLACK, 0, .351, 0, .176, .078);
  drum(head, MINT, 0, .343, 0, .179, .026);
  drum(head, STEEL, 0, .303, 0, .18, .027);
  drum(head, AMBER, 0, .257, 0, .201, .069, .184);
  box(clamp, GUN, 0, .149, 0, 1.279, .122, .203);
  plate(clamp, IVORY, 0, 0, 0, [
    [-.386, .159], [.386, .159], [.313, .234], [-.313, .234],
  ], .253);
  for (const s of [-1, 1]) {
    box(clamp, BLACK, 0, .124, s * .105, 1.25, .043, .017);
    box(clamp, STEEL, 0, .123, s * .115, 1.23, .014, .009);
    box(clamp, GUN, 0, .204, s * .13, .29, .051, .016);
    for (let i = -1; i <= 1; i++) box(clamp, MINT, i * .064, .204, s * .14, .043, .023, .01);
    box(clamp, RUBBER, s * .62, .15, 0, .053, .135, .233);
    const jaw = fingers[s > 0 ? 1 : 0];
    box(jaw, RUBBER, s * .014, -.119, 0, .028, .202, .288);
    plate(jaw, AMBER, 0, 0, 0, [
      [s * .036, -.201], [s * .093, -.178], [s * .139, .019], [s * .134, .099],
      [s * .046, .104], [s * .036, -.028],
    ], .25, .009);
    plate(jaw, GUN, s * .049, .093, 0, [
      [-.089, -.034], [-.061, -.063], [.062, -.063], [.089, -.036], [.089, .063], [-.089, .063],
    ], .281, .009);
    for (const side of [-1, 1]) {
      axle(jaw, STEEL, s * .057, .086, side * .147, .042, .023, 12);
      axle(jaw, BLACK, s * .057, .086, side * .16, .021, .008, 6);
      box(jaw, OCHRE, s * .075, -.071, side * .126, .025, .11, .006, -s * .17);
    }
  }

  box(vacuum, GUN, 0, .165, 0, .615, .092, .38);
  box(vacuum, IVORY, 0, .207, 0, .53, .048, .414);
  for (const x of [-.239, .239]) {
    box(vacuum, AMBER, x, .147, 0, .149, .076, .499);
    hose(vacuum, BLACK, .016, [[x * .53, .287, 0], [x, .272, -.049], [x * 1.1, .219, -.15], [x, .18, -.193]]);
    for (const z of [-.17, .17]) {
      drum(vacuum, STEEL, x, .099, z, .047, .057, .047, 16);
      drum(vacuum, RUBBER, x, .064, z, .061, .048, .085, 20);
      drum(vacuum, GUN, x, .072, z, .089, .014, .089, 20);
      drum(vacuum, BLACK, x, .022, z, .101, .044, .059, 20);
    }
  }
  cast();

  function pose(x, y, z, grip = 0, tool = 'clamp') {
    const yaw = Math.atan2(x, z);
    const reach = Math.hypot(x, z), rise = y + WRIST - SHOULDER;
    const distance = THREE.MathUtils.clamp(Math.hypot(reach, rise), BOOM - STICK, BOOM + STICK);
    const elbow = -Math.acos(THREE.MathUtils.clamp(
      (distance * distance - BOOM * BOOM - STICK * STICK) / (2 * BOOM * STICK), -1, 1));
    const shoulder = Math.atan2(rise, reach) - Math.atan2(STICK * Math.sin(elbow), BOOM + STICK * Math.cos(elbow));
    turret.rotation.y = yaw - Math.PI / 2;
    boom.rotation.z = shoulder;
    stick.rotation.z = elbow;
    const cos = Math.cos(shoulder), sin = Math.sin(shoulder);
    const dx = LUG_X * cos - LUG_Y * sin - ram.position.x;
    const dy = SHOULDER + LUG_X * sin + LUG_Y * cos - ram.position.y;
    ram.rotation.z = Math.atan2(-dx, dy);
    piston.scale.y = Math.max(.001, Math.hypot(dx, dy) - piston.position.y);
    // Forward kinematics keeps the tool attached even beyond the reach limit.
    const radius = BOOM * cos + STICK * Math.cos(shoulder + elbow);
    const height = SHOULDER + BOOM * sin + STICK * Math.sin(shoulder + elbow);
    head.position.set(radius * Math.sin(yaw), height - WRIST, radius * Math.cos(yaw));
    vacuum.visible = tool === 'vacuum';
    clamp.visible = !vacuum.visible;
    const halfGap = .42 + .119 * (1 - THREE.MathUtils.clamp(grip, 0, 1));
    fingers[0].position.x = -halfGap;
    fingers[1].position.x = halfGap;
    return { yaw, shoulder, elbow };
  }
  pose(1.45, 1.55, 1.85);
  return { root, pose };
}
