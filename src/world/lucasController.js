import * as THREE from 'three';
import { createJumpingSpider } from '../entities/jumping-spider/index.js';
import { REST_FOOT_TARGETS } from '../entities/jumping-spider/animations.js';
import { makePixelCanvas, toPixelTexture } from '../art/pixelCanvas.js';
import { SURFACE_KINDS, SURFACE_KIND_NAMES } from './surfaceCollider.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_DOWN = new THREE.Vector3(0, -1, 0);
const MAX_OVERHANG_NY = -0.22; // Allows vertical 90deg bark/boulder walls & gentle overhang shoulders without inverting upside-down
const JUMP_GRAVITY = 16.0;
const TAP_JUMP_POWER = 0.12;
const TRAJ_MAX_STEPS = 28;
const TRAJ_STEP_DT = 0.065;
const TRAJ_FRAMING_TS = [0.2, 0.42, 0.62, 0.84];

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
      const bayer = ((x & 1) * 2 + (y & 1)) * 0.05 - 0.075;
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

function settleOffsetForKind(kind) {
  return kind === SURFACE_KINDS.MOSS ? -0.008 : -0.004;
}

function dustColorForKind(kind, nightFactor, outColor) {
  if (kind === SURFACE_KINDS.LOG) {
    outColor.setRGB(
      THREE.MathUtils.lerp(0.76, 0.54, nightFactor),
      THREE.MathUtils.lerp(0.56, 0.64, nightFactor),
      THREE.MathUtils.lerp(0.36, 0.68, nightFactor)
    );
  } else if (kind === SURFACE_KINDS.BOULDER) {
    outColor.setRGB(
      THREE.MathUtils.lerp(0.68, 0.52, nightFactor),
      THREE.MathUtils.lerp(0.76, 0.78, nightFactor),
      THREE.MathUtils.lerp(0.64, 0.82, nightFactor)
    );
  } else if (kind === SURFACE_KINDS.FUNGUS) {
    outColor.setRGB(
      THREE.MathUtils.lerp(0.92, 0.68, nightFactor),
      THREE.MathUtils.lerp(0.88, 0.94, nightFactor),
      THREE.MathUtils.lerp(0.72, 0.92, nightFactor)
    );
  } else {
    // Moss & mossy forest floor
    outColor.setRGB(
      THREE.MathUtils.lerp(0.76, 0.52, nightFactor),
      THREE.MathUtils.lerp(0.92, 0.9, nightFactor),
      THREE.MathUtils.lerp(0.52, 0.86, nightFactor)
    );
  }
  return outColor;
}

/**
 * General BVH 3D surface-crawling and ballistic trajectory-swept pounce controller
 * for Jumping Spider Lucas V3.
 *
 * Completely decoupled from specific log curves: Lucas traverses any surface baked
 * into `surfaceCollider` (fallen logs, moss mantles, exposed roots, forest terrain,
 * mossy boulders, and stepped shelf fungi) with collision-safe ballistic jumps.
 */
