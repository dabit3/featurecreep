import * as THREE from '../galaxy/vendor/three.module.js';
import { seededRandom } from '../galaxy/data.js';
import { bays, deck } from './shift.js';
import { deckPaint, haloMap, kit, lightMap, panel, sign } from './surfaces.js';

const iron = 0x26303a, alloy = 0x8b99a3, orange = 0xb85c23, rubber = 0x10161b;
const warm = 0xffdea0, ice = 0xb8e7ff;
const halfPi = Math.PI / 2;

function observationWindow(scene) {
  // The same Blue Marble and cloud layer seen from the cockpit.
  const loader = new THREE.TextureLoader();
  const earth = loader.load(new URL('../galaxy/textures/earth.jpg', import.meta.url).href);
  const clouds = loader.load(new URL('../galaxy/textures/clouds.png', import.meta.url).href);
  earth.colorSpace = clouds.colorSpace = THREE.SRGBColorSpace;
  const globe = new THREE.Mesh(new THREE.SphereGeometry(22, 96, 64), new THREE.ShaderMaterial({
    uniforms: { earth: { value: earth }, clouds: { value: clouds } },
    vertexShader: `
      varying vec2 st;
      varying vec3 n, v;
      void main() {
        vec4 pos = modelViewMatrix * vec4(position, 1.);
        st = uv; n = normalMatrix * normal; v = -pos.xyz;
        gl_Position = projectionMatrix * pos;
      }`,
    fragmentShader: `
      varying vec2 st;
      varying vec3 n, v;
      uniform sampler2D earth, clouds;
      void main() {
        vec3 N = normalize(n);
        float rim = pow(1. - max(0.,dot(N,normalize(v))), 3.);
        float light = smoothstep(-.22,.56,dot(N,normalize(vec3(-1.,.42,-.14))));
        vec3 sea = texture2D(earth,st).rgb;
        vec3 surface = mix(sea,vec3(.72,.88,1.),texture2D(clouds,st).a * .84);
        vec3 color = surface * (.03 + light * .62) + vec3(.002,.011,.043);
        color += rim * vec3(.015,.19,.67) + pow(rim,5.) * vec3(.6,1.3,2.);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  globe.position.set(8, -19, -34);
  globe.rotation.set(1.18, 3.5, -.32);
  scene.add(globe);

  const random = seededRandom(127);
  const stars = new THREE.BufferGeometry();
  const coords = [];
  for (let i = 0; i < 1050; i++) coords.push(random() * 90 - 45, random() * 45 - 7, -63);
  stars.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
  scene.add(new THREE.Points(stars, new THREE.PointsMaterial({
    size: .077, color: 0xb1deff, transparent: true, opacity: .8, fog: false,
  })));
}

export function buildHangar(scene) {
  scene.background = new THREE.Color(0x050c17);
  scene.fog = new THREE.FogExp2(0x1b2c42, .048);
  scene.environment = lightMap();
  scene.environmentIntensity = .86;
  scene.add(new THREE.HemisphereLight(0xc9e3ff, 0xb78b69, .64));
  const key = new THREE.DirectionalLight(0xffdfb5, 2.2);
  key.position.set(-3.3, 6, 3.7);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(innerWidth < 720 ? 512 : 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, bottom: -4, top: 4, near: .2, far: 16 });
  key.shadow.normalBias = .012;
  key.shadow.bias = -.00032;
  scene.add(key);
  const moon = new THREE.DirectionalLight(0x87caff, 3.9);
  moon.position.set(2, 3, -5);
  scene.add(moon);
  const taskLamp = new THREE.PointLight(0xffaf5e, 9, 6);
  taskLamp.position.set(-2.8, 2.8, -.5);
  scene.add(taskLamp);
  const rimLamp = new THREE.PointLight(0x6dcdff, 19, 5);
  rimLamp.position.set(1.6, 1.5, -2.2);
  scene.add(rimLamp);
  observationWindow(scene);

  const random = seededRandom(272);
  const halo = haloMap();
  function flare(x, y, z, color, w, h, opacity) {
    const light = new THREE.Sprite(new THREE.SpriteMaterial({
      map: halo, color, blending: THREE.AdditiveBlending, opacity,
      transparent: true, depthWrite: false,
    }));
    light.scale.set(w, h, 1);
    light.position.set(x, y, z);
    scene.add(light);
    return light;
  }
  function shadow(x, y, z, width, length) {
    const drop = new THREE.Mesh(new THREE.PlaneGeometry(width, length),
      new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, color: 0x020308, opacity: .92 }));
    drop.rotation.x = -halfPi;
    drop.position.set(x, y, z);
    scene.add(drop);
    return drop;
  }
  const map = deckPaint();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24),
    new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: .09, metalness: .37, roughness: .41 }));
  floor.rotation.x = -halfPi;
  floor.receiveShadow = true;
  scene.add(floor);
  const { part, build } = kit(scene);
  // Pressurized observation bay, safety rail and articulated shutter frame.
  part(0, .38, -7.1, 19, .76, .46, iron, 'steel');
  part(0, 6.4, -7, 21, 3.2, .74, iron);
  for (const s of [-1, 1]) {
    part(s * 7, 2.6, -7, 5, 5.2, .6, iron);
    part(s * 4.6, 2.6, -6.6, .55, 5.2, .65, 0x515960, 'steel');
    part(s * 4, 4.18, -6.4, .44, 2.25, .68, 0x465462, 'steel', s * .73);
    part(s * 4.33, 2.42, -6.25, .06, 3.01, .06, ice, 'lamp');
    part(s * 4.62, 2.55, -6.23, .08, 2.65, .06, orange);
    part(s * 2.95, 2.65, -6.95, .09, 4.4, .13, iron);
    part(s * 3.1, .55, -4.4, 1.2, 1.1, 1, 0x434e56);
    flare(s * 4.29, 2.5, -6.2, 0x75cfff, 1.04, 5, .32);
    shadow(s * 1.52, .012, -.85, 2.5, 2.1);
    for (let i = 0; i < 3; i++) {
      part(s * 4.04, 1.25 + i * .28, -5.5, .23, .08, .3, warm, 'lamp');
    }
  }
  for (const y of [.84, 4.72]) {
    part(0, y, -6.82, 9, .2, .26, alloy, 'steel');
    part(0, y + .12, -6.77, 8.8, .03, .06, ice, 'lamp');
  }
  for (let i = -8; i <= 8; i++) {
    part(i * .61, .5, -5.95, .045, 1, .045, orange, 'steel');
    part(i * .61, .36, -6.83, .44, .2, .06, rubber);
    if (i % 4 === 0) part(i * .61, 1.05, -5.92, .17, .04, .06, warm, 'lamp');
  }
  for (const y of [.54, .96]) part(0, y, -5.95, 10, .042, .042, 0xe89438);
  for (const s of [-1, 1]) {
    part(s * 2.56, .21, -4.93, 4.7, .37, .49, iron, 'steel');
    for (let i = 0; i < 9; i++) {
      const x = s * (.46 + i * .52);
      part(x, .24, -4.66, .43, .23, .05, rubber);
      part(x, .251, -4.624, .32, .04, .02, i % 3 ? alloy : ice, i % 3 ? 'steel' : 'lamp');
      if (i % 3 === 0) flare(x, .25, -4.59, 0x74c8ff, 1.05, .59, .48);
    }
  }

  // Long runs of pallet racking, ribs and enamel crates, receding in depth.
  const rackColors = [0x424a53, 0x92674a, 0x4f5756, 0x6d777b, 0x503d35];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = 3.5 - i * 1.9;
      for (const x of [4.76, 6]) part(s * x, 3, z, .12, 6, .14, iron, 'steel');
      for (let k = 0; k < 5; k++) {
        const y = .08 + k * 1.14;
        part(s * 5.36, y, z - .92, 1.32, .11, 1.88, orange);
        if (random() < .12) continue;
        const h = .46 + random() * .42;
        part(s * 5.34, y + .06 + h / 2, z - .9, 1.1, h, 1.48, rackColors[Math.floor(random() * rackColors.length)]);
        for (const dz of [-.53, .53]) part(s * 5.34, y + .06 + h / 2, z - .9 + dz, 1.13, h + .015, .052, rubber);
        part(s * 4.78, y + h * .72, z - .99, .05, .18, .31, 0xc5baa5);
      }
    }
    const x = s * 3.95;
    part(x, 2.88, -2.92, 1.24, 5.8, .66, iron, 'steel');
    part(x, 2.45, -2.55, 1.07, 4.9, .13, 0x394047);
    part(x - s * .61, 2.75, -2.52, .072, 5.48, .12, 0x9a6436);
    part(x, 1.04, -2.468, 1.08, .16, .05, orange);
    part(x, 3.65, -2.42, .88, .046, .05, warm, 'lamp');
    flare(x, 3.63, -2.32, 0xffac54, 1.7, .64, .68);
    panel(scene, sign(s < 0 ? '03' : '04', '#303840', '#d6ccb0', 'F R E I G H T'), 1.03, .95, x, 2.57, -2.47);
    for (let k = 0; k < 12; k++) {
      part(x, 1.3 + k * .05, -2.48, .8, .018, .04, rubber);
      part(x, 4 + k * .05, -2.48, .8, .018, .04, rubber);
    }
    for (let j = 0; j < 3; j++) {
      const h = .75 + random() * .44, cx = s * (3.03 + j * .7);
      part(cx, h * .5, -1.72, .67, h, .91, 0x40494e);
      part(cx, h * .85, -1.25, .55, .08, .03, orange);
      part(cx, h * .55, -1.25, .2, .11, .03, 0xbeb7a1);
      for (const dx of [-.23, .23]) {
        part(cx + dx, h * .5, -1.72, .047, h + .02, .953, rubber);
        part(cx + dx, h * .73, -1.228, .077, .084, .04, alloy, 'steel');
      }
      for (const y of [.06, h - .048]) part(cx, y, -1.72, .686, .079, .935, iron, 'steel');
    }
    for (let j = 0; j < 6; j++) {
      const z = 3 - j * 1.65;
      part(s * 3.27, 5.2, z, .46, .17, 1.34, iron);
      part(s * 3.27, 5.09, z, .38, .055, 1.28, j % 2 ? ice : warm, 'lamp');
      part(s * 3.47, 4.32, z, .15, 3.3, .16, iron, 'steel', s * .95);
      part(0, 5.7, z, 12, .26, .26, iron, 'steel');
    }
  }

  for (const x of bays) {
    shadow(x, .01, 1.96, 2.3, 6.3);
    part(x, .47, 2.52, 1.26, .24, 4.24, rubber);
    for (const s of [-1, 1]) {
      part(x + s * .625, .51, 2.5, .1, .29, 4.21, 0x4e5763, 'steel');
      part(x + s * .625, .67, 2.5, .09, .04, 4.21, 0x9ca9b1, 'steel');
      part(x + s * .625, .63, .99, .117, .12, 1.15, 0xc16b18);
      for (let i = 0; i < 4; i++) {
        part(x + s * .53, .24, .56 + i, .13, .48, .21, 0x424b52, 'steel');
        part(x + s * .53, .033, .56 + i, .25, .06, .31, rubber);
      }
      for (let j = 0; j < 14; j++) {
        part(x + s * .626, .7, .5 + j * .31, .046, .008, .081, rubber);
        part(x + s * .626, .706, .5 + j * .31, .014, .006, .014, alloy, 'steel', 0, true);
      }
    }
    for (let j = 0; j < 31; j++) {
      part(x, deck - .061, .48 + j * .135, .061, 1.16, .061, j % 3 ? 0x899299 : 0x73818b, 'steel', halfPi, true);
    }
    part(x, .71, .396, 1.32, .17, .09, iron);
    part(x, .78, .45, .82, .028, .036, 0xcf8736);
  }
  build();
  const points = [];
  for (let i = 0; i < 240; i++) points.push(random() * 12 - 6, random() * 5, random() * 8 - 5);
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position',
    new THREE.Float32BufferAttribute(points, 3)), new THREE.PointsMaterial({
    map: halo, transparent: true, depthWrite: false, size: .027, color: 0xffedc7, opacity: .46,
  }));
  scene.add(dust);
  return { shadow, flare, dust };
}
