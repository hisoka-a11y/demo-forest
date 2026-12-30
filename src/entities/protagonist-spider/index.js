import * as THREE from 'three';
import { createPixelForestMaterial } from '../../art/forestMaterial.js';
import { fbm3D } from '../../utils/noise.js';
import { SPIDER_6L_PALETTE } from './palette6L.js';
import {
  createCarapaceTexture6L,
  createAbdomenTexture6L,
  createBandedLegTexture6L,
  createPedipalpTexture6L
} from './textures6L.js';
import {
  createObsidianEyeMaterial6L,
  createEmeraldCheliceraMaterial6L,
  createFurShellMaterial6L
} from './materials6L.js';

export const PROTAGONIST_POSES = {
  idle: { label: '呼吸待机' },
  curious: { label: '好奇歪头' },
  wave: { label: '举爪挥手' },
  crouch: { label: '蓄力微蹲' }
};

/**
 * Sculpts the 6L cephalothorax (头胸部): broad, cozy domed pillow with softly flattened front eye plane
 * and gentle organic plush undulation (quiet across the front face so eyes seat crisply).
 */
function buildCarapaceGeometry6L() {
  const geo = new THREE.SphereGeometry(1, 30, 22);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    let x = v.x * 0.218;
    let y = v.y * 0.168;
    let z = v.z * 0.198;

    // Broad cozy front brow & gently flattened ocular wall (front ref!)
    if (v.z > 0.15) {
      const ft = (v.z - 0.15) / 0.85;
      x *= 1.0 + ft * 0.06 * (1.0 - Math.abs(v.y) * 0.45);
      if (v.z > 0.60 && Math.abs(v.y) < 0.60) {
        z -= (v.z - 0.60) * 0.085;
      }
    }

    // Gentle taper toward rear waist meeting the plump abdomen (side ref!)
    if (v.z < -0.1) {
      const bt = (-v.z - 0.1) / 0.9;
      x *= 1.0 - bt * 0.17;
      y *= 1.0 - bt * 0.11;
    }

    // Full fuzzy cheeks & softly flattened underside
    if (v.y < -0.25) {
      y *= 0.82;
    }
    if (v.y < 0.15 && v.y > -0.55 && v.z > -0.2) {
      x *= 1.06;
    }

    // Subtle organic plush contour ripple (calm directly on eye plane)
    const eyeQuiet = v.z > 0.56 && Math.abs(v.y) < 0.36 && Math.abs(v.x) < 0.66 ? 0.10 : 1.0;
    const ripple = (fbm3D(v.x * 4.8 + 1.1, v.y * 4.8 + 2.4, v.z * 4.8 + 0.7, 2) - 0.5) * 0.014 * eyeQuiet;
    x += v.x * ripple;
    y += v.y * ripple;
    z += v.z * ripple;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpts the 6L plump velvety abdomen (腹部): rounded slightly elongated teardrop tucked snugly
 * behind the prosoma (`spider1-by-gemini2.jpeg`).
 */
function buildAbdomenGeometry6L() {
  const geo = new THREE.SphereGeometry(1, 28, 20);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    let x = v.x * 0.228;
    let y = v.y * 0.194;
    let z = v.z * 0.268;

    if (v.z < 0) {
      const rt = -v.z;
      const taper = 1.0 - Math.pow(rt, 1.65) * 0.34;
      x *= taper;
      y *= taper * 0.94 + 0.06;
      y -= rt * rt * 0.018;
    } else {
      const ft = v.z;
      x *= 1.0 - ft * 0.15;
      y *= 1.0 - ft * 0.12;
    }

    if (v.y < -0.3) {
      y *= 0.86;
    }

    const ripple = (fbm3D(v.x * 5.0 + 4.3, v.y * 5.0 + 1.8, v.z * 5.0 + 2.9, 2) - 0.5) * 0.016;
    x += v.x * ripple;
    y += v.y * ripple;
    z += v.z * ripple;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpts an organic tapered emerald chelicera pod (rounded teardrop fang housing).
 */
function buildCheliceraGeometry6L() {
  const geo = new THREE.SphereGeometry(1, 14, 12);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let x = v.x * 0.036;
    let y = v.y * 0.048;
    let z = v.z * 0.034;

    if (v.y < 0) {
      const bt = -v.y;
      x *= 1.0 - bt * 0.34;
      z *= 1.0 - bt * 0.24;
    }
    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single continuous curved plush pedipalp (`TubeGeometry` with variable radius):
 * emerges smoothly from the lower cheek, bends subtly forward at the warm cinnamon patella knee,
 * and sweeps down-and-inward into a plump frosty-white brush framing the emerald chelicerae!
 */
function buildCurvedPedipalpGeometry6L(side) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.0, 0.0),                         // tucked smoothly into lower cheek
    new THREE.Vector3(side * 0.014, -0.018, 0.056),           // warm cinnamon patella knee
    new THREE.Vector3(-side * 0.010, -0.064, 0.084),          // plump fluffy mid-tarsus
    new THREE.Vector3(-side * 0.044, -0.106, 0.072)           // cozy inward-curved snowy tip
  ]);

  const tubularSegs = 16;
  const radialSegs = 10;
  const baseGeo = new THREE.TubeGeometry(curve, tubularSegs, 1.0, radialSegs, false);
  const pos = baseGeo.attributes.position;
  const uv = baseGeo.attributes.uv;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const u = THREE.MathUtils.clamp(uv.getX(i), 0, 1);
    curve.getPointAt(u, center);
    v.fromBufferAttribute(pos, i).sub(center);

    // Taper smoothly at root, plump fluffy mitten along lower half, gently rounded brush tip
    let r = 0.024 + Math.sin(Math.pow(u, 0.72) * Math.PI) * 0.018;
    if (u > 0.72) {
      const tipT = (u - 0.72) / 0.28;
      r *= 1.0 - tipT * tipT * 0.52;
    }
    v.multiplyScalar(r).add(center);
    pos.setXYZ(i, v.x, v.y, v.z);
  }

  baseGeo.computeVertexNormals();
  return baseGeo;
}

