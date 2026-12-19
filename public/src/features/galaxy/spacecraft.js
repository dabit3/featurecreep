import * as THREE from './vendor/three.module.js';

const TAU = Math.PI * 2;
const ceramic = 0xe4e5df, pearl = 0xc0c9cb, ash = 0x89969f;
const seal = 0x111822, carbon = 0x28303a, titanium = 0x586572;
const amber = 0xef952c, brass = 0xbb7544;
const engines = new WeakMap();

// A batch is one material, with paint and local occlusion baked into its vertices.
function batch(material) {
  const positions = [], colors = [];
  const color = new THREE.Color();
  function triangle(a, b, c, paint) {
    positions.push(...a, ...b, ...c);
    color.setHex(paint);
    for (let i = 0; i < 3; ++i) colors.push(color.r, color.g, color.b);
  }
  function quad(a, b, c, d, paint) {
    triangle(a, b, c, paint);
    triangle(a, c, d, paint);
  }
  function mesh() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, material);
  }
  return { triangle, quad, mesh };
}

function plating(roughness, metalness) {
  return batch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness }));
}

// Join counterclockwise sections in order from nose to tail.
function loft(layer, paint, rings, caps = true) {
  const front = rings[0], back = rings[rings.length - 1];
  for (let i = 0; i < front.length; ++i) {
    const j = (i + 1) % front.length;
    for (let k = 1; k < rings.length; ++k) {
      const a = rings[k - 1], b = rings[k];
      layer.quad(a[i], a[j], b[j], b[i], typeof paint === 'function' ? paint(i, k) : paint);
    }
    if (caps && i > 0 && j !== 0) {
      layer.triangle(front[0], front[j], front[i], typeof paint === 'function' ? seal : paint);
      layer.triangle(back[0], back[i], back[j], typeof paint === 'function' ? seal : paint);
    }
  }
}

function section(x, y, z, w, h, cut) {
  const a = w * cut, b = h * cut;
  return [[w,b],[a,h],[-a,h],[-w,b],[-w,-b],[-a,-h],[a,-h],[w,-b]]
    .map(([u,v]) => [x + u, y + v, z]);
}

function shell(layer, paint, x, stations, cut = .61) {
  loft(layer, paint, stations.map(([z, w, h, y = 0, offset = 0]) =>
    section(x + offset, y, z, w, h, cut)));
}

function block(layer, paint, x, y, z, w, h, depth, cut = .85) {
  shell(layer, paint, x, [[z - depth/2,w/2,h/2,y],[z + depth/2,w/2,h/2,y]], cut);
}

// Turning a radial profile about the local drive axis also makes open bells.
function turn(layer, paint, x, y, profile, segments = 32, caps = true) {
  loft(layer, paint, profile.map(([z, r]) => Array.from({length: segments}, (_, i) => {
    const a = TAU * i / segments;
    return [x + r * Math.cos(a), y + r * Math.sin(a), z];
  })), caps);
}

