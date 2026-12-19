import * as THREE from './vendor/three.module.js';

export function flightSpeed(speed, keys, dt, surface, gas) {
  const boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const brake = keys.has('Space');
  const forward = keys.has('KeyW') || boost;
  const reverse = keys.has('KeyS');
  const drive = Number(forward) - Number(reverse);
  const acceleration = surface ? (gas ? .4 : .012) : (boost ? 38 : 14);
  const limit = surface ? (gas ? 1.5 : .04) : (boost ? 90 : 25);
  const minimum = surface ? (gas ? -1 : -.025) : -10;
  if (brake) {
    const slowed = speed * Math.exp(-dt * 6);
    return Math.abs(slowed) < (surface ? .0001 : .02) ? 0 : slowed;
  }
  // Releasing boost bleeds off the extra speed, rather than snapping to cruise.
  if (speed > limit) return THREE.MathUtils.damp(speed, limit, 1.8, dt);
  const drag = .12;
  const coast = Math.exp(-dt * drag);
  return THREE.MathUtils.clamp(speed * coast + drive * acceleration * (1 - coast) / drag, minimum, limit);
}

/** Interpolate around a globe, never along a chord through its interior. */
export function guidedPosition(start,end,center,t) {
  const from=start.clone().sub(center),to=end.clone().sub(center);
  const distance=THREE.MathUtils.lerp(Math.max(from.length(),to.length()),to.length(),t);
  const direction=from.normalize();
  const turn=new THREE.Quaternion().setFromUnitVectors(direction,to.normalize());
  const rotation=new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(),turn,t);
  return direction.applyQuaternion(rotation).multiplyScalar(distance).add(center);
}
