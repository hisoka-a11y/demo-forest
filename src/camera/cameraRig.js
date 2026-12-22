import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { forestUniforms } from '../art/forestMaterial.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * Free-camera diorama rig owning OrbitControls, smooth one-shot preset fly-ins
 * (including on-demand focus onto Lucas without sticky tracking), subtle close-up
 * foliage occluder fade, arrow-key panning, and dynamic DOF auto-focus.
 */
export function createCameraRig({
  camera,
  canvas,
  cameraConfig,
  getFollowTarget,
  getDynamicPreset,
  onPresetChange
}) {
  const { presets, panBounds, controls: ctrlCfg, transitionDuration, panSpeedUnitsPerSec } = cameraConfig;

  camera.position.copy(presets.overview.pos);

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(presets.overview.target);
  controls.enableDamping = true;
  controls.dampingFactor = ctrlCfg.dampingFactor;
  controls.rotateSpeed = ctrlCfg.rotateSpeed;
  controls.panSpeed = ctrlCfg.panSpeed;
  controls.zoomSpeed = ctrlCfg.zoomSpeed;
  controls.minDistance = ctrlCfg.minDistance;
  controls.maxDistance = ctrlCfg.maxDistance;
  controls.minPolarAngle = ctrlCfg.minPolarAngle;
  controls.maxPolarAngle = ctrlCfg.maxPolarAngle;
  controls.update();

  let activeTransition = null;
  let targetFocusRange = presets.overview.focusRange;
  let userInteracting = false;
  let activePreset = 'overview';
  let focusFadeStrength = 0;

  // Scratch vectors (zero per-frame allocation)
  const _forwardVec = new THREE.Vector3();
  const _rightVec = new THREE.Vector3();
  const _moveDelta = new THREE.Vector3();
  const _followTarget = new THREE.Vector3();
  const _followDelta = new THREE.Vector3();

  function onControlStart() {
    activeTransition = null;
    userInteracting = true;
  }

  function onControlEnd() {
    userInteracting = false;
  }

  controls.addEventListener('start', onControlStart);
  controls.addEventListener('end', onControlEnd);

  function clampPanTarget() {
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, panBounds.minX, panBounds.maxX);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, panBounds.minY, panBounds.maxY);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, panBounds.minZ, panBounds.maxZ);
  }

  function selectPreset(key) {
    const dynamicPreset = getDynamicPreset ? getDynamicPreset(key) : null;
    const preset = dynamicPreset || presets[key];
    if (!preset) return;

    activePreset = key;
    activeTransition = {
      startPos: camera.position.clone(),
      endPos: preset.pos.clone(),
      startTarget: controls.target.clone(),
      endTarget: preset.target.clone(),
      progress: 0,
      duration: preset.transitionDuration ?? transitionDuration
    };
    targetFocusRange = preset.focusRange ?? targetFocusRange;

    if (onPresetChange) onPresetChange(key);
  }

  function cancelAutoTracking() {
    activeTransition = null;
  }

  function update(dt, { panKeysDown, pipeline } = {}) {
    // 1. One-shot smooth preset fly-in transition (leaves camera 100% free once settled)
    if (activeTransition) {
      if ((activePreset === 'lucas' || activePreset === 'portrait') && getFollowTarget) {
        getFollowTarget(_followTarget);
        const shift = _followDelta.subVectors(_followTarget, activeTransition.endTarget);
        activeTransition.endTarget.add(shift);
        activeTransition.endPos.add(shift);
      }
      activeTransition.progress += dt / activeTransition.duration;
      const t = Math.min(1, activeTransition.progress);
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      camera.position.lerpVectors(activeTransition.startPos, activeTransition.endPos, ease);
      controls.target.lerpVectors(activeTransition.startTarget, activeTransition.endTarget, ease);
      if (t >= 1) activeTransition = null;
    }

    // 2. Subtle Bayer dither fade ONLY when camera is zoomed in close to Lucas
    if (getFollowTarget) {
      getFollowTarget(_followTarget);
      const camDistToLucas = camera.position.distanceTo(_followTarget);
      const isCloseToLucas = (activePreset === 'lucas' || activePreset === 'portrait') && camDistToLucas < 10.5;
      const fadeTarget = isCloseToLucas ? THREE.MathUtils.smoothstep(10.5 - camDistToLucas, 0, 3.0) : 0.0;
      focusFadeStrength = THREE.MathUtils.lerp(focusFadeStrength, fadeTarget, 1.0 - Math.exp(-dt * 8.0));
      forestUniforms.uFocusTarget.value.copy(_followTarget);
      forestUniforms.uFocusFadeStrength.value = focusFadeStrength;
    }

    // 3. Arrow-key horizontal camera panning
    if (panKeysDown && panKeysDown.size > 0) {
      camera.getWorldDirection(_forwardVec);
      _forwardVec.y = 0;
      if (_forwardVec.lengthSq() > 0.0001) _forwardVec.normalize();
      _rightVec.crossVectors(_forwardVec, WORLD_UP).normalize();

      _moveDelta.set(0, 0, 0);
      const speed = panSpeedUnitsPerSec * dt;
      if (panKeysDown.has('ArrowUp')) _moveDelta.addScaledVector(_forwardVec, speed);
      if (panKeysDown.has('ArrowDown')) _moveDelta.addScaledVector(_forwardVec, -speed);
      if (panKeysDown.has('ArrowRight')) _moveDelta.addScaledVector(_rightVec, speed);
      if (panKeysDown.has('ArrowLeft')) _moveDelta.addScaledVector(_rightVec, -speed);

      camera.position.add(_moveDelta);
      controls.target.add(_moveDelta);
    }

    clampPanTarget();
    controls.update();

    // 4. Dynamic auto-focus keeps focal plane razor-sharp across every zoom & orbit
    if (pipeline) {
      const dist = camera.position.distanceTo(controls.target);
      pipeline.focusDistance = THREE.MathUtils.lerp(pipeline.focusDistance, dist, Math.min(1, dt * 8.0));
      pipeline.focusRange = THREE.MathUtils.lerp(pipeline.focusRange, targetFocusRange, Math.min(1, dt * 4.0));
    }
  }

  return {
    controls,
    selectPreset,
    cancelAutoTracking,
    isUserInteracting: () => userInteracting,
    getActivePreset: () => activePreset,
    isFollowing: () => false,
    getTarget: () => controls.target,
    getDistanceToTarget: () => camera.position.distanceTo(controls.target),
    update,
    dispose() {
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
    }
  };
}