function halo(ship, texture, color, x, y, z, size) {
  const material = new THREE.SpriteMaterial({
    color, map: texture, toneMapped: false, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const light = new THREE.Sprite(material);
  light.position.set(x, y, z);
  light.scale.set(size, size, 1);
  ship.add(light);
  return light;
}

// Project the markings once across the assembled tiles so seams stay registered.
function finishSkin(mesh) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 768, 768);
  ctx.setTransform(128, 0, 0, 128, 384, 384);
  const graphite = '#323e4b', joint = '#818e9a', safety = '#e69532';
  function line(points, width = .011, color = joint) {
    ctx.beginPath();
    for (const [x,z] of points) ctx.lineTo(x,z);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function rectangle(x, z, w, d, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x,z,w,d);
  }
  function access(x, z, w, d) {
    const r = .032;
    line([[x+r,z],[x+w-r,z],[x+w,z+r],[x+w,z+d-r],[x+w-r,z+d],
      [x+r,z+d],[x,z+d-r],[x,z+r],[x+r,z]]);
    rectangle(x+.027,z+.03,.045,.022,graphite);
    rectangle(x+w-.072,z+d-.054,.045,.022,graphite);
  }
  function shade(x,z,w,d) {
    ctx.save();
    ctx.translate(x,z);
    ctx.scale(w,d);
    const ao = ctx.createRadialGradient(0,0,.55,0,0,1);
    ao.addColorStop(0,'rgba(18,32,46,.56)');
    ao.addColorStop(.65,'rgba(18,32,46,.18)');
    ao.addColorStop(1,'rgba(18,32,46,0)');
    rectangle(-1,-1,2,2,ao);
    ctx.restore();
  }
  shade(0,-1.21,.78,1.48);
  shade(0,.35,.48,.48);
  shade(0,1.13,.59,.87);
  for (const s of [-1,1]) {
    ctx.save();
    ctx.scale(s,1);
    // Wing roots in the lee of the engine housings.
    shade(1.02,.54,.25,1.8);
    shade(1.99,1.18,.25,1.03);
    line([[.29,-2.8],[.29,-2.59],[.46,-2.3],[.66,-1.36],[.74,-.65],[.74,.93],[.54,1.74]]);
    line([[.45,.018],[.6,.018],[.7,.13],[.741,.13]]);
    access(.488,.29,.19,.49);
    rectangle(.507,.35,.033,.223,safety);
    rectangle(.56,.35,.014,.223,joint);
    rectangle(.56,.625,.072,.03,graphite);
    line([[.42,1.455],[.59,1.455],[.704,1.3]]);
    rectangle(.594,1.091,.034,.131,graphite);
    rectangle(.542,1.091,.027,.131,safety);
    line([[1.27,-.65],[1.4,-.499],[1.61,-.499],[1.74,-.65]]);
    rectangle(1.421,-.81,.17,.065,graphite);
    for (const a of [1.23,1.78]) {
      line([[a,-.372],[a,-.171],[a+.066,-.056],[a+.066,1.53]]);
      for (const z of [-.24,.054,.681,.874,1.34]) rectangle(a+.005,z,.033,.026,graphite);
    }
    line([[1.08,-.144],[1.315,-.144],[1.357,-.198],[1.653,-.198],[1.726,-.147],[1.924,-.147]]);
    access(1.325,-.333,.355,.239);
    line([[1.055,1.235],[1.268,1.235],[1.333,1.302],[1.666,1.302],[1.732,1.235],[1.96,1.235]]);
    rectangle(1.687,.196,.054,.404,safety);
    rectangle(1.777,.485,.028,.115,graphite);
    rectangle(1.778,.237,.019,.22,graphite);
    rectangle(1.25,.08,.042,.113,graphite);
    rectangle(1.248,.225,.044,.032,graphite);
    // Hinge lines, service panels and the two-piece outer elevons.
    line([[1.884,.22],[2.402,.823],[2.405,1.41],[2.286,1.529],[1.892,1.411]],.014);
    line([[1.846,1.571],[2.367,1.74],[2.45,1.721],[2.913,1.915]],.019,graphite);
    line([[1.846,1.632],[2.367,1.801],[2.45,1.782],[2.913,1.976]]);
    line([[2.073,1.621],[2.073,1.988]],.015);
    line([[2.668,1.84],[2.668,2.32]],.015);
    line([[2.562,.908],[2.72,1.106],[2.72,1.621],[2.587,1.716]]);
    for (let i=0; i<4; ++i) rectangle(2.626,1.34+.057*i,.059,.028,graphite);
    for (let i=0; i<3; ++i) rectangle(2.11+i*.082,1.754+i*.024,.05,.09,graphite);
    rectangle(2.495,.596,.014,1.677,graphite);
    ctx.restore();
  }
  line([[-.52,-.45],[-.36,-.54],[.36,-.54],[.52,-.45]],.013,graphite);
  rectangle(-.125,-.36,.25,.029,safety);
  for (let i = 0; i < 4; ++i) rectangle(-.115+i*.067,-.304,.031,.046,graphite);
  // Port fleet code and starboard survey insignia.
  ctx.save();
  ctx.translate(-2.158,1.105);
  ctx.rotate(-Math.PI/2);
  ctx.scale(.01,.01);
  ctx.font = 'bold 39px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = graphite;
  ctx.fillText('01',0,12);
  ctx.restore();
  line([[2.029,1.254],[2.164,.826],[2.309,1.254],[2.164,1.178],[2.029,1.254]],.034,graphite);
  line([[2.164,1.04],[2.164,1.358]],.035,safety);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  mesh.material.map = texture;
  const position = mesh.geometry.attributes.position;
  const uv = [];
  for (let i=0; i<position.count; ++i) uv.push(.5 + position.getX(i)/6, .5 - position.getZ(i)/6);
  mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
}

