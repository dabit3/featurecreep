import * as THREE from './vendor/three.module.js';
import { seededRandom, terrainElevation } from './data.js';

const loader = new THREE.TextureLoader();

function tile(file, colorSpace) {
  const map = loader.load(new URL(file, import.meta.url).href);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.colorSpace = colorSpace;
  return map;
}

function makeGround(planet) {
  const earth = planet.id === 'earth';
  const map = tile('./textures/escarpment.webp', THREE.SRGBColorSpace);
  const normalMap = tile('./textures/escarpment-normal.webp', THREE.NoColorSpace);
  const geometry = new THREE.PlaneGeometry(2, 2, 144, 144);
  const { position, uv } = geometry.attributes;
  const colors = [];
  // Concentrate vertices near the player while covering the full flight area.
  const stretch = x => x * (1.3 + 14 * x * x);
  for (let i = 0; i < position.count; i++) {
    const x = stretch(position.getX(i));
    const y = stretch(position.getY(i));
    const h = terrainElevation(x, y);
    position.setXYZ(i, x, y, h);
    uv.setXY(i, x * .91 + h, y * .91 + h * .5);
    const occlusion = THREE.MathUtils.smoothstep(Math.hypot(x, y), .34, .49);
    const shade = (.16 + occlusion * .84) * (.95 + h * 3.1);
    colors.push(shade, shade, shade);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const tint = earth ? 0xd1fc8f : planet.id === 'mars' ? 0xff9763 : planet.color;
  const material = new THREE.MeshStandardMaterial({
    color: tint, map, normalMap, roughness: .94, vertexColors: true,
    normalScale: new THREE.Vector2(.65, .65),
  });
  return new THREE.Mesh(geometry, material);
}

function makeOutcrops(planet) {
  const random = seededRandom(planet.seed);
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1),
    new THREE.MeshStandardMaterial({ roughness: .96, flatShading: true }), 480);
  const stone = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < rocks.count; i++) {
    const a = random() * Math.PI * 2;
    const r = .57 + random() ** 2 * 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    const size = (.006 + random() ** 4 * .085) * Math.min(.65, r - .44);
    stone.position.set(x, y, terrainElevation(x, y) - size * .18);
    stone.scale.set(size * 1.4, size, size * .74);
    stone.rotation.set(random() * .6, random() * .45, random() * Math.PI);
    stone.updateMatrix();
    rocks.setMatrixAt(i, stone.matrix);
    tint.set(planet.id === 'earth' ? 0x737065 : planet.color);
    rocks.setColorAt(i, tint.multiplyScalar(.18 + random() * .54));
  }
  return rocks;
}

export function createLandscape(root, planet) {
  const earth = planet.id === 'earth';
  const ground = makeGround(planet);
  const rocks = makeOutcrops(planet);
  if (earth) {
    // Fade into the photographed meadow, not the blue sky used for aerial fog.
    // Draw the ground first so buried rocks still fail the depth test.
    ground.renderOrder = -2;
    rocks.renderOrder = -1;
    for (const { material } of [ground, rocks]) {
      material.fog = false;
      material.transparent = true;
      material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          diffuseColor.a *= 1.0 - smoothstep(1.05, 4.2, length(vViewPosition));
          #include <opaque_fragment>
        `);
      };
    }
  }
  root.add(ground, rocks);
  if (!earth && planet.id !== 'mars') return null;
  const panorama = loader.load(new URL(earth ? './textures/alps.webp' : './textures/jezero.webp', import.meta.url).href);
  panorama.colorSpace = THREE.SRGBColorSpace;
  const horizon = new THREE.Mesh(new THREE.SphereGeometry(48, 64, 32), new THREE.MeshBasicMaterial({
    map: panorama, fog: false, toneMapped: false, depthWrite: false, side: THREE.BackSide,
  }));
  horizon.scale.x = -1;
  horizon.rotation.set(Math.PI / 2, 0, (earth ? -.11 : -.34) * Math.PI * 2 + .68, 'ZXY');
  horizon.renderOrder = -1;
  root.add(horizon);
  return horizon;
}
