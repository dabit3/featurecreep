import * as THREE from '../galaxy/vendor/three.module.js';
import { createEarthMaps } from '../galaxy/earth.js';
import { createArm } from './arm.js';
import { createPartner } from './partner.js';
import { buildHangar } from './hangar.js';
import { kit, panel, painted } from './surfaces.js';
import { bays, deck, height, laneZ } from './shift.js';

function makeCase() {
  const root = new THREE.Group();
  const enamel = new THREE.MeshStandardMaterial({ roughness: .34, metalness: .26 });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(.82, height - .04, .66), enamel);
  shell.castShadow = shell.receiveShadow = true;
  root.add(shell);
  const { part, build } = kit(root);
  const carbon = 0x1b2129, steel = 0xb8b7b0;
  for (const sign of [-1, 1]) {
    part(0, sign * .254, 0, .84, .042, .68, carbon);
    part(0, sign * .224, 0, .83, .018, .672, steel, 'steel');
    part(sign * .31, 0, 0, .065, .55, .68, carbon);
    part(sign * .31, .11, .344, .093, .112, .022, steel, 'steel');
    part(sign * .31, .115, .36, .055, .062, .014, carbon);
    for (const z of [-.32, .32]) part(sign * .39, 0, z, .055, .49, .04, carbon);
    for (let i = 0; i < 4; i++) part(sign * .412, -.13 + i * .066, 0, .01, .022, .41, carbon);
    part(sign * .21, .27, 0, .025, .01, .46, 0xc7bca6, 'steel');
  }
  build();
  const manifest = painted(512, 192, () => {});
  panel(root, manifest, .46, .173, 0, -.04, .334);
  function label(job) {
    enamel.color.setHex(job.color);
    const ctx = manifest.image.getContext('2d');
    ctx.fillStyle = '#e9e7dc';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = '#111718';
    ctx.font = '900 112px sans-serif';
    ctx.fillText('0' + (job.to + 1), 19, 125);
    ctx.font = 'bold 33px monospace';
    ctx.fillText(job.kg + ' KG', 32, 170);
    ctx.fillText(job.name.toUpperCase(), 186, 63);
    for (let x = 190; x < 478; x += 6 + x % 7) ctx.fillRect(x, 86, 2 + x % 5, 70);
    manifest.needsUpdate = true;
  }
  return { root, label };
}

export function createWorkcell(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const resize = () => renderer.setSize(innerWidth, innerHeight);
  resize();
  window.addEventListener('resize', resize);
  container.append(renderer.domElement);
  const clouds = new THREE.TextureLoader().load(new URL('../galaxy/textures/clouds.png', import.meta.url).href);
  const earth = createEarthMaps(renderer, clouds, new THREE.Vector3(-.82, .56, -.33).normalize());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(41, 1, .06, 95);
  const { shadow, dust, flare } = buildHangar(scene, earth);
  const arm = createArm(), partner = createPartner(), box = makeCase();
  arm.root.position.set(-1.45, 0, -.85);
  partner.root.position.set(1.06, 0, -.45);
  scene.add(arm.root, partner.root, box.root);
  const contact = shadow(0, deck + .004, 0, 1.58, 1.19);
  const lights = bays.map(x => {
    const material = new THREE.MeshBasicMaterial({ toneMapped: false });
    for (const s of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(.047, .018, 1.08), material);
      strip.position.set(x + s * .625, .711, laneZ);
      scene.add(strip);
    }
    const glow = flare(x, .705, laneZ, 0xffb34c, 1.74, .39, .3);
    return { material, glow };
  });
  const scan = new THREE.Mesh(new THREE.BoxGeometry(.91, .018, .73),
    new THREE.MeshBasicMaterial({ color: 0x86ffe0, transparent: true, opacity: .8, depthWrite: false,
      blending: THREE.AdditiveBlending }));
  scene.add(scan);
  const pin = new THREE.Vector3();
  let aspect = 0, job, time = 0, aim = 0, push = 0, qualityTime = 0, frames = 0;
  function render(shift, dt, reduced, pins) {
    if (dt > 0 && qualityTime < 3) {
      qualityTime += dt;
      frames++;
      if (qualityTime >= 3 && frames < 72 && renderer.getPixelRatio() > .78) {
        renderer.setPixelRatio(Math.max(.78, renderer.getPixelRatio() * .74));
      }
    }
    if (!reduced) { time += dt; earth.advance(dt); }
    const { x, y, grip, phase, progress } = shift;
    if (job !== shift.job) { job = shift.job; box.label(job); }
    shift.joints = arm.pose(x + 1.45, y, laneZ + .85, grip, shift.tool);
    const working = shift.partner !== 'off' && shift.holding;
    const activity = working ? (phase === 'lift' ? progress : 1) : 0;
    const station = partner.root.position;
    partner.pose(x - station.x, y, laneZ - station.z, activity, time, shift.partner);
    partner.root.visible = shift.partner !== 'off';
    const moved = ['open', 'dispatch'].includes(phase);
    const lane = moved ? job.to : job.from;
    const offset = phase === 'dispatch' ? Math.max(0, (progress - .19) / .81) ** 2
      : phase === 'feed' ? (1 - progress) ** 2 : 0;
    box.root.position.set(shift.holding ? x : bays[lane],
      shift.holding ? y - height / 2 : deck + height / 2, laneZ + offset * 4.5);
    box.root.visible = !shift.complete;
    contact.position.x = box.root.position.x;
    contact.position.z = box.root.position.z;
    contact.material.opacity = shift.holding ? Math.max(0, 1 - (y - deck - height)) : .98;
    contact.visible = box.root.visible;
    scan.visible = working && phase === 'lift';
    scan.position.copy(box.root.position);
    scan.position.y += (progress - .5) * height;
    dust.rotation.y = time * .017;

    const view = innerWidth / innerHeight;
    if (view !== aspect) {
      aspect = camera.aspect = view;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(2.79, 3.08 / aspect) / 7.3));
      camera.updateProjectionMatrix();
    }
    const damping = 1 - Math.exp(-dt * 4);
    aim += ((reduced ? 0 : x * .115) - aim) * damping;
    push += ((reduced || !shift.holding ? 0 : .36) - push) * damping;
    const motion = aspect > 1.15 ? 1 : 0;
    camera.position.set(motion * (.48 + aim + Math.sin(time * .33) * .09), 2.93 + Math.sin(time * .47) * .024, 7.3 - push * motion);
    camera.lookAt(aim * motion, 1.42, 0);
    camera.updateMatrixWorld();
    lights.forEach(({ material, glow }, index) => {
      const active = index === shift.target;
      material.color.setHex(active ? shift.locked || shift.holding ? 0x91ebca : 0xffb751 : 0x5d696e);
      glow.visible = active;
      glow.material.color.copy(material.color);
      glow.material.opacity = .25 + Math.sin(time * 5) * .08;
      pin.set(bays[index], deck, 1.97).project(camera);
      pins[index].style.left = (pin.x + 1) * 50 + '%';
      pins[index].style.setProperty('--pin-y', (1 - pin.y) * 50 + '%');
    });
    renderer.render(scene, camera);
  }
  return { render };
}
