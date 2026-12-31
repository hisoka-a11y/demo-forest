import * as THREE from 'three';
import { createProtagonist, PROTAGONIST_INSTARS, PROTAGONIST_POSES } from '../entities/protagonist/index.js';
import { mountProtagonistPreviewControls } from './protagonistPreviewControls.js';

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);

const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _normalMat = new THREE.Matrix3();
const _tmpNormal = new THREE.Vector3();
const _tmpBlendUp = new THREE.Vector3();
const _tmpRight = new THREE.Vector3();
const _tmpFwd = new THREE.Vector3();
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpProbeOrigin = new THREE.Vector3();
const _tmpProbeDir = new THREE.Vector3();
const _tmpTangentU = new THREE.Vector3();
const _tmpTangentV = new THREE.Vector3();
const _tmpClearDir = new THREE.Vector3();
const _tmpPush = new THREE.Vector3();
const _tmpFootNormal = new THREE.Vector3();
const _tmpBasisMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpAxisQuat = new THREE.Quaternion();

/**
 * Projects `dir` onto the tangent plane of unit `upNormal`, returning a guaranteed unit vector.
 */
function projectTangent(dir, upNormal, out) {
  out.copy(dir).addScaledVector(upNormal, -dir.dot(upNormal));
  if (out.lengthSq() > 1e-6) {
    return out.normalize();
  }
  const fallback = Math.abs(upNormal.dot(Z_AXIS)) < 0.92 ? Z_AXIS : X_AXIS;
  out.copy(fallback).addScaledVector(upNormal, -fallback.dot(upNormal));
  return out.normalize();
}

/**
 * Builds a right-handed Three.js orientation quaternion for an actor whose local +Y is up
 * and local +Z is forward, standing flush on an arbitrary 3D surface (`upNormal`).
 */
function buildSurfaceQuaternion(upNormal, forwardDir, outQuat) {
  projectTangent(forwardDir, upNormal, _tmpFwd);
  _tmpRight.crossVectors(upNormal, _tmpFwd);
  if (_tmpRight.lengthSq() < 1e-6) {
    _tmpRight.set(1, 0, 0);
  } else {
    _tmpRight.normalize();
  }
  _tmpFwd.crossVectors(_tmpRight, upNormal).normalize();
  _tmpBasisMat.makeBasis(_tmpRight, upNormal, _tmpFwd);
  return outQuat.setFromRotationMatrix(_tmpBasisMat);
}

/**
 * Computes signed angle around unit `axis` from unit `fromDir` to unit `toDir`.
 */
function signedAngleAround(fromDir, toDir, axis) {
  const dot = THREE.MathUtils.clamp(fromDir.dot(toDir), -1, 1);
  _tmpVecA.crossVectors(fromDir, toDir);
  return Math.atan2(_tmpVecA.dot(axis), dot);
}

