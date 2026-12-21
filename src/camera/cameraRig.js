import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { forestUniforms } from '../art/forestMaterial.js';

/**
 * Unified camera rig owning OrbitControls, preset fly-in transitions,
 * smooth Lucas follow-cam, spring-arm bark/ground clearance, foliage occluder fade,
 * arrow-key panning, and dynamic DOF auto-focus.
 */
export function createCameraRig({
  camera,
  canvas,
  cameraConfig,
  getFollowTarget,
  getDynamicPreset,
  getWalkableMeshes,
  getGroundHeight,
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
  let followEnabled = false;
  let focusFadeStrength = 0;

  // Scratch vectors (zero per-frame allocation)
  const _forwardVec = new THREE.Vector3();
  const _rightVec = new THREE.Vector3();
  const _moveDelta = new THREE.Vector3();
  const _followTarget = new THREE.Vector3();
  const _followDelta = new THREE.Vector3();
  const _springRaycaster = new THREE.Raycaster();
  const _springDir = new THREE.Vector3();
  const _springDesired = new THREE.Vector3();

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
    const preset = key === 'lucas' && getDynamicPreset ? getDynamicPreset(key) : presets[key];
    if (!preset) return;

    activePreset = key;
    followEnabled = key === 'lucas';
    activeTransition = {
      startPos: camera.position.clone(),
      endPos: preset.pos.clone(),
      startTarget: controls.target.clone(),
      endTarget: preset.target.clone(),
      progress: 0,
      duration: transitionDuration
    };
    targetFocusRange = preset.focusRange;

    if (onPresetChange) onPresetChange(key);
  }

  function cancelAutoTracking() {
    activeTransition = null;
    followEnabled = false;
  }

  function update(dt, { panKeysDown, pipeline } = {}) {
    // 1. Preset fly-in transition or smooth follow-cam with spring-arm clearance
    if (activeTransition) {
      if (activePreset === 'lucas' && getFollowTarget) {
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
    } else if (followEnabled && getFollowTarget) {
      getFollowTarget(_followTarget);
      const followAlpha = 1.0 - Math.exp(-dt * 7.5);
      _followDelta.subVectors(_followTarget, controls.target).multiplyScalar(followAlpha);
      controls.target.add(_followDelta);
      camera.position.add(_followDelta);

      // Gentle spring-arm clearance: prevents camera from clipping inside fallen trunk bark or forest floor
      if (!userInteracting) {
        _springDir.subVectors(camera.position, _followTarget);
        const camDist = _springDir.length();
        const walkable = getWalkableMeshes ? getWalkableMeshes() : null;
        if (camDist > 0.6 && walkable && walkable.length > 0) {
          _springDir.divideScalar(camDist);
          _springRaycaster.set(_followTarget, _springDir);
          _springRaycaster.near = 0.25;
          _springRaycaster.far = camDist;
          const hits = _springRaycaster.intersectObjects(walkable, false);
          if (hits.length > 0 && hits[0].distance < camDist - 0.18) {
            const safeDist = Math.max(2.15, hits[0].distance - 0.35);
            _springDesired.copy(_followTarget).addScaledVector(_springDir, safeDist);
            _springDesired.y += 0.42;
            camera.position.lerp(_springDesired, 1.0 - Math.exp(-dt * 6.0));
          }
        }
        if (getGroundHeight) {
          const minFloorY = getGroundHeight(camera.position.x, camera.position.z) + 0.75;
          if (camera.position.y < minFloorY) {
            camera.position.y = THREE.MathUtils.lerp(camera.position.y, minFloorY, 1.0 - Math.exp(-dt * 8.0));
          }
        }
      }
    }

    // 2. Smooth Bayer dither fade for ferns/foliage standing strictly between camera & Lucas
    if (getFollowTarget) {
      getFollowTarget(_followTarget);
      const fadeTarget = followEnabled || activePreset === 'lucas' ? 1.0 : 0.0;
      focusFadeStrength = THREE.MathUtils.lerp(focusFadeStrength, fadeTarget, 1.0 - Math.exp(-dt * 8.0));
      forestUniforms.uFocusTarget.value.copy(_followTarget);
      forestUniforms.uFocusFadeStrength.value = focusFadeStrength;
    }

    // 3. Arrow-key horizontal camera panning
    if (panKeysDown && panKeysDown.size > 0) {
      camera.getWorldDirection(_forwardVec);
      _forwardVec.y = 0;
      if (_forwardVec.lengthSq() > 0.0001) _forwardVec.normalize();
      _rightVec.crossVectors(_forwardVec, THREE.Object3D.DEFAULT_UP).normalize();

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
    isFollowing: () => followEnabled,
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
