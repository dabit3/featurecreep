import * as THREE from './vendor/three.module.js';

const { damp, lerp, smoothstep } = THREE.MathUtils;

// Use a wider standoff for a narrow viewport: the wings must stay inside
// the safe area even when banking with the touch controls held down.
export function orbitStart(center, radius, aspect) {
  const wide = smoothstep(aspect, .55, 1.55);
  return new THREE.Vector3(-lerp(.42, .89, wide), .6, 1.68)
    .multiplyScalar(radius).add(center);
}

export function createFlightCamera(camera, ship) {
  const offset = new THREE.Vector3();
  const attitude = new THREE.Euler(0, 0, 0, 'YXZ');
  const trim = new THREE.Quaternion();
  let launch = 0;
  let bank = 0;
  let idle = 0;
  let onPad = 0;
  return function follow(dt, state) {
    const { position, quaternion, flying, warping, reducedMotion, firstPerson, surface, speed, turn, descent } = state;
    if (flying) launch = reducedMotion || warping || firstPerson ? 1 : Math.min(1, launch + dt / 1.4);
    else if (!reducedMotion) idle += dt;
    const intro = 1 - smoothstep(launch, 0, 1);
    const wide = smoothstep(camera.aspect, .55, 1.55);
    const bob = reducedMotion ? 0 : Math.sin(idle * .48) * intro;
    const boost = reducedMotion || surface ? 0 : smoothstep(Math.abs(speed), 15, 85);
    bank = reducedMotion || surface || warping ? 0 : damp(bank, turn * .38, 6, dt);
    const scale = surface ? .028 : lerp(1, .028, smoothstep(descent, .68, .94));
    onPad = state.parked ? 1 : !surface || reducedMotion ? 0 : damp(onPad, 0, 5, dt);
    ship.visible = !firstPerson && !warping;
    ship.scale.setScalar(scale);
    ship.position.copy(position);
    attitude.set(-.07 * intro, -.92 * intro, bank - .34 * intro + bob * .032);
    ship.quaternion.copy(quaternion).multiply(trim.setFromEuler(attitude));

    // Damping the absolute world position made the ship disappear during
    // braking. Keep the rig ship-relative and only ease the optical effects.
    if (firstPerson) {
      offset.set(0, .52, -1);
      attitude.set(0, 0, 0);
    } else {
      const distance = lerp(Math.max(18, 13 / camera.aspect), Math.max(13, 11 / camera.aspect), intro);
      const elevation = lerp(.27, .34, intro) + bob * .012;
      offset.set(-2.2 * wide * intro, distance * elevation, distance + boost * 1.8);
      const portrait = 1 - smoothstep(camera.aspect, .58, .94);
      attitude.set(-lerp(.116 + .069 * portrait, lerp(.38, .22, wide) + .032 * portrait, intro), 0, bank * .12);
      if (onPad > .001) {
        const angle = .68 * onPad;
        const setback = lerp(distance, Math.max(12.5, 10 / camera.aspect), onPad);
        offset.set(Math.sin(angle) * setback, lerp(offset.y, setback * .235, onPad), Math.cos(angle) * setback);
        attitude.set(lerp(attitude.x, -.148 - .081 * portrait, onPad), angle, 0);
      }
    }
    camera.position.copy(offset).multiplyScalar(scale).applyQuaternion(quaternion).add(position);
    camera.quaternion.copy(quaternion).multiply(trim.setFromEuler(attitude));
    camera.fov = warping && !reducedMotion ? 85 : lerp(51 + 8 * boost + (reducedMotion ? 0 : state.pulse * 4), 43, intro);
    camera.updateProjectionMatrix();
  };
}
