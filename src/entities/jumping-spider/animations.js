import * as THREE from 'three';

/**
 * 6 Expressive Procedural Animations for Lucas V3 (Cozy low-slung "毛团趴姿" + 揣手手):
 * 1. idle    - Cozy low mochi breathing, subtle curious look & folded-mitten eye-wipe ("擦眼睛")
 * 2. curious - Signature Lucas head-tilt (~21 deg) with shy tucked-in mittens & tiny paw lift
 * 3. walk    - Authentic Salticidae "scurry-pause" alternating tetrapod gait
 * 4. charge  - Flat kitten-loaf pre-pounce crouch with excited bum wiggle & gossamer safety silk
 * 5. jump    - Cleanly framed springy leap with trailing silk & squishy mochi cushion landing
 * 6. wave    - Adorable puppy-sit greeting waving both sturdier fuzzy front arms!
 */

export const SPIDER_ACTIONS = [
  { id: 'idle', label: '待机呼吸' },
  { id: 'curious', label: '歪头卖萌' },
  { id: 'walk', label: '八足碎步' },
  { id: 'charge', label: '蓄力压低' },
  { id: 'jump', label: '灵动扑跳' },
  { id: 'wave', label: '挥爪招呼' }
];

// Grounded paw center Y = tiny cute paw radius so every toe rests flush on y = 0
export const PAW_GROUND_Y = 0.038;

// Cozy low "小毛团趴姿" footprint with front arms cradling gently forward (Photos 1, 2, 3!)
// Indices: 0:L1, 1:R1, 2:L2, 3:R2, 4:L3, 5:R3, 6:L4, 7:R4
export const REST_FOOT_TARGETS = [
  new THREE.Vector3(-0.40, PAW_GROUND_Y, 0.45),  // 0: L1 (sturdy front-left display arm)
  new THREE.Vector3(0.40, PAW_GROUND_Y, 0.45),   // 1: R1 (sturdy front-right display arm)
  new THREE.Vector3(-0.55, PAW_GROUND_Y, 0.16),  // 2: L2 (nimble mid-front-left)
  new THREE.Vector3(0.55, PAW_GROUND_Y, 0.16),   // 3: R2 (nimble mid-front-right)
  new THREE.Vector3(-0.53, PAW_GROUND_Y, -0.13), // 4: L3 (nimble mid-rear-left)
  new THREE.Vector3(0.53, PAW_GROUND_Y, -0.13),  // 5: R3 (nimble mid-rear-right)
  new THREE.Vector3(-0.44, PAW_GROUND_Y, -0.44), // 6: L4 (springy rear-left)
  new THREE.Vector3(0.44, PAW_GROUND_Y, -0.44)   // 7: R4 (springy rear-right)
];

// Cozy low baby-spider loaf height (Photo 2 dumpling perch!)
export const BASE_BODY_Y = 0.262;
export const BASE_BODY_Z = 0.12;

export function createPoseState() {
  return {
    bodyPos: new THREE.Vector3(0, BASE_BODY_Y, BASE_BODY_Z),
    bodyRot: new THREE.Euler(0.02, 0, 0),
    abdomenPitch: -0.04,
    abdomenYaw: 0,
    abdomenRoll: 0,
    abdomenScale: new THREE.Vector3(1, 1, 1),
    // Folded-mitten deltas around their built-in cozy "揣手手" rest pose
    palpL: new THREE.Vector3(0, 0, 0),
    palpR: new THREE.Vector3(0, 0, 0),
    gaze: new THREE.Vector2(0, 0),
    silkOpacity: 0,
    silkAnchorZ: -0.55,
    feet: REST_FOOT_TARGETS.map((v) => v.clone())
  };
}

function resetPoseToNeutral(out) {
  out.bodyPos.set(0, BASE_BODY_Y, BASE_BODY_Z);
  out.bodyRot.set(0.02, 0, 0);
  out.abdomenPitch = -0.04;
  out.abdomenYaw = 0;
  out.abdomenRoll = 0;
  out.abdomenScale.set(1, 1, 1);
  out.palpL.set(0, 0, 0);
  out.palpR.set(0, 0, 0);
  out.gaze.set(0, 0);
  out.silkOpacity = 0;
  out.silkAnchorZ = -0.55;
  for (let i = 0; i < 8; i++) {
    out.feet[i].copy(REST_FOOT_TARGETS[i]);
  }
}

