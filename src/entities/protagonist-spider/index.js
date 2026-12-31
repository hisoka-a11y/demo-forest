import * as THREE from 'three';
import { createPixelForestMaterial } from '../../art/forestMaterial.js';
import { SPIDER_6L_PALETTE } from './palette6L.js';
import {
  createCarapaceTexture6L,
  createAbdomenTexture6L,
  createBandedLegTexture6L,
  createPedipalpTexture6L
} from './textures6L.js';
import {
  createObsidianEyeMaterial6L,
  createEyeRimMaterial6L,
  createEmeraldCheliceraMaterial6L,
  createFurShellMaterial6L
} from './materials6L.js';

export const PROTAGONIST_POSES = {
  idle: { label: '呼吸待机' },
  curious: { label: '好奇歪头' },
  wave: { label: '举手' },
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

    // Cute pass V3.1: chubby baby-bun head (wider cheeks than height, H/W ≈ 0.85) so the brow
    // looks like a soft steamed-bun fluffball rather than a flat lid OR a tall egghead beanie.
    let x = v.x * 0.224;
    let y = v.y * 0.190;
    let z = v.z * 0.200;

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
    if (v.y < 0.15 && v.y > -0.58 && v.z > -0.2) {
      x *= 1.08;
    }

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

    // Cute pass V3.1: compact round berry abdomen slightly narrower than the chubby head (baby neoteny!)
    let x = v.x * 0.196;
    let y = v.y * 0.172;
    let z = v.z * 0.222;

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
    // Cute pass V3.1: petite fang pods (quiet emerald accent tucked behind pedipalp mittens)
    let x = v.x * 0.024;
    let y = v.y * 0.030;
    let z = v.z * 0.022;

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
  // Snug cheek-hugging teardrop muffs that blend organically into the snowy moustache
  // framing the petite emerald chelicerae without jutting forward like loose tubes.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.0, 0.0),                         // tucked smoothly into lower cheek
    new THREE.Vector3(side * 0.008, -0.014, 0.036),           // soft cheek shoulder swell
    new THREE.Vector3(-side * 0.020, -0.054, 0.054),          // fluffy mid-muff curving inward
    new THREE.Vector3(-side * 0.056, -0.090, 0.044)           // cozy inward-folded kitten-muff tip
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

    // Fuller fluffy cheek muff gently tapering toward the inward mitten brush tip
    let r = 0.026 + Math.sin(Math.pow(u, 0.80) * Math.PI) * 0.020;
    if (u > 0.68) {
      const tipT = (u - 0.68) / 0.32;
      r *= 1.0 - tipT * tipT * 0.56;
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
      dappleStrength: 0.0,
      celSteps: 4.0,
      rimStrength: 0.08,
      fogScale: 0.20
    })
  );
  const abdomenMat = track(
    createPixelForestMaterial({
      map: abdomenTex,
      dappleStrength: 0.0,
      celSteps: 4.0,
      rimStrength: 0.10,
      fogScale: 0.20
    })
  );
  const legMat = track(
    createPixelForestMaterial({
      map: legTex,
      dappleStrength: 0.0,
      celSteps: 4.0,
      rimStrength: 0.05,
      fogScale: 0.20
    })
  );
  const legJointLightMat = track(
    createPixelForestMaterial({
      color: pal.legFrost[2],
      dappleStrength: 0.0,
      celSteps: 4.0,
      rimStrength: 0.05,
      fogScale: 0.20
    })
  );
  const palpMat = track(
    createPixelForestMaterial({
      map: palpTex,
      dappleStrength: 0.0,
      celSteps: 4.0,
      rimStrength: 0.10,
      fogScale: 0.20
    })
  );
  const darkJointMat = track(
    createPixelForestMaterial({
      color: pal.pawTipColor,
      dappleStrength: 0.0,
      celSteps: 3.0,
      rimStrength: 0.05,
      fogScale: 0.20
    })
  );

  const eyePrimaryMat = track(createObsidianEyeMaterial6L({ isPrimary: true, isLateral: false }));
  const eyeSecondaryMat = track(createObsidianEyeMaterial6L({ isPrimary: false, isLateral: false }));
  const eyeLateralMat = track(createObsidianEyeMaterial6L({ isPrimary: false, isLateral: true }));
  const eyeRimPrimaryMat = track(
    createEyeRimMaterial6L(pal, {
      baseColor: pal.faceFrost[2],
      minFloor: 0.44,
      maxLum: 0.36,
      frontClipZ: 0.24
    })
  );
  const eyeRimLateralMat = track(
    createEyeRimMaterial6L(pal, {
      baseColor: pal.faceFrost[1],
      minFloor: 0.32,
      maxLum: 0.24,
      frontClipZ: 0.08
    })
  );
  const cheliceraMat = track(createEmeraldCheliceraMaterial6L(pal));

  // =========================================================================
  // 2. BODY HIERARCHY (Prosoma + Eyes + Emerald Chelicerae + Pedipalps + Abdomen)
  // =========================================================================
  const BASE_BODY_Y = 0.176;
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'BodyRoot';
  bodyRoot.position.set(0, BASE_BODY_Y, 0.035);
  group.add(bodyRoot);

  // Prosoma / Carapace + Calm 3-Layer Silhouette Fur Halo (zero cauliflower surface pitting!)
  const carapaceGeo = track(buildCarapaceGeometry6L());
  const carapaceMesh = new THREE.Mesh(carapaceGeo, carapaceMat);
  carapaceMesh.name = 'Carapace6L';
  carapaceMesh.position.set(0, 0, 0.055);
  carapaceMesh.castShadow = true;
  carapaceMesh.receiveShadow = true;
  bodyRoot.add(carapaceMesh);

  // Snug 1-layer chunky scalloped wool contour shell (clean continuous plush dome, zero pebble bumps or 1px dust)
  addFurShells(carapaceMesh, carapaceGeo, track, {
    map: carapaceTex,
    levels: [0.62],
    shellLength: 0.010,
    strandDensity: 8.5,
    crownBoost: 0.20,
    eyeMask: true,
    droop: 0.04
  });

  // 8 Glossy Obsidian Eyes + 1-Pixel Light Plush Eyelid Socket Outlines!
  const eyeGeo = track(new THREE.SphereGeometry(1, 18, 14));
  function addEye(
    name,
    scaleVec,
    posVec,
    rotY,
    rotX,
    mat,
    { rimExpand = 0.14, rimRecess = 0.008, rimMat = eyeRimPrimaryMat } = {}
  ) {
    const holder = new THREE.Group();
    holder.name = name;
    holder.position.set(posVec[0], posVec[1], posVec[2]);
    holder.rotation.set(rotX, rotY, 0);
    bodyRoot.add(holder);

    const mesh = new THREE.Mesh(eyeGeo, mat);
    mesh.scale.set(scaleVec[0], scaleVec[1], scaleVec[2]);
    holder.add(mesh);

    if (rimExpand > 0) {
      const rim = new THREE.Mesh(eyeGeo, rimMat);
      rim.scale.set(
        scaleVec[0] * (1.0 + rimExpand),
        scaleVec[1] * (1.0 + rimExpand),
        scaleVec[2] * 0.86
      );
      rim.position.set(0, 0, -rimRecess);
      holder.add(rim);
    }

    return mesh;
  }

  // Non-overlapping `o O O o` layout so every eye has its own clean 1px light plush fur separation!
  addEye('EyeAME_L', [0.067, 0.069, 0.056], [-0.075, 0.024, 0.216], -0.09, 0.02, eyePrimaryMat, {
    rimExpand: 0.13,
    rimRecess: 0.010,
    rimMat: eyeRimPrimaryMat
  });
  addEye('EyeAME_R', [0.067, 0.069, 0.056], [0.075, 0.024, 0.216], 0.09, 0.02, eyePrimaryMat, {
    rimExpand: 0.13,
    rimRecess: 0.010,
    rimMat: eyeRimPrimaryMat
  });

  // Pair 2: Flanking ALE eyes use a softer, deeply recessed socket collar so far-side silhouette stays clean
  addEye('EyeALE_L', [0.034, 0.035, 0.030], [-0.182, 0.036, 0.166], -0.48, 0.0, eyeSecondaryMat, {
    rimExpand: 0.09,
    rimRecess: 0.011,
    rimMat: eyeRimLateralMat
  });
  addEye('EyeALE_R', [0.034, 0.035, 0.030], [0.182, 0.036, 0.166], 0.48, 0.0, eyeSecondaryMat, {
    rimExpand: 0.09,
    rimRecess: 0.011,
    rimMat: eyeRimLateralMat
  });

  // (Sub-2px vestigial PME pinheads intentionally omitted per 3x pixel de-noising budget!)

  // Pair 3: Glossy PLE upper-rear temple eyes nestled snugly into temple fur (zero 3/4 silhouette protrusion)
  addEye('EyePLE_L', [0.027, 0.027, 0.022], [-0.168, 0.098, 0.024], -1.42, -0.06, eyeLateralMat, {
    rimExpand: 0
  });
  addEye('EyePLE_R', [0.027, 0.027, 0.022], [0.168, 0.098, 0.024], 1.42, -0.06, eyeLateralMat, {
    rimExpand: 0
  });

  // Quiet Deep-Jade Chelicerae tucked modestly beneath the snowy moustache
  const chelGeo = track(buildCheliceraGeometry6L());
  const chelL = new THREE.Mesh(chelGeo, cheliceraMat);
  chelL.name = 'Chelicera_L';
  chelL.position.set(-0.024, -0.106, 0.196);
  chelL.rotation.set(0.18, 0.12, -0.05);
  chelL.castShadow = true;
  bodyRoot.add(chelL);

  const chelR = new THREE.Mesh(chelGeo, cheliceraMat);
  chelR.name = 'Chelicera_R';
  chelR.position.set(0.024, -0.106, 0.196);
  chelR.rotation.set(0.18, -0.12, 0.05);
  chelR.castShadow = true;
  bodyRoot.add(chelR);

  // Continuous Curved Plush Pedipalps folding inward ("揣手手") hugging the snowy cheeks beside chelicerae
  function buildPedipalp(side) {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'Pedipalp_L' : 'Pedipalp_R';
    pivot.position.set(side * 0.092, -0.050, 0.174);
    bodyRoot.add(pivot);

    const palpGeo = track(buildCurvedPedipalpGeometry6L(side));
    const palpMesh = new THREE.Mesh(palpGeo, palpMat);
    palpMesh.castShadow = true;
    palpMesh.receiveShadow = true;
    pivot.add(palpMesh);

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
  abdomenMesh.position.set(0, 0.008, -0.158);
  abdomenMesh.castShadow = true;
  abdomenMesh.receiveShadow = true;
  abdomenRoot.add(abdomenMesh);

  addFurShells(abdomenMesh, abdomenGeo, track, {
    map: abdomenTex,
    levels: [0.64],
    shellLength: 0.011,
    strandDensity: 9.0,
    crownBoost: 0.22,
    eyeMask: false,
    droop: 0.05
  });

  // Tiny tucked rear spinnerets at lower abdomen tip
  const spinGeo = track(new THREE.ConeGeometry(0.016, 0.036, 6));
  spinGeo.rotateX(-Math.PI * 0.55);
  for (const s of [-1, 1]) {
    const sp = new THREE.Mesh(spinGeo, darkJointMat);
    sp.position.set(s * 0.020, -0.034, -0.370);
    abdomenRoot.add(sp);
  }

  // =========================================================================
  // 3. EIGHT SHORT, CHUBBY, COMPACTLY-TUCKED LEGS (Analytic 2-Bone IK, y = 0)
  // =========================================================================
  // Cute pass V3.1:
  // - Feet tucked cozily close to the body ("脚收到身体附近", gently curved inward like puppy paws)
  //   instead of sprawling out to the turntable rim like a crab.
  // - Knees stay low (below eye center y ≈ 0.20 in front view, zero menacing "leg cage").
  // - Plump, near-uniform segment thickness + rounded dark bean paws + zero noisy leg fur dots.
  const legSpecs = [
    // Pair I (Cozy front puppy paws tucked right below the outer cheeks)
    { id: 'L1', side: -1, pair: 0, hip: [-0.136, -0.052, 0.136], foot: [-0.205, 0.0, 0.315], l1: 0.156, l2: 0.172, r1: 0.049, r2: 0.043, bend: [-0.72, 0.52, 0.28] },
    { id: 'R1', side: 1, pair: 0, hip: [0.136, -0.052, 0.136], foot: [0.205, 0.0, 0.315], l1: 0.156, l2: 0.172, r1: 0.049, r2: 0.043, bend: [0.72, 0.52, 0.28] },
    // Pair II (Snug front-lateral paws)
    { id: 'L2', side: -1, pair: 1, hip: [-0.158, -0.056, 0.058], foot: [-0.295, 0.0, 0.168], l1: 0.154, l2: 0.170, r1: 0.044, r2: 0.039, bend: [-0.78, 0.48, 0.10] },
    { id: 'R2', side: 1, pair: 1, hip: [0.158, -0.056, 0.058], foot: [0.295, 0.0, 0.168], l1: 0.154, l2: 0.170, r1: 0.044, r2: 0.039, bend: [0.78, 0.48, 0.10] },
    // Pair III (Compact mid-rear paws)
    { id: 'L3', side: -1, pair: 2, hip: [-0.156, -0.058, -0.022], foot: [-0.298, 0.0, -0.078], l1: 0.154, l2: 0.170, r1: 0.043, r2: 0.038, bend: [-0.78, 0.48, -0.12] },
    { id: 'R3', side: 1, pair: 2, hip: [0.156, -0.058, -0.022], foot: [0.298, 0.0, -0.078], l1: 0.154, l2: 0.170, r1: 0.043, r2: 0.038, bend: [0.78, 0.48, -0.12] },
    // Pair IV (Cozy rear jumping legs)
    { id: 'L4', side: -1, pair: 3, hip: [-0.134, -0.056, -0.088], foot: [-0.242, 0.0, -0.295], l1: 0.180, l2: 0.198, r1: 0.045, r2: 0.039, bend: [-0.62, 0.54, -0.42] },
    { id: 'R4', side: 1, pair: 3, hip: [0.134, -0.056, -0.088], foot: [0.242, 0.0, -0.295], l1: 0.180, l2: 0.198, r1: 0.045, r2: 0.039, bend: [0.62, 0.54, -0.42] }
  ];

  const kneeCapGeo = track(new THREE.SphereGeometry(1, 10, 8));
  // Blunt rounded "bean" paws instead of pointed claw cones
  const pawTipGeo = track(new THREE.SphereGeometry(1, 10, 8));

  const legsRoot = new THREE.Group();
  legsRoot.name = 'LegsRoot';
  group.add(legsRoot);

  const legs = legSpecs.map((spec) => {
    // Soft plush barrel taper (slightly fuller cozy thigh, gently tapered fuzzy shin into dark bean paw)
    const upperGeo = track(buildLimbSegmentGeometry(spec.l1, spec.r1 * 1.04, spec.r1 * 0.88, 0.24, 9));
    const lowerGeo = track(buildLimbSegmentGeometry(spec.l2, spec.r2 * 0.98, spec.r2 * 0.78, 0.18, 9));

    const upperMesh = new THREE.Mesh(upperGeo, legMat);
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;
    legsRoot.add(upperMesh);

    const lowerMesh = new THREE.Mesh(lowerGeo, legMat);
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;
    legsRoot.add(lowerMesh);

    const kneeMesh = new THREE.Mesh(kneeCapGeo, legJointLightMat);
    kneeMesh.scale.setScalar(spec.r1 * 0.94);
    kneeMesh.castShadow = true;
    legsRoot.add(kneeMesh);

    const pawR = spec.r2 * 0.90;
    const pawMesh = new THREE.Mesh(pawTipGeo, darkJointMat);
    pawMesh.scale.set(pawR * 1.15, pawR * 0.85, pawR * 1.15);
    pawMesh.castShadow = true;
    legsRoot.add(pawMesh);

    return {
      spec,
      pawR,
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
  // 4. LIVING POSE & LOCOMOTION CONTROLLER (Calm Idle + Tetrapod Scurry + Coiled Jump)
  // =========================================================================
  let currentPose = PROTAGONIST_POSES[initialPose] ? initialPose : 'idle';
  const locomotion = {
    mode: 'idle', // 'idle' | 'walk' | 'charge' | 'airborne' | 'land'
    speed: 0,
    turnHint: 0,
    chargePitch: 0,
    airProgress: 0,
    walkPhase: 0,
    walkAmp: 0,
    airAmp: 0
  };
  const poseBlend = {
    bodyY: BASE_BODY_Y,
    bodyZ: 0.035,
    pitch: 0,
    roll: 0,
    yaw: 0,
    abdPitch: -0.11,
    waveMix: 0,
    crouchMix: 0,
    squashY: 1.0,
    stretchZ: 1.0
  };
  const _restUpperDir = new THREE.Vector3();
  const _restLowerDir = new THREE.Vector3();
  const _raisedUpperDir = new THREE.Vector3(0.755, 0.455, 0.472).normalize();
  const _raisedLowerDir = new THREE.Vector3(0.31, 0.93, 0.19).normalize();
  const _qLiftUpper = new THREE.Quaternion();
  const _qLiftLower = new THREE.Quaternion();
  const _qIdentity = new THREE.Quaternion();
  const _qStep = new THREE.Quaternion();
  const _curDir = new THREE.Vector3();
  const _tmpBend = new THREE.Vector3();
  // Damped spring velocities give soft plush bounce on pose transitions, curious tilts, & landings
  const springVel = {
    bodyY: 0,
    pitch: 0,
    roll: 0,
    yaw: 0,
    abdPitch: 0,
    squashY: 0,
    stretchZ: 0
  };

  function stepSpring(key, target, dt, stiffness = 42.0, damping = 8.4) {
    const force = (target - poseBlend[key]) * stiffness;
    springVel[key] = (springVel[key] + force * dt) * Math.exp(-damping * dt);
    poseBlend[key] += springVel[key] * dt;
  }

  function updateRig(dt, elapsed) {
    const safeDt = Math.min(0.05, Math.max(0.0001, dt));

    const locoMode = locomotion.mode;
    const isMovingLoco = locoMode !== 'idle';
    const wantWalkAmp = locoMode === 'walk' ? THREE.MathUtils.clamp(locomotion.speed, 0, 1.2) : 0;
    const wantAirAmp = locoMode === 'airborne' ? 1.0 : 0.0;

    if (dt >= 0.5) {
      locomotion.walkAmp = wantWalkAmp;
      locomotion.airAmp = wantAirAmp;
    } else {
      const wk = 1.0 - Math.exp(-safeDt * 14.0);
      locomotion.walkAmp += (wantWalkAmp - locomotion.walkAmp) * wk;
      // Snappy entry/exit on airAmp so fast ~0.22s hydraulic leaps hit full extension immediately
      const airRate = wantAirAmp > locomotion.airAmp ? 42.0 : 28.0;
      const ak = 1.0 - Math.exp(-safeDt * airRate);
      locomotion.airAmp += (wantAirAmp - locomotion.airAmp) * ak;
      if (locomotion.walkAmp > 0.01) {
        locomotion.walkPhase += safeDt * (9.5 + locomotion.walkAmp * 11.5);
      }
    }

    let wantY = BASE_BODY_Y;
    let wantZ = 0.035;
    let wantPitch = 0.0;
    let wantRoll = 0.0;
    let wantYaw = 0.0;
    let wantAbdPitch = -0.11;
    let wantWave = 0.0;
    let wantCrouch = 0.0;
    let wantSquashY = 1.0;
    let wantStretchZ = 1.0;

    // Slow, cozy ~4.4s breathing rhythm with soft inhale-pause-exhale phrasing
    const breathPhase = elapsed * 1.42;
    const breath = Math.sin(breathPhase) + 0.16 * Math.sin(breathPhase * 2.0 - 0.65);

    // Periodic curious head-tilt during idle (alternates left/right every ~7s, holding gently)
    const tiltCycle = (elapsed % 14.0) / 14.0;
    let idleTilt = 0.0;
    let idleLookUp = 0.0;
    if (!isMovingLoco && currentPose === 'idle') {
      if (tiltCycle > 0.18 && tiltCycle < 0.38) {
        const u = (tiltCycle - 0.18) / 0.20;
        const bell = Math.sin(u * Math.PI);
        idleTilt = Math.pow(bell, 0.75) * 0.165;
        idleLookUp = -Math.pow(bell, 0.75) * 0.055;
      } else if (tiltCycle > 0.64 && tiltCycle < 0.84) {
        const u = (tiltCycle - 0.64) / 0.20;
        const bell = Math.sin(u * Math.PI);
        idleTilt = -Math.pow(bell, 0.75) * 0.145;
        idleLookUp = -Math.pow(bell, 0.75) * 0.045;
      }
    }

    if (locoMode === 'walk') {
      // Crisp, lively jumping-spider tetrapod scurry with subtle joyful body bounce
      const amp = locomotion.walkAmp;
      const bob = Math.abs(Math.sin(locomotion.walkPhase)) * 0.009 * amp;
      wantY = BASE_BODY_Y + 0.004 * amp + bob;
      wantZ = 0.040;
      wantPitch = 0.042 * amp;
      wantRoll = Math.sin(locomotion.walkPhase) * 0.036 * amp - locomotion.turnHint * 0.10;
      wantYaw = locomotion.turnHint * 0.14;
      wantAbdPitch = -0.07 + bob * 1.4;
      wantSquashY = 1.0 + Math.sin(locomotion.walkPhase * 2.0) * 0.018 * amp;
    } else if (locoMode === 'charge') {
      // Iconic pre-jump coiled anticipation: hunkers low, shifts weight slightly back, locks eyes on target
      wantY = BASE_BODY_Y - 0.050;
      wantZ = 0.014;
      wantPitch = -0.06 + THREE.MathUtils.clamp(locomotion.chargePitch, -0.30, 0.16);
      wantRoll = 0.0;
      wantYaw = 0.0;
      wantAbdPitch = 0.06;
      wantCrouch = 1.0;
      wantSquashY = 0.87;
      wantStretchZ = 0.94;
    } else if (locoMode === 'airborne') {
      // Authentic jumping-spider hydraulic leap (calibrated to video-spider-jump.mp4):
      // crisp nose-up takeoff -> level horizontal glide across apex -> gentle level touchdown
      const p = THREE.MathUtils.clamp(locomotion.airProgress, 0, 1);
      const launchBell = THREE.MathUtils.smoothstep(p, 0.0, 0.18) * (1.0 - THREE.MathUtils.smoothstep(p, 0.42, 0.84));
      wantY = BASE_BODY_Y + 0.018 * launchBell;
      wantZ = 0.046;
      wantPitch = -0.27 * launchBell + 0.09 * THREE.MathUtils.smoothstep(p, 0.56, 1.0);
      wantRoll = 0.0;
      wantYaw = 0.0;
      wantAbdPitch = 0.12 * launchBell - 0.08 * THREE.MathUtils.smoothstep(p, 0.52, 1.0);
      wantSquashY = 1.0 - 0.04 * launchBell;
      wantStretchZ = 1.0 + 0.08 * launchBell;
    } else if (locoMode === 'land') {
      // Snappy plush 8-paw touchdown cushion rebounding cleanly via spring
      wantY = BASE_BODY_Y - 0.038;
      wantZ = 0.038;
      wantPitch = 0.07;
      wantAbdPitch = -0.02;
      wantCrouch = 0.68;
      wantSquashY = 0.89;
      wantStretchZ = 0.95;
    } else if (currentPose === 'idle') {
      // Ultra-calm vertical body breath keeps all 8 grounded paws rock-steady (zero twitchy legs!)
      wantY = BASE_BODY_Y + breath * 0.0028;
      wantPitch = idleLookUp + Math.sin(elapsed * 0.55) * 0.012;
      wantRoll = idleTilt;
      wantYaw = idleTilt * 0.22;
      wantAbdPitch = -0.11 + breath * 0.016;
      wantSquashY = 1.0 + breath * 0.014;
    } else if (currentPose === 'curious') {
      wantY = BASE_BODY_Y + 0.018 + breath * 0.0025;
      wantPitch = -0.14 + Math.sin(elapsed * 0.95) * 0.016;
      wantRoll = 0.24 + Math.sin(elapsed * 0.75) * 0.024;
      wantYaw = 0.08;
      wantAbdPitch = -0.05 + breath * 0.014;
      wantSquashY = 1.03 + breath * 0.012;
    } else if (currentPose === 'wave') {
      // Authentic real jumping-spider "raise front leg" (Gemini_Generated_Image_a2dc5075.jpeg):
      // Calm, level, earnest body posture — zero cartoony head swaying or arm wagging!
      wantY = BASE_BODY_Y + 0.005 + breath * 0.0022;
      wantPitch = -0.045;
      wantRoll = -0.03;
      wantYaw = 0.0;
      wantAbdPitch = -0.11 + breath * 0.014;
      wantWave = 1.0;
      wantSquashY = 1.0 + breath * 0.010;
    } else if (currentPose === 'crouch') {
      wantY = BASE_BODY_Y - 0.044 + breath * 0.002;
      wantZ = 0.026;
      wantPitch = 0.12;
      wantAbdPitch = -0.03;
      wantCrouch = 1.0;
      wantSquashY = 0.93 + breath * 0.010;
    }

    if (dt >= 0.5) {
      // Snap cleanly on frame-0 initialization
      poseBlend.bodyY = wantY;
      poseBlend.bodyZ = wantZ;
      poseBlend.pitch = wantPitch;
      poseBlend.roll = wantRoll;
      poseBlend.yaw = wantYaw;
      poseBlend.abdPitch = wantAbdPitch;
      poseBlend.waveMix = wantWave;
      poseBlend.crouchMix = wantCrouch;
      poseBlend.squashY = wantSquashY;
      poseBlend.stretchZ = wantStretchZ;
    } else {
      const isJumpPhase = locoMode === 'charge' || locoMode === 'airborne' || locoMode === 'land';
      const springBoost = isJumpPhase ? 3.4 : isMovingLoco ? 1.65 : 1.0;
      const dampScale = isJumpPhase ? 2.15 : Math.sqrt(springBoost);
      stepSpring('bodyY', wantY, safeDt, 46.0 * springBoost, 8.6 * dampScale);
      stepSpring('pitch', wantPitch, safeDt, 38.0 * springBoost, 7.6 * dampScale);
      stepSpring('roll', wantRoll, safeDt, 32.0 * springBoost, 6.8 * dampScale);
      stepSpring('yaw', wantYaw, safeDt, 28.0 * springBoost, 7.0 * dampScale);
      stepSpring('abdPitch', wantAbdPitch, safeDt, 38.0 * springBoost, 8.0 * dampScale);
      stepSpring('squashY', wantSquashY, safeDt, 52.0 * springBoost, 8.4 * dampScale);
      stepSpring('stretchZ', wantStretchZ, safeDt, 52.0 * springBoost, 8.4 * dampScale);

      const k = 1.0 - Math.exp(-safeDt * (isJumpPhase ? 26.0 : isMovingLoco ? 12.0 : 6.5));
      poseBlend.bodyZ += (wantZ - poseBlend.bodyZ) * k;
      poseBlend.crouchMix += (wantCrouch - poseBlend.crouchMix) * k;

      // Crisp, monotonic raise (~0.42s) and clean set-down (~0.36s) with zero waving or overshoot
      const raiseRate = wantWave > poseBlend.waveMix ? 1.0 / 0.42 : 1.0 / 0.36;
      const step = raiseRate * safeDt;
      if (poseBlend.waveMix < wantWave) {
        poseBlend.waveMix = Math.min(wantWave, poseBlend.waveMix + step);
      } else if (poseBlend.waveMix > wantWave) {
        poseBlend.waveMix = Math.max(wantWave, poseBlend.waveMix - step);
      }
    }

    bodyRoot.position.set(0, poseBlend.bodyY, poseBlend.bodyZ);
    bodyRoot.rotation.set(poseBlend.pitch, poseBlend.yaw, poseBlend.roll);

    // Subtle volume-preserving plush squash & horizontal leap stretch on the body
    const sqY = poseBlend.squashY;
    const sqXZ = 1.0 / Math.sqrt(Math.max(0.84, sqY));
    const stZ = poseBlend.stretchZ;
    const invStZ = 1.0 / Math.sqrt(Math.max(0.85, stZ));
    carapaceMesh.scale.set(sqXZ * invStZ, sqY * invStZ, sqXZ * stZ);

    const abdBreath = 1.0 + breath * 0.016;
    abdomenRoot.rotation.x = poseBlend.abdPitch;
    abdomenMesh.scale.set(abdBreath * sqXZ * invStZ, (1.0 + breath * 0.014) * sqY * invStZ, (1.0 - breath * 0.008) * stZ);

    // Intermittent, gentle kitten-like pedipalp pats (lively during scurry, quiet while holding raised paw)
    const patCalm = 1.0 - poseBlend.waveMix * 0.85;
    const patGate = Math.pow(Math.max(0.0, Math.sin(elapsed * 0.58 + 0.6)), 3.0) * patCalm;
    const walkPat = Math.sin(locomotion.walkPhase * 1.0) * 0.095 * locomotion.walkAmp;
    const palpA =
      Math.sin(elapsed * 2.15) * 0.028 * patCalm + Math.sin(elapsed * 3.4) * 0.052 * patGate + walkPat;
    const palpB =
      Math.sin(elapsed * 2.15 + 1.55) * 0.028 * patCalm + Math.sin(elapsed * 3.4 + 1.3) * 0.052 * patGate - walkPat;
    const curiousLift =
      locoMode === 'charge'
        ? -0.14
        : locoMode === 'airborne'
          ? -0.18
          : currentPose === 'curious' && !isMovingLoco
            ? -0.13
            : idleLookUp * 1.1;
    pedipalpL.rotation.set(palpA + curiousLift, 0, Math.abs(palpA) * 0.22);
    pedipalpR.rotation.set(palpB + curiousLift, 0, -Math.abs(palpB) * 0.22);

    // Soft, unhurried gaze drift (holds steady & earnest toward viewer when raising paw)
    const gazeDrift = (1.0 - poseBlend.waveMix * 0.85) * (isMovingLoco ? 0.25 : 1.0);
    const gazeX = Math.sin(elapsed * 0.45) * 0.18 * gazeDrift + poseBlend.roll * 1.25 + locomotion.turnHint * 0.28;
    const gazeY = Math.cos(elapsed * 0.38) * 0.12 * gazeDrift - poseBlend.pitch * 0.65;
    eyePrimaryMat.uniforms.uGazeOffset.value.set(gazeX, gazeY);
    eyeSecondaryMat.uniforms.uGazeOffset.value.set(gazeX * 0.8, gazeY * 0.8);

    bodyRoot.updateMatrix();

    // Smooth cubic ease for clean lift & clean set-down (holds completely still at w = 1)
    const wRaw = poseBlend.waveMix;
    const wEase = wRaw * wRaw * (3.0 - 2.0 * wRaw);
    const walkAmp = locomotion.walkAmp;
    const airAmp = locomotion.airAmp;
    const airP = THREE.MathUtils.clamp(locomotion.airProgress, 0, 1);
    // Hydraulic leap choreography (calibrated to video-spider-jump.mp4):
    // 1) launchStretch: explosive front-arm forward-up reach + full downward-trailing rear hydraulic kick
    // 2) landGear: smooth descent swing bringing all 8 legs downward to catch the approaching surface
    const launchStretch =
      THREE.MathUtils.smoothstep(airP, 0.0, 0.18) * (1.0 - THREE.MathUtils.smoothstep(airP, 0.44, 0.88)) * airAmp;
    const landGear =
      THREE.MathUtils.smoothstep(airP, 0.46, 0.86) * (1.0 - THREE.MathUtils.smoothstep(airP, 0.90, 1.0)) * airAmp;

    for (const leg of legs) {
      leg.hipWorld.copy(leg.hipLocal).applyMatrix4(bodyRoot.matrix);
      leg.targetFoot.copy(leg.restFoot);
      _tmpBend.copy(leg.bendDir);

      if (poseBlend.crouchMix > 0.001) {
        leg.targetFoot.x *= 1.0 + poseBlend.crouchMix * 0.07;
        leg.targetFoot.z += poseBlend.crouchMix * (leg.spec.pair === 0 ? 0.022 : leg.spec.pair === 3 ? -0.024 : -0.014);
      }

      // Alternating tetrapod gait: Group A (L1, R2, L3, R4) alternates cleanly with Group B (R1, L2, R3, L4)
      if (walkAmp > 0.005) {
        const isGroupB = ((leg.spec.pair + (leg.spec.side > 0 ? 1 : 0)) & 1) === 1;
        const legPhase = locomotion.walkPhase + (isGroupB ? Math.PI : 0.0) + leg.spec.pair * 0.26;
        const swing = Math.sin(legPhase);
        const stride = Math.cos(legPhase);
        leg.targetFoot.z += stride * 0.052 * walkAmp;
        leg.targetFoot.x += leg.spec.side * Math.max(0, swing) * 0.014 * walkAmp;
        leg.targetFoot.y += Math.max(0, swing) * 0.044 * walkAmp;
      }

      // Mid-air hydraulic leap silhouette (matching video-spider-jump.mp4):
      // - Pair I shoots boldly forward & eye-level high like open arms reaching for the landing spot
      // - Pair II dangles slightly down-out for mid-air balance
      // - Pairs III & IV kick fully DOWN-AND-BACK streaming behind the abdomen (never curled up under belly!)
      // - On descent (`landGear`), all 8 paws sweep downward beneath the body ready for clean touchdown
      if (launchStretch > 0.002) {
        if (leg.spec.pair === 0) {
          leg.targetFoot.z += 0.170 * launchStretch;
          leg.targetFoot.y += 0.165 * launchStretch;
          leg.targetFoot.x *= 1.0 - 0.04 * launchStretch;
          _tmpBend.set(leg.spec.side * 0.48, 0.82, 0.32).lerp(leg.bendDir, 1.0 - launchStretch);
        } else if (leg.spec.pair === 1) {
          leg.targetFoot.z -= 0.055 * launchStretch;
          leg.targetFoot.y -= 0.045 * launchStretch;
          leg.targetFoot.x *= 1.0 - 0.06 * launchStretch;
        } else if (leg.spec.pair === 2) {
          leg.targetFoot.z -= 0.145 * launchStretch;
          leg.targetFoot.y -= 0.065 * launchStretch;
          leg.targetFoot.x *= 1.0 - 0.12 * launchStretch;
          _tmpBend.set(leg.spec.side * 0.42, 0.72, -0.55).lerp(leg.bendDir, 1.0 - launchStretch);
        } else {
          leg.targetFoot.z -= 0.125 * launchStretch;
          leg.targetFoot.y -= 0.025 * launchStretch;
          leg.targetFoot.x *= 1.0 - 0.22 * launchStretch;
          _tmpBend.set(leg.spec.side * 0.34, 0.76, -0.55).lerp(leg.bendDir, 1.0 - launchStretch);
        }
      }

      if (landGear > 0.002) {
        if (leg.spec.pair === 0) {
          leg.targetFoot.z += 0.055 * landGear;
          leg.targetFoot.y -= 0.018 * landGear;
        } else {
          leg.targetFoot.y -= 0.048 * landGear;
          leg.targetFoot.x *= 1.0 - 0.06 * landGear;
        }
      }

      // Grounded bean paws rest flush on local y = 0
      leg.targetFoot.y += leg.pawR * 0.85;
      solveLegIK(leg.hipWorld, leg.targetFoot, leg.spec.l1, leg.spec.l2, _tmpBend, leg.kneePos);

      if (leg.spec.id === 'R1' && wEase > 0.001) {
        // Zero-singularity spherical FK blend from grounded stance to raised salute:
        // avoids 2-bone IK pole-vector flip mid-lift so the forearm swings cleanly forward-and-up
        // in one continuous, twitch-free arc, holds rock-steady still, and lowers straight back down!
        _restUpperDir.subVectors(leg.kneePos, leg.hipWorld).normalize();
        _restLowerDir.subVectors(leg.targetFoot, leg.kneePos).normalize();

        _qLiftUpper.setFromUnitVectors(_restUpperDir, _raisedUpperDir);
        _qStep.copy(_qIdentity).slerp(_qLiftUpper, wEase);
        _curDir.copy(_restUpperDir).applyQuaternion(_qStep);
        leg.kneePos.copy(leg.hipWorld).addScaledVector(_curDir, leg.spec.l1);

        _qLiftLower.setFromUnitVectors(_restLowerDir, _raisedLowerDir);
        _qStep.copy(_qIdentity).slerp(_qLiftLower, wEase);
        _curDir.copy(_restLowerDir).applyQuaternion(_qStep);
        leg.targetFoot.copy(leg.kneePos).addScaledVector(_curDir, leg.spec.l2);
      }

      orientSegmentMesh(leg.upperMesh, leg.hipWorld, leg.kneePos);
      orientSegmentMesh(leg.lowerMesh, leg.kneePos, leg.targetFoot);
      leg.kneeMesh.position.copy(leg.kneePos);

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
    setLocomotion(next = {}) {
      if (typeof next.mode === 'string') locomotion.mode = next.mode;
      if (typeof next.speed === 'number') locomotion.speed = next.speed;
      if (typeof next.turnHint === 'number') locomotion.turnHint = next.turnHint;
      if (typeof next.chargePitch === 'number') locomotion.chargePitch = next.chargePitch;
      if (typeof next.airProgress === 'number') locomotion.airProgress = next.airProgress;
    },
    update(dt, elapsed) {
      updateRig(dt, elapsed);
    },
    dispose() {
      for (const item of disposables) item.dispose();
    }
  };
}
