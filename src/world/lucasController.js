import * as THREE from 'three';
import { createJumpingSpider } from '../entities/jumping-spider/index.js';
import { REST_FOOT_TARGETS } from '../entities/jumping-spider/animations.js';
import { makePixelCanvas, toPixelTexture } from '../art/pixelCanvas.js';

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
 * Generates a subtle 32x32 pixel-dithered dark moss contact shadow texture
 * so Lucas stays readable against bright mossy terraces and shows height during leaps.
 */
function createContactShadowTexture() {
  const size = 32;
  const { canvas, ctx } = makePixelCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const half = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / (half * 0.92);
      const dy = (y + 0.5 - half) / (half * 0.86);
      const r = Math.hypot(dx, dy);
      const bayer = (((x & 1) * 2 + (y & 1)) * 0.05) - 0.075;
      const falloff = THREE.MathUtils.clamp(1.0 - (r + bayer), 0, 1);
      const alpha = Math.pow(falloff, 1.55);

      const i = (y * size + x) * 4;
      data[i] = 10;
      data[i + 1] = 22;
      data[i + 2] = 14;
      data[i + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Dual-log surface crawling & pounce controller for Jumping Spider Lucas V3.
 *
 * Locomotion is parameterized in cylindrical coordinates `(logId, t, theta)` on
 * `upper` and `lower` fallen trunks, raycasting strictly against `fallenTrees.walkableMeshes`
 * with pre-allocated scratch vectors on the hot path.
 *
 * Controls:
 * - WASD (`KeyW/A/S/D`): camera-relative continuous crawl (or in-place aim steering while charging Space).
 * - Space short tap (< 0.16s): snappy hop (~0.10s takeoff wind-up).
 * - Space hold (>= 0.16s): crouch charge with live pixel parabolic arc & landing ring preview
 *   (highlights gold/cyan when locked onto the opposite log across the canyon); release to launch.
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

  const HOME = {
    logId,
    t,
    theta: Math.PI * 0.5 + dTheta,
    yaw,
    variant,
    action
  };

  fallenTrees.group.updateMatrixWorld(true);
  const walkableTargets =
    Array.isArray(fallenTrees.walkableMeshes) && fallenTrees.walkableMeshes.length > 0
      ? fallenTrees.walkableMeshes
      : [fallenTrees.group];
  const raycastRecursive = walkableTargets.length === 1 && walkableTargets[0] === fallenTrees.group;

  const logLengths = {
    upper: fallenTrees.upperCurve.getLength(),
    lower: fallenTrees.lowerCurve.getLength()
  };

  const LOG_SPECS = {
    upper: {
      curve: fallenTrees.upperCurve,
      radiusFn: fallenTrees.upperRadius,
      trunkOpts: fallenTrees.upperTrunkOpts,
      mossConfig: fallenTrees.upperMossConfig,
      length: logLengths.upper,
      limits: LOG_LIMITS.upper
    },
    lower: {
      curve: fallenTrees.lowerCurve,
      radiusFn: fallenTrees.lowerRadius,
      trunkOpts: fallenTrees.lowerTrunkOpts,
      mossConfig: fallenTrees.lowerMossConfig,
      length: logLengths.lower,
      limits: LOG_LIMITS.lower
    }
  };

  function getLogSpec(id) {
    return id === 'lower' ? LOG_SPECS.lower : LOG_SPECS.upper;
  }

  // =========================================================================
  // PRE-ALLOCATED SCRATCH OBJECTS (ZERO PER-FRAME ALLOCATION ON HOT PATH)
  // =========================================================================
  function createFrameStruct() {
    return {
      t: 0,
      theta: 0,
      pos: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      circTangent: new THREE.Vector3(),
      radius: 1,
      length: 1,
      mossCoverage: 0
    };
  }

  function createPoseStruct() {
    return {
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      up: new THREE.Vector3(0, 1, 0),
      forward: new THREE.Vector3(0, 0, 1),
      right: new THREE.Vector3(1, 0, 0)
    };
  }

  function copyPoseStruct(out, src) {
    out.pos.copy(src.pos);
    out.quat.copy(src.quat);
    out.up.copy(src.up);
    out.forward.copy(src.forward);
    out.right.copy(src.right);
    return out;
  }

  const _frameScratch = createFrameStruct();
  const _frameScan = createFrameStruct();
  const _poseScratch = createPoseStruct();
  const _previewPose = createPoseStruct();

  const raycaster = new THREE.Raycaster();
  const _rayOrigin = new THREE.Vector3();
  const _rayDir = new THREE.Vector3();
  const _basisMat = new THREE.Matrix4();
  const _up0 = new THREE.Vector3();
  const _fwd0 = new THREE.Vector3();
  const _right0 = new THREE.Vector3();
  const _quat0 = new THREE.Quaternion();
  const _footOffset = new THREE.Vector3();
  const _footWorld = new THREE.Vector3();
  const _hits = Array.from({ length: 8 }, () => new THREE.Vector3());
  const _leftAvg = new THREE.Vector3();
  const _rightAvg = new THREE.Vector3();
  const _frontAvg = new THREE.Vector3();
  const _backAvg = new THREE.Vector3();
  const _vRight = new THREE.Vector3();
  const _vFwd = new THREE.Vector3();
  const _fitUp = new THREE.Vector3();
  const _fitFwd = new THREE.Vector3();
  const _fitRight = new THREE.Vector3();
  const _centroid = new THREE.Vector3();
  const _fwdFlat = new THREE.Vector3();
  const _crossFwd = new THREE.Vector3();

  function sampleLogFrame(id, tVal, thetaVal, out = _frameScratch) {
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

    // Exact circumferential derivative of dir = side * cos(theta) + localUp * sin(theta)
    out.circTangent
      .set(0, 0, 0)
      .addScaledVector(s.side, -Math.sin(clampedTheta))
      .addScaledVector(s.localUp, Math.cos(clampedTheta))
      .normalize();

    out.t = clampedT;
    out.theta = clampedTheta;
    out.pos.copy(s.moss.coverage > 0.16 ? s.mossPos : s.barkPos);
    out.normal.copy(s.normal).normalize();
    out.tangent.copy(s.tangent).normalize();
    out.radius = spec.radiusFn(clampedT);
    out.length = spec.length;
    out.mossCoverage = s.moss.coverage;
    return out;
  }

  /**
   * Computes grounded position and tangent-plane orientation on the walkable bark/moss meshes.
   * Uses a single ray while crawling and an 8-foot plane fit at rest and jump landings.
   */
  function computeGroundedPose(id, tVal, thetaVal, worldForwardHint, useEightFeet = true, out = _poseScratch) {
    const f = sampleLogFrame(id, tVal, thetaVal, _frameScratch);
    _up0.copy(f.normal);

    _fwd0.copy(worldForwardHint).addScaledVector(_up0, -worldForwardHint.dot(_up0));
    if (_fwd0.lengthSq() < 0.0001) {
      _fwd0.copy(f.tangent);
    } else {
      _fwd0.normalize();
    }
    _right0.crossVectors(_up0, _fwd0).normalize();
    _fwd0.crossVectors(_right0, _up0).normalize();

    // Negative offset settles tiny paw tips slightly into velvet moss (>0.2 coverage) or bark grain
    const settle = f.mossCoverage > 0.2 ? -0.008 : -0.004;

    if (!useEightFeet) {
      _rayOrigin.copy(f.pos).addScaledVector(_up0, 0.85);
      _rayDir.copy(_up0).negate();
      raycaster.set(_rayOrigin, _rayDir);
      const res = raycaster.intersectObjects(walkableTargets, raycastRecursive);
      if (res.length > 0) out.pos.copy(res[0].point);
      else out.pos.copy(f.pos);
      out.pos.addScaledVector(_up0, settle);

      out.quat.setFromRotationMatrix(_basisMat.makeBasis(_right0, _up0, _fwd0));
      out.up.copy(_up0);
      out.forward.copy(_fwd0);
      out.right.copy(_right0);
      return out;
    }

    _quat0.setFromRotationMatrix(_basisMat.makeBasis(_right0, _up0, _fwd0));
    _rayDir.copy(_up0).negate();
    let hitCount = 0;

    for (let i = 0; i < REST_FOOT_TARGETS.length; i++) {
      const foot = REST_FOOT_TARGETS[i];
      _footOffset.set(foot.x * scale, 0, foot.z * scale).applyQuaternion(_quat0);
      _footWorld.copy(f.pos).add(_footOffset);
      _rayOrigin.copy(_footWorld).addScaledVector(_up0, 1.0);
      raycaster.set(_rayOrigin, _rayDir);
      const res = raycaster.intersectObjects(walkableTargets, raycastRecursive);
      if (res.length > 0) {
        _hits[hitCount].copy(res[0].point);
        hitCount++;
      }
    }

    if (hitCount === 8) {
      _leftAvg.copy(_hits[0]).add(_hits[2]).add(_hits[4]).add(_hits[6]).multiplyScalar(0.25);
      _rightAvg.copy(_hits[1]).add(_hits[3]).add(_hits[5]).add(_hits[7]).multiplyScalar(0.25);
      _frontAvg.copy(_hits[0]).add(_hits[1]).add(_hits[2]).add(_hits[3]).multiplyScalar(0.25);
      _backAvg.copy(_hits[4]).add(_hits[5]).add(_hits[6]).add(_hits[7]).multiplyScalar(0.25);

      _vRight.subVectors(_rightAvg, _leftAvg).normalize();
      _vFwd.subVectors(_frontAvg, _backAvg).normalize();
      _fitUp.crossVectors(_vFwd, _vRight).normalize();
      if (_fitUp.dot(_up0) < 0) _fitUp.negate();

      _fitFwd.copy(worldForwardHint).addScaledVector(_fitUp, -worldForwardHint.dot(_fitUp));
      if (_fitFwd.lengthSq() < 0.0001) _fitFwd.copy(f.tangent);
      else _fitFwd.normalize();
      _fitRight.crossVectors(_fitUp, _fitFwd).normalize();
      _fitFwd.crossVectors(_fitRight, _fitUp).normalize();

      _centroid.set(0, 0, 0);
      for (let i = 0; i < 8; i++) _centroid.add(_hits[i]);
      _centroid.multiplyScalar(1 / 8);
      _centroid.addScaledVector(_fitUp, settle);

      out.pos.copy(_centroid);
      out.quat.setFromRotationMatrix(_basisMat.makeBasis(_fitRight, _fitUp, _fitFwd));
      out.up.copy(_fitUp);
      out.forward.copy(_fitFwd);
      out.right.copy(_fitRight);
      return out;
    }

    out.pos.copy(f.pos);
    out.quat.setFromRotationMatrix(_basisMat.makeBasis(_right0, _up0, _fwd0));
    out.up.copy(_up0);
    out.forward.copy(_fwd0);
    out.right.copy(_right0);
    return out;
  }

  // =========================================================================
  // VISUAL ATTACHMENTS: CONTACT SHADOW, NOCTURNAL FILL, DRAGLINE SILK,
  // PARABOLIC JUMP PREVIEW ARC & LANDING DUST PUFF
  // =========================================================================
  const rootGroup = new THREE.Group();
  rootGroup.name = 'LucasWorldContainer';
  rootGroup.add(spider.group);

  // 1. Soft pixel-dithered contact blob shadow underneath Lucas
  const contactShadowTex = createContactShadowTexture();
  const contactShadowGeo = new THREE.PlaneGeometry(1.16 * scale, 1.06 * scale);
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  const contactShadowMesh = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadowMesh.renderOrder = 1;
  contactShadowMesh.name = 'LucasContactShadow';
  rootGroup.add(contactShadowMesh);

  // 2. Subtle nocturnal readability fill light (0.0 by day, gentle cool rim-fill at night/midnight)
  const nightReadabilityLight = new THREE.PointLight('#b4eeff', 0.0, 2.8, 1.75);
  nightReadabilityLight.name = 'LucasNightReadabilityLight';
  rootGroup.add(nightReadabilityLight);

  // 3. World-space leap dragline silk (radius >= 0.012 stays continuous at 1/3 pixel scale)
  const worldSilkGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.0, 5, 1);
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
  rootGroup.add(worldSilkMesh);

  // 4. Charged-jump parabolic arc dots + landing ring preview
  const ARC_DOT_COUNT = 14;
  const arcGroup = new THREE.Group();
  arcGroup.visible = false;
  arcGroup.name = 'LucasJumpPreviewArc';

  const arcDotGeo = new THREE.BoxGeometry(0.036, 0.036, 0.036);
  const arcDotMat = new THREE.MeshBasicMaterial({
    color: '#d8fa88',
    transparent: true,
    opacity: 0.78,
    depthWrite: false
  });
  const arcDots = [];
  for (let i = 0; i < ARC_DOT_COUNT; i++) {
    const dot = new THREE.Mesh(arcDotGeo, arcDotMat);
    arcGroup.add(dot);
    arcDots.push(dot);
  }

  const landingRingGeo = new THREE.RingGeometry(0.24 * scale, 0.34 * scale, 16);
  landingRingGeo.rotateX(-Math.PI / 2);
  const landingRingMat = new THREE.MeshBasicMaterial({
    color: '#d8fa88',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.82,
    depthWrite: false
  });
  const landingRingMesh = new THREE.Mesh(landingRingGeo, landingRingMat);
  arcGroup.add(landingRingMesh);
  rootGroup.add(arcGroup);

  // 5. Pooled landing dust puff motes (zero runtime allocation)
  const DUST_COUNT = 6;
  const dustGeo = new THREE.BoxGeometry(0.058, 0.058, 0.058);
  const dustMat = new THREE.MeshBasicMaterial({
    color: '#d6e89a',
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  const dustParticles = [];
  for (let i = 0; i < DUST_COUNT; i++) {
    const mesh = new THREE.Mesh(dustGeo, dustMat);
    mesh.visible = false;
    rootGroup.add(mesh);
    dustParticles.push({
      mesh,
      vel: new THREE.Vector3(),
      age: 0,
      life: 0.42,
      active: false
    });
  }

  function spawnLandingDust(pos, up, forward, right, nightFactor) {
    dustMat.color.setRGB(
      THREE.MathUtils.lerp(0.82, 0.56, nightFactor),
      THREE.MathUtils.lerp(0.92, 0.92, nightFactor),
      THREE.MathUtils.lerp(0.58, 0.88, nightFactor)
    );
    for (let i = 0; i < DUST_COUNT; i++) {
      const p = dustParticles[i];
      const ang = (i / DUST_COUNT) * Math.PI * 2 + 0.35;
      const spread = 0.72 + (i % 2) * 0.34;
      p.mesh.visible = true;
      p.mesh.position
        .copy(pos)
        .addScaledVector(up, 0.06)
        .addScaledVector(right, Math.cos(ang) * 0.14 * scale)
        .addScaledVector(forward, Math.sin(ang) * 0.14 * scale);
      p.mesh.scale.setScalar(1.0);
      p.vel
        .set(0, 0, 0)
        .addScaledVector(right, Math.cos(ang) * spread)
        .addScaledVector(forward, Math.sin(ang) * spread)
        .addScaledVector(up, 0.55 + (i % 3) * 0.18);
      p.age = 0;
      p.life = 0.36 + (i % 2) * 0.08;
      p.active = true;
    }
  }

  function updateLandingDust(dt) {
    let maxAlpha = 0;
    for (let i = 0; i < DUST_COUNT; i++) {
      const p = dustParticles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const k = p.age / p.life;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 2.4 * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 3.8));
      p.mesh.scale.setScalar(Math.max(0.05, 1.0 - k * 0.85));
      maxAlpha = Math.max(maxAlpha, (1.0 - k) * 0.72);
    }
    dustMat.opacity = maxAlpha;
  }

  // =========================================================================
  // LIVE LOCOMOTION, CHARGE & JUMP STATE
  // =========================================================================
  let currentLogId = HOME.logId;
  let currentT = HOME.t;
  let currentTheta = HOME.theta;
  const facingWorld = new THREE.Vector3(Math.sin(HOME.yaw), 0, Math.cos(HOME.yaw)).normalize();

  const currentPos = new THREE.Vector3();
  const currentQuat = new THREE.Quaternion();
  const currentUp = new THREE.Vector3(0, 1, 0);
  const currentForward = facingWorld.clone();

  const targetRestPos = new THREE.Vector3();
  const targetRestQuat = new THREE.Quaternion();
  let needsFineGroundFit = false;

  let isWalkingByInput = false;
  let walkElapsed = 0;
  let manualActionLock = false;
  let chargeState = null;
  let jumpState = null;
  let onActionSync = null;

  // Reusable scratch vectors inside update()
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
  const _shadowPos = new THREE.Vector3();
  const _shadowQuat = new THREE.Quaternion();
  const _arcPos = new THREE.Vector3();
  const _landForward = new THREE.Vector3();
  const _landRight = new THREE.Vector3();

  function syncShadowAndReadabilityLight(pos, quat, up, fwd, heightArc, nightFactor) {
    contactShadowMesh.position.copy(pos).addScaledVector(up, 0.018);
    contactShadowMesh.quaternion.copy(quat);
    const scaleFactor = THREE.MathUtils.lerp(1.0, 0.48, heightArc);
    contactShadowMesh.scale.set(scaleFactor, 1, scaleFactor);
    const baseOpacity = THREE.MathUtils.lerp(0.56, 0.36, nightFactor);
    contactShadowMat.opacity = baseOpacity * THREE.MathUtils.lerp(1.0, 0.3, heightArc);

    nightReadabilityLight.position
      .copy(currentPos)
      .addScaledVector(currentUp, 0.5 * scale)
      .addScaledVector(currentForward, 0.55 * scale);
    nightReadabilityLight.intensity = nightFactor * 0.42;
  }

  function applyInstantHomePose() {
    currentLogId = HOME.logId;
    currentT = HOME.t;
    currentTheta = HOME.theta;
    facingWorld.set(Math.sin(HOME.yaw), 0, Math.cos(HOME.yaw)).normalize();
    isWalkingByInput = false;
    walkElapsed = 0;
    manualActionLock = false;
    chargeState = null;
    jumpState = null;
    needsFineGroundFit = false;
    worldSilkMesh.visible = false;
    arcGroup.visible = false;

    const pose = computeGroundedPose(currentLogId, currentT, currentTheta, facingWorld, true, _poseScratch);
    currentPos.copy(pose.pos);
    currentQuat.copy(pose.quat);
    currentUp.copy(pose.up);
    currentForward.copy(pose.forward);
    targetRestPos.copy(pose.pos);
    targetRestQuat.copy(pose.quat);

    spider.group.position.copy(currentPos);
    spider.group.quaternion.copy(currentQuat);
    spider.group.updateMatrixWorld(true);
    syncShadowAndReadabilityLight(currentPos, currentQuat, currentUp, currentForward, 0, 0);
  }

  applyInstantHomePose();

  function notifyAction(actionId) {
    if (onActionSync) onActionSync(actionId);
  }

  /**
   * Computes a jump destination on either the opposite log (when facing across the canyon)
   * or forward along the current log. `power` in [0, 1] scales same-log hop range (1.35m..2.55m).
   */
  function findJumpDestination(power = 0.25, useEightFeet = true) {
    const otherId = currentLogId === 'upper' ? 'lower' : 'upper';
    const otherLimits = LOG_LIMITS[otherId];
    _fwdFlat.set(currentForward.x, 0, currentForward.z);
    if (_fwdFlat.lengthSq() > 0.0001) _fwdFlat.normalize();

    let bestCross = null;
    let bestScore = Infinity;

    for (let candT = otherLimits.tMin + 0.04; candT <= otherLimits.tMax - 0.04; candT += 0.025) {
      const candTheta = Math.PI * 0.5 + (otherId === 'upper' ? -0.06 : 0.04);
      const s = sampleLogFrame(otherId, candT, candTheta, _frameScan);
      const dx = s.pos.x - currentPos.x;
      const dz = s.pos.z - currentPos.z;
      const horizDist = Math.hypot(dx, dz);
      const dy = s.pos.y - currentPos.y;

      // Cross-log jumpable canyon envelope (slightly wider when charged)
      const maxCrossDist = 7.4 + power * 1.1;
      if (horizDist < 2.1 || horizDist > maxCrossDist || dy > 5.4 || dy < -5.8) continue;

      const align = (dx * _fwdFlat.x + dz * _fwdFlat.z) / horizDist;
      if (align < 0.48) continue;

      const score = horizDist - align * 2.4 + Math.abs(dy) * 0.25;
      if (score < bestScore) {
        bestScore = score;
        bestCross = { logId: otherId, t: s.t, theta: s.theta, horizDist, dy };
      }
    }

    if (bestCross) {
      const targetFrame = sampleLogFrame(bestCross.logId, bestCross.t, bestCross.theta, _frameScan);
      _crossFwd.subVectors(targetFrame.pos, currentPos);
      _crossFwd.y = 0;
      if (_crossFwd.lengthSq() < 0.001) _crossFwd.copy(currentForward);
      else _crossFwd.normalize();

      const targetPose = useEightFeet ? createPoseStruct() : _previewPose;
      computeGroundedPose(bestCross.logId, bestCross.t, bestCross.theta, _crossFwd, useEightFeet, targetPose);
      const peakLift = Math.max(1.35, Math.min(2.65, bestCross.horizDist * 0.34));
      return {
        isCrossLog: true,
        logId: bestCross.logId,
        t: bestCross.t,
        theta: bestCross.theta,
        forwardHint: _crossFwd.clone(),
        landPose: targetPose,
        peakLift,
        timeScale: 1.4
      };
    }

    // Same-log forward hop (1.35m on quick tap, up to 2.55m when fully charged)
    const f = sampleLogFrame(currentLogId, currentT, currentTheta, _frameScan);
    const vT = currentForward.dot(f.tangent);
    const vC = currentForward.dot(f.circTangent);
    const hopDist = THREE.MathUtils.lerp(1.35, 2.55, power);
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

    const targetPose = useEightFeet ? createPoseStruct() : _previewPose;
    computeGroundedPose(currentLogId, nextT, nextTheta, currentForward, useEightFeet, targetPose);
    const actualDist = targetPose.pos.distanceTo(currentPos);

    return {
      isCrossLog: false,
      logId: currentLogId,
      t: nextT,
      theta: nextTheta,
      forwardHint: currentForward.clone(),
      landPose: targetPose,
      peakLift: Math.max(0.32, Math.min(0.95, actualDist * 0.42)),
      timeScale: 1.65
    };
  }

  function updatePreviewArc(dest, elapsed, nightFactor) {
    arcGroup.visible = true;
    const isCross = dest.isCrossLog;
    if (isCross) {
      arcDotMat.color.set(nightFactor > 0.45 ? '#72ffee' : '#ffe97a');
      landingRingMat.color.set(nightFactor > 0.45 ? '#72ffee' : '#ffe97a');
    } else {
      arcDotMat.color.set(nightFactor > 0.45 ? '#96e8ff' : '#d8fa88');
      landingRingMat.color.set(nightFactor > 0.45 ? '#96e8ff' : '#d8fa88');
    }

    const flowOffset = (elapsed * 3.8) % 1.0;
    for (let i = 0; i < ARC_DOT_COUNT; i++) {
      // Start slightly ahead of Lucas's body (0.10..0.97) so dots never overlap his eyes/carapace
      const air = 0.1 + ((i + flowOffset) / ARC_DOT_COUNT) * 0.87;
      const easeAir = smoothStep01(air);
      const arc = Math.sin(air * Math.PI);
      _arcPos.lerpVectors(currentPos, dest.landPose.pos, easeAir);
      _arcPos.y += arc * dest.peakLift + 0.08 * scale;
      arcDots[i].position.copy(_arcPos);
      const s = 0.75 + arc * 0.38;
      arcDots[i].scale.setScalar(s);
    }

    landingRingMesh.position.copy(dest.landPose.pos).addScaledVector(dest.landPose.up, 0.035);
    landingRingMesh.quaternion.copy(dest.landPose.quat);
    const ringPulse = 1.0 + Math.sin(elapsed * 7.5) * 0.1;
    landingRingMesh.scale.set(ringPulse, 1, ringPulse);
  }

  function launchJump({ power = 0.25, alreadyCrouched = false } = {}) {
    if (jumpState) return false;
    const dest = findJumpDestination(power, true);

    isWalkingByInput = false;
    manualActionLock = false;
    needsFineGroundFit = false;
    arcGroup.visible = false;

    spider.setAction('jump', { instant: false });
    notifyAction('jump');

    jumpState = {
      ...dest,
      startPos: currentPos.clone(),
      startQuat: currentQuat.clone(),
      startUp: currentUp.clone(),
      silkAnchor: currentPos.clone().addScaledVector(currentUp, 0.05),
      animElapsed: 0,
      // Keep crouch phase ultra-snappy (~0.08s after charge, ~0.10s on quick tap) while staying 1:1 synced to spider rig
      crouchScale: alreadyCrouched ? 8.2 : 6.4,
      dustSpawned: false
    };
    return true;
  }

  function beginJumpCharge() {
    if (jumpState || chargeState) return false;
    chargeState = {
      elapsed: 0,
      visualCharging: false,
      power: 0
    };
    return true;
  }

  function releaseJumpCharge() {
    if (!chargeState) return false;
    const wasCharged = chargeState.visualCharging;
    const power = chargeState.power;
    chargeState = null;
    arcGroup.visible = false;
    return launchJump({ power: wasCharged ? power : 0.15, alreadyCrouched: wasCharged });
  }

  function cancelJumpCharge() {
    if (!chargeState) return;
    const wasCharged = chargeState.visualCharging;
    chargeState = null;
    arcGroup.visible = false;
    if (wasCharged && !jumpState) {
      spider.setAction('idle');
      notifyAction('idle');
    }
  }

  function triggerJump() {
    cancelJumpCharge();
    return launchJump({ power: 0.35, alreadyCrouched: false });
  }

  function setManualAction(actionId) {
    if (jumpState) return;
    cancelJumpCharge();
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

  function computeCameraRelativeInput(keysDown, camera, frame) {
    let inputX = 0;
    let inputZ = 0;
    if (keysDown) {
      if (keysDown.has('KeyW') || keysDown.has('w')) inputZ += 1;
      if (keysDown.has('KeyS') || keysDown.has('s')) inputZ -= 1;
      if (keysDown.has('KeyD') || keysDown.has('d')) inputX += 1;
      if (keysDown.has('KeyA') || keysDown.has('a')) inputX -= 1;
    }
    if ((inputX === 0 && inputZ === 0) || !camera) return null;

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

    let vT = _inputWorld.dot(frame.tangent);
    let vC = _inputWorld.dot(frame.circTangent);
    const len2 = Math.hypot(vT, vC);
    if (len2 > 0.001) {
      vT /= len2;
      vC /= len2;
    }
    return { vT, vC };
  }

  function update(dt, elapsed, { keysDown, camera, nightFactor = 0 } = {}) {
    updateLandingDust(dt);

    const hasMoveKey =
      Boolean(keysDown) &&
      (keysDown.has('KeyW') ||
        keysDown.has('KeyS') ||
        keysDown.has('KeyA') ||
        keysDown.has('KeyD') ||
        keysDown.has('w') ||
        keysDown.has('s') ||
        keysDown.has('a') ||
        keysDown.has('d'));

    // 1. Active 3D Parabolic Jump (1:1 synced with `animations.js`'s 2.3s phases)
    if (jumpState) {
      const pBefore = jumpState.animElapsed / 2.3;
      const phaseSpeed = pBefore < 0.28 ? jumpState.crouchScale : jumpState.timeScale;
      const scaledDt = dt * phaseSpeed;
      jumpState.animElapsed += scaledDt;
      const p = jumpState.animElapsed / 2.3;

      if (p < 0.28) {
        currentPos.copy(jumpState.startPos);
        currentQuat.copy(jumpState.startQuat);
        worldSilkMesh.visible = false;
        syncShadowAndReadabilityLight(currentPos, currentQuat, currentUp, currentForward, 0, nightFactor);
      } else if (p < 0.64) {
        const air = (p - 0.28) / 0.36;
        const easeAir = smoothStep01(air);
        const arc = Math.sin(air * Math.PI);

        currentPos.lerpVectors(jumpState.startPos, jumpState.landPose.pos, easeAir);
        currentPos.y += arc * jumpState.peakLift;
        currentQuat.slerpQuaternions(jumpState.startQuat, jumpState.landPose.quat, easeAir);
        currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
        currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();

        // Project shadow cleanly along the surface below the parabolic arc
        _shadowPos.lerpVectors(jumpState.startPos, jumpState.landPose.pos, easeAir);
        _shadowQuat.slerpQuaternions(jumpState.startQuat, jumpState.landPose.quat, easeAir);
        syncShadowAndReadabilityLight(_shadowPos, _shadowQuat, currentUp, currentForward, arc, nightFactor);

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
            worldSilkMat.opacity = 0.48;
            worldSilkMat.color.setRGB(
              THREE.MathUtils.lerp(0.92, 0.72, nightFactor),
              THREE.MathUtils.lerp(0.98, 0.94, nightFactor),
              THREE.MathUtils.lerp(0.9, 1.0, nightFactor)
            );
          }
        }
      } else if (p < 0.84) {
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

        if (!jumpState.dustSpawned) {
          jumpState.dustSpawned = true;
          _landForward.copy(currentForward);
          _landRight.crossVectors(currentUp, _landForward).normalize();
          spawnLandingDust(currentPos, currentUp, _landForward, _landRight, nightFactor);
        }

        syncShadowAndReadabilityLight(currentPos, currentQuat, currentUp, currentForward, 0, nightFactor);

        if (worldSilkMesh.visible) {
          worldSilkMat.opacity = Math.max(0, 0.48 * (1.0 - landT));
          if (worldSilkMat.opacity <= 0.01) worldSilkMesh.visible = false;
        }
      } else {
        worldSilkMesh.visible = false;
        jumpState = null;
        if (hasMoveKey) {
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

    // 2. Hold-to-Charge Aiming Mode (with live parabolic arc & landing ring preview)
    if (chargeState) {
      chargeState.elapsed += dt;
      chargeState.power = THREE.MathUtils.clamp((chargeState.elapsed - 0.16) / 0.72, 0, 1);

      if (chargeState.elapsed >= 0.16 && !chargeState.visualCharging) {
        chargeState.visualCharging = true;
        isWalkingByInput = false;
        manualActionLock = false;
        spider.setAction('charge', { instant: false });
        notifyAction('charge');
      }

      if (chargeState.visualCharging) {
        // Allow in-place WASD aiming while charging so the player can line up cross-log leaps
        const frame = sampleLogFrame(currentLogId, currentT, currentTheta, _frameScratch);
        const dir = computeCameraRelativeInput(keysDown, camera, frame);
        if (dir) {
          _currTangent.copy(currentForward).addScaledVector(frame.normal, -currentForward.dot(frame.normal));
          if (_currTangent.lengthSq() < 0.0001) {
            _currTangent.set(0, 0, 0).addScaledVector(frame.tangent, dir.vT).addScaledVector(frame.circTangent, dir.vC).normalize();
          } else {
            _currTangent.normalize();
          }
          const curAngle = Math.atan2(_currTangent.dot(frame.circTangent), _currTangent.dot(frame.tangent));
          const desAngle = Math.atan2(dir.vC, dir.vT);
          const diffAngle = wrapAngle(desAngle - curAngle);
          const nextAngle = curAngle + diffAngle * (1.0 - Math.exp(-dt * 9.5));
          facingWorld
            .set(0, 0, 0)
            .addScaledVector(frame.tangent, Math.cos(nextAngle))
            .addScaledVector(frame.circTangent, Math.sin(nextAngle))
            .normalize();

          const aimPose = computeGroundedPose(currentLogId, currentT, currentTheta, facingWorld, false, _poseScratch);
          const rotAlpha = 1.0 - Math.exp(-dt * 12.0);
          currentQuat.slerp(aimPose.quat, rotAlpha);
          currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
          currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();
        }

        const previewDest = findJumpDestination(chargeState.power, false);
        updatePreviewArc(previewDest, elapsed, nightFactor);
        syncShadowAndReadabilityLight(currentPos, currentQuat, currentUp, currentForward, 0, nightFactor);
        spider.group.position.copy(currentPos);
        spider.group.quaternion.copy(currentQuat);
        spider.update(dt, elapsed, { nightFactor });
        return;
      }
    }

    // 3. Camera-Relative Continuous Surface Crawling via WASD
    if (hasMoveKey && camera) {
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

      const frame = sampleLogFrame(currentLogId, currentT, currentTheta, _frameScratch);
      const dir = computeCameraRelativeInput(keysDown, camera, frame);

      if (dir) {
        _desiredTangent
          .set(0, 0, 0)
          .addScaledVector(frame.tangent, dir.vT)
          .addScaledVector(frame.circTangent, dir.vC)
          .normalize();

        _currTangent.copy(currentForward).addScaledVector(frame.normal, -currentForward.dot(frame.normal));
        if (_currTangent.lengthSq() < 0.0001) _currTangent.copy(_desiredTangent);
        else _currTangent.normalize();

        const curAngle = Math.atan2(_currTangent.dot(frame.circTangent), _currTangent.dot(frame.tangent));
        const desAngle = Math.atan2(dir.vC, dir.vT);
        const diffAngle = wrapAngle(desAngle - curAngle);
        const turnAlpha = 1.0 - Math.exp(-dt * 11.5);
        const nextAngle = curAngle + diffAngle * turnAlpha;

        facingWorld
          .set(0, 0, 0)
          .addScaledVector(frame.tangent, Math.cos(nextAngle))
          .addScaledVector(frame.circTangent, Math.sin(nextAngle))
          .normalize();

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

        const livePose = computeGroundedPose(currentLogId, currentT, currentTheta, facingWorld, false, _poseScratch);
        const smoothPosAlpha = 1.0 - Math.exp(-dt * 18.0);
        const smoothRotAlpha = 1.0 - Math.exp(-dt * 14.0);
        currentPos.lerp(livePose.pos, smoothPosAlpha);
        currentQuat.slerp(livePose.quat, smoothRotAlpha);
        currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
        currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();

        needsFineGroundFit = true;
      }
    } else {
      if (isWalkingByInput) {
        isWalkingByInput = false;
        if (!manualActionLock && spider.getAction() === 'walk') {
          spider.setAction('idle');
          notifyAction('idle');
        }
      }

      if (needsFineGroundFit) {
        const finePose = computeGroundedPose(currentLogId, currentT, currentTheta, facingWorld, true, _poseScratch);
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

    syncShadowAndReadabilityLight(currentPos, currentQuat, currentUp, currentForward, 0, nightFactor);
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
    beginJumpCharge,
    releaseJumpCharge,
    cancelJumpCharge,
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
      isCharging: Boolean(chargeState && chargeState.visualCharging),
      isJumping: Boolean(jumpState),
      isWalking: isWalkingByInput
    })
  };
}
