import * as THREE from '../galaxy/vendor/three.module.js';
import { cloudCount, plotLayout, sortSplats, EYE_HEIGHT } from './scan.js';

const SKY = new THREE.Color('#0b1622');
const splatVertex = `
attribute float splatSize; attribute vec4 splatColor;
uniform float uScale; uniform float uMaxPoint; uniform float uBoost; uniform float uReveal; uniform float uTime;
varying vec4 vColor; varying float vDepth;
void main(){
  vec3 p = position;
  float shimmer = (1. - uReveal) * 3.;
  p.y += shimmer * sin(position.x * 3. + uTime) * .05;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(splatSize * uBoost * uScale * mix(1., 1.7, smoothstep(6., 34., -mv.z)) / max(.05, -mv.z), 1.5, uMaxPoint);
  vColor = splatColor; vColor.a *= clamp(uReveal * 1.4 - fract(position.y * .37 + position.x * .11) * .4, 0., 1.);
  vDepth = -mv.z;
}`;
const splatFragment = `
uniform float uOpaque; uniform vec3 uFogColor; uniform float uFogDensity;
varying vec4 vColor; varying float vDepth;
void main(){
  vec2 d = gl_PointCoord * 2. - 1.; float r = dot(d, d);
  if (r > 1.) discard;
  float a = exp(-r * 3.2) * vColor.a;
  if (uOpaque > .5 && (r > .8 || vColor.a < .35)) discard;
  float fog = 1. - exp(-pow(vDepth * uFogDensity, 2.));
  gl_FragColor = vec4(mix(vColor.rgb, uFogColor, fog), uOpaque > .5 ? 1. : a);
}`;

function labelTexture(title, subtitle) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = 'rgba(8,18,26,.72)'; context.fillRect(0, 18, 512, 92);
  context.fillStyle = '#c5f5d2'; context.fillRect(0, 18, 4, 92);
  context.font = '600 38px "Space Grotesk", sans-serif'; context.fillStyle = '#f3f5f2';
  context.fillText(title.slice(0, 26), 22, 64, 470);
  context.font = '20px ui-monospace, monospace'; context.fillStyle = '#8fb0b4';
  context.fillText(subtitle.toUpperCase().slice(0, 38), 22, 96, 470);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; return texture;
}

function shuffle(cloud, seed = 11) {
  const count = cloudCount(cloud), p = cloud.positions, c = cloud.colors, s = cloud.sizes;
  for (let i = count - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    for (let k = 0; k < 3; k++) [p[i * 3 + k], p[j * 3 + k]] = [p[j * 3 + k], p[i * 3 + k]];
    for (let k = 0; k < 4; k++) [c[i * 4 + k], c[j * 4 + k]] = [c[j * 4 + k], c[i * 4 + k]];
    [s[i], s[j]] = [s[j], s[i]];
  }
}