function canopy() {
  const glass = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .13, metalness: .57, emissive: 0x030911,
  });
  // The orbit scene has no environment cubemap. Give the glass a soft blue limb.
  glass.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 ray = reflect(-normalize(vViewPosition), normal);
      float fresnel = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
      float horizon = ray.y + .16 * ray.x - .62;
      vec3 reflectedSky = vec3(.034,.12,.22) * smoothstep(-.26,.15,horizon);
      reflectedSky += vec3(.28,.48,.66) * exp(-abs(horizon) * 14.);
      outgoingLight += reflectedSky * (.35 + 1.4 * fresnel);
      #include <opaque_fragment>
    `);
  };
  return batch(glass);
}

function exhaustMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { brightness: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 viewRay, face;
      varying float distanceAlong;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        viewRay = -p.xyz;
        face = normalMatrix * normal;
        distanceAlong = position.z;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec3 viewRay, face;
      varying float distanceAlong;
      uniform float brightness;
      void main() {
        float radial = max(0.,dot(normalize(viewRay),normalize(face)));
        float falloff = pow(max(0.,1.-distanceAlong), 1.8);
        vec3 tint = mix(vec3(.025,.26,1.),vec3(.46,.96,1.),falloff);
        gl_FragColor = vec4(tint, brightness * radial * radial * falloff);
        #include <colorspace_fragment>
      }
    `,
  });
}