export function createLucasController(
  surfaceCollider,
  {
    spawnPos = new THREE.Vector3(0, 5, 0),
    spawnUp = new THREE.Vector3(0, 1, 0),
    spawnYaw = 0.15,
    scale = 0.72,
    variant = 'orange',
    action = 'idle'
  } = {}
) {
  const spider = createJumpingSpider({ variant, action, scale });
  const bounds = surfaceCollider.playableBounds;

  const HOME = {
    pos: spawnPos.clone(),
    up: spawnUp.clone().normalize(),
    yaw: spawnYaw,
    variant,
    action
  };

  // =========================================================================
  // PRE-ALLOCATED SCRATCH OBJECTS (ZERO HOT-PATH ALLOCATION)
  // =========================================================================
  function createHitStruct() {
    return {
      point: new THREE.Vector3(),
      normal: new THREE.Vector3(0, 1, 0),
      distance: 0,
      faceIndex: -1,
      kind: SURFACE_KINDS.MOSS,
      kindName: 'moss'
    };
  }

  function createPoseStruct() {
    return {
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      up: new THREE.Vector3(0, 1, 0),
      forward: new THREE.Vector3(0, 0, 1),
      right: new THREE.Vector3(1, 0, 0),
      kind: SURFACE_KINDS.MOSS
    };
  }

  const _hit = createHitStruct();
  const _hitShadow = createHitStruct();
  const _hitFoot = createHitStruct();
  const _hitSweep = createHitStruct();
  const _poseScratch = createPoseStruct();
  const _previewPose = createPoseStruct();

  const _basisMat = new THREE.Matrix4();
  const _up0 = new THREE.Vector3();
  const _fwd0 = new THREE.Vector3();
  const _right0 = new THREE.Vector3();
  const _quat0 = new THREE.Quaternion();
  const _footOffset = new THREE.Vector3();
  const _footWorld = new THREE.Vector3();
  const _footDelta = new THREE.Vector3();
  const _rayOrigin = new THREE.Vector3();
  const _rayDir = new THREE.Vector3();
  const _footHits = Array.from({ length: 8 }, () => new THREE.Vector3());
  const _footValid = new Uint8Array(8);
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

  // Trajectory waypoint buffers (preview & active jump each own a fixed 32-point pool)
  const _previewPoints = Array.from({ length: TRAJ_MAX_STEPS + 4 }, () => new THREE.Vector3());
  const _jumpPoints = Array.from({ length: TRAJ_MAX_STEPS + 4 }, () => new THREE.Vector3());
  const _sweepStart = new THREE.Vector3();
  const _sweepVel = new THREE.Vector3();
  const _sweepPrev = new THREE.Vector3();
  const _sweepNext = new THREE.Vector3();
  const _launchDir = new THREE.Vector3();
  const _samplePt = new THREE.Vector3();

  function buildPoseFromPointNormal(point, normal, forwardHint, kind, out) {
    _up0.copy(normal).normalize();
    _fwd0.copy(forwardHint).addScaledVector(_up0, -forwardHint.dot(_up0));
    if (_fwd0.lengthSq() < 0.0001) {
      // Pick arbitrary stable tangent perpendicular to _up0
      if (Math.abs(_up0.y) < 0.9) _fwd0.set(0, 1, 0).addScaledVector(_up0, -_up0.y).normalize();
      else _fwd0.set(0, 0, 1).addScaledVector(_up0, -_up0.z).normalize();
    } else {
      _fwd0.normalize();
    }
    _right0.crossVectors(_up0, _fwd0).normalize();
    _fwd0.crossVectors(_right0, _up0).normalize();

    out.pos.copy(point).addScaledVector(_up0, settleOffsetForKind(kind));
    out.quat.setFromRotationMatrix(_basisMat.makeBasis(_right0, _up0, _fwd0));
    out.up.copy(_up0);
    out.forward.copy(_fwd0);
    out.right.copy(_right0);
    out.kind = kind;
    return out;
  }

  /**
   * Computes a millimeter-flush 8-foot tangent plane fit on ANY BVH surface at rest/landing.
   * Ignores individual foot rays that drop off thin edges (e.g. bracket fungus lips) so
   * overhanging paws never tilt Lucas's body wildly downward.
   */
  function computeEightFootPose(centerPos, approxNormal, forwardHint, surfaceKind, out = _poseScratch) {
    buildPoseFromPointNormal(centerPos, approxNormal, forwardHint, surfaceKind, out);
    _up0.copy(out.up);
    _quat0.copy(out.quat);
    _rayDir.copy(_up0).negate();

    const maxFootDelta = 0.38 * scale;
    let validCount = 0;

    for (let i = 0; i < REST_FOOT_TARGETS.length; i++) {
      const foot = REST_FOOT_TARGETS[i];
      _footOffset.set(foot.x * scale, 0, foot.z * scale).applyQuaternion(_quat0);
      _footWorld.copy(centerPos).add(_footOffset);
      _rayOrigin.copy(_footWorld).addScaledVector(_up0, 0.55 * scale);

      if (surfaceCollider.raycast(_rayOrigin, _rayDir, 1.15 * scale, _hitFoot)) {
        const perpDelta = Math.abs(_footDelta.subVectors(_hitFoot.point, centerPos).dot(_up0));
        if (perpDelta <= maxFootDelta && _hitFoot.normal.dot(_up0) > 0.25) {
          _footHits[i].copy(_hitFoot.point);
          _footValid[i] = 1;
          validCount++;
          continue;
        }
      }
      _footValid[i] = 0;
    }

    if (validCount === 8) {
      _leftAvg.copy(_footHits[0]).add(_footHits[2]).add(_footHits[4]).add(_footHits[6]).multiplyScalar(0.25);
      _rightAvg.copy(_footHits[1]).add(_footHits[3]).add(_footHits[5]).add(_footHits[7]).multiplyScalar(0.25);
      _frontAvg.copy(_footHits[0]).add(_footHits[1]).add(_footHits[2]).add(_footHits[3]).multiplyScalar(0.25);
      _backAvg.copy(_footHits[4]).add(_footHits[5]).add(_footHits[6]).add(_footHits[7]).multiplyScalar(0.25);

      _vRight.subVectors(_rightAvg, _leftAvg).normalize();
      _vFwd.subVectors(_frontAvg, _backAvg).normalize();
      _fitUp.crossVectors(_vFwd, _vRight).normalize();
      if (_fitUp.dot(_up0) < 0) _fitUp.negate();

      // Guard against overly jagged normal jumps on narrow stepped fungi
      if (_fitUp.dot(_up0) > 0.65) {
        _centroid.set(0, 0, 0);
        for (let i = 0; i < 8; i++) _centroid.add(_footHits[i]);
        _centroid.multiplyScalar(1 / 8);

        _fitFwd.copy(forwardHint).addScaledVector(_fitUp, -forwardHint.dot(_fitUp));
        if (_fitFwd.lengthSq() < 0.0001) _fitFwd.copy(out.forward);
        else _fitFwd.normalize();
        _fitRight.crossVectors(_fitUp, _fitFwd).normalize();
        _fitFwd.crossVectors(_fitRight, _fitUp).normalize();

        out.pos.copy(_centroid).addScaledVector(_fitUp, settleOffsetForKind(surfaceKind));
        out.quat.setFromRotationMatrix(_basisMat.makeBasis(_fitRight, _fitUp, _fitFwd));
        out.up.copy(_fitUp);
        out.forward.copy(_fitFwd);
        out.right.copy(_fitRight);
        out.kind = surfaceKind;
      }
    }

    return out;
  }

  // =========================================================================
  // VISUAL ATTACHMENTS: CONTACT SHADOW, NOCTURNAL FILL, DRAGLINE SILK,
  // BALLISTIC PREVIEW ARC & LANDING DUST PUFF
  // =========================================================================
  const rootGroup = new THREE.Group();
  rootGroup.name = 'LucasWorldContainer';
  rootGroup.add(spider.group);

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

  const nightReadabilityLight = new THREE.PointLight('#b4eeff', 0.0, 2.8, 1.75);
  nightReadabilityLight.name = 'LucasNightReadabilityLight';
  rootGroup.add(nightReadabilityLight);

  const worldSilkGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 1.0, 5, 1);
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

  const ARC_DOT_COUNT = 14;
  const arcGroup = new THREE.Group();
  arcGroup.visible = false;
  arcGroup.name = 'LucasJumpPreviewArc';

  const arcDotGeo = new THREE.BoxGeometry(0.085, 0.085, 0.085);
  const arcDotMatA = new THREE.MeshBasicMaterial({
    color: '#ffb340',
    transparent: true,
    opacity: 0.94,
    depthWrite: false
  });
  const arcDotMatB = new THREE.MeshBasicMaterial({
    color: '#fff6d8',
    transparent: true,
    opacity: 0.94,
    depthWrite: false
  });
  const arcDots = [];
  for (let i = 0; i < ARC_DOT_COUNT; i++) {
    const dot = new THREE.Mesh(arcDotGeo, i % 2 === 0 ? arcDotMatA : arcDotMatB);
    arcGroup.add(dot);
    arcDots.push(dot);
  }

  const landingRingGeo = new THREE.RingGeometry(0.26 * scale, 0.4 * scale, 16);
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

  function spawnLandingDust(pos, up, forward, right, surfaceKind, nightFactor) {
    dustColorForKind(surfaceKind, nightFactor, dustMat.color);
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
  // LIVE SURFACE LOCOMOTION, CHARGE & BALLISTIC JUMP STATE
  // =========================================================================
  const surfacePos = new THREE.Vector3();
  const surfaceUp = new THREE.Vector3(0, 1, 0);
  const currentPos = new THREE.Vector3();
  const currentQuat = new THREE.Quaternion();
  const currentUp = new THREE.Vector3(0, 1, 0);
  const currentForward = new THREE.Vector3(Math.sin(HOME.yaw), 0, Math.cos(HOME.yaw)).normalize();
  let currentSurfaceKind = SURFACE_KINDS.MOSS;

  const targetRestPos = new THREE.Vector3();
  const targetRestQuat = new THREE.Quaternion();
  let needsFineGroundFit = false;

  let isWalkingByInput = false;
  let walkElapsed = 0;
  let manualActionLock = false;
  let celebrationTimer = 0;
  let pendingCelebration = false;
  let chargeState = null;
  let jumpState = null;
  let lastPreviewCount = 0;
  let silkNearFade = 1;
  let onActionSync = null;

  // Scratch vectors inside update()
  const _camDir = new THREE.Vector3();
  const _camFlatFwd = new THREE.Vector3();
  const _camScreenUp = new THREE.Vector3();
  const _camFwd = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _inputWorld = new THREE.Vector3();
  const _tangentRight = new THREE.Vector3();
  const _tangentFwd = new THREE.Vector3();
  const _desiredDir = new THREE.Vector3();
  const _moveDir = new THREE.Vector3();
  const _candidatePos = new THREE.Vector3();
  const _silkFrom = new THREE.Vector3();
  const _silkTo = new THREE.Vector3();
  const _silkVec = new THREE.Vector3();
  const _silkMid = new THREE.Vector3();
  const _silkClosest = new THREE.Vector3();
  const _lookTarget = new THREE.Vector3();
  const _shadowQuat = new THREE.Quaternion();
  const _shadowOrigin = new THREE.Vector3();
  const _landForward = new THREE.Vector3();
  const _landRight = new THREE.Vector3();

  function syncShadowAndReadabilityLight(nightFactor, isAirborne = false, camera = null) {
    const camDist = camera ? camera.position.distanceTo(currentPos) : 0;
    const farFactor = camera ? smoothStep01((camDist - 15.0) / 11.0) : 0;

    if (isAirborne) {
      // Cast directly down onto whatever surface (log, boulder, valley floor) lies beneath flying Lucas!
      _shadowOrigin.copy(currentPos).addScaledVector(WORLD_UP, 0.15);
      if (surfaceCollider.raycast(_shadowOrigin, WORLD_DOWN, 14.0, _hitShadow)) {
        const heightAbove = Math.max(0, _hitShadow.distance - 0.15);
        const hNorm = THREE.MathUtils.clamp(heightAbove / 3.5, 0, 1);
        contactShadowMesh.visible = true;
        contactShadowMesh.position.copy(_hitShadow.point).addScaledVector(_hitShadow.normal, 0.02);
        _shadowQuat.setFromUnitVectors(WORLD_UP, _hitShadow.normal);
        contactShadowMesh.quaternion.copy(_shadowQuat);
        const sc = THREE.MathUtils.lerp(1.0, 0.42, hNorm);
        contactShadowMesh.scale.set(sc, 1, sc);
        const baseOp = THREE.MathUtils.lerp(0.56, 0.36, nightFactor) + farFactor * 0.12;
        contactShadowMat.opacity = baseOp * THREE.MathUtils.lerp(1.0, 0.22, hNorm);
      } else {
        contactShadowMesh.visible = false;
      }
    } else {
      contactShadowMesh.visible = true;
      contactShadowMesh.position.copy(currentPos).addScaledVector(currentUp, 0.018);
      contactShadowMesh.quaternion.copy(currentQuat);
      contactShadowMesh.scale.set(1 + farFactor * 0.16, 1, 1 + farFactor * 0.16);
      contactShadowMat.opacity = THREE.MathUtils.lerp(0.56, 0.36, nightFactor) + farFactor * 0.14;
    }

    nightReadabilityLight.position
      .copy(currentPos)
      .addScaledVector(currentUp, 0.5 * scale)
      .addScaledVector(currentForward, 0.55 * scale);
    // Keep close-up lighting 100% pure; add a delicate warm sunbeam catch only in distant overview shots
    const farDayBoost = farFactor * (1.0 - nightFactor) * 0.36;
    nightReadabilityLight.color.setRGB(
      THREE.MathUtils.lerp(1.0, 0.78, nightFactor),
      THREE.MathUtils.lerp(0.92, 0.9, nightFactor),
      THREE.MathUtils.lerp(0.72, 0.98, nightFactor)
    );
    nightReadabilityLight.intensity = nightFactor * 0.42 + farDayBoost;
  }

  function applyInstantHomePose() {
    isWalkingByInput = false;
    walkElapsed = 0;
    manualActionLock = false;
    chargeState = null;
    jumpState = null;
    lastPreviewCount = 0;
    silkNearFade = 1;
    needsFineGroundFit = false;
    worldSilkMesh.visible = false;
    arcGroup.visible = false;

    const homeFwd = new THREE.Vector3(Math.sin(HOME.yaw), 0, Math.cos(HOME.yaw)).normalize();
    _rayOrigin.copy(HOME.pos).addScaledVector(HOME.up, 0.9);
    _rayDir.copy(HOME.up).negate();

    let basePoint = HOME.pos;
    let baseNormal = HOME.up;
    let kind = SURFACE_KINDS.MOSS;

    if (surfaceCollider.raycast(_rayOrigin, _rayDir, 2.2, _hit)) {
      basePoint = _hit.point;
      baseNormal = _hit.normal;
      kind = _hit.kind;
    }

    const pose = computeEightFootPose(basePoint, baseNormal, homeFwd, kind, _poseScratch);
    surfacePos.copy(pose.pos);
    surfaceUp.copy(pose.up);
    currentPos.copy(pose.pos);
    currentQuat.copy(pose.quat);
    currentUp.copy(pose.up);
    currentForward.copy(pose.forward);
    currentSurfaceKind = pose.kind;
    targetRestPos.copy(pose.pos);
    targetRestQuat.copy(pose.quat);

    spider.group.position.copy(currentPos);
    spider.group.quaternion.copy(currentQuat);
    spider.group.updateMatrixWorld(true);
    syncShadowAndReadabilityLight(0, false);
  }

  applyInstantHomePose();

  function notifyAction(actionId) {
    if (onActionSync) onActionSync(actionId);
  }

  function isInsideBounds(p) {
    return p.x >= bounds.minX && p.x <= bounds.maxX && p.z >= bounds.minZ && p.z <= bounds.maxZ;
  }

  /**
   * Samples a point along a polyline trajectory `points[0..count-1]` at normalized `t in [0, 1]`.
   */
  function sampleTrajectory(points, count, t, out) {
    if (count <= 1) return out.copy(points[0]);
    const scaled = THREE.MathUtils.clamp(t, 0, 1) * (count - 1);
    const idx = Math.min(count - 2, Math.floor(scaled));
    const frac = scaled - idx;
    return out.lerpVectors(points[idx], points[idx + 1], frac);
  }

  /**
   * Sweeps a true ballistic 3D parabola against the BVH surface collider (#46).
   * - Automatically handles flat hops, uphill log climbs, downhill valley leaps,
   *   boulder/fungus landings, and mid-air obstacle collisions with zero phasing.
   */
  function sweepBallisticJump(power, pointPool, useEightFeet, outPose) {
    // Launch outward when perched on a steep vertical wall so Lucas springs cleanly off bark/rock
    const wallBlend = THREE.MathUtils.clamp((0.42 - currentUp.y) / 0.42, 0, 1);
    _launchDir.copy(currentForward).lerp(currentUp, wallBlend * 0.42);
    _launchDir.y = 0;
    if (_launchDir.lengthSq() < 0.0001) _launchDir.set(currentUp.x, 0, currentUp.z);
    if (_launchDir.lengthSq() < 0.0001) _launchDir.set(0, 0, 1);
    _launchDir.normalize();

    const p = THREE.MathUtils.clamp(power, 0, 1);
    const vHoriz = THREE.MathUtils.lerp(1.55, 4.8, Math.pow(p, 1.15));
    const uphillBonus = Math.max(0, currentForward.y) * 1.4;
    const vUp = THREE.MathUtils.lerp(4.6, 9.4, p) + uphillBonus;

    _sweepStart.copy(currentPos).addScaledVector(currentUp, 0.1 * scale);
    _sweepVel.set(_launchDir.x * vHoriz, vUp, _launchDir.z * vHoriz);

    pointPool[0].copy(currentPos);
    let pointCount = 1;

    _sweepPrev.copy(_sweepStart);
    let landed = false;
    let landKind = currentSurfaceKind;
    let landNormal = _up0.copy(WORLD_UP);
    let landPoint = _centroid.copy(currentPos);
    let deflected = false;

    for (let step = 1; step <= TRAJ_MAX_STEPS; step++) {
      // Semi-implicit Euler step so mid-air ceiling bonk deflection stays seamless
      _sweepVel.y -= JUMP_GRAVITY * TRAJ_STEP_DT;
      _sweepNext.copy(_sweepPrev).addScaledVector(_sweepVel, TRAJ_STEP_DT);

      if (!isInsideBounds(_sweepNext)) {
        // Clamp cleanly inside clearing perimeter and drop vertically onto surface
        _sweepNext.x = THREE.MathUtils.clamp(_sweepNext.x, bounds.minX + 0.15, bounds.maxX - 0.15);
        _sweepNext.z = THREE.MathUtils.clamp(_sweepNext.z, bounds.minZ + 0.15, bounds.maxZ - 0.15);
        _rayOrigin.set(_sweepNext.x, Math.max(_sweepNext.y, 10.0), _sweepNext.z);
        if (surfaceCollider.raycast(_rayOrigin, WORLD_DOWN, 24.0, _hitSweep) && _hitSweep.normal.y > MAX_OVERHANG_NY) {
          landPoint.copy(_hitSweep.point);
          landNormal.copy(_hitSweep.normal);
          landKind = _hitSweep.kind;
          pointPool[pointCount++].copy(landPoint);
          landed = true;
        }
        break;
      }

      if (surfaceCollider.raycastSegment(_sweepPrev, _sweepNext, _hitSweep)) {
        const distFromStart = _hitSweep.point.distanceTo(currentPos);
        const ignoreImmediateSelf = step <= 2 && distFromStart < 0.28;

        if (!ignoreImmediateSelf) {
          if (_hitSweep.normal.y >= MAX_OVERHANG_NY) {
            landPoint.copy(_hitSweep.point);
            landNormal.copy(_hitSweep.normal);
            landKind = _hitSweep.kind;
            pointPool[pointCount++].copy(landPoint);
            landed = true;
            break;
          }
          // Hit an underside ceiling overhang (e.g. belly of Upper Log while jumping from valley):
          // softly deflect downward instead of passing through the trunk!
          if (!deflected) {
            deflected = true;
            _sweepPrev.copy(_hitSweep.point).addScaledVector(_hitSweep.normal, 0.12);
            _sweepVel.y = Math.min(_sweepVel.y, -1.2);
            _sweepVel.x *= 0.45;
            _sweepVel.z *= 0.45;
            pointPool[pointCount++].copy(_sweepPrev);
            continue;
          }
        }
      }

      pointPool[pointCount++].copy(_sweepNext);
      _sweepPrev.copy(_sweepNext);
    }

    // Fallback: if arc stayed airborne at step limit (e.g. tall drop), cast straight down from last point
    if (!landed) {
      _rayOrigin.set(_sweepPrev.x, _sweepPrev.y + 0.4, _sweepPrev.z);
      if (surfaceCollider.raycast(_rayOrigin, WORLD_DOWN, 18.0, _hitSweep) && _hitSweep.normal.y > MAX_OVERHANG_NY) {
        landPoint.copy(_hitSweep.point);
        landNormal.copy(_hitSweep.normal);
        landKind = _hitSweep.kind;
        pointPool[pointCount++].copy(landPoint);
        landed = true;
      } else {
        landPoint.copy(currentPos);
        landNormal.copy(currentUp);
        landKind = currentSurfaceKind;
      }
    }

    if (useEightFeet) {
      computeEightFootPose(landPoint, landNormal, _launchDir, landKind, outPose);
    } else {
      buildPoseFromPointNormal(landPoint, landNormal, _launchDir, landKind, outPose);
    }
    pointPool[pointCount - 1].copy(outPose.pos);

    const spanDist = currentPos.distanceTo(outPose.pos);
    const heightDiff = Math.abs(outPose.pos.y - currentPos.y);
    const isMajorLeap =
      spanDist > 2.6 || heightDiff > 1.15 || (landKind !== currentSurfaceKind && spanDist > 1.4);

    return {
      pointCount,
      landPose: outPose,
      landKind,
      spanDist,
      isMajorLeap,
      timeScale: THREE.MathUtils.clamp(1.72 - spanDist * 0.06, 1.22, 1.7)
    };
  }

  function updatePreviewArc(plan, elapsed, nightFactor) {
    arcGroup.visible = true;
    const isMajor = plan.isMajorLeap;
    if (isMajor) {
      arcDotMatA.color.set(nightFactor > 0.45 ? '#ffb84a' : '#ff9f2e');
      arcDotMatB.color.set(nightFactor > 0.45 ? '#ffe9b8' : '#fff4d2');
      landingRingMat.color.set(nightFactor > 0.45 ? '#ffcf6e' : '#ffb340');
    } else {
      arcDotMatA.color.set(nightFactor > 0.45 ? '#a8f2dc' : '#c8f06a');
      arcDotMatB.color.set(nightFactor > 0.45 ? '#e6fff8' : '#fff9e2');
      landingRingMat.color.set(nightFactor > 0.45 ? '#a8f2dc' : '#d8fa88');
    }

    const flowOffset = (elapsed * 3.8) % 1.0;
    for (let i = 0; i < ARC_DOT_COUNT; i++) {
      // Start slightly ahead of Lucas's body (0.10..0.97) so dots stay clear of his eyes/carapace
      const air = 0.1 + ((i + flowOffset) / ARC_DOT_COUNT) * 0.87;
      sampleTrajectory(_previewPoints, plan.pointCount, air, _samplePt);
      arcDots[i].position.copy(_samplePt);
      const midArc = Math.sin(air * Math.PI);
      arcDots[i].scale.setScalar(0.75 + midArc * 0.38);
    }

    landingRingMesh.position.copy(plan.landPose.pos).addScaledVector(plan.landPose.up, 0.035);
    landingRingMesh.quaternion.copy(plan.landPose.quat);
    const ringPulse = 1.0 + Math.sin(elapsed * 7.5) * 0.1;
    landingRingMesh.scale.set(ringPulse, 1, ringPulse);
  }

  function launchJump({ power = 0.25, alreadyCrouched = false } = {}) {
    if (jumpState) return false;
    const landPose = createPoseStruct();
    const plan = sweepBallisticJump(power, _jumpPoints, true, landPose);

    isWalkingByInput = false;
    manualActionLock = false;
    lastPreviewCount = 0;
    needsFineGroundFit = false;
    arcGroup.visible = false;

    spider.setAction('jump', { instant: false });
    notifyAction('jump');

    jumpState = {
      pointCount: plan.pointCount,
      landPose,
      landKind: plan.landKind,
      isMajorLeap: plan.isMajorLeap,
      timeScale: plan.timeScale,
      startPos: currentPos.clone(),
      startQuat: currentQuat.clone(),
      silkAnchor: currentPos.clone().addScaledVector(currentUp, 0.05),
      animElapsed: 0,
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
    lastPreviewCount = 0;
    arcGroup.visible = false;
    return launchJump({ power: wasCharged ? power : TAP_JUMP_POWER, alreadyCrouched: wasCharged });
  }

  function cancelJumpCharge() {
    if (!chargeState) return;
    const wasCharged = chargeState.visualCharging;
    chargeState = null;
    lastPreviewCount = 0;
    arcGroup.visible = false;
    if (wasCharged && !jumpState) {
      spider.setAction('idle');
      notifyAction('idle');
    }
  }

  function triggerJump() {
    cancelJumpCharge();
    return launchJump({ power: 0.48, alreadyCrouched: false });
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

  function getGameplayFollowPose(cfg = {}) {
    const lookTarget = getLookTarget(new THREE.Vector3());
    const az = cfg.azimuth ?? 0.28;
    const el = cfg.elevation ?? 0.48;
    const dist = cfg.distance ?? 7.8;
    const camPos = lookTarget.clone().add(
      new THREE.Vector3(
        Math.sin(az) * Math.cos(el) * dist,
        Math.sin(el) * dist,
        Math.cos(az) * Math.cos(el) * dist
      )
    );
    return {
      pos: camPos,
      target: lookTarget,
      focusRange: cfg.focusRange ?? 8.4,
      transitionDuration: cfg.transitionDuration ?? 0.9
    };
  }

  function getTrajectoryFraming(outLand, outSamples) {
    if (chargeState && chargeState.visualCharging && lastPreviewCount > 1) {
      outLand.copy(_previewPose.pos);
      for (let i = 0; i < TRAJ_FRAMING_TS.length; i++) {
        sampleTrajectory(_previewPoints, lastPreviewCount, TRAJ_FRAMING_TS[i], outSamples[i]);
      }
      return TRAJ_FRAMING_TS.length;
    }
    if (jumpState && jumpState.pointCount > 1) {
      outLand.copy(jumpState.landPose.pos);
      for (let i = 0; i < TRAJ_FRAMING_TS.length; i++) {
        sampleTrajectory(_jumpPoints, jumpState.pointCount, TRAJ_FRAMING_TS[i], outSamples[i]);
      }
      return TRAJ_FRAMING_TS.length;
    }
    return 0;
  }

  function computeCameraRelativeDesiredTangent(keysDown, camera, outDir) {
    let inputX = 0;
    let inputZ = 0;
    if (keysDown) {
      if (keysDown.has('KeyW') || keysDown.has('w')) inputZ += 1;
      if (keysDown.has('KeyS') || keysDown.has('s')) inputZ -= 1;
      if (keysDown.has('KeyD') || keysDown.has('d')) inputX += 1;
      if (keysDown.has('KeyA') || keysDown.has('a')) inputX -= 1;
    }
    if ((inputX === 0 && inputZ === 0) || !camera) return false;

    camera.getWorldDirection(_camDir);
    _camRight.crossVectors(_camDir, WORLD_UP);
    if (_camRight.lengthSq() < 0.0001) _camRight.set(1, 0, 0);
    else _camRight.normalize();
    _camFlatFwd.crossVectors(WORLD_UP, _camRight).normalize();
    _camScreenUp.crossVectors(_camRight, _camDir).normalize();

    // On vertical bark/boulder walls, blend W/S toward screen-up so W naturally climbs UP
    const steepness = 1.0 - THREE.MathUtils.clamp(Math.abs(currentUp.y), 0, 1);
    _camFwd.copy(_camFlatFwd).lerp(_camScreenUp, steepness * 0.85).normalize();

    _inputWorld
      .set(0, 0, 0)
      .addScaledVector(_camFwd, inputZ)
      .addScaledVector(_camRight, inputX)
      .normalize();

    // Project onto local surface tangent plane perpendicular to currentUp
    outDir.copy(_inputWorld).addScaledVector(currentUp, -_inputWorld.dot(currentUp));
    if (outDir.lengthSq() < 0.0001) return false;
    outDir.normalize();
    return true;
  }

  function rotateForwardTowardTangent(desiredDir, turnRate, dt) {
    _tangentFwd.copy(currentForward).addScaledVector(currentUp, -currentForward.dot(currentUp));
    if (_tangentFwd.lengthSq() < 0.0001) _tangentFwd.copy(desiredDir);
    else _tangentFwd.normalize();

    _tangentRight.crossVectors(currentUp, _tangentFwd).normalize();
    const sinA = desiredDir.dot(_tangentRight);
    const cosA = desiredDir.dot(_tangentFwd);
    const diffAngle = wrapAngle(Math.atan2(sinA, cosA));
    const stepAngle = diffAngle * (1.0 - Math.exp(-dt * turnRate));

    _moveDir
      .set(0, 0, 0)
      .addScaledVector(_tangentFwd, Math.cos(stepAngle))
      .addScaledVector(_tangentRight, Math.sin(stepAngle))
      .normalize();
    return _moveDir;
  }

  /**
   * 3-probe general BVH surface traversal step:
   *  1. Forward wall/step climb probe (climbs onto boulders, trunks, roots, shelf fungi)
   *  2. Standard downward surface-normal probe
   *  3. Convex edge wrap-around probe + short world-down step-down (clamps politely at steep cliff drops)
   */
  function probeNextSurfaceStep(moveDir, stepDist, outHit) {
    // Advance strictly from logical `surfacePos` (never from visually-lerped `currentPos`!)
    // so steady-state crawl speed stays 100% frame-rate independent across 60Hz/120Hz/240Hz displays.
    _candidatePos.copy(surfacePos).addScaledVector(moveDir, stepDist);
    if (!isInsideBounds(_candidatePos)) {
      _candidatePos.x = THREE.MathUtils.clamp(_candidatePos.x, bounds.minX, bounds.maxX);
      _candidatePos.z = THREE.MathUtils.clamp(_candidatePos.z, bounds.minZ, bounds.maxZ);
    }

    // Probe 1: Forward wall / rising obstacle climb (triggers when touching base of wall/boulder/log)
    _rayOrigin.copy(surfacePos).addScaledVector(surfaceUp, 0.18 * scale);
    const wallReach = Math.max(stepDist * 1.45, 0.08 * scale);
    if (
      surfaceCollider.raycast(_rayOrigin, moveDir, wallReach, outHit) &&
      outHit.normal.y > MAX_OVERHANG_NY
    ) {
      return true;
    }

    // Probe 2: Standard downward surface-normal grounding at candidate step
    _rayOrigin.copy(_candidatePos).addScaledVector(surfaceUp, 0.48 * scale);
    _rayDir.copy(surfaceUp).negate();
    if (
      surfaceCollider.raycast(_rayOrigin, _rayDir, 1.3 * scale, outHit) &&
      outHit.normal.y > MAX_OVERHANG_NY &&
      outHit.normal.dot(surfaceUp) > 0.22
    ) {
      return true;
    }

    // Probe 3A: Convex lip wrap-around (rolling gently over rounded log/boulder shoulders)
    _rayOrigin.copy(_candidatePos).addScaledVector(surfaceUp, -0.16 * scale);
    _rayDir.copy(moveDir).negate();
    if (
      surfaceCollider.raycast(_rayOrigin, _rayDir, 0.56 * scale, outHit) &&
      outHit.normal.y > MAX_OVERHANG_NY &&
      outHit.normal.dot(surfaceUp) > 0.14
    ) {
      return true;
    }

    // Probe 3B: Short natural drop-down (<= 0.72m, e.g. root/boulder edge to moss floor)
    _rayOrigin.copy(_candidatePos).addScaledVector(WORLD_UP, 0.22);
    if (
      surfaceCollider.raycast(_rayOrigin, WORLD_DOWN, 0.94, outHit) &&
      outHit.normal.y > 0.25 &&
      isInsideBounds(outHit.point)
    ) {
      return true;
    }

    return false;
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

    // 1. Active Ballistic Jump (1:1 synced with `animations.js`'s 2.3s phases)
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
        syncShadowAndReadabilityLight(nightFactor, false, camera);
      } else if (p < 0.64) {
        const air = (p - 0.28) / 0.36;
        const easeAir = smoothStep01(air);

        sampleTrajectory(_jumpPoints, jumpState.pointCount, easeAir, currentPos);
        currentQuat.slerpQuaternions(jumpState.startQuat, jumpState.landPose.quat, easeAir);
        currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
        currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();

        syncShadowAndReadabilityLight(nightFactor, true, camera);

        silkNearFade = 1;
        if (jumpState.isMajorLeap || air > 0.08) {
          _silkFrom.copy(jumpState.silkAnchor);
          _silkTo
            .copy(currentPos)
            .addScaledVector(currentUp, 0.26 * scale)
            .addScaledVector(currentForward, -0.5 * scale);
          _silkVec.subVectors(_silkTo, _silkFrom);
          const len = _silkVec.length();
          if (len > 0.14) {
            _silkMid.copy(_silkFrom).add(_silkTo).multiplyScalar(0.5);
            let nearFade = 1;
            let midCamDist = 7;
            if (camera) {
              const segLenSq = _silkVec.lengthSq();
              _silkClosest.subVectors(camera.position, _silkFrom);
              const t = segLenSq > 1e-6 ? THREE.MathUtils.clamp(_silkClosest.dot(_silkVec) / segLenSq, 0, 1) : 0;
              _silkClosest.copy(_silkFrom).addScaledVector(_silkVec, t);
              const camSegDist = _silkClosest.distanceTo(camera.position);
              nearFade = smoothStep01((camSegDist - 1.1) / 1.6);
              midCamDist = _silkMid.distanceTo(camera.position);
            }
            silkNearFade = nearFade;
            worldSilkMat.opacity = 0.42 * nearFade;
            worldSilkMesh.visible = worldSilkMat.opacity > 0.015;
            if (worldSilkMesh.visible) {
              const thickness = THREE.MathUtils.clamp(midCamDist / 6.5, 0.55, 2.6);
              worldSilkMesh.position.copy(_silkFrom);
              worldSilkMesh.scale.set(thickness, len, thickness);
              worldSilkMesh.quaternion.setFromUnitVectors(WORLD_UP, _silkVec.normalize());
              worldSilkMat.color.setRGB(
                THREE.MathUtils.lerp(0.9, 0.72, nightFactor),
                THREE.MathUtils.lerp(0.95, 0.9, nightFactor),
                THREE.MathUtils.lerp(0.86, 0.96, nightFactor)
              );
            }
          }
        }
      } else if (p < 0.84) {
        const landT = (p - 0.64) / 0.2;
        surfacePos.copy(jumpState.landPose.pos);
        surfaceUp.copy(jumpState.landPose.up);
        currentPos.copy(jumpState.landPose.pos);
        currentQuat.copy(jumpState.landPose.quat);
        currentUp.copy(jumpState.landPose.up);
        currentForward.copy(jumpState.landPose.forward);
        currentSurfaceKind = jumpState.landKind;
        targetRestPos.copy(currentPos);
        targetRestQuat.copy(currentQuat);

        if (!jumpState.dustSpawned) {
          jumpState.dustSpawned = true;
          _landForward.copy(currentForward);
          _landRight.crossVectors(currentUp, _landForward).normalize();
          spawnLandingDust(currentPos, currentUp, _landForward, _landRight, currentSurfaceKind, nightFactor);
        }

        syncShadowAndReadabilityLight(nightFactor, false, camera);

        if (worldSilkMesh.visible) {
          worldSilkMat.opacity = Math.max(0, 0.42 * (1.0 - landT) * silkNearFade);
          if (worldSilkMat.opacity <= 0.01) worldSilkMesh.visible = false;
        }
      } else {
        worldSilkMesh.visible = false;
        jumpState = null;
        if (hasMoveKey) {
          isWalkingByInput = true;
          walkElapsed = 0;
          pendingCelebration = false;
          spider.setAction('walk');
          notifyAction('walk');
        } else if (pendingCelebration) {
          pendingCelebration = false;
          celebrationTimer = 1.15;
          spider.setAction('wave');
          notifyAction('wave');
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

    // 2. Hold-to-Charge Aiming Mode with live collision-swept ballistic preview
    if (chargeState) {
      chargeState.elapsed += dt;
      chargeState.power = THREE.MathUtils.clamp((chargeState.elapsed - 0.16) / 0.85, 0, 1);
      isWalkingByInput = false;

      if (chargeState.elapsed >= 0.16 && !chargeState.visualCharging) {
        chargeState.visualCharging = true;
        manualActionLock = false;
        spider.setAction('charge', { instant: false });
        notifyAction('charge');
      }

      if (chargeState.visualCharging) {
        if (computeCameraRelativeDesiredTangent(keysDown, camera, _desiredDir)) {
          const nextFwd = rotateForwardTowardTangent(_desiredDir, 9.5, dt);
          buildPoseFromPointNormal(currentPos, currentUp, nextFwd, currentSurfaceKind, _poseScratch);
          currentQuat.slerp(_poseScratch.quat, 1.0 - Math.exp(-dt * 12.0));
          currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
          currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();
        }

        const previewPlan = sweepBallisticJump(chargeState.power, _previewPoints, false, _previewPose);
        lastPreviewCount = previewPlan.pointCount;
        updatePreviewArc(previewPlan, elapsed, nightFactor);
        syncShadowAndReadabilityLight(nightFactor, false, camera);
        spider.group.position.copy(currentPos);
        spider.group.quaternion.copy(currentQuat);
        spider.update(dt, elapsed, { nightFactor });
        return;
      }

      lastPreviewCount = 0;
      arcGroup.visible = false;
      if (spider.getAction() === 'walk') {
        spider.setAction('idle');
        notifyAction('idle');
      }
      syncShadowAndReadabilityLight(nightFactor, false, camera);
      spider.group.position.copy(currentPos);
      spider.group.quaternion.copy(currentQuat);
      spider.update(dt, elapsed, { nightFactor });
      return;
    }

    // 3. General BVH 3D Surface Crawling via WASD
    if (hasMoveKey && camera) {
      celebrationTimer = 0;
      pendingCelebration = false;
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

      if (computeCameraRelativeDesiredTangent(keysDown, camera, _desiredDir)) {
        const moveDir = rotateForwardTowardTangent(_desiredDir, 11.5, dt);
        const accel = smoothStep01(walkElapsed / 0.12);
        const crawlSpeed = 2.45 * accel;
        const stepDist = crawlSpeed * dt;

        if (probeNextSurfaceStep(moveDir, stepDist, _hit)) {
          currentSurfaceKind = _hit.kind;
          buildPoseFromPointNormal(_hit.point, _hit.normal, moveDir, _hit.kind, _poseScratch);
          // Commit 100% of displacement to logical surfacePos; smooth only visual currentPos/Quat
          surfacePos.copy(_poseScratch.pos);
          surfaceUp.copy(_poseScratch.up);
          const posAlpha = 1.0 - Math.exp(-dt * 24.0);
          const rotAlpha = 1.0 - Math.exp(-dt * 14.0);
          currentPos.lerp(surfacePos, posAlpha);
          currentQuat.slerp(_poseScratch.quat, rotAlpha);
        } else {
          // At a steep cliff drop-off: turn smoothly in place toward input without tumbling off
          buildPoseFromPointNormal(surfacePos, surfaceUp, moveDir, currentSurfaceKind, _poseScratch);
          currentPos.lerp(surfacePos, 1.0 - Math.exp(-dt * 20.0));
          currentQuat.slerp(_poseScratch.quat, 1.0 - Math.exp(-dt * 13.5));
        }

        currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
        currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();
        targetRestPos.copy(surfacePos);
        targetRestQuat.copy(currentQuat);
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

      if (celebrationTimer > 0) {
        celebrationTimer = Math.max(0, celebrationTimer - dt);
        if (celebrationTimer <= 0 && !manualActionLock && spider.getAction() === 'wave') {
          spider.setAction('idle');
          notifyAction('idle');
        }
      }

      if (needsFineGroundFit) {
        // Re-snap cleanly onto surface & fit 8 feet flush
        _rayOrigin.copy(surfacePos).addScaledVector(surfaceUp, 0.45 * scale);
        _rayDir.copy(surfaceUp).negate();
        if (surfaceCollider.raycast(_rayOrigin, _rayDir, 1.2 * scale, _hit)) {
          currentSurfaceKind = _hit.kind;
          const fine = computeEightFootPose(_hit.point, _hit.normal, currentForward, _hit.kind, _poseScratch);
          surfacePos.copy(fine.pos);
          surfaceUp.copy(fine.up);
          targetRestPos.copy(fine.pos);
          targetRestQuat.copy(fine.quat);
        } else {
          targetRestPos.copy(surfacePos);
          targetRestQuat.copy(currentQuat);
        }
        needsFineGroundFit = false;
      }

      const settleAlpha = 1.0 - Math.exp(-dt * 10.0);
      currentPos.lerp(targetRestPos, settleAlpha);
      currentQuat.slerp(targetRestQuat, settleAlpha);
      currentUp.copy(WORLD_UP).applyQuaternion(currentQuat).normalize();
      currentForward.set(0, 0, 1).applyQuaternion(currentQuat).normalize();
    }

    syncShadowAndReadabilityLight(nightFactor, false, camera);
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
    getGameplayFollowPose,
    getTrajectoryFraming,
    getPosition(out = new THREE.Vector3()) {
      return out.copy(currentPos);
    },
    isAirborne() {
      if (!jumpState) return false;
      const p = jumpState.animElapsed / 2.3;
      return p >= 0.28 && p < 0.64;
    },
    isPounceActive() {
      if (!jumpState) return false;
      const p = jumpState.animElapsed / 2.3;
      return p >= 0.28 && p <= 0.74;
    },
    isJumpWindup() {
      if (!jumpState) return false;
      const p = jumpState.animElapsed / 2.3;
      return p < 0.28;
    },
    isCharging() {
      return Boolean(chargeState);
    },
    isWalking() {
      return isWalkingByInput;
    },
    isJumping() {
      return Boolean(jumpState);
    },
    playCelebrationWave() {
      if (jumpState) {
        pendingCelebration = true;
        return;
      }
      if (!isWalkingByInput && !chargeState) {
        celebrationTimer = 1.15;
        manualActionLock = false;
        spider.setAction('wave');
        notifyAction('wave');
      }
    },
    update,
    getState: () => ({
      surface: SURFACE_KIND_NAMES[currentSurfaceKind] || 'log',
      pos: currentPos.toArray().map((v) => Number(v.toFixed(2))),
      up: currentUp.toArray().map((v) => Number(v.toFixed(2))),
      action: spider.getAction(),
      variant: spider.getVariant(),
      isCharging: Boolean(chargeState),
      isJumping: Boolean(jumpState),
      isWalking: isWalkingByInput
    })
  };
}
