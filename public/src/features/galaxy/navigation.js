import * as THREE from './vendor/three.module.js';

/** Interpolate around a globe, never along a chord through its interior. */
export function guidedPosition(start,end,center,t) {
  const from=start.clone().sub(center),to=end.clone().sub(center);
  const distance=THREE.MathUtils.lerp(Math.max(from.length(),to.length()),to.length(),t);
  const direction=from.normalize();
  const turn=new THREE.Quaternion().setFromUnitVectors(direction,to.normalize());
  const rotation=new THREE.Quaternion().slerpQuaternions(new THREE.Quaternion(),turn,t);
  return direction.applyQuaternion(rotation).multiplyScalar(distance).add(center);
}