function buildCabin({ hull, frame, alloy, glazing, lamps }) {
  // Pressure vessel, thermal undertray and separate nose / shoulder tiles.
  shell(frame, carbon, 0, [
    [-3,.17,.12,-.07],[-2.52,.46,.25,-.04],[-1.24,.78,.42],
    [-.24,.91,.46],[.9,.85,.41],[1.78,.63,.34],[2.02,.49,.25],
  ]);
  shell(hull, pearl, 0, [[-2.94,.25,.12,-.04],[-2.56,.46,.235],[-2.3,.535,.29]]);
  shell(hull, ceramic, 0, [[-2.275,.54,.28,.02],[-1.45,.754,.405,.036],[-1.23,.79,.425,.035]]);
  shell(hull, ceramic, 0, [[-1.205,.795,.425,.035],[-.38,.92,.455,.04],[-.18,.93,.45,.04]]);
  shell(hull, pearl, 0, [[-.15,.93,.44,.04],[.78,.898,.411,.035],[1.02,.838,.39,.03]]);
  shell(hull, ceramic, 0, [[1.045,.83,.39,.03],[1.65,.692,.35,.014],[1.82,.61,.325]]);
  shell(frame, seal, 0, [[-2.52,.23,.033,.239],[-1.62,.55,.235,.39],
    [-.79,.58,.28,.48],[-.23,.47,.135,.48],[-.06,.415,.1,.463]], .47);
  // Optical navigation head and raked windscreen.
  turn(alloy, titanium, 0,-.059, [[-3.038,.091],[-3,.111],[-2.953,.111]], 16);
  turn(glazing, 0x205073, 0,-.059, [[-3.048,.062],[-3.035,.07]], 16);
  shell(glazing, (i) => [0x18425d,0x38718a,0x204d62,0x0d2638][i] ?? 0x0a1b28, 0,
    [[-2.43,.235,.04,.284],[-1.64,.515,.23,.425],[-1.49,.532,.24,.456]], .47);
  shell(glazing, (i) => [0x193755,0x255575,0x234960,0x0e2839][i] ?? 0x0b1c30, 0,
    [[-1.45,.534,.24,.465],[-.89,.548,.278,.51],[-.69,.53,.257,.508]], .47);
  shell(alloy, titanium, 0, [[-1.49,.547,.245,.46],[-1.45,.55,.249,.47]], .47);
  shell(hull, ceramic, 0, [[-.655,.564,.273,.495],[-.56,.559,.269,.493],[-.08,.45,.135,.49]], .47);
  shell(frame, carbon, 0, [[-.065,.428,.102,.498],[.93,.418,.118,.44],[1.87,.32,.12,.324]]);
  shell(hull, pearl, 0, [[-.045,.405,.103,.502],[.78,.393,.12,.456]]);
  // Circular zenith docking hatch and recessed service ladders.
  for (const [radius, height, paint] of [[.32,.617,carbon],[.286,.64,ash],[.245,.647,seal],[.218,.657,pearl]]) {
    const ring = y => Array.from({length: 24}, (_, i) =>
      [radius * Math.cos(TAU*i/24), y, .352 - radius * Math.sin(TAU*i/24)]);
    loft(alloy, paint, [ring(.52), ring(height)]);
  }
  block(alloy, titanium, 0,.661,.35,.23,.018,.048);
  for (let i = 0; i < 8; ++i) {
    const phi = TAU * i/8;
    block(alloy, i%4 ? titanium : amber, .274*Math.cos(phi),.645,
      .352+.274*Math.sin(phi),.052,.029,.049);
  }
  for (let i = 0; i < 7; ++i) {
    block(alloy, i === 0 ? amber : titanium, 0,.577 - .014*i,.88 + .114*i,.57 - .019*i,.036,.063);
  }
  // Aft equipment bay: radiator slots flanking a recessed service coupling.
  block(frame, seal, 0,0,2.015,.944,.437,.153,.65);
  block(alloy, titanium, 0,0,2.095,.53,.286,.043,.65);
  block(frame, carbon, 0,0,2.123,.486,.243,.031,.65);
  turn(alloy, ash, 0,0, [[2.118,.143],[2.153,.155],[2.19,.152],[2.194,.128]], 16);
  turn(frame, seal, 0,0, [[2.189,.113],[2.206,.112]], 16);
  turn(alloy, brass, 0,0, [[2.204,.073],[2.223,.079]], 12);
  turn(frame, carbon, 0,0, [[2.221,.057],[2.226,.054]], 12);
  block(alloy, titanium, 0,.262,1.94,.613,.102,.187);
  block(frame, seal, 0,.261,2.039,.526,.063,.04);
  block(lamps, 0xffba74, 0,.261,2.063,.28,.019,.014);
  for (const s of [-1, 1]) {
    block(lamps, 0xffb25f, s*.342,.092,2.096,.104,.045,.04);
    block(hull, pearl, s*.511,.016,1.918,.107,.337,.163,.55);
    block(alloy, titanium, s*.469,.012,1.992,.066,.227,.093);
    for (let i = 0; i < 4; ++i) {
      block(alloy, ash, s*.346,.028-i*.047,2.098,.117,.019,.034);
    }
    for (let i = 0; i < 2; ++i) {
      turn(alloy, titanium, s*.199,.057-i*.113, [[2.132,.044],[2.168,.039]], 8);
      turn(frame, seal, s*.199,.057-i*.113, [[2.163,.028],[2.174,.025]], 8);
    }
    for (let i = 0; i < 3; ++i) {
      block(frame, carbon, s*.595,.467 - .005*i,-.45 + i*.101,.18,.035,.056);
      block(alloy, titanium, s*(.479+.025*i),.084,-2.412+.088*i,.05,.094,.042);
    }
    shell(hull, ceramic, 0, [[-1.87,.045,.07,.22,s*.61],[-.4,.1,.12,.294,s*.86],
      [.89,.13,.125,.253,s*.873],[1.66,.084,.095,.11,s*.748]]);
    block(hull, amber, s*.858,.395,.046,.121,.019,.135);
    // The pressure hoop continues along the brow of the side windows.
    shell(alloy, titanium, 0, [[-2.414,.015,.013,.333,s*.114],
      [-1.626,.016,.016,.66,s*.245],[-1.47,.016,.016,.7,s*.257],
      [-.89,.017,.014,.792,s*.263],[-.684,.018,.014,.771,s*.257]]);
  }
}

