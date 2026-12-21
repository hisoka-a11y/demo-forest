import * as THREE from 'three';
import { createJumpingSpider } from '../entities/jumping-spider/index.js';
import { REST_FOOT_TARGETS } from '../entities/jumping-spider/animations.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);

const LOG_LIMITS = {
  upper: {
    tMin: 0.11,
    tMax: 0.85,
    thetaMin: Math.PI * 0.5 - 1.48,
    thetaMax: Math.PI * 0.5 + 1.25
  },
  lower: {
    tMin: 0.10,
    tMax: 0.89,
    thetaMin: Math.PI * 0.5 - 1.42,
    thetaMax: Math.PI * 0.5 + 1.32
  }
};

function smoothStep01(x) {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

function wrapAngle(a) {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

/**
 * Interactive Dual-Log Surface Crawling & Cross-Log Pounce Controller for Jumping Spider Lucas V3.
 *
 * - Parameterizes movement cleanly across BOTH colossal fallen ancient trees (`upper` & `lower`)
 *   in cylindrical log coordinates `(logId, t, theta)` so Lucas hugs curved moss blankets and
 *   bare ancient bark flanks naturally (even climbing down near bracket fungi & glowing Mycena!).
 * - Camera-relative WASD steering synced to Salticidae scurry-pause gait (zero foot sliding!).
 * - Spacebar launches an expressive 3D parabolic pounce: automatically detects the opposite
 *   fallen tree when facing across the canyon gap for heroic cross-log leaps with a live
 *   gossamer dragline silk thread, or hops nimbly forward along the current log!
 */
export function createLucasController(
  fallenTrees,
  {
    logId = 'upper',
    t = 0.675,
    dTheta = -0.08,
    yaw = 0.15,
    scale = 0.72,
    variant = 'orange',
    action = 'idle'
  } = {}
) {
  const spider = createJumpingSpider({ variant, action, scale });

  // Home state for clean Reset (R)
  const HOME = {
    logId,
    t,
    theta: Math.PI * 0.5 + dTheta,
    yaw,
    variant,
    action
  };

  fallenTrees.group.updateMatrixWorld(true);

  const logLengths = {
    upper: fallenTrees.upperCurve.getLength(),
    lower: fallenTrees.lowerCurve.getLength()
  };

  function getLogSpec(id) {
    if (id === 'lower') {
      return {
        curve: fallenTrees.lowerCurve,
        radiusFn: fallenTrees.lowerRadius,
        trunkOpts: fallenTrees.lowerTrunkOpts,
        mossConfig: fallenTrees.lowerMossConfig,
        length: logLengths.lower,
        limits: LOG_LIMITS.lower
      };
    }
    return {
      curve: fallenTrees.upperCurve,
      radiusFn: fallenTrees.upperRadius,
      trunkOpts: fallenTrees.upperTrunkOpts,
      mossConfig: fallenTrees.upperMossConfig,
      length: logLengths.upper,
      limits: LOG_LIMITS.upper
    };
  }

  /**
   * Samples exact surface point, outward normal, axial tangent (+t),
   * and circumferential tangent (+theta) on either colossal log.
   */
  function sampleLogFrame(id, tVal, thetaVal) {
    const spec = getLogSpec(id);
    const clampedT = THREE.MathUtils.clamp(tVal, spec.limits.tMin, spec.limits.tMax);
    const clampedTheta = THREE.MathUtils.clamp(thetaVal, spec.limits.thetaMin, spec.limits.thetaMax);
    const s = fallenTrees.sampleExactTrunkPoint(
      spec.curve,
      spec.radiusFn,
      clampedT,
      clampedTheta,
      spec.trunkOpts,
      spec.mossConfig
    );

    // Exact derivative of dir = side * cos(theta) + localUp * sin(theta) w.r.t. theta
    const circTangent = new THREE.Vector3()
      .addScaledVector(s.side, -Math.sin(clampedTheta))
      .addScaledVector(s.localUp, Math.cos(clampedTheta))
      .normalize();

    const basePos = s.moss.coverage > 0.16 ? s.mossPos : s.barkPos;
    return {
      t: clampedT,
      theta: clampedTheta,
      pos: basePos.clone(),
      normal: s.normal.clone().normalize(),
      tangent: s.tangent.clone().normalize(),
      circTangent,
      radius: spec.radiusFn(clampedT),
      length: spec.length,
      mossCoverage: s.moss.coverage
    };
  }

  const raycaster = new THREE.Raycaster();
  const _rayOrigin = new THREE.Vector3();
  const _rayDir = new THREE.Vector3();
  const _basisMat = new THREE.Matrix4();

  /**
   * High-precision 8-foot raycast tangent-plane fit (used at rest & jump landings)
   * so all 8 tiny dark paws sit millimeter-flush on the actual rendered moss/bark geometry.
   */
  function computeGroundedPose(id, tVal, thetaVal, worldForwardHint, useEightFeet = true) {
    const f = sampleLogFrame(id, tVal, thetaVal);
    const up0 = f.normal.clone();

    // Project desired forward hint onto the tangent plane perpendicular to up0
    const fwd0 = worldForwardHint.clone().addScaledVector(up0, -worldForwardHint.dot(up0));
    if (fwd0.lengthSq() < 0.0001) {
      fwd0.copy(f.tangent);
    } else {
      fwd0.normalize();
    }
    const right0 = new THREE.Vector3().crossVectors(up0, fwd0).normalize();
    fwd0.crossVectors(right0, up0).normalize();

    if (!useEightFeet) {
      // Fast single-ray surface snap during live crawling
      _rayOrigin.copy(f.pos).addScaledVector(up0, 0.85);
      _rayDir.copy(up0).negate();
      raycaster.set(_rayOrigin, _rayDir);
      const res = raycaster.intersectObject(fallenTrees.group, true);
      const hitPos = res.length > 0 ? res[0].point.clone() : f.pos.clone();
      const settle = f.mossCoverage > 0.2 ? -0.008 : -0.004;
      hitPos.addScaledVector(up0, settle);

      const quat = new THREE.Quaternion().setFromRotationMatrix(_basisMat.makeBasis(right0, up0, fwd0));
      return { pos: hitPos, quat, up: up0, forward: fwd0, right: right0 };
    }

    const quat0 = new THREE.Quaternion().setFromRotationMatrix(_basisMat.makeBasis(right0, up0, fwd0));
    _rayDir.copy(up0).negate();
    const hits = [];

    for (let i = 0; i < REST_FOOT_TARGETS.length; i++) {
      const foot = REST_FOOT_TARGETS[i];
      const footOffset = new THREE.Vector3(foot.x * scale, 0, foot.z * scale).applyQuaternion(quat0);
      const footWorld = f.pos.clone().add(footOffset);
      _rayOrigin.copy(footWorld).addScaledVector(up0, 1.0);
      raycaster.set(_rayOrigin, _rayDir);
      const res = raycaster.intersectObject(fallenTrees.group, true);
      if (res.length > 0) hits.push(res[0].point.clone());
    }

    if (hits.length === 8) {
      const leftAvg = hits[0].clone().add(hits[2]).add(hits[4]).add(hits[6]).multiplyScalar(0.25);
      const rightAvg = hits[1].clone().add(hits[3]).add(hits[5]).add(hits[7]).multiplyScalar(0.25);
      const frontAvg = hits[0].clone().add(hits[1]).add(hits[2]).add(hits[3]).multiplyScalar(0.25);
      const backAvg = hits[4].clone().add(hits[5]).add(hits[6]).add(hits[7]).multiplyScalar(0.25);

      const vRight = rightAvg.sub(leftAvg).normalize();
      const vFwd = frontAvg.sub(backAvg).normalize();
      const fitUp = new THREE.Vector3().crossVectors(vFwd, vRight).normalize();
      if (fitUp.dot(up0) < 0) fitUp.negate();

      const fitFwd = worldForwardHint.clone().addScaledVector(fitUp, -worldForwardHint.dot(fitUp));
      if (fitFwd.lengthSq() < 0.0001) fitFwd.copy(f.tangent);
      else fitFwd.normalize();
      const fitRight = new THREE.Vector3().crossVectors(fitUp, fitFwd).normalize();
      fitFwd.crossVectors(fitRight, fitUp).normalize();

      const centroid = hits
        .reduce((acc, p) => acc.add(p), new THREE.Vector3())
        .multiplyScalar(1 / 8);

      const settle = f.mossCoverage > 0.2 ? -0.008 : -0.004;
      centroid.addScaledVector(fitUp, settle);
      const quat = new THREE.Quaternion().setFromRotationMatrix(
        _basisMat.makeBasis(fitRight, fitUp, fitFwd)
      );
      return { pos: centroid, quat, up: fitUp, forward: fitFwd, right: fitRight };
    }

    const quat = new THREE.Quaternion().setFromRotationMatrix(_basisMat.makeBasis(right0, up0, fwd0));
    return { pos: f.pos.clone(), quat, up: up0, forward: fwd0, right: right0 };
  }

  // =========================================================================
  // WORLD-SPACE GOSSAMER LEAP SILK (connects launch bark -> flying spider!)
  // =========================================================================
  const worldSilkGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 1.0, 5, 1);
  worldSilkGeo.translate(0, 0.5, 0);
  const worldSilkMat = new THREE.MeshBasicMaterial({
    color: '#eefce4',
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const worldSilkMesh = new THREE.Mesh(worldSilkGeo, worldSilkMat);
  worldSilkMesh.visible = false;
  worldSilkMesh.name = 'LucasLeapDraglineSilk';

  const rootGroup = new THREE.Group();
  rootGroup.name = 'LucasWorldContainer';
  rootGroup.add(spider.group);
  rootGroup.add(worldSilkMesh);

  // =========================================================================
  // LIVE LOCOMOTION & JUMP STATE
  // =========================================================================
  let currentLogId = HOME.logId;
  let currentT = HOME.t;
  let currentTheta = HOME.theta;
  let facingWorld = new THREE.Vector3(Math.sin(HOME.yaw), 0, Math.cos(HOME.yaw)).normalize();

  let currentPos = new THREE.Vector3();
  let currentQuat = new THREE.Quaternion();
  let currentUp = new THREE.Vector3(0, 1, 0);
  let currentForward = facingWorld.clone();

  let targetRestPos = new THREE.Vector3();
  let targetRestQuat = new THREE.Quaternion();
  let needsFineGroundFit = false;

  let isWalkingByInput = false;
  let walkElapsed = 0;
  let manualActionLock = false; // True when user clicked an emote chip (curious/wave/charge/etc.)
  let jumpState = null;
  let onActionSync = null;

  // Scratch vectors to stay allocation-free inside animate()
  const _camDir = new THREE.Vector3();
  const _camFlatFwd = new THREE.Vector3();
  const _camScreenUp = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _inputWorld = new THREE.Vector3();
  const _desiredTangent = new THREE.Vector3();
  const _currTangent = new THREE.Vector3();
  const _silkFrom = new THREE.Vector3();
  const _silkTo = new THREE.Vector3();
  const _silkVec = new THREE.Vector3();
  const _lookTarget = new THREE.Vector3();

  function applyInstantHomePose() {
    currentLogId = HOME.logId;
    currentT = HOME.t;
    currentTheta = HOME.theta;
    facingWorld.set(Math.sin(HOME.yaw), 0, Math.cos(HOME.yaw)).normalize();
    isWalkingByInput = false;
    walkElapsed = 0;
    manualActionLock = false;
    jumpState = null;
    needsFineGroundFit = false;
    worldSilkMesh.visible = false;

    const pose = computeGroundedPose(currentLogId, currentT, currentTheta, facingWorld, true);
    currentPos.copy(pose.pos);
    currentQuat.copy(pose.quat);
    currentUp.copy(pose.up);
    currentForward.copy(pose.forward);
    targetRestPos.copy(pose.pos);
    targetRestQuat.copy(pose.quat);

    spider.group.position.copy(currentPos);
    spider.group.quaternion.copy(currentQuat);
    spider.group.updateMatrixWorld(true);
  }

  applyInstantHomePose();

  function notifyAction(actionId) {
    if (onActionSync) onActionSync(actionId);
  }

  /**
   * Computes a smart landing spot when the user presses Space:
   * 1. If Lucas is facing roughly toward the opposite fallen log within heroic jump range,
   *    selects a clean top-terrace landing spot on the OTHER log for a canyon-spanning leap!
   * 2. Otherwise hops forward ~1.5m along the current log's curved surface.
   */
  function findJumpDestination() {
    const otherId = currentLogId === 'upper' ? 'lower' : 'upper';
    const otherLimits = LOG_LIMITS[otherId];
    const fwdFlat = new THREE.Vector3(currentForward.x, 0, currentForward.z);
    if (fwdFlat.lengthSq() > 0.0001) fwdFlat.normalize();

    let bestCross = null;
    let bestScore = Infinity;

    for (let candT = otherLimits.tMin + 0.04; candT <= otherLimits.tMax - 0.04; candT += 0.025) {
      // Aim toward the cozy upper sunlit ridge of the opposite log
      const candTheta = Math.PI * 0.5 + (otherId === 'upper' ? -0.06 : 0.04);
      const s = sampleLogFrame(otherId, candT, candTheta);
      const dx = s.pos.x - currentPos.x;
      const dz = s.pos.z - currentPos.z;
      const horizDist = Math.hypot(dx, dz);
      const dy = s.pos.y - currentPos.y;

      // Jumpable canyon range (2.2m to 7.8m across, up to +5.2m climb or -5.6m drop)
      if (horizDist < 2.2 || horizDist > 7.8 || dy > 5.2 || dy < -5.6) continue;

      const align = (dx * fwdFlat.x + dz * fwdFlat.z) / horizDist;
      if (align < 0.48) continue;

      // Prefer strongly aligned, closer points across the canyon
      const score = horizDist - align * 2.4 + Math.abs(dy) * 0.25;
      if (score < bestScore) {
        bestScore = score;
        bestCross = { logId: otherId, t: s.t, theta: s.theta, horizDist, dy };
      }
    }

    if (bestCross) {
      const crossFwd = sampleLogFrame(bestCross.logId, bestCross.t, bestCross.theta)
        .pos.clone()
        .sub(currentPos);
      crossFwd.y = 0;
      if (crossFwd.lengthSq() < 0.001) crossFwd.copy(currentForward);
      else crossFwd.normalize();

      const landPose = computeGroundedPose(bestCross.logId, bestCross.t, bestCross.theta, crossFwd, true);
      const peakLift = Math.max(1.35, Math.min(2.6, bestCross.horizDist * 0.34));
      return {
        isCrossLog: true,
        logId: bestCross.logId,
        t: bestCross.t,
        theta: bestCross.theta,
        forwardHint: crossFwd,
        landPose,
        peakLift,
        timeScale: 1.35
      };
    }

    // Same-log forward pounce (~1.55m along current heading on log surface)
    const f = sampleLogFrame(currentLogId, currentT, currentTheta);
    const vT = currentForward.dot(f.tangent);
    const vC = currentForward.dot(f.circTangent);
    const hopDist = 1.55;
    const spec = getLogSpec(currentLogId);
    const nextT = THREE.MathUtils.clamp(
      currentT + (vT * hopDist) / f.length,
      spec.limits.tMin,
      spec.limits.tMax
    );
    const nextTheta = THREE.MathUtils.clamp(
      currentTheta + (vC * hopDist) / f.radius,
      spec.limits.thetaMin,
      spec.limits.thetaMax
    );

    const landPose = computeGroundedPose(currentLogId, nextT, nextTheta, currentForward, true);
    const actualDist = landPose.pos.distanceTo(currentPos);

    return {
      isCrossLog: false,
      logId: currentLogId,
      t: nextT,
      theta: nextTheta,
      forwardHint: currentForward.clone(),
      landPose,
      peakLift: Math.max(0.32, Math.min(0.75, actualDist * 0.42)),
      timeScale: 1.6
    };
  }

  function triggerJump() {
    if (jumpState) return false;
    const dest = findJumpDestination();

    isWalkingByInput = false;
    manualActionLock = false;
    needsFineGroundFit = false;

    spider.setAction('jump', { instant: false });
    notifyAction('jump');

    jumpState = {
      ...dest,
      startPos: currentPos.clone(),
      startQuat: currentQuat.clone(),
      startUp: currentUp.clone(),
      silkAnchor: currentPos.clone().addScaledVector(currentUp, 0.05),
      animElapsed: 0
    };
    return true;
  }

  function setManualAction(actionId) {
    if (jumpState) return;
    isWalkingByInput = false;
    manualActionLock = actionId !== 'idle';
    spider.setAction(actionId);
    notifyAction(spider.getAction());
  }

  function setVariant(variantId) {
    spider.setVariant(variantId);
  }

  function reset() {
    spider.setVariant(HOME.variant);
    spider.setAction(HOME.action, { instant: true });
    applyInstantHomePose();
    notifyAction(HOME.action);
  }

  function getLookTarget(out = _lookTarget) {
    return out
      .copy(currentPos)
      .addScaledVector(currentUp, 0.25 * scale)
      .addScaledVector(currentForward, 0.05 * scale);
  }

  /**
   * Computes a dynamic front-3/4 elevated close-up camera pose around Lucas's CURRENT location
   * so pressing `5` always flies straight to wherever Lucas crawled or jumped!
   */
  function getCloseupCameraPose() {
    const lookTarget = getLookTarget(new THREE.Vector3());
    const fwdYaw = Math.atan2(currentForward.x, currentForward.z);
    const portraitAz = fwdYaw - 0.42;
    const portraitElev = 0.26;
    const portraitDist = 3.55;
    const camPos = lookTarget.clone().add(
      new THREE.Vector3(
        Math.sin(portraitAz) * Math.cos(portraitElev) * portraitDist,
        Math.sin(portraitElev) * portraitDist,
        Math.cos(portraitAz) * Math.cos(portraitElev) * portraitDist
      )
    );
    return { pos: camPos, target: lookTarget, focusRange: 2.8 };
  }

  function update(dt, elapsed, { keysDown, camera, nightFactor = 0 } = {}) {
    // 1. Read WASD directional input (camera-relative horizontal plane)
    let inputX = 0;
    let inputZ = 0;
    if (keysDown) {
      if (keysDown.has('w')) inputZ += 1;
      if (keysDown.has('s')) inputZ -= 1;
      if (keysDown.has('d')) inputX += 1;
      if (keysDown.has('a')) inputX -= 1;
    }
    const hasMoveInput = inputX !== 0 || inputZ !== 0;

    // 2. Active 3D Parabolic Jump (synced seamlessly with `animations.js`'s 2.3s jump phases!)
    if (jumpState) {
      const scaledDt = dt * jumpState.timeScale;
      jumpState.animElapsed += scaledDt;
      const p = jumpState.animElapsed / 2.3;

      if (p < 0.28) {
        // Crouch wind-up firmly planted at launch point
        currentPos.copy(jumpState.startPos);
        currentQuat.copy(jumpState.startQuat);
        worldSilkMesh.visible = false;
      } else if (p < 0.64) {
        // Airborne parabolic trajectory across log or canyon!
        const air = (p - 0.28) / 0.36;
        const easeAir = smoothStep01(air);
        const arc = Math.sin(air * Math.PI);

        currentPos.lerpVectors(jumpState.startPos, jumpState.landPose.pos, easeAir);
        currentPos.y += arc * jumpState.peakLift;
        currentQuat.slerpQuaternions(jumpState.startQuat, jumpState.landPose.quat, easeAir);
        currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
        currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();

        // Delicate world-space gossamer dragline silk trailing back to launch spot!
        if (jumpState.isCrossLog || jumpState.peakLift > 0.38) {
          _silkFrom.copy(jumpState.silkAnchor);
          _silkTo
            .copy(currentPos)
            .addScaledVector(currentUp, 0.24 * scale)
            .addScaledVector(currentForward, -0.42 * scale);
          _silkVec.subVectors(_silkTo, _silkFrom);
          const len = _silkVec.length();
          if (len > 0.08) {
            worldSilkMesh.visible = true;
            worldSilkMesh.position.copy(_silkFrom);
            worldSilkMesh.scale.set(1, len, 1);
            worldSilkMesh.quaternion.setFromUnitVectors(WORLD_UP, _silkVec.normalize());
            worldSilkMat.opacity = 0.42;
            worldSilkMat.color.setRGB(
              THREE.MathUtils.lerp(0.92, 0.72, nightFactor),
              THREE.MathUtils.lerp(0.98, 0.94, nightFactor),
              THREE.MathUtils.lerp(0.9, 1.0, nightFactor)
            );
          }
        }
      } else if (p < 0.84) {
        // Touchdown on target log with squishy mochi landing squash!
        const landT = (p - 0.64) / 0.2;
        currentLogId = jumpState.logId;
        currentT = jumpState.t;
        currentTheta = jumpState.theta;
        facingWorld.copy(jumpState.forwardHint);
        currentPos.copy(jumpState.landPose.pos);
        currentQuat.copy(jumpState.landPose.quat);
        currentUp.copy(jumpState.landPose.up);
        currentForward.copy(jumpState.landPose.forward);
        targetRestPos.copy(currentPos);
        targetRestQuat.copy(currentQuat);

        if (worldSilkMesh.visible) {
          worldSilkMat.opacity = Math.max(0, 0.42 * (1.0 - landT));
          if (worldSilkMat.opacity <= 0.01) worldSilkMesh.visible = false;
        }
      } else {
        // Jump complete: seamlessly hand off to walking (if holding WASD) or idle breathing!
        worldSilkMesh.visible = false;
        jumpState = null;
        if (hasMoveInput) {
          isWalkingByInput = true;
          walkElapsed = 0;
          spider.setAction('walk');
          notifyAction('walk');
        } else {
          spider.setAction('idle');
          notifyAction('idle');
        }
      }

      spider.group.position.copy(currentPos);
      spider.group.quaternion.copy(currentQuat);
      spider.update(scaledDt, elapsed, { nightFactor });
      return;
    }

    // 3. Camera-Relative Surface Crawling via WASD
    if (hasMoveInput && camera) {
      if (!isWalkingByInput) {
        isWalkingByInput = true;
        manualActionLock = false;
        walkElapsed = 0;
        if (spider.getAction() !== 'walk') {
          spider.setAction('walk');
          notifyAction('walk');
        }
      }
      walkElapsed += dt;

      const frame = sampleLogFrame(currentLogId, currentT, currentTheta);

      // Derive adaptive camera-relative directions:
      // - On flat mossy tops: W/S follows horizontal camera forward/back
      // - On steep vertical bark flanks: W/S blends smoothly toward screen-up so W climbs UP the bark!
      camera.getWorldDirection(_camDir);
      _camRight.crossVectors(_camDir, WORLD_UP);
      if (_camRight.lengthSq() < 0.0001) _camRight.set(1, 0, 0);
      else _camRight.normalize();
      _camFlatFwd.crossVectors(WORLD_UP, _camRight).normalize();
      _camScreenUp.crossVectors(_camRight, _camDir).normalize();

      const steepness = 1.0 - THREE.MathUtils.clamp(Math.abs(frame.normal.y), 0, 1);
      _camFwd.copy(_camFlatFwd).lerp(_camScreenUp, steepness * 0.85).normalize();

      _inputWorld
        .set(0, 0, 0)
        .addScaledVector(_camFwd, inputZ)
        .addScaledVector(_camRight, inputX)
        .normalize();

      // Project desired input onto local curved log tangent plane { tangent, circTangent }
      let vT = _inputWorld.dot(frame.tangent);
      let vC = _inputWorld.dot(frame.circTangent);
      const len2 = Math.hypot(vT, vC);
      if (len2 > 0.001) {
        vT /= len2;
        vC /= len2;
      }

      // Compute smooth surface yaw turn toward desired movement direction
      _desiredTangent
        .set(0, 0, 0)
        .addScaledVector(frame.tangent, vT)
        .addScaledVector(frame.circTangent, vC)
        .normalize();

      _currTangent.copy(currentForward).addScaledVector(frame.normal, -currentForward.dot(frame.normal));
      if (_currTangent.lengthSq() < 0.0001) _currTangent.copy(_desiredTangent);
      else _currTangent.normalize();

      const curAngle = Math.atan2(_currTangent.dot(frame.circTangent), _currTangent.dot(frame.tangent));
      const desAngle = Math.atan2(vC, vT);
      const diffAngle = wrapAngle(desAngle - curAngle);
      const turnAlpha = 1.0 - Math.exp(-dt * 11.5);
      const nextAngle = curAngle + diffAngle * turnAlpha;

      facingWorld
        .set(0, 0, 0)
        .addScaledVector(frame.tangent, Math.cos(nextAngle))
        .addScaledVector(frame.circTangent, Math.sin(nextAngle))
        .normalize();

      // Smooth continuous scurry while holding WASD (brief 0.12s ramp-in, zero periodic stalls!)
      const accel = smoothStep01(walkElapsed / 0.12);
      const crawlSpeed = 2.35 * accel;
      const spec = getLogSpec(currentLogId);

      currentT = THREE.MathUtils.clamp(
        currentT + (Math.cos(nextAngle) * crawlSpeed * dt) / frame.length,
        spec.limits.tMin,
        spec.limits.tMax
      );
      currentTheta = THREE.MathUtils.clamp(
        currentTheta + (Math.sin(nextAngle) * crawlSpeed * dt) / frame.radius,
        spec.limits.thetaMin,
        spec.limits.thetaMax
      );

      const livePose = computeGroundedPose(currentLogId, currentT, currentTheta, facingWorld, false);
      const smoothPosAlpha = 1.0 - Math.exp(-dt * 18.0);
      const smoothRotAlpha = 1.0 - Math.exp(-dt * 14.0);
      currentPos.lerp(livePose.pos, smoothPosAlpha);
      currentQuat.slerp(livePose.quat, smoothRotAlpha);
      currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
      currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();

      needsFineGroundFit = true;
    } else {
      // Released WASD: transition gracefully to idle breathing & snap 8-foot plane flush!
      if (isWalkingByInput) {
        isWalkingByInput = false;
        if (!manualActionLock && spider.getAction() === 'walk') {
          spider.setAction('idle');
          notifyAction('idle');
        }
      }

      if (needsFineGroundFit) {
        const finePose = computeGroundedPose(currentLogId, currentT, currentTheta, facingWorld, true);
        targetRestPos.copy(finePose.pos);
        targetRestQuat.copy(finePose.quat);
        needsFineGroundFit = false;
      }

      const settleAlpha = 1.0 - Math.exp(-dt * 10.0);
      currentPos.lerp(targetRestPos, settleAlpha);
      currentQuat.slerp(targetRestQuat, settleAlpha);
      currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
      currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();
    }

    spider.group.position.copy(currentPos);
    spider.group.quaternion.copy(currentQuat);
    spider.update(dt, elapsed, { nightFactor, continuousWalk: isWalkingByInput });
  }

  return {
    group: rootGroup,
    spider,
    setOnActionSync(fn) {
      onActionSync = fn;
    },
    triggerJump,
    setManualAction,
    setVariant,
    reset,
    getLookTarget,
    getCloseupCameraPose,
    update,
    getState: () => ({
      logId: currentLogId,
      t: Number(currentT.toFixed(3)),
      theta: Number(currentTheta.toFixed(3)),
      pos: currentPos.toArray().map((v) => Number(v.toFixed(2))),
      action: spider.getAction(),
      variant: spider.getVariant(),
      isJumping: Boolean(jumpState),
      isWalking: isWalkingByInput
    })
  };
}
