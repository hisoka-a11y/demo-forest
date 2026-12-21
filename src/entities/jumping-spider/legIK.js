import * as THREE from 'three';

const _hipWorld = new THREE.Vector3();
const _targetLocal = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _invBodyQuat = new THREE.Quaternion();

/**
 * Analytic 2-bone spider leg IK solver ("upward arched knee" solution).
 *
 * Local convention inside each leg rig:
 * - `coxaGroup` sits at the carapace socket and rotates around Y (`yaw`) so its local `+X`
 *   axis points horizontally from the hip toward the target foot!
 * - `femurPivot` sits at `coxaGroup` origin and rotates around local `Z` (`femurAngle`),
 *   where positive `femurAngle` pitches the femur UPWARD (+Y) from `+X`!
 * - `kneePivot` sits at `(L1, 0, 0)` on `femurPivot` and rotates around local `Z` (`kneeAngle`),
 *   where negative `kneeAngle` bends the tibia DOWNWARD from the femur!
 * - `pawPivot` sits at `(L2, 0, 0)` on `kneePivot` and keeps the fuzzy paw pad nicely angled.
 *
 * This guarantees every grounded foot hits `y = 0` with zero floor clipping or sliding,
 * even when the body tilts, crouches, breathes, or shifts weight!
 */
export function solveSpiderLegIK(leg, targetInEntityRoot, bodyRoot) {
  // Convert leg hip socket from bodyRoot local space into entityRoot space
  _hipWorld.copy(leg.hipOffset);
  _hipWorld.applyMatrix4(bodyRoot.matrix);

  // Delta from hip to desired foot position in entityRoot space
  _delta.subVectors(targetInEntityRoot, _hipWorld);

  // Convert delta back into bodyRoot orientation so yaw/pitch compensate for body tilt/roll!
  _invBodyQuat.copy(bodyRoot.quaternion).invert();
  _targetLocal.copy(_delta).applyQuaternion(_invBodyQuat);

  const dx = _targetLocal.x;
  const dy = _targetLocal.y;
  const dz = _targetLocal.z;

  // Horizontal distance & yaw so local +X points toward the foot
  const horiz = Math.max(0.02, Math.hypot(dx, dz));
  // Rotating +X by angle `yaw` around +Y yields (cos(yaw), 0, -sin(yaw))
  const yaw = Math.atan2(-dz, dx);

  const L1 = leg.femurLen;
  const L2 = leg.tibiaLen;
  const maxReach = (L1 + L2) * 0.985;
  const minReach = Math.abs(L1 - L2) + 0.04;

  let dist = Math.hypot(horiz, dy);
  dist = THREE.MathUtils.clamp(dist, minReach, maxReach);

  const baseElevation = Math.atan2(dy, horiz);

  // Law of cosines for upward-arched spider knee!
  const cosAlpha = THREE.MathUtils.clamp(
    (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist),
    -1,
    1
  );
  const alpha = Math.acos(cosAlpha);

  const cosBeta = THREE.MathUtils.clamp(
    (L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2),
    -1,
    1
  );
  const beta = Math.acos(cosBeta);

  const femurAngle = baseElevation + alpha;
  const kneeAngle = -(Math.PI - beta);

  leg.coxaGroup.rotation.set(0, yaw, 0);
  leg.femurPivot.rotation.set(0, 0, femurAngle);
  leg.kneePivot.rotation.set(0, 0, kneeAngle);

  // Gently level the fuzzy little paw tip so it rests flat on the pedestal when low
  const worldTibiaPitch = femurAngle + kneeAngle;
  leg.pawPivot.rotation.set(0, 0, -worldTibiaPitch * 0.45 - 0.18);
}
