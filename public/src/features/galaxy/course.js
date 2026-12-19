import * as THREE from './vendor/three.module.js';

const legs = [[0, .025, -.64], [-.26, .23, -1.4], [-.4, .34, -2.28], [-.08, .15, -3.25]];

export function buildRoute(origin, radius) {
  let previous = origin;
  return legs.map((leg, index) => {
    const center = new THREE.Vector3(...leg).multiplyScalar(radius).add(origin);
    const normal = center.clone().sub(previous).normalize();
    previous = center;
    return { center, normal, radius: radius * (index === legs.length - 1 ? .185 : .116) };
  });
}

// Test the swept segment, not proximity at the end of a frame: a boost
// can carry the ship from one side of the gate to the other in one tick.
export function crossesGate(start, end, gate) {
  const a = start.clone().sub(gate.center).dot(gate.normal);
  const b = end.clone().sub(gate.center).dot(gate.normal);
  if (a === b || a * b > 0) return false;
  return start.clone().lerp(end, a / (a - b)).distanceToSquared(gate.center) <= gate.radius ** 2;
}

export function alignToGate(attitude, position, gate, dt) {
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(attitude);
  const desired = gate.center.clone().sub(position).normalize();
  const turn = new THREE.Quaternion().setFromUnitVectors(forward, desired);
  const target = turn.multiply(attitude);
  attitude.rotateTowards(target, dt * 1.6);
}

function createGate() {
  const gate = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({color: 0x8f99ac, roughness: .38, metalness: .46});
  const gold = new THREE.MeshBasicMaterial({color: 0xffc17a, toneMapped: false});
  const light = new THREE.MeshBasicMaterial({color: 0xffedcb, toneMapped: false});
  const arc = new THREE.TorusGeometry(1, .029, 6, 48, 1.88);
  const tracer = new THREE.TorusGeometry(.962, .011, 5, 48, 1.88);
  const marker = new THREE.BoxGeometry(.085, .13, .15);
  for (let i = 0; i < 3; i++) {
    const section = new THREE.Group();
    section.rotation.z = Math.PI * 2 * i / 3 - .42;
    const coupler = new THREE.Mesh(marker, gold);
    coupler.position.set(1, -.05, 0);
    section.add(new THREE.Mesh(arc, frame), new THREE.Mesh(tracer, light), coupler);
    gate.add(section);
  }
  const halo = new THREE.Mesh(new THREE.RingGeometry(.77, 1.22, 96), new THREE.ShaderMaterial({
    vertexShader: `varying vec2 p; void main(){
      p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`,
    fragmentShader: `varying vec2 p; void main(){
      float falloff = exp(-abs(length(p) - .965) * 22.);
      gl_FragColor = vec4(1., .52, .14, falloff * .85);
    }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  gate.add(halo);
  return gate;
}

export function createCourse(scene, main) {
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('./course.css', import.meta.url).href;
  document.head.append(style);
  const hud = document.createElement('section');
  hud.id = 'course-hud';
  hud.hidden = true;
  hud.setAttribute('aria-label', 'Mars flight path');
  hud.innerHTML = `<div class="course-panel">
    <div><span class="course-goal" aria-live="polite"></span><span class="course-range"></span></div>
    <button type="button" class="course-assist"><span>Line up</span><kbd>F</kbd></button>
  </div><div class="course-marker" aria-hidden="true"></div>`;
  const haze = document.createElement('div');
  haze.id = 'entry-haze';
  main.append(haze, hud);
  const gate = createGate();
  scene.add(gate);
  const target = hud.querySelector('.course-marker');
  const range = hud.querySelector('.course-range');
  const label = hud.querySelector('.course-goal');
  const assist = hud.querySelector('.course-assist');
  const local = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 0, 1);
  let route, index, locked, active;

  function select(next) {
    index = next;
    const current = route[index];
    gate.position.copy(current.center);
    gate.quaternion.setFromUnitVectors(axis, current.normal);
    gate.scale.setScalar(current.radius);
    label.textContent = index === route.length - 1 ? 'Enter the wormhole' : `Gate ${index + 1} / ${route.length - 1}`;
  }
  function setLock(value) {
    locked = value;
    assist.setAttribute('aria-pressed', String(value));
    assist.querySelector('span').textContent = value ? 'Release lock' : 'Line up';
  }
  function toggle() { if (active) setLock(!locked); }
  assist.addEventListener('click', toggle);
  return {
    entry(amount) { haze.style.opacity = amount; },
    reset(position, radius) {
      route = buildRoute(position, radius);
      select(0);
      setLock(false);
    },
    toggle,
    release() { if (locked) setLock(false); },
    steer(attitude, position, dt) {
      if (active && locked) alignToGate(attitude, position, route[index], dt);
    },
    pass(previous, position) {
      if (!active || !crossesGate(previous, position, route[index])) return;
      if (index === route.length - 1) return 'warp';
      select(index + 1);
      return index;
    },
    get destination() { return route.at(-1).center; },
    get atWormhole() { return index === route.length - 1; },
    show(visible) {
      active = visible;
      hud.hidden = !visible;
      gate.visible = visible && index < route.length - 1;
      if (!visible && locked) setLock(false);
    },
    project(camera, position) {
      if (!active) return;
      const center = route[index].center;
      const km = Math.round(position.distanceTo(center) * 100);
      const text = `${km.toLocaleString('en')} km`;
      if (range.textContent !== text) range.textContent = text;
      local.copy(center).applyMatrix4(camera.matrixWorldInverse);
      const behind = local.z >= 0;
      local.z = -Math.max(.001, Math.abs(local.z));
      local.applyMatrix4(camera.projectionMatrix);
      if (behind && Math.abs(local.x) + Math.abs(local.y) < .01) local.x = 1;
      const clip = Math.max(Math.abs(local.x) / .86, Math.abs(local.y) / .58);
      const edge = behind || clip > 1;
      const scale = edge ? 1 / Math.max(.001, clip) : 1;
      target.classList.toggle('offscreen', edge);
      target.style.left = `${50 + 50 * local.x * scale}%`;
      target.style.top = `${50 - 50 * local.y * scale}%`;
      target.style.setProperty('--angle', `${Math.atan2(-local.y, local.x * camera.aspect)}rad`);
    },
  };
}