export function createCommons(renderer) {
  const scene = new THREE.Scene(); scene.background = SKY; scene.fog = new THREE.FogExp2(SKY, .012);
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, .05, 900);
  camera.rotation.order = 'YXZ';
  const maxPoint = Math.min(256, renderer.getContext().getParameter(renderer.getContext().ALIASED_POINT_SIZE_RANGE)[1] || 64);

  scene.add(new THREE.HemisphereLight(0x9cc7ff, 0x1a2418, 1.4));
  const groundCanvas = document.createElement('canvas'); groundCanvas.width = groundCanvas.height = 256;
  const g = groundCanvas.getContext('2d'); g.fillStyle = '#0f1b24'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(197,245,210,.12)'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(197,245,210,.05)'; g.lineWidth = 1; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
  const groundTexture = new THREE.CanvasTexture(groundCanvas); groundTexture.wrapS = groundTexture.wrapT = THREE.RepeatWrapping; groundTexture.repeat.set(160, 160);
  groundTexture.anisotropy = 4; groundTexture.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(640, 640), new THREE.MeshStandardMaterial({ map: groundTexture, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.03; scene.add(ground);

  // Earth hangs in the sky: the Commons is a place on the same planet you just left.
  const earth = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.MeshBasicMaterial({ color: 0x2f6f9c }));
  earth.position.set(-160, 120, -380); scene.add(earth);
  const earthHalo = new THREE.Mesh(new THREE.SphereGeometry(44, 48, 32), new THREE.MeshBasicMaterial({ color: 0x5aa8ff, transparent: true, opacity: .16, side: THREE.BackSide }));
  earthHalo.position.copy(earth.position); scene.add(earthHalo);
  const starPositions = [];
  for (let i = 0; i < 1600; i++) {
    const u = Math.random() * .9 + .1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    starPositions.push(Math.cos(a) * r * 600, u * 600, Math.sin(a) * r * 600);
  }
  const starGeometry = new THREE.BufferGeometry(); starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xcfe4ff, size: 1.6, sizeAttenuation: false, fog: false }));
  scene.add(stars);

  const beacon = new THREE.Group(); scene.add(beacon);
  const column = new THREE.Mesh(new THREE.CylinderGeometry(.35, .9, 60, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x8cf4db, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  column.position.y = 30; beacon.add(column);
  const beaconRings = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4 + i * .5, .03, 6, 90), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xa8d4ff : 0x8cf4db, transparent: true, opacity: .8 - i * .2, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = .05 + i * .9; beacon.add(ring); beaconRings.push(ring);
  }

  const plots = new Map();
  function makePlot(space, index) {
    const { x, z, rotation } = plotLayout(index);
    const group = new THREE.Group(); group.position.set(x, 0, z); group.rotation.y = rotation; scene.add(group);
    const pad = new THREE.Mesh(new THREE.RingGeometry(9.2, 9.35, 96), new THREE.MeshBasicMaterial({ color: space.own ? 0xffd58a : 0xc5f5d2, transparent: true, opacity: .55, depthWrite: false }));
    pad.rotation.x = -Math.PI / 2; pad.position.y = .01; group.add(pad);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(space.name, space.place), transparent: true, depthWrite: false, fog: false }));
    label.scale.set(4.8, 1.2, 1); label.position.set(0, 6.4, 8.6); group.add(label);

    const cloud = space.cloud, count = cloudCount(cloud);
    shuffle(cloud);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(cloud.positions, 3));
    geometry.setAttribute('splatColor', new THREE.BufferAttribute(cloud.colors, 4, true));
    geometry.setAttribute('splatSize', new THREE.BufferAttribute(cloud.sizes, 1));
    const index32 = new Uint32Array(count); for (let i = 0; i < count; i++) index32[i] = i;
    geometry.setIndex(new THREE.BufferAttribute(index32, 1));
    geometry.computeBoundingSphere();
    const material = new THREE.ShaderMaterial({
      vertexShader: splatVertex, fragmentShader: splatFragment, transparent: false, depthWrite: true,
      uniforms: { uScale: { value: 400 }, uMaxPoint: { value: maxPoint }, uBoost: { value: 1 }, uReveal: { value: 0 }, uTime: { value: 0 },
        uOpaque: { value: 1 }, uFogColor: { value: SKY }, uFogDensity: { value: .012 } },
    });
    const points = new THREE.Points(geometry, material); group.add(points);
    const plot = { space, index, group, label, points, geometry, material, count, reveal: 0, sortedAt: null, counts: new Uint32Array(65536) };
    plots.set(space.id, plot);
    return plot;
  }

  function addSpace(space, index) { removeSpace(space.id); return makePlot(space, index); }
  function removeSpace(id) {
    const plot = plots.get(id); if (!plot) return;
    scene.remove(plot.group); plot.geometry.dispose(); plot.material.dispose();
    plot.group.traverse((child) => { child.material?.map?.dispose(); child.material?.dispose(); child.geometry?.dispose(); });
    plots.delete(id);
  }

  /** World transform for a space's capture viewpoint. */
  function viewpoint(id) {
    const plot = plots.get(id); if (!plot) return null;
    const view = plot.space.cloud.view;
    const point = new THREE.Vector3(view.x, 0, view.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), plot.group.rotation.y).add(plot.group.position);
    return { x: point.x, z: point.z, yaw: plot.group.rotation.y + view.yaw };
  }

  function nearest(position) {
    let best = null, distance = Infinity;
    for (const plot of plots.values()) {
      const d = Math.hypot(plot.group.position.x - position.x, plot.group.position.z - position.z);
      if (d < distance) { distance = d; best = plot; }
    }
    return best ? { space: best.space, distance } : null;
  }

  function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
  window.addEventListener('resize', resize);
  const local = new THREE.Vector3();
  let elapsed = 0; const labelAt = new THREE.Vector3();
  function render(dt, { position, yaw, pitch, reducedMotion }) {
    elapsed += dt;
    camera.position.set(position.x, position.y, position.z); camera.rotation.set(pitch, yaw, 0);
    camera.updateMatrixWorld();
    const height = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
    const scale = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    let closest = null, closestDistance = Infinity;
    for (const plot of plots.values()) {
      const distance = Math.hypot(plot.group.position.x - position.x, plot.group.position.z - position.z);
      if (distance < closestDistance) { closestDistance = distance; closest = plot; }
    }
    for (const plot of plots.values()) {
      const distance = Math.hypot(plot.group.position.x - position.x, plot.group.position.z - position.z);
      const fraction = distance < 24 ? 1 : Math.max(.2, 24 / distance);
      plot.label.material.opacity = Math.min(1, Math.max(0, (plot.label.getWorldPosition(labelAt).distanceTo(camera.position) - 9) / 8));
      plot.label.visible = plot.label.material.opacity > 0;
      plot.geometry.setDrawRange(0, Math.floor(plot.count * fraction));
      plot.reveal = reducedMotion ? 1 : Math.min(1, plot.reveal + dt * .6);
      const near = plot === closest && closestDistance < 16;
      Object.assign(plot.material, { transparent: near, depthWrite: !near });
      const uniforms = plot.material.uniforms;
      uniforms.uScale.value = scale; uniforms.uBoost.value = 1 / Math.sqrt(fraction); uniforms.uReveal.value = plot.reveal;
      uniforms.uTime.value = elapsed; uniforms.uOpaque.value = near ? 0 : 1;
      if (near) {
        plot.points.renderOrder = 1;
        plot.group.worldToLocal(local.copy(camera.position));
        if (!plot.sortedAt || plot.sortedAt.distanceToSquared(local) > .04) {
          sortSplats(plot.space.cloud.positions, plot.count, local, plot.geometry.index.array, plot.counts);
          plot.geometry.setDrawRange(0, plot.count); plot.geometry.index.needsUpdate = true;
          plot.sortedAt = local.clone();
        }
      } else if (plot.sortedAt) {
        // Restore the shuffled order so distance LOD keeps an even sample.
        const index = plot.geometry.index.array; for (let i = 0; i < plot.count; i++) index[i] = i;
        plot.geometry.index.needsUpdate = true; plot.sortedAt = null;
      }
    }
    if (!reducedMotion) beaconRings.forEach((ring, i) => { ring.rotation.z = elapsed * (.2 + i * .1); ring.position.y = .05 + i * .9 + Math.sin(elapsed + i) * .15; });
    earth.rotation.y += dt * .01;
    renderer.render(scene, camera);
  }

  return { scene, camera, addSpace, removeSpace, viewpoint, nearest, render, plots, eyeHeight: EYE_HEIGHT };
}