/**
 * Scene-agnostic 3D host & one-handed touch locomotion controller binding the active protagonist
 * onto any diorama scene exposing the standard 3D `stage` contract:
 *   stage = {
 *     id: string,
 *     camera: THREE.Camera,
 *     actorRoot: THREE.Group,
 *     walkableMeshes?: THREE.Object3D[],
 *     isWalkableHit?(hit: { point, worldNormal, object, distance }): boolean,
 *     sampleSurface?(x, z, outNormal?): { y, normal },
 *     anchors: { home: { x, z, yaw, scale } }
 *   }
 *
 * Works identically across Tree Hollow (floor + roots + vertical bark wall) and all future
 * outside stages (fallen log, cliff fungi, canopy) with zero scene-specific coupling.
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

  // Subtle restrained pixel-art tap ring (strictly below Bloom, neutral oat hue avoiding amber/cyan channels)
  let tapRingMesh = null;
  let tapRingGeo = null;
  let tapRingMat = null;
  let tapRingAge = 99;
  const TAP_RING_DURATION = 0.44;

  // Placement / dev-preview baseline
  const basePlacement = { x: 0, z: 0, yaw: 0, scale: 1.0 };
  const placement = { ...basePlacement };

  // True 3D surface frame for arbitrary floor / root / vertical bark-wall traversal
  const surfacePos = new THREE.Vector3();
  const surfaceNormal = new THREE.Vector3(0, 1, 0);
  const forwardDir = new THREE.Vector3(0, 0, 1);

  // Locomotion & poke intimacy state machine
  const nav = {
    state: 'idle', // 'idle' | 'walk' | 'charge' | 'airborne' | 'land'
    targetPos: new THREE.Vector3(),
    targetNormal: new THREE.Vector3(0, 1, 0),
    // Jump trajectory state
    jumpStartPos: new THREE.Vector3(),
    jumpStartNormal: new THREE.Vector3(0, 1, 0),
    jumpStartQuat: new THREE.Quaternion(),
    jumpEndQuat: new THREE.Quaternion(),
    jumpLiftDir: new THREE.Vector3(0, 1, 0),
    jumpHeight: 0.30,
    jumpDuration: 0.22,
    chargePitch: 0,
    crouchTime: 0,
    phaseTime: 0,
    // Poke intimacy reaction state
    pokeTimer: 0,
    pokeIndex: 0,
    lookAtCamTimer: 0,
    desiredForward: new THREE.Vector3(0, 0, 1)
  };

  function getSurfaceVisualNormal(rawNormal, outNormal) {
    // On gently sloped floor terrain, soften micro-hummock tilt (62% blend toward UP) for cozy poise;
    // on steeper roots & vertical bark walls (dot < 0.78), hug the true 3D surface normal cleanly.
    const upDot = rawNormal.dot(UP_AXIS);
    if (upDot > 0.78) {
      return outNormal.copy(UP_AXIS).lerp(rawNormal, 0.62).normalize();
    }
    return outNormal.copy(rawNormal).normalize();
  }

  function applyMountTransform(customQuat = null) {
    if (!mountGroup) return;
    mountGroup.position.copy(surfacePos);
    if (customQuat) {
      mountGroup.quaternion.copy(customQuat);
    } else {
      getSurfaceVisualNormal(surfaceNormal, _tmpBlendUp);
      buildSurfaceQuaternion(_tmpBlendUp, forwardDir, _tmpQuat);
      mountGroup.quaternion.copy(_tmpQuat);
    }
    mountGroup.scale.setScalar(placement.scale);
    mountGroup.visible = visible;
  }

  function resetNavToIdle() {
    nav.state = 'idle';
    nav.phaseTime = 0;
    nav.pokeTimer = 0;
    nav.lookAtCamTimer = 0;
    actor?.setLocomotion?.({ mode: 'idle', speed: 0, turnHint: 0, airProgress: 0, chargePitch: 0 });
  }

  function syncPlacementFromAnchor() {
    if (!activeStage) return;
    let y = 0;
    _tmpNormal.copy(UP_AXIS);
    if (typeof activeStage.sampleSurface === 'function') {
      const sample = activeStage.sampleSurface(placement.x, placement.z, _tmpNormal);
      if (sample && typeof sample.y === 'number') y = sample.y;
      if (sample?.normal) _tmpNormal.copy(sample.normal).normalize();
    }
    surfacePos.set(placement.x, y, placement.z);
    surfaceNormal.copy(_tmpNormal);
    forwardDir.set(Math.sin(placement.yaw), 0, Math.cos(placement.yaw));
    projectTangent(forwardDir, surfaceNormal, forwardDir);
    applyMountTransform();
  }

  function spawnTapRing(point, normal) {
    if (!tapRingMesh) return;
    tapRingMesh.position.copy(point).addScaledVector(normal, 0.016);
    tapRingMesh.quaternion.setFromUnitVectors(Z_AXIS, normal);
    tapRingMesh.scale.setScalar(0.55);
    tapRingMesh.visible = true;
    tapRingMat.opacity = 0.56;
    tapRingAge = 0;
  }

  function raycastWalkable(raycaster, maxDist = Infinity, { filterWalkable = true } = {}) {
    if (!activeStage?.walkableMeshes?.length) return null;
    const hits = raycaster.intersectObjects(activeStage.walkableMeshes, false);
    for (const hit of hits) {
      if (hit.distance > maxDist) break;
      if (!hit.face) continue;
      _normalMat.getNormalMatrix(hit.object.matrixWorld);
      const worldNormal = hit.face.normal.clone().applyMatrix3(_normalMat).normalize();
      if (worldNormal.dot(raycaster.ray.direction) > 0) {
        worldNormal.negate();
      }
      const enriched = {
        point: hit.point.clone(),
        worldNormal,
        object: hit.object,
        distance: hit.distance
      };
      if (typeof activeStage.isSolidHit === 'function' && !activeStage.isSolidHit(enriched)) {
        continue;
      }
      if (filterWalkable && typeof activeStage.isWalkableHit === 'function' && !activeStage.isWalkableHit(enriched)) {
        continue;
      }
      return enriched;
    }
    return null;
  }

  /**
   * Builds two orthonormal tangent axes (`outU`, `outV`) perpendicular to unit `normal`.
   */
  function buildTangentFrame(normal, outU, outV) {
    const ref = Math.abs(normal.dot(Z_AXIS)) < 0.90 ? Z_AXIS : X_AXIS;
    outU.crossVectors(normal, ref).normalize();
    outV.crossVectors(normal, outU).normalize();
  }

  /**
   * Generic 3D anti-clipping solver (scene-agnostic, works on any walkableMeshes):
   * 1) Probes 8 radial tangent directions at belly height (`0.16 * scale`) to detect concave
   *    90° creases (e.g. floor<->bark wall, floor<->root trunk) and smoothly slides the target
   *    point clear of adjacent walls/floors so the spider's abdomen & legs never sink into corners.
   * 2) Probes 4 surrounding footprint points along `-normal` to lift cleanly over concave bark
   *    troughs and smooth surface orientation over micro-ridges.
   */
  function resolveSurfacePlacement(rawPoint, rawNormal, { allowSlide = true } = {}) {
    if (!activeStage?.walkableMeshes?.length) {
      return { point: rawPoint.clone(), normal: rawNormal.clone().normalize() };
    }

    const pt = rawPoint.clone();
    const nrm = rawNormal.clone().normalize();
    // Matches the 6L spider's full nose-to-abdomen envelope (~0.495 local rear tail) so turning 360°
    // or landing vertically near a floor<->wall / root crease never buries the abdomen or rear legs.
    const bodyRadius = 0.48 * placement.scale;
    const probeLift = 0.15 * placement.scale;
    const RAY_COUNT = 8;

    if (allowSlide) {
      for (let iter = 0; iter < 4; iter++) {
        buildTangentFrame(nrm, _tmpTangentU, _tmpTangentV);
        _tmpPush.set(0, 0, 0);
        let maxPenetration = 0;

        for (let i = 0; i < RAY_COUNT; i++) {
          const ang = (i / RAY_COUNT) * Math.PI * 2.0;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          _tmpClearDir
            .copy(_tmpTangentU)
            .multiplyScalar(ca)
            .addScaledVector(_tmpTangentV, sa)
            .normalize();

          _tmpProbeOrigin.copy(pt).addScaledVector(nrm, probeLift);
          _raycaster.set(_tmpProbeOrigin, _tmpClearDir);
          // Check ALL walkable geometry (including dark outer wall/floor undersides) as solid blockers
          const blocker = raycastWalkable(_raycaster, bodyRadius, { filterWalkable: false });
          if (blocker) {
            const pen = bodyRadius - blocker.distance + 0.04 * placement.scale;
            if (pen > 0) {
              maxPenetration = Math.max(maxPenetration, pen);
              _tmpPush.addScaledVector(_tmpClearDir, -pen);
            }
          }
        }

        if (maxPenetration <= 0.004) break;

        // Clamp push per iteration so we slide smoothly clear of tight corners without teleporting
        const pushLen = _tmpPush.length();
        const maxStep = Math.min(pushLen, 0.38 * placement.scale);
        if (pushLen > 1e-5) {
          _tmpPush.multiplyScalar(maxStep / pushLen);
        }

        // Slide along tangent plane then re-project onto the supporting surface
        const candidate = pt.clone().add(_tmpPush);
        _tmpProbeDir.copy(nrm).negate();
        _tmpProbeOrigin.copy(candidate).addScaledVector(nrm, 0.42 * placement.scale);
        _raycaster.set(_tmpProbeOrigin, _tmpProbeDir);
        const rehit = raycastWalkable(_raycaster, 0.90 * placement.scale, { filterWalkable: true });
        if (rehit && rehit.worldNormal.dot(nrm) > 0.40) {
          pt.copy(rehit.point);
          nrm.copy(rehit.worldNormal);
        } else {
          break;
        }
      }
    }

    // 4-point footprint support check: prevents belly & paws from sinking into concave bark hollows
    buildTangentFrame(nrm, _tmpTangentU, _tmpTangentV);
    const footSpread = 0.19 * placement.scale;
    const offsets = [
      [footSpread, 0],
      [-footSpread, 0],
      [0, footSpread],
      [0, -footSpread]
    ];
    _tmpFootNormal.copy(nrm).multiplyScalar(2.0);
    let maxCrestLift = 0;
    for (const [ou, ov] of offsets) {
      _tmpProbeOrigin
        .copy(pt)
        .addScaledVector(_tmpTangentU, ou)
        .addScaledVector(_tmpTangentV, ov)
        .addScaledVector(nrm, 0.28 * placement.scale);
      _tmpProbeDir.copy(nrm).negate();
      _raycaster.set(_tmpProbeOrigin, _tmpProbeDir);
      const fhit = raycastWalkable(_raycaster, 0.56 * placement.scale, { filterWalkable: false });
      if (fhit && fhit.worldNormal.dot(nrm) > 0.45) {
        const relHeight = _tmpVecA.subVectors(fhit.point, pt).dot(nrm);
        if (relHeight > maxCrestLift && relHeight < 0.14 * placement.scale) {
          maxCrestLift = relHeight;
        }
        _tmpFootNormal.add(fhit.worldNormal);
      }
    }
    nrm.copy(_tmpFootNormal).normalize();
    if (maxCrestLift > 0.002) {
      pt.addScaledVector(nrm, maxCrestLift * 0.78);
    }

    return { point: pt, normal: nrm };
  }

  function hasForwardObstacle(pos, nrm, dir, dist = 0.34 * placement.scale) {
    if (!activeStage?.walkableMeshes?.length) return false;
    // Probe at mid-carapace height (above 3D moss cushions) and flag ONLY genuine steep blockers (>63°)
    _tmpProbeOrigin.copy(pos).addScaledVector(nrm, 0.22 * placement.scale);
    _raycaster.set(_tmpProbeOrigin, dir);
    const hit = raycastWalkable(_raycaster, dist, { filterWalkable: false });
    return Boolean(hit && hit.worldNormal.dot(nrm) < 0.45);
  }

  function projectToWalkableSurface(worldPos, hintNormal) {
    if (activeStage?.walkableMeshes?.length) {
      _tmpProbeDir.copy(hintNormal).negate().normalize();
      _tmpProbeOrigin.copy(worldPos).addScaledVector(hintNormal, 0.28);
      _raycaster.set(_tmpProbeOrigin, _tmpProbeDir);
      const hit = raycastWalkable(_raycaster, 0.62);
      if (hit && hit.worldNormal.dot(hintNormal) > 0.35) {
        return resolveSurfacePlacement(hit.point, hit.worldNormal, { allowSlide: false });
      }
    }
    // Gentle floor fallback for scenes exposing `sampleSurface`
    if (typeof activeStage?.sampleSurface === 'function' && hintNormal.y > 0.55) {
      const s = activeStage.sampleSurface(worldPos.x, worldPos.z, _tmpNormal);
      return {
        point: new THREE.Vector3(worldPos.x, s.y, worldPos.z),
        normal: s.normal.clone().normalize()
      };
    }
    return null;
  }

  function hitTestSpider(ray) {
    if (!visible || !actor) return false;
    _tmpVecA.copy(surfacePos).addScaledVector(surfaceNormal, 0.19 * placement.scale);
    const hitRadius = 0.44 * placement.scale;
    return ray.distanceToPoint(_tmpVecA) <= hitRadius;
  }

  function triggerPokeReaction() {
    if (nav.state === 'airborne') return false;
    nav.state = 'idle';
    nav.phaseTime = 0;
    actor?.setLocomotion?.({ mode: 'idle', speed: 0, turnHint: 0 });

    // Face warmly toward the viewer projected onto the spider's current 3D surface tangent
    if (activeStage?.camera) {
      _tmpVecA.subVectors(activeStage.camera.position, surfacePos);
      projectTangent(_tmpVecA, surfaceNormal, nav.desiredForward);
      nav.lookAtCamTimer = 0.55;
    }

    // Alternate earnest still "raise hand" (举手) & adorable head-tilt (好奇歪头)
    const reactions = ['curious', 'wave'];
    const nextReaction = reactions[nav.pokeIndex % reactions.length];
    nav.pokeIndex += 1;
    currentPose = nextReaction;
    actor?.setPose?.(nextReaction);
    nav.pokeTimer = nextReaction === 'wave' ? 2.5 : 2.1;
    return true;
  }

  function computeLandingForward(startPos, endPos, endNormal, outDir) {
    _tmpVecA.subVectors(endPos, startPos);
    outDir.copy(_tmpVecA).addScaledVector(endNormal, -_tmpVecA.dot(endNormal));
    if (outDir.lengthSq() > 0.04) {
      return outDir.normalize();
    }
    // Nearly perpendicular leap onto a vertical wall/root: land facing naturally upward along the bark
    if (endNormal.y < 0.45) {
      return projectTangent(UP_AXIS, endNormal, outDir);
    }
    return projectTangent(_tmpVecA, endNormal, outDir);
  }

  function startJumpTo(targetPos, targetNormal) {
    nav.state = 'charge';
    nav.phaseTime = 0;
    nav.crouchTime = 0;
    nav.pokeTimer = 0;
    nav.lookAtCamTimer = 0;
    nav.targetPos.copy(targetPos);
    nav.targetNormal.copy(targetNormal).normalize();

    nav.jumpStartPos.copy(surfacePos);
    nav.jumpStartNormal.copy(surfaceNormal);

    // Orient toward jump target before liftoff
    _tmpVecA.subVectors(targetPos, surfacePos);
    projectTangent(_tmpVecA, surfaceNormal, nav.desiredForward);

    // Compute elevation pitch hint for cute pre-jump aiming
    const horiz = Math.max(0.15, _tmpVecA.length());
    const climbComp = _tmpVecA.dot(surfaceNormal) / horiz;
    nav.chargePitch = THREE.MathUtils.clamp(-climbComp * 0.34, -0.30, 0.16);

    // Snappy hydraulic spider leap: ~2x faster than floaty moon-gravity arcs while staying crisp &
    // fully readable in 2x pixel art (avoids real-life 50ms jumpscare teleportation)
    const dist = surfacePos.distanceTo(targetPos);
    nav.jumpDuration = THREE.MathUtils.clamp(0.155 + dist * 0.048, 0.175, 0.275);
    nav.jumpHeight = THREE.MathUtils.clamp(0.16 + dist * 0.145, 0.19, 0.50);

    // Lift outward along combined start/end surface normals + UP so floor<->wall leaps never clip bark
    nav.jumpLiftDir
      .copy(surfaceNormal)
      .add(nav.targetNormal)
      .addScaledVector(UP_AXIS, 0.68);
    if (nav.jumpLiftDir.lengthSq() < 1e-5) {
      nav.jumpLiftDir.copy(UP_AXIS);
    } else {
      nav.jumpLiftDir.normalize();
    }

    currentPose = 'idle';
    actor?.setPose?.('idle');
    const initialErr = Math.abs(signedAngleAround(forwardDir, nav.desiredForward, surfaceNormal));
    if (initialErr <= 0.24) {
      actor?.setLocomotion?.({
        mode: 'charge',
        speed: 0,
        turnHint: 0,
        chargePitch: nav.chargePitch,
        airProgress: 0
      });
    } else {
      actor?.setLocomotion?.({
        mode: 'walk',
        speed: 0.72,
        turnHint: THREE.MathUtils.clamp(
          signedAngleAround(forwardDir, nav.desiredForward, surfaceNormal) / 1.1,
          -1,
          1
        ),
        chargePitch: nav.chargePitch,
        airProgress: 0
      });
    }
  }

  function startCrawlTo(targetPos, targetNormal) {
    nav.state = 'walk';
    nav.phaseTime = 0;
    nav.pokeTimer = 0;
    nav.lookAtCamTimer = 0;
    nav.targetPos.copy(targetPos);
    nav.targetNormal.copy(targetNormal).normalize();

    currentPose = 'idle';
    actor?.setPose?.('idle');
    actor?.setLocomotion?.({ mode: 'walk', speed: 0.85, turnHint: 0 });
  }

  function moveToHit(hit, { forceJump = false } = {}) {
    if (!hit || nav.state === 'airborne') return false;

    // Resolve concave floor<->wall / root creases so landing point always has full body clearance
    const safeTarget = resolveSurfacePlacement(hit.point, hit.worldNormal, { allowSlide: true });
    spawnTapRing(safeTarget.point, safeTarget.normal);

    const dist = surfacePos.distanceTo(safeTarget.point);
    const normalDot = surfaceNormal.dot(safeTarget.normal);
    _tmpVecA.subVectors(safeTarget.point, surfacePos);
    // Out-of-plane step relative to current surface (works identically on horizontal floor AND vertical bark wall!)
    const planeOffset = Math.abs(_tmpVecA.dot(surfaceNormal));

    // Very nearby tap: turn curiously toward finger without jittery micro-step
    if (!forceJump && dist < 0.16 && normalDot > 0.85) {
      projectTangent(_tmpVecA, surfaceNormal, nav.desiredForward);
      nav.lookAtCamTimer = 0.45;
      currentPose = 'curious';
      actor?.setPose?.('curious');
      nav.pokeTimer = 1.4;
      return true;
    }

    // Only jump over genuine steep blockers (walls/roots), surface transitions (floor<->wall),
    // very long leaps, or explicit long-presses — crawl naturally everywhere across continuous surfaces!
    projectTangent(_tmpVecA, surfaceNormal, _tmpVecB);
    const blockedAhead = hasForwardObstacle(
      surfacePos,
      surfaceNormal,
      _tmpVecB,
      Math.min(dist, 0.42 * placement.scale)
    );

    const maxCrawlDist = surfaceNormal.y > 0.60 ? 2.35 : 1.85;
    const shouldCrawl =
      !forceJump &&
      !blockedAhead &&
      dist <= maxCrawlDist &&
      normalDot >= 0.62 &&
      planeOffset <= 0.48;
    if (shouldCrawl) {
      startCrawlTo(safeTarget.point, safeTarget.normal);
    } else {
      startJumpTo(safeTarget.point, safeTarget.normal);
    }
    return true;
  }

  function handleTap(pt) {
    if (!activeStage?.camera || !visible || !actor) return false;
    _ndc.set(pt.ndcX, pt.ndcY);
    _raycaster.setFromCamera(_ndc, activeStage.camera);

    // Priority 1: Poke spider body for warm intimacy response (curious tilt / still raise-hand)
    if (hitTestSpider(_raycaster.ray)) {
      return triggerPokeReaction();
    }

    // Priority 2: Tap any valid 3D walkable surface (floor, moss, flanking roots, lower-mid bark wall)
    const hit = raycastWalkable(_raycaster);
    if (hit) {
      return moveToHit(hit, { forceJump: false });
    }
    return false;
  }

  function handleLongPress(pt) {
    if (!activeStage?.camera || !visible || !actor) return false;
    _ndc.set(pt.ndcX, pt.ndcY);
    _raycaster.setFromCamera(_ndc, activeStage.camera);

    if (hitTestSpider(_raycaster.ray)) {
      // Long-press on spider guarantees an earnest still "raise hand" salute
      nav.pokeIndex = 1;
      return triggerPokeReaction();
    }

    // Long-press on any walkable spot triggers an explicit playful pounce/jump even at short range
    const hit = raycastWalkable(_raycaster);
    if (hit) {
      return moveToHit(hit, { forceJump: true });
    }
    return false;
  }

  function updateLocomotion(dt) {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));

    // Update restrained tap feedback ring
    if (tapRingMesh && tapRingMesh.visible) {
      tapRingAge += safeDt;
      if (tapRingAge >= TAP_RING_DURATION) {
        tapRingMesh.visible = false;
      } else {
        const t = tapRingAge / TAP_RING_DURATION;
        const ease = 1.0 - (1.0 - t) * (1.0 - t);
        tapRingMesh.scale.setScalar(0.55 + ease * 0.95);
        tapRingMat.opacity = (1.0 - t) * (1.0 - t) * 0.56;
      }
    }

    if (nav.state === 'walk') {
      _tmpVecA.subVectors(nav.targetPos, surfacePos);
      const dist = _tmpVecA.length();
      if (dist <= 0.055) {
        surfacePos.copy(nav.targetPos);
        surfaceNormal.lerp(nav.targetNormal, 0.5).normalize();
        projectTangent(forwardDir, surfaceNormal, forwardDir);
        placement.x = surfacePos.x;
        placement.z = surfacePos.z;
        placement.yaw = Math.atan2(forwardDir.x, forwardDir.z);
        nav.state = 'idle';
        actor?.setLocomotion?.({ mode: 'idle', speed: 0, turnHint: 0 });
        applyMountTransform();
        return;
      }

      projectTangent(_tmpVecA, surfaceNormal, _tmpVecB);
      const angleErr = signedAngleAround(forwardDir, _tmpVecB, surfaceNormal);
      const maxTurn = 9.0 * safeDt;
      const stepTurn = THREE.MathUtils.clamp(angleErr, -maxTurn, maxTurn);
      _tmpAxisQuat.setFromAxisAngle(surfaceNormal, stepTurn);
      forwardDir.applyQuaternion(_tmpAxisQuat);
      projectTangent(forwardDir, surfaceNormal, forwardDir);

      // Authentic jumping-spider feel: crisp turn-first when facing away, lively scurry once aligned
      const align = Math.max(0.0, forwardDir.dot(_tmpVecB));
      const baseSpeed = 1.28 * placement.scale;
      const decel = THREE.MathUtils.clamp(dist / 0.24, 0.35, 1.0);
      const moveSpeed = baseSpeed * decel * (0.18 + 0.82 * align * align);
      const stepLen = Math.min(dist, moveSpeed * safeDt);

      // Stop or hop cleanly before nose clips into an approaching root or vertical bark wall
      if (hasForwardObstacle(surfacePos, surfaceNormal, forwardDir, 0.34 * placement.scale)) {
        if (dist > 0.28) {
          startJumpTo(nav.targetPos, nav.targetNormal);
        } else {
          nav.state = 'idle';
          actor?.setLocomotion?.({ mode: 'idle', speed: 0, turnHint: 0 });
          applyMountTransform();
        }
        return;
      }

      _tmpVecA.copy(surfacePos).addScaledVector(forwardDir, stepLen);
      const projected = projectToWalkableSurface(_tmpVecA, surfaceNormal);
      if (projected) {
        surfacePos.copy(projected.point);
        const nk = 1.0 - Math.exp(-safeDt * 12.0);
        surfaceNormal.lerp(projected.normal, nk).normalize();
        projectTangent(forwardDir, surfaceNormal, forwardDir);
      } else {
        // Reached stage edge cleanly; stop gracefully rather than walking off into darkness
        nav.state = 'idle';
        actor?.setLocomotion?.({ mode: 'idle', speed: 0, turnHint: 0 });
        applyMountTransform();
        return;
      }

      placement.x = surfacePos.x;
      placement.z = surfacePos.z;
      placement.yaw = Math.atan2(forwardDir.x, forwardDir.z);

      const normSpeed = THREE.MathUtils.clamp(moveSpeed / Math.max(0.2, baseSpeed), 0.2, 1.0);
      const turnHint = THREE.MathUtils.clamp(angleErr / 1.2, -1, 1);
      actor?.setLocomotion?.({ mode: 'walk', speed: normSpeed, turnHint });
      applyMountTransform();
      return;
    }

    if (nav.state === 'charge') {
      nav.phaseTime += safeDt;
      const angleErr = signedAngleAround(forwardDir, nav.desiredForward, surfaceNormal);
      // Real jumping spiders snap-turn cleanly to lock onto the target before coiling to jump
      const stepTurn = THREE.MathUtils.clamp(angleErr, -22.0 * safeDt, 22.0 * safeDt);
      _tmpAxisQuat.setFromAxisAngle(surfaceNormal, stepTurn);
      forwardDir.applyQuaternion(_tmpAxisQuat);
      projectTangent(forwardDir, surfaceNormal, forwardDir);

      const postErr = signedAngleAround(forwardDir, nav.desiredForward, surfaceNormal);
      const aligned = Math.abs(postErr) <= 0.24 || nav.phaseTime >= 0.16;
      if (aligned) {
        nav.crouchTime += safeDt;
        actor?.setLocomotion?.({
          mode: 'charge',
          speed: 0,
          turnHint: 0,
          chargePitch: nav.chargePitch,
          airProgress: 0
        });
      } else {
        actor?.setLocomotion?.({
          mode: 'walk',
          speed: 0.72,
          turnHint: THREE.MathUtils.clamp(postErr / 1.1, -1, 1),
          chargePitch: nav.chargePitch,
          airProgress: 0
        });
      }
      applyMountTransform();

      if (nav.crouchTime >= 0.11 || nav.phaseTime >= 0.28) {
        // Snapshot exact takeoff & landing 3D frames for smooth singularity-free mid-air slerp
        nav.state = 'airborne';
        nav.phaseTime = 0;
        nav.jumpStartPos.copy(surfacePos);
        nav.jumpStartNormal.copy(surfaceNormal);
        getSurfaceVisualNormal(surfaceNormal, _tmpBlendUp);
        buildSurfaceQuaternion(_tmpBlendUp, forwardDir, nav.jumpStartQuat);

        computeLandingForward(nav.jumpStartPos, nav.targetPos, nav.targetNormal, _tmpVecB);
        getSurfaceVisualNormal(nav.targetNormal, _tmpBlendUp);
        buildSurfaceQuaternion(_tmpBlendUp, _tmpVecB, nav.jumpEndQuat);
        actor?.setLocomotion?.({ mode: 'airborne', airProgress: 0, speed: 0, turnHint: 0 });
      }
      return;
    }

    if (nav.state === 'airborne') {
      nav.phaseTime += safeDt;
      const t = THREE.MathUtils.clamp(nav.phaseTime / nav.jumpDuration, 0, 1);
      // Fast hydraulic launch burst with gentle aerodynamic deceleration + taut ballistic arc
      const horizT = t + 0.10 * t * (1.0 - t);
      const arc = Math.pow(4.0 * t * (1.0 - t), 0.90) * nav.jumpHeight;

      surfacePos.lerpVectors(nav.jumpStartPos, nav.targetPos, horizT).addScaledVector(nav.jumpLiftDir, arc);
      const rotT = THREE.MathUtils.smoothstep(t, 0.12, 0.92);
      _tmpQuat.copy(nav.jumpStartQuat).slerp(nav.jumpEndQuat, rotT);

      actor?.setLocomotion?.({ mode: 'airborne', airProgress: t });
      applyMountTransform(_tmpQuat);

      if (t >= 1.0) {
        surfacePos.copy(nav.targetPos);
        surfaceNormal.copy(nav.targetNormal);
        computeLandingForward(nav.jumpStartPos, nav.targetPos, surfaceNormal, forwardDir);
        placement.x = surfacePos.x;
        placement.z = surfacePos.z;
        placement.yaw = Math.atan2(forwardDir.x, forwardDir.z);

        nav.state = 'land';
        nav.phaseTime = 0;
        actor?.setLocomotion?.({ mode: 'land', airProgress: 1.0, speed: 0, turnHint: 0 });
        applyMountTransform();
      }
      return;
    }

    if (nav.state === 'land') {
      nav.phaseTime += safeDt;
      applyMountTransform();
      if (nav.phaseTime >= 0.11) {
        nav.state = 'idle';
        nav.phaseTime = 0;
        actor?.setLocomotion?.({ mode: 'idle', speed: 0, turnHint: 0, airProgress: 0 });
      }
      return;
    }

    // Idle state: handle smooth turn-to-viewer on poke & auto-relax back to calm idle
    if (nav.lookAtCamTimer > 0) {
      nav.lookAtCamTimer = Math.max(0, nav.lookAtCamTimer - safeDt);
      const angleErr = signedAngleAround(forwardDir, nav.desiredForward, surfaceNormal);
      const stepTurn = THREE.MathUtils.clamp(angleErr, -7.5 * safeDt, 7.5 * safeDt);
      _tmpAxisQuat.setFromAxisAngle(surfaceNormal, stepTurn);
      forwardDir.applyQuaternion(_tmpAxisQuat);
      projectTangent(forwardDir, surfaceNormal, forwardDir);
      placement.yaw = Math.atan2(forwardDir.x, forwardDir.z);
      applyMountTransform();
    }

    if (nav.pokeTimer > 0) {
      nav.pokeTimer -= safeDt;
      if (nav.pokeTimer <= 0) {
        nav.pokeTimer = 0;
        currentPose = 'idle';
        actor?.setPose?.('idle');
      }
    }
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
    resetNavToIdle();
    applyMountTransform();
  }

  function detach() {
    overlayUI?.dispose?.();
    overlayUI = null;

    if (tapRingMesh) {
      tapRingMesh.removeFromParent();
      tapRingMesh = null;
    }
    tapRingGeo?.dispose();
    tapRingGeo = null;
    tapRingMat?.dispose();
    tapRingMat = null;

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
    nav.state = 'idle';
    nav.pokeTimer = 0;
    nav.lookAtCamTimer = 0;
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

    // Subtle Bloom-safe tap ripple ring in neutral warm oat
    tapRingGeo = new THREE.RingGeometry(0.055, 0.082, 12);
    tapRingMat = new THREE.MeshBasicMaterial({
      color: '#b6aa92',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    tapRingMesh = new THREE.Mesh(tapRingGeo, tapRingMat);
    tapRingMesh.name = 'StageTapRing';
    tapRingMesh.visible = false;
    stage.actorRoot.add(tapRingMesh);

    syncPlacementFromAnchor();
    rebuildActor();

    if (mountDevOverlay && typeof document !== 'undefined') {
      overlayUI = mountProtagonistPreviewControls(hostApi);
    }
  }

  function update(dt, elapsed) {
    if (!actor || !visible) return;
    updateLocomotion(dt);
    actor.update?.(dt, elapsed);
  }

  const hostApi = {
    attach,
    detach,
    update,
    dispose: detach,
    handleTap,
    handleLongPress,
    isAttached() {
      return Boolean(activeStage && actor);
    },
    getActor() {
      return actor;
    },
    getNavState() {
      return {
        state: nav.state,
        position: surfacePos.clone(),
        normal: surfaceNormal.clone(),
        forward: forwardDir.clone(),
        pose: currentPose
      };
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
      nav.pokeTimer = 0; // Manual pose selection locks until user changes it or taps again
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
      let moved = false;
      if (typeof partial.x === 'number') {
        placement.x = partial.x;
        moved = true;
      }
      if (typeof partial.z === 'number') {
        placement.z = partial.z;
        moved = true;
      }
      if (typeof partial.yaw === 'number') {
        placement.yaw = partial.yaw;
        moved = true;
      }
      if (typeof partial.scale === 'number') {
        placement.scale = THREE.MathUtils.clamp(partial.scale, 0.3, 2.5);
      }
      if (moved) {
        resetNavToIdle();
        syncPlacementFromAnchor();
      } else {
        applyMountTransform();
      }
      return { ...placement };
    },
    resetPlacement() {
      Object.assign(placement, basePlacement);
      resetNavToIdle();
      syncPlacementFromAnchor();
      return { ...placement };
    }
  };

  return hostApi;
}