function buildWing({ hull, frame, alloy, lamps }, s) {
  // Each span station describes the leading and trailing edge, camber and thickness.
  function foil(layer, paint, stations) {
    const rings = stations.map(([span, nose, tail, y, h]) => {
      const d = tail - nose;
      return [[nose,0],[nose+.12*d,h],[tail-.08*d,h],[tail,.18*h],
        [tail,-.5*h],[nose+.16*d,-h]].map(([z, dy]) => [span*s, y+dy, z]);
    });
    loft(layer, paint, s > 0 ? rings : rings.reverse());
  }
  foil(frame, carbon, [[.49,-1.86,1.74,-.068,.225],[1.54,-.61,1.89,-.11,.174],
    [2.86,.884,2.395,-.197,.093],[3,1.145,2.33,-.14,.053]]);
  foil(hull, pearl, [[.68,-1.525,1.57,.015,.185],[1.36,-.734,1.72,-.016,.157]]);
  foil(hull, ceramic, [[1.74,-.28,1.848,-.043,.172],[2.42,.482,2.107,-.122,.134]]);
  foil(hull, amber, [[2.442,.524,2.118,-.124,.135],[2.54,.645,2.154,-.131,.126]]);
  foil(hull, ceramic, [[2.566,.675,2.174,-.134,.124],[2.86,1.018,2.305,-.164,.104]]);
  // Canted endplates carry attitude jets and amber position lights.
  shell(frame, carbon, 0, [[.974,.04,.04,-.152,s*2.81],[1.64,.094,.153,-.063,s*2.84],
    [2.325,.09,.175,-.02,s*2.856],[2.5,.054,.112,.03,s*2.858]]);
  shell(hull, ceramic, 0, [[1.39,.052,.052,.046,s*2.84],[2.12,.07,.273,.211,s*2.885],
    [2.439,.048,.364,.289,s*2.921],[2.64,.028,.083,.605,s*2.955]]);
  shell(frame, carbon, 0, [[2.07,.029,.021,.464,s*2.885],[2.44,.047,.044,.638,s*2.921],
    [2.661,.033,.056,.665,s*2.954]]);
  shell(hull, amber, 0, [[2.327,.056,.028,.582,s*2.91],[2.424,.051,.047,.622,s*2.921]]);
  block(alloy, titanium, s*2.866,.016,2.48,.153,.188,.087);
  block(lamps, 0xffab43, s*2.865,.034,2.531,.119,.07,.046);
  for (let i = 0; i < 4; ++i) {
    block(alloy, i === 0 ? brass : titanium, s*(2.06+i*.082),-.142,2.049+i*.029,.049,.074,.137);
  }
}