/**
 * Builds a plush fuzzy cylindrical limb segment oriented along +X from `0` to `len`
 * with natural muscular mid-swell so leg contours read chunky and organic.
 */
function buildLimbSegmentGeometry(len, rBase, rTip, swellAmp = 0.22, radialSegs = 9) {
  const geo = new THREE.CylinderGeometry(rTip, rBase, len, radialSegs, 3, false);
  geo.rotateZ(-Math.PI * 0.5);
  geo.translate(len * 0.5, 0, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = THREE.MathUtils.clamp(x / len, 0, 1);
    const swell = 1.0 + Math.sin(u * Math.PI) * swellAmp;
    pos.setXYZ(i, x, y * swell, z * swell);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Analytic 2-bone spider leg IK solver (keeps knees arching naturally up-and-out
 * while clamping every tarsus tip flush onto its target ground coordinate).
 */
const _ikDiff = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikSide = new THREE.Vector3();
const _ikBend = new THREE.Vector3();
const _ikUp = new THREE.Vector3(0, 1, 0);
const _ikXAxis = new THREE.Vector3(1, 0, 0);
const _ikSegDir = new THREE.Vector3();

function solveLegIK(hipPos, footPos, len1, len2, kneeOutward, outKnee) {
  _ikDiff.subVectors(footPos, hipPos);
  const rawDist = _ikDiff.length();
  const minDist = Math.abs(len1 - len2) + 0.012;
  const maxDist = len1 + len2 - 0.008;
  const d = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

  if (rawDist > 1e-5) {
    _ikDir.copy(_ikDiff).divideScalar(rawDist);
  } else {
    _ikDir.set(0, -1, 0);
  }

  _ikBend.set(kneeOutward.x, kneeOutward.y, kneeOutward.z).normalize();
  const dot = _ikBend.dot(_ikDir);
  _ikBend.addScaledVector(_ikDir, -dot);
  if (_ikBend.lengthSq() < 1e-5) {
    _ikSide.crossVectors(_ikDir, _ikUp);
    _ikBend.copy(_ikSide.lengthSq() > 1e-5 ? _ikSide : _ikUp);
  }
  _ikBend.normalize();

  const cosA = THREE.MathUtils.clamp((len1 * len1 + d * d - len2 * len2) / (2 * len1 * d), -1, 1);
  const along = len1 * cosA;
  const height = Math.sqrt(Math.max(0, len1 * len1 - along * along));

  outKnee.copy(hipPos).addScaledVector(_ikDir, along).addScaledVector(_ikBend, height);
  return outKnee;
}

function orientSegmentMesh(mesh, startPos, endPos) {
  mesh.position.copy(startPos);
  _ikSegDir.subVectors(endPos, startPos);
  const len = _ikSegDir.length();
  if (len > 1e-5) {
    _ikSegDir.divideScalar(len);
    mesh.quaternion.setFromUnitVectors(_ikXAxis, _ikSegDir);
  }
}

/**
 * Helper to attach concentric 3D pixel-art fur shells directly onto a target base mesh,
 * giving a soft, organic, zero-cactus-card backlit fuzz coat from every 360° angle.
 */
function addFurShells(parentMesh, geo, track, {
  map,
  levels = [0.28, 0.56, 0.84],
  shellLength = 0.028,
  strandDensity = 34.0,
  crownBoost = 0.45,
  eyeMask = false,
  droop = 0.22
}) {
  for (const level of levels) {
    const mat = track(
      createFurShellMaterial6L({
        map,
        shellLevel: level,
        shellLength,
        strandDensity,
        crownBoost,
        eyeMask,
        droop
      })
    );
    const shell = new THREE.Mesh(geo, mat);
    shell.castShadow = false;
    shell.receiveShadow = false;
    parentMesh.add(shell);
  }
}

/**
 * Creates the Hero 6L Jumping Spider ("6L 灰棕翡翠螯幼成体") sculpted from `spider1-by-gemini1.jpeg`
 * (front) and `spider1-by-gemini2.jpeg` (side 3/4):
 * - Standing feet grounded strictly at local `y = 0`, face oriented strictly along `+Z`
 * - Massive protruding liquid-black `oOOo` + `PME/PLE` eyes calibrated below Bloom
 * - Iridescent emerald-jade chelicerae framed by continuous curved snowy-tipped fuzzy pedipalps
 * - 3D multi-shell pixel fur coat wrapping head, abdomen, pedipalps, and banded legs cleanly
 */
export function createProtagonistSpider6L({ scale = 1.0, initialPose = 'idle' } = {}) {
  const pal = SPIDER_6L_PALETTE;
  const group = new THREE.Group();
  group.name = 'ProtagonistSpider6L';
  group.scale.setScalar(scale);

  const disposables = [];
  const track = (item) => {
    disposables.push(item);
    return item;
  };

  // =========================================================================
  // 1. PIXEL TEXTURES & CORE MATERIALS
  // =========================================================================
  const carapaceTex = track(createCarapaceTexture6L(pal));
  const abdomenTex = track(createAbdomenTexture6L(pal));
  const legTex = track(createBandedLegTexture6L(pal));
  const palpTex = track(createPedipalpTexture6L(pal));

  const carapaceMat = track(
    createPixelForestMaterial({
      map: carapaceTex,
      dappleStrength: 0.06,
      celSteps: 4.0,
      rimStrength: 0.22,
      fogScale: 0.20
    })
  );
  const abdomenMat = track(
    createPixelForestMaterial({
      map: abdomenTex,
      dappleStrength: 0.06,
      celSteps: 4.0,
      rimStrength: 0.24,
      fogScale: 0.20
    })
  );
  const legMat = track(
    createPixelForestMaterial({
      map: legTex,
      dappleStrength: 0.05,
      celSteps: 4.0,
      rimStrength: 0.20,
      fogScale: 0.20
    })
  );
  const palpMat = track(
    createPixelForestMaterial({
      map: palpTex,
      dappleStrength: 0.05,
      celSteps: 4.0,
      rimStrength: 0.22,
      fogScale: 0.20
    })
  );
  const darkJointMat = track(
    createPixelForestMaterial({
      color: pal.pawTipColor,
      dappleStrength: 0.04,
      celSteps: 3.0,
      rimStrength: 0.14,
      fogScale: 0.20
    })
  );

  const eyePrimaryMat = track(createObsidianEyeMaterial6L({ isPrimary: true, isLateral: false }));
  const eyeSecondaryMat = track(createObsidianEyeMaterial6L({ isPrimary: false, isLateral: false }));
  const eyeLateralMat = track(createObsidianEyeMaterial6L({ isPrimary: false, isLateral: true }));
  const cheliceraMat = track(createEmeraldCheliceraMaterial6L(pal));

  // =========================================================================
  // 2. BODY HIERARCHY (Prosoma + Eyes + Emerald Chelicerae + Pedipalps + Abdomen)
  // =========================================================================
  const BASE_BODY_Y = 0.205;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'BodyRoot';
  bodyRoot.position.set(0, BASE_BODY_Y, 0.04);
  group.add(bodyRoot);

  // Prosoma / Carapace + 4-Layer Volumetric Pixel Fur Coat
  const carapaceGeo = track(buildCarapaceGeometry6L());
  const carapaceMesh = new THREE.Mesh(carapaceGeo, carapaceMat);
  carapaceMesh.name = 'Carapace6L';
  carapaceMesh.position.set(0, 0, 0.055);
  carapaceMesh.castShadow = true;
  carapaceMesh.receiveShadow = true;
  bodyRoot.add(carapaceMesh);

  addFurShells(carapaceMesh, carapaceGeo, track, {
    map: carapaceTex,
    levels: [0.16, 0.34, 0.52, 0.72, 0.92],
    shellLength: 0.022,
    strandDensity: 28.0,
    crownBoost: 0.32,
    eyeMask: true,
    droop: 0.14
  });

  // 8 Glossy Obsidian Eyes (authentic Salticid ocular layout!)
  const eyeGeo = track(new THREE.SphereGeometry(1, 18, 14));
  function addEye(name, scaleVec, posVec, rotY, rotX, mat) {
    const mesh = new THREE.Mesh(eyeGeo, mat);
    mesh.name = name;
    mesh.scale.set(scaleVec[0], scaleVec[1], scaleVec[2]);
    mesh.position.set(posVec[0], posVec[1], posVec[2]);
    mesh.rotation.set(rotX, rotY, 0);
    bodyRoot.add(mesh);
    return mesh;
  }

  // Pair 1: Giant, soulful, close-set bulging AME marbles (front ref!)
  addEye('EyeAME_L', [0.068, 0.070, 0.058], [-0.070, 0.012, 0.216], -0.10, 0.02, eyePrimaryMat);
  addEye('EyeAME_R', [0.068, 0.070, 0.058], [0.070, 0.012, 0.216], 0.10, 0.02, eyePrimaryMat);

  // Pair 2: Flanking ALE eyes framing the `oOOo` face cleanly
  addEye('EyeALE_L', [0.036, 0.037, 0.031], [-0.156, 0.027, 0.180], -0.46, 0.0, eyeSecondaryMat);
  addEye('EyeALE_R', [0.036, 0.037, 0.031], [0.156, 0.027, 0.180], 0.46, 0.0, eyeSecondaryMat);

  // Pair 3: Tiny authentic PME pinhead eyes along upper temple
  addEye('EyePME_L', [0.012, 0.012, 0.010], [-0.188, 0.068, 0.098], -1.18, 0.0, eyeLateralMat);
  addEye('EyePME_R', [0.012, 0.012, 0.010], [0.188, 0.068, 0.098], 1.18, 0.0, eyeLateralMat);

  // Pair 4: Distinct glossy PLE upper-rear temple eyes seated cleanly on the prosoma (`side ref`!)
  addEye('EyePLE_L', [0.029, 0.029, 0.024], [-0.175, 0.092, 0.028], -1.42, -0.06, eyeLateralMat);
  addEye('EyePLE_R', [0.029, 0.029, 0.024], [0.175, 0.092, 0.028], 1.42, -0.06, eyeLateralMat);

  // Iridescent Emerald-Jade Chelicerae nestled right beneath the big eyes
  const chelGeo = track(buildCheliceraGeometry6L());
  const chelL = new THREE.Mesh(chelGeo, cheliceraMat);
  chelL.name = 'Chelicera_L';
  chelL.position.set(-0.033, -0.086, 0.228);
  chelL.rotation.set(0.20, 0.14, -0.06);
  chelL.castShadow = true;
  bodyRoot.add(chelL);

  const chelR = new THREE.Mesh(chelGeo, cheliceraMat);
  chelR.name = 'Chelicera_R';
  chelR.position.set(0.033, -0.086, 0.228);
  chelR.rotation.set(0.20, -0.14, 0.06);
  chelR.castShadow = true;
  bodyRoot.add(chelR);

  // Continuous Curved Plush Pedipalps with 3D Fur Shells framing the emerald fangs (`front ref`!)
  function buildPedipalp(side) {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'Pedipalp_L' : 'Pedipalp_R';
    pivot.position.set(side * 0.106, -0.044, 0.184);
    bodyRoot.add(pivot);

    const palpGeo = track(buildCurvedPedipalpGeometry6L(side));
    const palpMesh = new THREE.Mesh(palpGeo, palpMat);
    palpMesh.castShadow = true;
    palpMesh.receiveShadow = true;
    pivot.add(palpMesh);

    addFurShells(palpMesh, palpGeo, track, {
      map: palpTex,
      levels: [0.28, 0.60, 0.90],
      shellLength: 0.014,
      strandDensity: 36.0,
      crownBoost: 0.12,
      eyeMask: false,
      droop: 0.16
    });

    return pivot;
  }

  const pedipalpL = buildPedipalp(-1);
  const pedipalpR = buildPedipalp(1);

  // Subtle dark pedicel connector bridging prosoma and abdomen cleanly
  const pedicelGeo = track(new THREE.SphereGeometry(0.056, 10, 8));
  const pedicelMesh = new THREE.Mesh(pedicelGeo, darkJointMat);
  pedicelMesh.position.set(0, -0.012, -0.105);
  bodyRoot.add(pedicelMesh);

  // Plump Velvety Abdomen + 4-Layer Volumetric Pixel Fur Coat
  const abdomenRoot = new THREE.Group();
  abdomenRoot.name = 'AbdomenRoot';
  abdomenRoot.position.set(0, -0.008, -0.115);
  abdomenRoot.rotation.x = -0.11;
  bodyRoot.add(abdomenRoot);

  const abdomenGeo = track(buildAbdomenGeometry6L());
  const abdomenMesh = new THREE.Mesh(abdomenGeo, abdomenMat);
  abdomenMesh.name = 'Abdomen6L';
  abdomenMesh.position.set(0, 0.006, -0.215);
  abdomenMesh.castShadow = true;
  abdomenMesh.receiveShadow = true;
  abdomenRoot.add(abdomenMesh);

  addFurShells(abdomenMesh, abdomenGeo, track, {
    map: abdomenTex,
    levels: [0.16, 0.34, 0.52, 0.72, 0.92],
    shellLength: 0.025,
    strandDensity: 27.0,
    crownBoost: 0.28,
    eyeMask: false,
    droop: 0.16
  });

  // Tiny tucked rear spinnerets at lower abdomen tip
  const spinGeo = track(new THREE.ConeGeometry(0.017, 0.040, 6));
  spinGeo.rotateX(-Math.PI * 0.55);
  for (const s of [-1, 1]) {
    const sp = new THREE.Mesh(spinGeo, darkJointMat);
    sp.position.set(s * 0.023, -0.042, -0.468);
    abdomenRoot.add(sp);
  }

  // =========================================================================
  // 3. EIGHT COZY NATURAL-ARCHING BANDED FUZZY LEGS (Analytic 2-Bone IK, y = 0)
  // =========================================================================
  const legSpecs = [
    // Pair I (Front display arms: sturdy & hugging cheeks cleanly like front ref!)
    { id: 'L1', side: -1, pair: 0, hip: [-0.140, -0.056, 0.140], foot: [-0.218, 0.0, 0.335], l1: 0.222, l2: 0.252, r1: 0.043, r2: 0.031, bend: [-0.48, 0.92, 0.28] },
    { id: 'R1', side: 1, pair: 0, hip: [0.140, -0.056, 0.140], foot: [0.218, 0.0, 0.335], l1: 0.222, l2: 0.252, r1: 0.043, r2: 0.031, bend: [0.48, 0.92, 0.28] },
    // Pair II (Front-lateral brace tucked cozily beside Pair I)
    { id: 'L2', side: -1, pair: 1, hip: [-0.162, -0.060, 0.062], foot: [-0.322, 0.0, 0.148], l1: 0.212, l2: 0.244, r1: 0.038, r2: 0.027, bend: [-0.58, 0.90, 0.10] },
    { id: 'R2', side: 1, pair: 1, hip: [0.162, -0.060, 0.062], foot: [0.322, 0.0, 0.148], l1: 0.212, l2: 0.244, r1: 0.038, r2: 0.027, bend: [0.58, 0.90, 0.10] },
    // Pair III (Rear-lateral stability)
    { id: 'L3', side: -1, pair: 2, hip: [-0.160, -0.062, -0.020], foot: [-0.335, 0.0, -0.075], l1: 0.210, l2: 0.240, r1: 0.037, r2: 0.026, bend: [-0.58, 0.90, -0.14] },
    { id: 'R3', side: 1, pair: 2, hip: [0.160, -0.062, -0.020], foot: [0.335, 0.0, -0.075], l1: 0.210, l2: 0.240, r1: 0.037, r2: 0.026, bend: [0.58, 0.90, -0.14] },
    // Pair IV (Athletic longer rear jumping legs sweeping gracefully backward like side ref!)
    { id: 'L4', side: -1, pair: 3, hip: [-0.138, -0.060, -0.090], foot: [-0.268, 0.0, -0.345], l1: 0.256, l2: 0.294, r1: 0.040, r2: 0.027, bend: [-0.42, 0.92, -0.42] },
    { id: 'R4', side: 1, pair: 3, hip: [0.138, -0.060, -0.090], foot: [0.268, 0.0, -0.345], l1: 0.256, l2: 0.294, r1: 0.040, r2: 0.027, bend: [0.42, 0.92, -0.42] }
  ];

  const kneeCapGeo = track(new THREE.SphereGeometry(1, 10, 8));
  const pawTipGeo = track(new THREE.ConeGeometry(0.018, 0.044, 7));
  pawTipGeo.rotateZ(-Math.PI * 0.5);
  pawTipGeo.translate(-0.020, 0, 0);

  const legsRoot = new THREE.Group();
  legsRoot.name = 'LegsRoot';
  group.add(legsRoot);

  const legs = legSpecs.map((spec) => {
    const upperGeo = track(buildLimbSegmentGeometry(spec.l1, spec.r1 * 0.86, spec.r1 * 0.78, 0.24, 9));
    const lowerGeo = track(buildLimbSegmentGeometry(spec.l2, spec.r2 * 0.90, spec.r2 * 0.44, 0.14, 9));

    const upperMesh = new THREE.Mesh(upperGeo, legMat);
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    legsRoot.add(upperMesh);

    const lowerMesh = new THREE.Mesh(lowerGeo, legMat);
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;
    legsRoot.add(lowerMesh);

    // Tight 2-layer plush leg fur shells give authentic fuzzy spider legs with zero floating stray pixels
    addFurShells(upperMesh, upperGeo, track, {
      map: legTex,
      levels: [0.38, 0.78],
      shellLength: 0.010,
      strandDensity: 40.0,
      crownBoost: 0.10,
      eyeMask: false,
      droop: 0.08
    });
    addFurShells(lowerMesh, lowerGeo, track, {
      map: legTex,
      levels: [0.42, 0.80],
      shellLength: 0.008,
      strandDensity: 44.0,
      crownBoost: 0.08,
      eyeMask: false,
      droop: 0.06
    });

    const kneeMesh = new THREE.Mesh(kneeCapGeo, legMat);
    kneeMesh.scale.setScalar(spec.r1 * 0.80);
    kneeMesh.castShadow = true;
    legsRoot.add(kneeMesh);

    const pawMesh = new THREE.Mesh(pawTipGeo, darkJointMat);
    legsRoot.add(pawMesh);

    return {
      spec,
      hipLocal: new THREE.Vector3(...spec.hip),
      hipWorld: new THREE.Vector3(),
      restFoot: new THREE.Vector3(...spec.foot),
      targetFoot: new THREE.Vector3(...spec.foot),
      kneePos: new THREE.Vector3(),
      bendDir: new THREE.Vector3(...spec.bend),
      upperMesh,
      lowerMesh,
      kneeMesh,
      pawMesh
    };
  });

  // =========================================================================
  // 4. LIVING POSE & ANIMATION CONTROLLER
  // =========================================================================
  let currentPose = PROTAGONIST_POSES[initialPose] ? initialPose : 'idle';
  const poseBlend = {
    bodyY: BASE_BODY_Y,
    bodyZ: 0.04,
    pitch: 0,
    roll: 0,
    yaw: 0,
    abdPitch: -0.11,
    waveMix: 0,
    crouchMix: 0
  };

  function updateRig(dt, elapsed) {
    let wantY = BASE_BODY_Y;
    let wantZ = 0.04;
    let wantPitch = 0.0;
    let wantRoll = 0.0;
    let wantYaw = 0.0;
    let wantAbdPitch = -0.11;
    let wantWave = 0.0;
    let wantCrouch = 0.0;

    const breath = Math.sin(elapsed * 2.4);

    if (currentPose === 'idle') {
      wantY = BASE_BODY_Y + breath * 0.005;
      wantPitch = Math.sin(elapsed * 1.1) * 0.022;
      wantRoll = Math.sin(elapsed * 0.72) * 0.028;
      wantAbdPitch = -0.11 + breath * 0.025;
    } else if (currentPose === 'curious') {
      wantY = BASE_BODY_Y + 0.020 + breath * 0.004;
      wantPitch = -0.15 + Math.sin(elapsed * 1.6) * 0.022;
      wantRoll = 0.24 + Math.sin(elapsed * 1.2) * 0.032;
      wantYaw = 0.07;
      wantAbdPitch = -0.05 + breath * 0.02;
    } else if (currentPose === 'wave') {
      wantY = BASE_BODY_Y + 0.024 + breath * 0.005;
      wantPitch = -0.13;
      wantRoll = -0.10 + Math.sin(elapsed * 4.5) * 0.04;
      wantAbdPitch = -0.16;
      wantWave = 1.0;
    } else if (currentPose === 'crouch') {
      wantY = BASE_BODY_Y - 0.048 + Math.sin(elapsed * 5.0) * 0.003;
      wantZ = 0.025;
      wantPitch = 0.13;
      wantAbdPitch = -0.02;
      wantCrouch = 1.0;
    }

    const k = 1.0 - Math.exp(-Math.min(0.05, dt) * 8.5);
    poseBlend.bodyY += (wantY - poseBlend.bodyY) * k;
    poseBlend.bodyZ += (wantZ - poseBlend.bodyZ) * k;
    poseBlend.pitch += (wantPitch - poseBlend.pitch) * k;
    poseBlend.roll += (wantRoll - poseBlend.roll) * k;
    poseBlend.yaw += (wantYaw - poseBlend.yaw) * k;
    poseBlend.abdPitch += (wantAbdPitch - poseBlend.abdPitch) * k;
    poseBlend.waveMix += (wantWave - poseBlend.waveMix) * k;
    poseBlend.crouchMix += (wantCrouch - poseBlend.crouchMix) * k;

    bodyRoot.position.set(0, poseBlend.bodyY, poseBlend.bodyZ);
    bodyRoot.rotation.set(poseBlend.pitch, poseBlend.yaw, poseBlend.roll);

    const abdSwell = 1.0 + breath * 0.016;
    abdomenRoot.rotation.x = poseBlend.abdPitch;
    abdomenMesh.scale.set(abdSwell, 1.0 + breath * 0.012, 1.0 - breath * 0.01);

    const palpA = Math.sin(elapsed * 3.1) * 0.08 + Math.sin(elapsed * 6.8) * 0.025;
    const palpB = Math.sin(elapsed * 3.1 + 1.45) * 0.08 + Math.cos(elapsed * 6.2) * 0.025;
    const curiousLift = currentPose === 'curious' ? -0.14 : 0.0;
    pedipalpL.rotation.set(palpA + curiousLift, 0, Math.abs(palpA) * 0.25);
    pedipalpR.rotation.set(palpB + curiousLift, 0, -Math.abs(palpB) * 0.25);

    const gazeX = Math.sin(elapsed * 0.9) * 0.24 + (currentPose === 'curious' ? 0.34 : 0);
    const gazeY = Math.cos(elapsed * 0.65) * 0.16;
    eyePrimaryMat.uniforms.uGazeOffset.value.set(gazeX, gazeY);
    eyeSecondaryMat.uniforms.uGazeOffset.value.set(gazeX * 0.8, gazeY * 0.8);

    bodyRoot.updateMatrix();

    for (const leg of legs) {
      leg.hipWorld.copy(leg.hipLocal).applyMatrix4(bodyRoot.matrix);
      leg.targetFoot.copy(leg.restFoot);

      if (poseBlend.crouchMix > 0.001) {
        leg.targetFoot.x *= 1.0 + poseBlend.crouchMix * 0.07;
        leg.targetFoot.z += poseBlend.crouchMix * (leg.spec.pair === 0 ? 0.022 : -0.02);
      }

      if (leg.spec.id === 'R1' && poseBlend.waveMix > 0.001) {
        const w = poseBlend.waveMix;
        const swingX = Math.sin(elapsed * 7.2) * 0.09;
        const swingY = Math.cos(elapsed * 7.2) * 0.04;
        leg.targetFoot.x = THREE.MathUtils.lerp(leg.targetFoot.x, 0.27 + swingX, w);
        leg.targetFoot.y = THREE.MathUtils.lerp(0.0, 0.32 + swingY, w);
        leg.targetFoot.z = THREE.MathUtils.lerp(leg.targetFoot.z, 0.35, w);
      }

      const footYOffset = leg.spec.id === 'R1' && poseBlend.waveMix > 0.05 ? 0.0 : 0.011;
      leg.targetFoot.y += footYOffset;

      solveLegIK(leg.hipWorld, leg.targetFoot, leg.spec.l1, leg.spec.l2, leg.bendDir, leg.kneePos);

      orientSegmentMesh(leg.upperMesh, leg.hipWorld, leg.kneePos);
      orientSegmentMesh(leg.lowerMesh, leg.kneePos, leg.targetFoot);
      leg.kneeMesh.position.copy(leg.kneePos);

      orientSegmentMesh(leg.pawMesh, leg.kneePos, leg.targetFoot);
      leg.pawMesh.position.copy(leg.targetFoot);
    }
  }

  updateRig(1.0, 0.0);

  return {
    group,
    getPose() {
      return currentPose;
    },
    setPose(poseId) {
      if (PROTAGONIST_POSES[poseId]) {
        currentPose = poseId;
      }
      return currentPose;
    },
    update(dt, elapsed) {
      updateRig(dt, elapsed);
    },
    dispose() {
      for (const item of disposables) item.dispose();
    }
  };
}
