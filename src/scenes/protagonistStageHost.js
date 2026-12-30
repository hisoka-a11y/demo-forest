import * as THREE from 'three';
import { createProtagonist, PROTAGONIST_INSTARS, PROTAGONIST_POSES } from '../entities/protagonist/index.js';
import { mountProtagonistPreviewControls } from './protagonistPreviewControls.js';

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const _tmpNormal = new THREE.Vector3();
const _tmpBlendUp = new THREE.Vector3();
const _tmpSlopeQuat = new THREE.Quaternion();
const _tmpYawQuat = new THREE.Quaternion();

/**
 * Scene-agnostic host that binds the active protagonist entity onto any diorama scene
 * exposing the generic `stage` contract:
 *   stage = {
 *     actorRoot: THREE.Group,
 *     sampleSurface(x, z, outNormal?) -> { y, normal },
 *     anchors: { home: { x, z, yaw, scale } }
 *   }
 *
 * Keeps individual scenes 100% free of spider imports, pose logic, and instar switching,
 * while guaranteeing full GPU disposal whenever the player switches scenes (e.g. to workbench).
 */
export function createProtagonistStageHost({
  defaultInstar = '6L',
  defaultPose = 'idle',
  mountDevOverlay = false
} = {}) {
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  let currentInstar = PROTAGONIST_INSTARS[defaultInstar] ? defaultInstar : '6L';
  let currentPose = PROTAGONIST_POSES[defaultPose] ? defaultPose : 'idle';
  let visible = !searchParams || searchParams.get('actor') !== '0';

  let activeStage = null;
  let mountGroup = null;
  let actor = null;
  let overlayUI = null;

  const basePlacement = { x: 0, z: 0, yaw: 0, scale: 1.0 };
  const placement = { ...basePlacement };

  function syncTransform() {
    if (!activeStage || !mountGroup) return;

    let y = 0;
    _tmpNormal.copy(UP_AXIS);
    if (typeof activeStage.sampleSurface === 'function') {
      const sample = activeStage.sampleSurface(placement.x, placement.z, _tmpNormal);
      if (sample && typeof sample.y === 'number') y = sample.y;
      if (sample?.normal) _tmpNormal.copy(sample.normal).normalize();
    }

    // Gently blend toward local terrain slope (55%) so feet hug moss/humus relief naturally
    // without tilting awkwardly over steep micro-hummocks.
    _tmpBlendUp.copy(UP_AXIS).lerp(_tmpNormal, 0.55).normalize();
    _tmpSlopeQuat.setFromUnitVectors(UP_AXIS, _tmpBlendUp);
    _tmpYawQuat.setFromAxisAngle(UP_AXIS, placement.yaw);

    mountGroup.position.set(placement.x, y, placement.z);
    mountGroup.quaternion.copy(_tmpSlopeQuat).multiply(_tmpYawQuat);
    mountGroup.scale.setScalar(placement.scale);
    mountGroup.visible = visible;
  }

  function rebuildActor() {
    if (!mountGroup) return;
    if (actor) {
      actor.group.removeFromParent();
      actor.dispose?.();
      actor = null;
    }
    actor = createProtagonist({
      instar: currentInstar,
      scale: 1.0,
      initialPose: currentPose
    });
    mountGroup.add(actor.group);
    syncTransform();
  }

  function detach() {
    overlayUI?.dispose?.();
    overlayUI = null;

    if (actor) {
      actor.group.removeFromParent();
      actor.dispose?.();
      actor = null;
    }
    if (mountGroup) {
      mountGroup.removeFromParent();
      mountGroup = null;
    }
    activeStage = null;
  }

  function attach(stage, anchorName = 'home') {
    detach();
    if (!stage || !stage.actorRoot) return;

    activeStage = stage;
    const anchor = stage.anchors?.[anchorName] || stage.anchors?.home || {};
    basePlacement.x = typeof anchor.x === 'number' ? anchor.x : 0;
    basePlacement.z = typeof anchor.z === 'number' ? anchor.z : 0;
    basePlacement.yaw = typeof anchor.yaw === 'number' ? anchor.yaw : 0;
    basePlacement.scale = typeof anchor.scale === 'number' ? anchor.scale : 1.0;
    Object.assign(placement, basePlacement);

    mountGroup = new THREE.Group();
    mountGroup.name = 'ProtagonistStageMount';
    stage.actorRoot.add(mountGroup);

    rebuildActor();

    if (mountDevOverlay && typeof document !== 'undefined') {
      overlayUI = mountProtagonistPreviewControls(hostApi);
    }
  }

  function update(dt, elapsed) {
    if (!actor || !visible) return;
    actor.update?.(dt, elapsed);
  }

  const hostApi = {
    attach,
    detach,
    update,
    dispose: detach,
    isAttached() {
      return Boolean(activeStage && actor);
    },
    getActor() {
      return actor;
    },
    getInstar() {
      return currentInstar;
    },
    setInstar(instarId) {
      if (!PROTAGONIST_INSTARS[instarId] || instarId === currentInstar) return currentInstar;
      currentInstar = instarId;
      if (activeStage) rebuildActor();
      return currentInstar;
    },
    getPose() {
      return currentPose;
    },
    setPose(poseId) {
      if (!PROTAGONIST_POSES[poseId]) return currentPose;
      currentPose = poseId;
      actor?.setPose?.(poseId);
      return currentPose;
    },
    getVisible() {
      return visible;
    },
    setVisible(nextVisible) {
      visible = Boolean(nextVisible);
      if (mountGroup) mountGroup.visible = visible;
      return visible;
    },
    getPlacement() {
      return { ...placement };
    },
    setPlacement(partial = {}) {
      if (typeof partial.x === 'number') placement.x = partial.x;
      if (typeof partial.z === 'number') placement.z = partial.z;
      if (typeof partial.yaw === 'number') placement.yaw = partial.yaw;
      if (typeof partial.scale === 'number') placement.scale = THREE.MathUtils.clamp(partial.scale, 0.3, 2.5);
      syncTransform();
      return { ...placement };
    },
    resetPlacement() {
      Object.assign(placement, basePlacement);
      syncTransform();
      return { ...placement };
    }
  };

  return hostApi;
}