function buildDrive({ hull, frame, alloy, lamps, plasma, exhaust }, s) {
  const x = s * 1.506, y = .016;
  shell(frame, carbon, x, [[-1.27,.089,.077,-.03],[-.64,.31,.325],[-.07,.432,.42],
    [.925,.448,.43],[1.65,.427,.396],[2.015,.37,.338]]);
  shell(hull, pearl, x, [[-1.201,.138,.109],[-.665,.332,.335],[-.375,.385,.38]]);
  turn(alloy, titanium, x,-.017,[[-1.276,.086],[-1.231,.109],[-1.17,.119]],12);
  turn(frame, seal, x,-.017,[[-1.289,.066],[-1.27,.062]],12);
  shell(hull, ceramic, x, [[-.349,.388,.386],[-.05,.443,.443],[.762,.473,.454]]);
  shell(hull, ceramic, x, [[.79,.47,.453],[1.367,.459,.432],[1.59,.438,.402]], .56);
  shell(frame, seal, x, [[-.02,.144,.024,.434],[.74,.171,.028,.449],
    [1.27,.144,.03,.435],[1.684,.108,.048,.372]]);
  for (let i = 0; i < 6; ++i) {
    block(alloy, titanium, x,.476 + i*.0015,.087 + i*.108,.253,.021,.052);
  }
  block(hull, amber, x,.479,.871,.298,.021,.087);
  block(hull, amber, x,.475,.985,.292,.02,.035);
  for (const side of [-1,1]) {
    block(frame, carbon, x+side*.458,.026,.486,.045,.215,.719);
    for (let i = 0; i < 5; ++i) {
      block(alloy, titanium, x+side*.479,.026,.211+i*.134,.026,.158,.054);
    }
    block(alloy, titanium, x+side*.402,.049,1.69,.091,.213,.418);
    block(hull, pearl, x+side*.421,.05,1.679,.087,.132,.285);
    block(lamps, 0xffac43, x+side*.419,.062,1.903,.064,.065,.023);
  }
  // Heat blanket, exposed feed lines and locking bands between fairing and nozzle.
  turn(frame, seal, x,y, [[1.568,.401],[1.78,.394],[1.94,.339],[2.465,.336]]);
  for (let i = 0; i < 16; ++i) {
    const a = TAU*i/16;
    const dx = Math.cos(a)*.351, dy = Math.sin(a)*.351;
    turn(alloy, i % 4 === 2 ? brass : titanium, x+dx,y+dy,
      [[1.82,.027],[2.29,.027]], 6);
  }
  for (const z of [1.675,1.864,2.153,2.29]) {
    const r = z < 1.9 ? .416 : .396;
    turn(alloy, z === 1.864 ? brass : titanium, x,y, [[z,r-.02],[z+.015,r],[z+.064,r],[z+.08,r-.02]]);
  }
  turn(frame, carbon, x,y, [[2.315,.404],[2.476,.435],[2.839,.377],[2.872,.34],
    [2.867,.294],[2.643,.24]], 32, false);
  turn(alloy, ash, x,y, [[2.4,.431],[2.426,.447],[2.49,.447],[2.511,.43]]);
  turn(alloy, (i) => i % 2 ? titanium : 0x3e4957, x,y, [[2.505,.436],[2.778,.394]], 32, false);
  turn(alloy, ash, x,y, [[2.814,.389],[2.877,.359],[2.88,.315],[2.856,.303]], 32, false);
  turn(plasma, 0x30b6ff, x,y, [[2.769,.307],[2.846,.304],[2.848,.273],[2.795,.269]], 32, false);
  turn(plasma, 0x246395, x,y, [[2.755,.27],[2.771,.269]]);
  turn(plasma, 0x61ceff, x,y, [[2.772,.247],[2.786,.249]]);
  turn(plasma, 0xeafcff, x,y, [[2.79,.216],[2.805,.219]]);
  // The local +Z coordinate also gives the shader distance down the plume.
  const ring = (z,r) => Array.from({length: 24}, (_, i) =>
    [x + r*Math.cos(TAU*i/24), y + r*Math.sin(TAU*i/24), z]);
  const base = ring(0,.29), tip = ring(1,.09);
  for (let i = 0; i < base.length; ++i) {
    const j = (i+1)%base.length;
    exhaust.quad(base[i], base[j], tip[j], tip[i], 0x5ddcff);
  }
}

export function createSpacecraft(glowTexture) {
  const ship = new THREE.Group();
  ship.name = 'Odyssey';
  const layers = {
    hull: plating(.38,.13), frame: plating(.63,.27), alloy: plating(.34,.64),
    glazing: canopy(),
    lamps: batch(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    plasma: batch(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })),
    exhaust: batch(exhaustMaterial()),
  };
  const flares = [];
  buildCabin(layers);
  for (const s of [-1,1]) {
    buildWing(layers, s);
    buildDrive(layers, s);
    if (glowTexture) {
      halo(ship, glowTexture, 0xff8a20, s*2.865,.034,2.572,.47);
      flares.push(halo(ship, glowTexture, 0x42bcff, s*1.506,.016,2.945,1.52));
    }
  }
  const { exhaust, plasma, hull, ...body } = layers;
  const skin = hull.mesh();
  if (typeof document !== 'undefined') finishSkin(skin);
  ship.add(skin);
  for (const layer of Object.values(body)) ship.add(layer.mesh());
  const core = plasma.mesh(), jet = exhaust.mesh();
  jet.position.z = 2.818;
  ship.add(core, jet);
  engines.set(ship, { core, jet, flares });
  updateEngines(ship, 0);
  return ship;
}

export function updateEngines(ship, power) {
  const { core, jet, flares } = engines.get(ship);
  const throttle = THREE.MathUtils.clamp(power, 0, 1);
  core.material.color.setScalar(.83 + .73*throttle);
  jet.scale.z = .18 + 1.93*throttle;
  jet.material.uniforms.brightness.value = .35 + 1.22*throttle;
  for (const flare of flares) {
    const diameter = 1.53 + throttle*1.08;
    flare.scale.set(diameter, diameter, 1);
    flare.material.opacity = .61 + throttle*.37;
    flare.position.z = 2.96 + throttle*.22;
  }
}