function smoothStep01(x) {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates target pose for the requested action at local action time `t`.
 */
export function evaluateSpiderAction(actionId, t, out, { continuousWalk = false } = {}) {
  resetPoseToNeutral(out);

  if (actionId === 'idle') {
    const breath = Math.sin(t * 2.1);
    const slowSway = Math.sin(t * 0.72);

    // Periodic sweet curious glance
    const lookCycle = t % 5.6;
    let glanceYaw = 0;
    let glanceRoll = 0;
    let glancePitch = 0;
    if (lookCycle > 1.2 && lookCycle < 3.4) {
      const env = Math.sin(((lookCycle - 1.2) / 2.2) * Math.PI);
      const side = Math.floor(t / 5.6) % 2 === 0 ? 1 : -1;
      glanceYaw = side * 0.13 * env;
      glanceRoll = side * 0.12 * env;
      glancePitch = -0.06 * env;
    }

    // Periodic adorable "擦眼睛 / 搓小手" with the folded mittens!
    const wipeCycle = (t + 2.0) % 4.6;
    let wipeEnv = 0;
    if (wipeCycle < 1.45) {
      wipeEnv = Math.sin((wipeCycle / 1.45) * Math.PI);
    }

    out.bodyPos.y = BASE_BODY_Y + breath * 0.01;
    out.bodyPos.x = slowSway * 0.008;
    out.bodyRot.set(0.02 + breath * 0.018 + glancePitch, glanceYaw, glanceRoll);

    out.abdomenPitch = -0.04 - breath * 0.038;
    out.abdomenYaw = -glanceYaw * 0.35;
    out.abdomenScale.set(1 + breath * 0.026, 1 + breath * 0.032, 1 - breath * 0.015);

    const rubL = Math.sin(t * 10.5) * 0.22 * wipeEnv;
    const rubR = Math.sin(t * 10.5 + 1.4) * 0.22 * wipeEnv;
    out.palpL.set(-wipeEnv * 0.34 + rubL + Math.sin(t * 2.4) * 0.03, -wipeEnv * 0.08, wipeEnv * 0.12);
    out.palpR.set(-wipeEnv * 0.34 + rubR + Math.cos(t * 2.2) * 0.03, wipeEnv * 0.08, -wipeEnv * 0.12);

    if (lookCycle > 1.5 && lookCycle < 2.1) {
      const lift = Math.sin(((lookCycle - 1.5) / 0.6) * Math.PI);
      out.feet[0].y = PAW_GROUND_Y + lift * 0.055;
      out.feet[0].z += lift * 0.035;
    }

    out.gaze.set(Math.sin(t * 0.9) * 0.5 + glanceYaw * 2.0, Math.cos(t * 1.1) * 0.26);
    return;
  }

  if (actionId === 'curious') {
    // Signature Lucas head-tilt ("歪头卖萌") with shy folded mittens hugging the cheeks!
    const cycle = (t * 0.24) % 1.0;
    let tiltSign = 1.0;
    if (cycle < 0.42) {
      tiltSign = 1.0;
    } else if (cycle < 0.54) {
      tiltSign = THREE.MathUtils.lerp(1.0, -0.85, smoothStep01((cycle - 0.42) / 0.12));
    } else if (cycle < 0.88) {
      tiltSign = -0.85;
    } else {
      tiltSign = THREE.MathUtils.lerp(-0.85, 1.0, smoothStep01((cycle - 0.88) / 0.12));
    }

    const breath = Math.sin(t * 2.8);
    out.bodyPos.set(tiltSign * 0.03, BASE_BODY_Y + 0.038 + breath * 0.01, BASE_BODY_Z + 0.025);
    out.bodyRot.set(-0.18 + breath * 0.018, tiltSign * 0.14, tiltSign * 0.35);

    out.abdomenPitch = 0.14 + breath * 0.03;
    out.abdomenYaw = -tiltSign * 0.14;
    out.abdomenRoll = -tiltSign * 0.14;
    out.abdomenScale.set(1.03 + breath * 0.02, 1.03 + breath * 0.02, 0.98);

    const twitch = Math.pow(0.5 + 0.5 * Math.sin(t * 5.2), 3.0);
    out.palpL.set(-0.2 + Math.sin(t * 9.0) * 0.1 * twitch, 0.12, 0.1);
    out.palpR.set(-0.2 + Math.cos(t * 9.0) * 0.1 * twitch, -0.12, -0.1);

    out.feet[0].set(-0.36, PAW_GROUND_Y, 0.47);
    out.feet[1].set(0.36, PAW_GROUND_Y, 0.47);
    if (tiltSign > 0.2) {
      const hover = 0.5 + 0.5 * Math.sin(t * 3.4);
      out.feet[0].set(-0.32, PAW_GROUND_Y + 0.095 + hover * 0.032, 0.50);
    } else if (tiltSign < -0.2) {
      const hover = 0.5 + 0.5 * Math.sin(t * 3.4);
      out.feet[1].set(0.32, PAW_GROUND_Y + 0.095 + hover * 0.032, 0.50);
    }

    out.gaze.set(tiltSign * 0.38, 0.34);
    return;
  }

  if (actionId === 'walk') {
    const omega = 16.0;
    let moveBlend;
    let phase;
    let completedBeats = 0;

    if (continuousWalk) {
      // Smooth uninterrupted tetrapod scurry while player actively holds WASD
      moveBlend = 1.0;
      phase = t * omega;
    } else {
      const beatLen = 1.5;
      const localT = t % beatLen;
      const isMoving = localT < 1.0;
      moveBlend = isMoving
        ? smoothStep01(localT / 0.1) * (1.0 - smoothStep01((localT - 0.88) / 0.12))
        : 0.0;
      completedBeats = Math.floor(t / beatLen);
      const stepTime = completedBeats * 1.0 + Math.min(localT, 1.0);
      phase = stepTime * omega;
    }

    const groupPhase = [0, Math.PI, Math.PI, 0, 0, Math.PI, Math.PI, 0];
    const strideLen = [0.13, 0.13, 0.15, 0.15, 0.14, 0.14, 0.14, 0.14];
    const liftAmp = [0.09, 0.09, 0.08, 0.08, 0.078, 0.078, 0.082, 0.082];

    for (let i = 0; i < 8; i++) {
      const p = phase + groupPhase[i];
      const swing = Math.sin(p);
      const lift = Math.max(0, Math.cos(p));
      const smoothLift = Math.pow(lift, 0.75);

      out.feet[i].z += swing * strideLen[i] * moveBlend;
      out.feet[i].y = PAW_GROUND_Y + smoothLift * liftAmp[i] * moveBlend;
      const sideSign = i % 2 === 0 ? -1 : 1;
      out.feet[i].x += sideSign * smoothLift * 0.028 * moveBlend;
    }

    const bob = Math.abs(Math.sin(phase)) * 0.022 * moveBlend;
    const sway = Math.sin(phase) * 0.02 * moveBlend;
    const pausePerk = (1.0 - moveBlend) * 0.018;

    out.bodyPos.set(sway, BASE_BODY_Y + bob + pausePerk, BASE_BODY_Z + Math.cos(phase * 2) * 0.008 * moveBlend);
    out.bodyRot.set(
      0.04 * moveBlend - 0.07 * (1.0 - moveBlend),
      Math.sin(phase) * 0.055 * moveBlend + (1.0 - moveBlend) * Math.sin(completedBeats * 2.3) * 0.12,
      Math.sin(phase) * 0.06 * moveBlend
    );

    out.abdomenPitch = -0.04 + Math.cos(phase * 2) * 0.045 * moveBlend;
    out.abdomenYaw = -Math.sin(phase) * 0.09 * moveBlend;

    out.palpL.set(Math.sin(phase) * 0.14 * moveBlend, 0, 0);
    out.palpR.set(-Math.sin(phase) * 0.14 * moveBlend, 0, 0);

    out.gaze.set(Math.sin(completedBeats * 2.3) * 0.35 * (1 - moveBlend), 0.1);
    return;
  }

  if (actionId === 'charge') {
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
    const wiggle = Math.sin(t * 26.0) * 0.0055 * (0.45 + 0.55 * pulse);

    out.bodyPos.set(wiggle, BASE_BODY_Y - 0.055 - pulse * 0.01, BASE_BODY_Z - 0.075 - pulse * 0.015);
    out.bodyRot.set(-0.14 - pulse * 0.03, 0, wiggle * 2.0);

    out.abdomenPitch = 0.14 + pulse * 0.035;
    out.abdomenYaw = Math.sin(t * 24.0) * 0.04;
    out.abdomenScale.set(1.07, 0.92, 1.03);

    // Open folded mittens slightly during focused hunt so jewel chelicerae peek subtly!
    out.palpL.set(0.12, -0.18, 0.18);
    out.palpR.set(0.12, 0.18, -0.18);

    out.feet[0].set(-0.39, PAW_GROUND_Y, 0.48);
    out.feet[1].set(0.39, PAW_GROUND_Y, 0.48);
    out.feet[2].set(-0.58, PAW_GROUND_Y, 0.14);
    out.feet[3].set(0.58, PAW_GROUND_Y, 0.14);
    out.feet[4].set(-0.56, PAW_GROUND_Y, -0.17);
    out.feet[5].set(0.56, PAW_GROUND_Y, -0.17);
    out.feet[6].set(-0.45, PAW_GROUND_Y, -0.50);
    out.feet[7].set(0.45, PAW_GROUND_Y, -0.50);

    out.silkOpacity = 0.38 + pulse * 0.14;
    out.silkAnchorZ = -0.58;
    out.gaze.set(0, 0.4);
    return;
  }

  if (actionId === 'jump') {
    const cycleLen = 2.3;
    const p = (t % cycleLen) / cycleLen;

    if (p < 0.28) {
      const k = smoothStep01(p / 0.28);
      const wiggle = Math.sin(t * 32.0) * 0.005 * k;
      out.bodyPos.set(wiggle, BASE_BODY_Y - 0.06 * k, BASE_BODY_Z - 0.09 * k);
      out.bodyRot.set(-0.17 * k, 0, 0);
      out.abdomenPitch = 0.16 * k;
      out.abdomenScale.set(1 + 0.08 * k, 1 - 0.09 * k, 1.03);
      out.palpL.set(0.12 * k, -0.14 * k, 0.14 * k);
      out.palpR.set(0.12 * k, 0.14 * k, -0.14 * k);
      out.feet[0].z += 0.04 * k;
      out.feet[1].z += 0.04 * k;
      out.feet[6].z -= 0.05 * k;
      out.feet[7].z -= 0.05 * k;
      out.silkOpacity = 0.4 * k;
      out.silkAnchorZ = -0.58;
    } else if (p < 0.64) {
      const air = (p - 0.28) / 0.36;
      const arcY = Math.sin(air * Math.PI);
      const forwardShift = THREE.MathUtils.lerp(-0.09, 0.11, smoothStep01(air));
      const jumpH = 0.50 * Math.pow(arcY, 0.86);

      const airPitch = THREE.MathUtils.lerp(-0.34, 0.18, air);

      out.bodyPos.set(0, BASE_BODY_Y + jumpH, BASE_BODY_Z + forwardShift);
      out.bodyRot.set(airPitch, 0, Math.sin(air * Math.PI) * 0.03);

      out.abdomenPitch = THREE.MathUtils.lerp(-0.1, 0.05, air);
      out.abdomenScale.set(0.94, 0.95, 1.1);

      const spread = Math.sin(air * Math.PI);
      out.feet[0].set(-0.34, PAW_GROUND_Y + jumpH + 0.17 * spread, 0.60 + forwardShift);
      out.feet[1].set(0.34, PAW_GROUND_Y + jumpH + 0.17 * spread, 0.60 + forwardShift);
      out.feet[2].set(-0.53, PAW_GROUND_Y + jumpH + 0.04 * spread, 0.28 + forwardShift);
      out.feet[3].set(0.53, PAW_GROUND_Y + jumpH + 0.04 * spread, 0.28 + forwardShift);
      out.feet[4].set(-0.51, PAW_GROUND_Y + jumpH - 0.05 * spread, -0.19 + forwardShift);
      out.feet[5].set(0.51, PAW_GROUND_Y + jumpH - 0.05 * spread, -0.19 + forwardShift);
      out.feet[6].set(-0.35, PAW_GROUND_Y + jumpH - 0.08 * spread, -0.58 + forwardShift);
      out.feet[7].set(0.35, PAW_GROUND_Y + jumpH - 0.08 * spread, -0.58 + forwardShift);

      out.palpL.set(-0.26 * spread, -0.16 * spread, 0.1 * spread);
      out.palpR.set(-0.26 * spread, 0.16 * spread, -0.1 * spread);

      out.silkOpacity = 0.52;
      out.silkAnchorZ = -0.58;
      out.gaze.set(0, 0.3 - air * 0.4);
    } else if (p < 0.80) {
      const land = (p - 0.64) / 0.16;
      const squash = Math.sin(land * Math.PI);
      const slideBack = THREE.MathUtils.lerp(0.11, 0.025, smoothStep01(land));

      out.bodyPos.set(0, BASE_BODY_Y - 0.06 * squash, BASE_BODY_Z + slideBack);
      out.bodyRot.set(0.12 * squash, 0, 0);
      out.abdomenPitch = -0.1 * squash;
      out.abdomenScale.set(1 + 0.1 * squash, 1 - 0.1 * squash, 1 + 0.04 * squash);

      for (let i = 0; i < 8; i++) {
        out.feet[i].z += slideBack * 0.5;
        const sideSign = i % 2 === 0 ? -1 : 1;
        out.feet[i].x += sideSign * 0.032 * squash;
      }

      out.palpL.set(0.2 * squash, 0, 0);
      out.palpR.set(0.2 * squash, 0, 0);
      out.silkOpacity = 0.42 * (1.0 - land);
      out.silkAnchorZ = -0.58;
    } else {
      const rec = (p - 0.80) / 0.20;
      const settle = 1.0 - smoothStep01(rec);
      const stepArc = Math.sin(rec * Math.PI);
      out.bodyPos.set(0, BASE_BODY_Y + 0.018 * stepArc, BASE_BODY_Z + 0.025 * settle);
      out.bodyRot.set(-0.03 * stepArc, 0, 0);
      for (let i = 0; i < 8; i++) {
        out.feet[i].z += 0.016 * settle;
        if (i === 0 || i === 1) {
          out.feet[i].y = PAW_GROUND_Y + stepArc * 0.045;
        }
      }
      out.silkOpacity = 0;
    }
    return;
  }

  if (actionId === 'wave') {
    const sway = Math.sin(t * 3.0);
    const bounce = Math.abs(Math.sin(t * 6.0));

    out.bodyPos.set(sway * 0.024, BASE_BODY_Y + 0.056 + bounce * 0.015, BASE_BODY_Z - 0.03);
    out.bodyRot.set(-0.26 + bounce * 0.025, sway * 0.11, sway * 0.1);

    out.abdomenPitch = 0.22 - bounce * 0.04;
    out.abdomenYaw = -sway * 0.15;
    out.abdomenScale.set(1.04, 1.04, 0.97);

    const waveL = Math.sin(t * 7.2);
    const waveR = Math.sin(t * 7.2 + Math.PI * 0.85);
    out.feet[0].set(-0.34 - waveL * 0.095, 0.49 + waveL * 0.095, 0.46 + Math.cos(t * 7.2) * 0.045);
    out.feet[1].set(0.34 + waveR * 0.095, 0.49 + waveR * 0.095, 0.46 + Math.cos(t * 7.2 + Math.PI * 0.85) * 0.045);

    out.feet[2].set(-0.53, PAW_GROUND_Y, 0.18);
    out.feet[3].set(0.53, PAW_GROUND_Y, 0.18);
    out.feet[4].set(-0.53, PAW_GROUND_Y, -0.13);
    out.feet[5].set(0.53, PAW_GROUND_Y, -0.13);
    out.feet[6].set(-0.43, PAW_GROUND_Y, -0.45);
    out.feet[7].set(0.43, PAW_GROUND_Y, -0.45);

    out.palpL.set(-0.22 + Math.sin(t * 8.8) * 0.16, 0.06, 0.08);
    out.palpR.set(-0.22 + Math.cos(t * 8.8) * 0.16, -0.06, -0.08);

    out.gaze.set(sway * 0.35, 0.34);
  }
}

export function blendPoseState(current, target, alpha) {
  current.bodyPos.lerp(target.bodyPos, alpha);
  current.bodyRot.x = THREE.MathUtils.lerp(current.bodyRot.x, target.bodyRot.x, alpha);
  current.bodyRot.y = THREE.MathUtils.lerp(current.bodyRot.y, target.bodyRot.y, alpha);
  current.bodyRot.z = THREE.MathUtils.lerp(current.bodyRot.z, target.bodyRot.z, alpha);

  current.abdomenPitch = THREE.MathUtils.lerp(current.abdomenPitch, target.abdomenPitch, alpha);
  current.abdomenYaw = THREE.MathUtils.lerp(current.abdomenYaw, target.abdomenYaw, alpha);
  current.abdomenRoll = THREE.MathUtils.lerp(current.abdomenRoll, target.abdomenRoll, alpha);
  current.abdomenScale.lerp(target.abdomenScale, alpha);

  current.palpL.lerp(target.palpL, alpha);
  current.palpR.lerp(target.palpR, alpha);
  current.gaze.lerp(target.gaze, alpha);

  current.silkOpacity = THREE.MathUtils.lerp(current.silkOpacity, target.silkOpacity, alpha);
  current.silkAnchorZ = THREE.MathUtils.lerp(current.silkAnchorZ, target.silkAnchorZ, alpha);

  for (let i = 0; i < 8; i++) {
    current.feet[i].lerp(target.feet[i], alpha);
  }
}
