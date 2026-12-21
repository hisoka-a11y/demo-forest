import * as THREE from 'three';
import { createPixelForestMaterial } from '../../art/forestMaterial.js';
import { fbm3D } from '../../utils/noise.js';
import { SPIDER_VARIANTS, getSpiderPalette } from './palettes.js';
import {
  createCarapaceTexture,
  createAbdomenTexture,
  createLegTexture,
  createMittenTexture
} from './textures.js';
import { createJumpingSpiderEyeMaterial, syncEyeMaterialPalette } from './eyeMaterial.js';
import { solveSpiderLegIK } from './legIK.js';
import {
  SPIDER_ACTIONS,
  PAW_GROUND_Y,
  createPoseState,
  evaluateSpiderAction,
  blendPoseState
} from './animations.js';

/**
 * Sculpts a compact, fluffy dumpling-rounded Phidippus regius cephalothorax (头胸部)
 * with subtle organic micro-fluff surface undulation (zero harsh spikes or glued beads!).
 */
function buildCarapaceGeometry() {
  const geo = new THREE.SphereGeometry(1, 26, 18);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    // Compact, wider, adorable baby-dumpling head proportions (Photos 2 & 4!)
    let x = v.x * 0.376;
    let y = v.y * 0.268;
    let z = v.z * 0.318;

    // Softly broad, gently flattened puppy-like front face
    if (v.z > 0.2) {
      const frontT = (v.z - 0.2) / 0.8;
      x *= 1.0 + frontT * 0.08 * (1.0 - Math.abs(v.y) * 0.42);
      if (v.z > 0.62 && Math.abs(v.y) < 0.62) {
        z -= (v.z - 0.62) * 0.13;
      }
    }

    // Gentle cozy waist taper into abdomen (keeps genuine organic two-segment spider profile!)
    if (v.z < 0) {
      const backT = -v.z;
      x *= 1.0 - backT * 0.22;
      y *= 1.0 - backT * 0.14;
    }

    // Cozy plump cheeks & soft underside
    if (v.y < -0.25) {
      y *= 0.84;
    }
    if (v.y < 0.12 && v.y > -0.58 && v.z > -0.15) {
      x *= 1.08;
    }

    // Ultra-subtle organic micro-fluff vertex ripple (kept calm right across the eye plane!)
    const eyeQuiet = v.z > 0.62 && Math.abs(v.y) < 0.35 && Math.abs(v.x) < 0.62 ? 0.15 : 1.0;
    const fluff = (fbm3D(v.x * 4.6 + 1.3, v.y * 4.6 + 2.7, v.z * 4.6 + 0.9, 2) - 0.5) * 0.022 * eyeQuiet;
    x += v.x * fluff;
    y += v.y * fluff;
    z += v.z * fluff;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpts a plump, fuzzy strawberry/chestnut abdomen (腹部) with gentle organic plush rim!
 */
function buildAbdomenGeometry() {
  const geo = new THREE.SphereGeometry(1, 24, 16);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    let x = v.x * 0.332;
    let y = v.y * 0.282;
    let z = v.z * 0.352;

    if (v.z < 0) {
      const rearT = -v.z;
      const taper = 1.0 - Math.pow(rearT, 1.55) * 0.4;
      x *= taper;
      y *= taper * 0.96 + 0.04;
      y += rearT * rearT * 0.042;
    } else {
      const frontT = v.z;
      x *= 1.0 - frontT * 0.14;
      y *= 1.0 - frontT * 0.1;
    }

    if (v.y < -0.3) {
      y *= 0.88;
    }

    // Subtle plush fur-outline undulation so pixel edges nibble softly like real woolly fur!
    const fluff = (fbm3D(v.x * 5.2 + 5.1, v.y * 5.2 + 1.4, v.z * 5.2 + 3.2, 2) - 0.5) * 0.026;
    x += v.x * fluff;
    y += v.y * fluff;
    z += v.z * fluff;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a plush fuzzy leg segment oriented along +X from 0 to `len`.
 */
function buildPlushSegmentGeometry(len, rBase, rTip, radialSegs = 8) {
  const geo = new THREE.CylinderGeometry(rTip, rBase, len, radialSegs, 3, false);
  geo.rotateZ(-Math.PI * 0.5);
  geo.translate(len * 0.5, 0, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = THREE.MathUtils.clamp(x / len, 0, 1);
    const swell = 1.0 + Math.sin(u * Math.PI) * 0.22;
    pos.setXYZ(i, x, y * swell, z * swell);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates Lucas V3 — Authentic Real-Morph Pixel Jumping Spider (橙佛 / 白佛 / 4L灰白).
 * Features:
 * - Bright plush face framing tight cute `oOOo` pure-black sparkle eyes + iconic forehead "小黑帽"
 * - Adorable inward-folded "揣手手" fuzzy mittens (Photos 1 & 3!)
 * - Plump fuzzy strawberry abdomen + subtly sturdier Pair I front display arms vs nimble walking legs
 * - Tiny authentic dark toe-tips ("小黑脚尖") grounded flush on y = 0
 */
export function createJumpingSpider(context = {}) {
  const initialVariant = context.variant || 'orange';
  const initialAction = context.action || 'idle';
  const entityScale = context.scale ?? 1.0;

  let activeVariantId = initialVariant;
  let activeActionId = initialAction;
  let actionElapsed = 0;

  let palette = getSpiderPalette(activeVariantId);

  const group = new THREE.Group();
  group.name = 'JumpingSpiderLucas';
  group.scale.setScalar(entityScale);

  const geometries = [];
  const materials = [];
  const textures = [];

  const trackGeo = (g) => {
    geometries.push(g);
    return g;
  };
  const trackMat = (m) => {
    materials.push(m);
    return m;
  };
  const trackTex = (t) => {
    textures.push(t);
    return t;
  };

  // =========================================================================
  // 1. AUTHENTIC MORPH PIXEL TEXTURES & FOREST-ALIGNED MATERIALS
  // =========================================================================
  function buildTextureSet(pal) {
    return {
      carapace: createCarapaceTexture(pal),
      abdomen: createAbdomenTexture(pal),
      leg: createLegTexture(pal),
      mitten: createMittenTexture(pal)
    };
  }

  let texSet = buildTextureSet(palette);
  Object.values(texSet).forEach(trackTex);

  const carapaceMat = trackMat(
    createPixelForestMaterial({
      map: texSet.carapace,
      dappleStrength: 0.2,
      celSteps: 4.0,
      rimStrength: 0.28,
      fogScale: 0.22
    })
  );

  const abdomenMat = trackMat(
    createPixelForestMaterial({
      map: texSet.abdomen,
      dappleStrength: 0.22,
      celSteps: 4.0,
      rimStrength: 0.3,
      fogScale: 0.22
    })
  );

  const legMat = trackMat(
    createPixelForestMaterial({
      map: texSet.leg,
      dappleStrength: 0.18,
      celSteps: 4.0,
      rimStrength: 0.24,
      fogScale: 0.22
    })
  );

  const mittenMat = trackMat(
    createPixelForestMaterial({
      map: texSet.mitten,
      dappleStrength: 0.14,
      celSteps: 4.0,
      rimStrength: 0.3,
      fogScale: 0.2
    })
  );

  const pawTipMat = trackMat(
    createPixelForestMaterial({
      color: palette.pawTipColor,
      dappleStrength: 0.12,
      celSteps: 3.0,
      rimStrength: 0.18,
      fogScale: 0.22
    })
  );

  const cheliceraMat = trackMat(
    createPixelForestMaterial({
      color: palette.cheliceraColor,
      emissive: palette.cheliceraEmissive,
      emissiveIntensity: palette.cheliceraEmissiveDay,
      dappleStrength: 0.08,
      celSteps: 3.0,
      rimStrength: 0.38,
      fogScale: 0.18
    })
  );

  const primaryEyeMat = trackMat(createJumpingSpiderEyeMaterial(palette, { isPrimary: true }));
  const secondaryEyeMat = trackMat(createJumpingSpiderEyeMaterial(palette, { isPrimary: false }));

  // =========================================================================
  // 2. BODY ROOT (COMPACT FLUFFY PROSOMA)
  // =========================================================================
  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'ProsomaRoot';
  group.add(bodyRoot);

  const carapaceGeo = trackGeo(buildCarapaceGeometry());
  const carapaceMesh = new THREE.Mesh(carapaceGeo, carapaceMat);
  carapaceMesh.castShadow = true;
  carapaceMesh.receiveShadow = true;
  carapaceMesh.name = 'Carapace';
  bodyRoot.add(carapaceMesh);

  // =========================================================================
  // 3. TIGHT SWEET `oOOo` KAWAII PIXEL EYES (Framed cleanly by bright face!)
  // =========================================================================
  const eyeGeo = trackGeo(new THREE.SphereGeometry(1, 16, 12));

  function addCuteEye(name, sx, sy, sz, pos, rotY, mat) {
    const eye = new THREE.Mesh(eyeGeo, mat);
    eye.scale.set(sx, sy, sz);
    eye.position.set(pos[0], pos[1], pos[2]);
    eye.rotation.y = rotY;
    eye.name = name;
    bodyRoot.add(eye);
    return eye;
  }

  // Two dominant, snugly close pure-black front eyes (baby-seal sweetness, Photos 2 & 3!)
  addCuteEye('EyeAME_L', 0.088, 0.092, 0.038, [-0.088, 0.022, 0.284], -0.08, primaryEyeMat);
  addCuteEye('EyeAME_R', 0.088, 0.092, 0.038, [0.088, 0.022, 0.284], 0.08, primaryEyeMat);

  // Two polite tiny flanking side eyes tucked warmly right beside the main eyes
  addCuteEye('EyeALE_L', 0.042, 0.044, 0.021, [-0.204, 0.046, 0.242], -0.38, secondaryEyeMat);
  addCuteEye('EyeALE_R', 0.042, 0.044, 0.021, [0.204, 0.046, 0.242], 0.38, secondaryEyeMat);

  // Tiny subtle rear-side bead hints on the lateral fur
  addCuteEye('EyePLE_L', 0.022, 0.022, 0.012, [-0.292, 0.114, -0.01], -1.35, secondaryEyeMat);
  addCuteEye('EyePLE_R', 0.022, 0.022, 0.012, [0.292, 0.114, -0.01], 1.35, secondaryEyeMat);

  // =========================================================================
  // 4. JEWEL CHELICERAE & INWARD-FOLDED "揣手手" PLUSH PEDIPALPS (Photos 1 & 3!)
  // =========================================================================
  const chelGeo = trackGeo(new THREE.CapsuleGeometry(0.031, 0.038, 5, 8));
  const chelL = new THREE.Mesh(chelGeo, cheliceraMat);
  chelL.position.set(-0.034, -0.088, 0.282);
  chelL.rotation.set(0.14, 0.08, -0.05);
  chelL.castShadow = true;
  bodyRoot.add(chelL);

  const chelR = new THREE.Mesh(chelGeo, cheliceraMat);
  chelR.position.set(0.034, -0.088, 0.282);
  chelR.rotation.set(0.14, -0.08, 0.05);
  chelR.castShadow = true;
  bodyRoot.add(chelR);

  // Sculpt cozy inward-folding fluffy pedipalp mittens meeting in a true `\/` "揣手手" (Photos 1 & 3!)
  const palpArmGeo = trackGeo(new THREE.CapsuleGeometry(0.056, 0.066, 6, 10));
  const palpShoulderGeo = trackGeo(new THREE.SphereGeometry(0.056, 10, 8));

  function createFoldedMittenPedipalp(side) {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'PedipalpL' : 'PedipalpR';
    pivot.position.set(side * 0.142, -0.048, 0.256);

    // Cozy upper cheek-shoulder puff blending smoothly into the fluffy lower cheeks
    const shoulder = new THREE.Mesh(palpShoulderGeo, mittenMat);
    shoulder.scale.set(1.05, 0.9, 0.96);
    shoulder.position.set(side * 0.008, -0.016, 0.018);
    shoulder.castShadow = true;
    pivot.add(shoulder);

    // Chubby plush mitten curving INWARD (`\/`) & gently cupped forward so L/R tips kiss near center!
    const arm = new THREE.Mesh(palpArmGeo, mittenMat);
    arm.scale.set(1.04, 1.0, 0.88);
    arm.position.set(side * -0.044, -0.056, 0.054);
    arm.rotation.set(-0.24, side * 0.22, -side * 0.68);
    arm.castShadow = true;
    pivot.add(arm);

    bodyRoot.add(pivot);
    return pivot;
  }

  const pedipalpL = createFoldedMittenPedipalp(-1);
  const pedipalpR = createFoldedMittenPedipalp(1);

  // =========================================================================
  // 5. PLUMP STRAWBERRY-MOCHI ABDOMEN + TINY SPINNERETS
  // =========================================================================
  const pedicelGeo = trackGeo(new THREE.SphereGeometry(0.125, 10, 8));
  const pedicel = new THREE.Mesh(pedicelGeo, carapaceMat);
  pedicel.position.set(0, -0.015, -0.22);
  bodyRoot.add(pedicel);

  const abdomenPivot = new THREE.Group();
  abdomenPivot.name = 'AbdomenPivot';
  abdomenPivot.position.set(0, -0.01, -0.215);
  bodyRoot.add(abdomenPivot);

  const abdomenGeo = trackGeo(buildAbdomenGeometry());
  const abdomenMesh = new THREE.Mesh(abdomenGeo, abdomenMat);
  abdomenMesh.position.set(0, 0.016, -0.295);
  abdomenMesh.castShadow = true;
  abdomenMesh.receiveShadow = true;
  abdomenMesh.name = 'Abdomen';
  abdomenPivot.add(abdomenMesh);

  const spinGeo = trackGeo(new THREE.SphereGeometry(0.026, 7, 6));
  const spinL = new THREE.Mesh(spinGeo, abdomenMat);
  spinL.position.set(-0.026, 0.01, -0.34);
  abdomenMesh.add(spinL);

  const spinR = new THREE.Mesh(spinGeo, abdomenMat);
  spinR.position.set(0.026, 0.01, -0.34);
  abdomenMesh.add(spinR);

  const silkOrigin = new THREE.Object3D();
  silkOrigin.position.set(0, 0.01, -0.362);
  abdomenMesh.add(silkOrigin);

  // =========================================================================
  // 6. EIGHT COZY LEGS (Sturdier Pair I Front Arms vs Nimble Walking Legs + 小黑脚尖!)
  // =========================================================================
  const LEG_SPECS = [
    { name: 'LegL1', side: -1, hip: [-0.23, -0.05, 0.12], femur: 0.258, tibia: 0.275, thick: 1.35, isFront: true },
    { name: 'LegR1', side: 1, hip: [0.23, -0.05, 0.12], femur: 0.258, tibia: 0.275, thick: 1.35, isFront: true },
    { name: 'LegL2', side: -1, hip: [-0.26, -0.06, 0.02], femur: 0.248, tibia: 0.268, thick: 0.88, isFront: false },
    { name: 'LegR2', side: 1, hip: [0.26, -0.06, 0.02], femur: 0.248, tibia: 0.268, thick: 0.88, isFront: false },
    { name: 'LegL3', side: -1, hip: [-0.25, -0.06, -0.08], femur: 0.258, tibia: 0.278, thick: 0.85, isFront: false },
    { name: 'LegR3', side: 1, hip: [0.25, -0.06, -0.08], femur: 0.258, tibia: 0.278, thick: 0.85, isFront: false },
    { name: 'LegL4', side: -1, hip: [-0.20, -0.055, -0.17], femur: 0.30, tibia: 0.32, thick: 0.92, isFront: false },
    { name: 'LegR4', side: 1, hip: [0.20, -0.055, -0.17], femur: 0.30, tibia: 0.32, thick: 0.92, isFront: false }
  ];

  const jointSphereGeo = trackGeo(new THREE.SphereGeometry(1, 8, 6));

  const legs = LEG_SPECS.map((spec) => {
    const coxaGroup = new THREE.Group();
    coxaGroup.name = spec.name;
    coxaGroup.position.set(...spec.hip);
    bodyRoot.add(coxaGroup);

    const femurPivot = new THREE.Group();
    coxaGroup.add(femurPivot);

    const femurBoost = spec.isFront ? 1.04 : 1.0;
    const rFemurBase = 0.061 * spec.thick * femurBoost;
    const rFemurTip = 0.051 * spec.thick;
    const femurGeo = trackGeo(buildPlushSegmentGeometry(spec.femur, rFemurBase, rFemurTip, 8));
    const femurMesh = new THREE.Mesh(femurGeo, legMat);
    femurMesh.castShadow = true;
    femurMesh.receiveShadow = true;
    femurPivot.add(femurMesh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(spec.femur, 0, 0);
    femurPivot.add(kneePivot);

    const kneeCap = new THREE.Mesh(jointSphereGeo, legMat);
    kneeCap.scale.setScalar(rFemurTip * 1.12);
    kneeCap.castShadow = true;
    kneePivot.add(kneeCap);

    const rTibiaBase = 0.047 * spec.thick;
    const rTibiaTip = 0.036 * spec.thick;
    const tibiaGeo = trackGeo(buildPlushSegmentGeometry(spec.tibia, rTibiaBase, rTibiaTip, 8));
    const tibiaMesh = new THREE.Mesh(tibiaGeo, legMat);
    tibiaMesh.castShadow = true;
    tibiaMesh.receiveShadow = true;
    kneePivot.add(tibiaMesh);

    // Authentic cute tiny dark-tipped paws ("小黑脚尖" — Photos 1, 2, 3, 4!)
    const pawPivot = new THREE.Group();
    pawPivot.position.set(spec.tibia, 0, 0);
    kneePivot.add(pawPivot);

    const pawHoriz = spec.isFront ? 1.08 : 0.88;
    const pawVert = spec.isFront ? 1.02 : 0.94;
    const pawMesh = new THREE.Mesh(jointSphereGeo, pawTipMat);
    pawMesh.scale.set(PAW_GROUND_Y * 1.24 * pawHoriz, PAW_GROUND_Y * 0.98 * pawVert, PAW_GROUND_Y * 1.12 * pawHoriz);
    pawMesh.castShadow = true;
    pawPivot.add(pawMesh);

    return {
      spec,
      hipOffset: new THREE.Vector3(...spec.hip),
      femurLen: spec.femur,
      tibiaLen: spec.tibia,
      coxaGroup,
      femurPivot,
      kneePivot,
      pawPivot
    };
  });

  // =========================================================================
  // 7. DELICATE GOSSAMER SAFETY DRAGLINE SILK
  // =========================================================================
  const silkGeo = trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 1.0, 5, 1));
  silkGeo.translate(0, 0.5, 0);
  const silkMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#eefce4',
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    })
  );
  const silkMesh = new THREE.Mesh(silkGeo, silkMat);
  silkMesh.visible = false;
  silkMesh.name = 'SafetyDraglineSilk';
  group.add(silkMesh);

  // =========================================================================
  // 8. POSE STATE, SMOOTH BLENDING & VARIANT HOT-SWAP
  // =========================================================================
  const currentPose = createPoseState();
  const targetPose = createPoseState();
  evaluateSpiderAction(activeActionId, 0, currentPose);

  const _silkStart = new THREE.Vector3();
  const _silkEnd = new THREE.Vector3();
  const _silkDir = new THREE.Vector3();
  const _upAxis = new THREE.Vector3(0, 1, 0);

  function applyPoseToRig(pose) {
    bodyRoot.position.copy(pose.bodyPos);
    bodyRoot.rotation.copy(pose.bodyRot);
    bodyRoot.updateMatrix();

    abdomenPivot.rotation.set(pose.abdomenPitch, pose.abdomenYaw, pose.abdomenRoll);
    abdomenMesh.scale.copy(pose.abdomenScale);

    pedipalpL.rotation.set(pose.palpL.x, pose.palpL.y, pose.palpL.z);
    pedipalpR.rotation.set(pose.palpR.x, pose.palpR.y, pose.palpR.z);

    primaryEyeMat.uniforms.uGazeOffset.value.copy(pose.gaze);
    secondaryEyeMat.uniforms.uGazeOffset.value.copy(pose.gaze);

    for (let i = 0; i < legs.length; i++) {
      solveSpiderLegIK(legs[i], pose.feet[i], bodyRoot);
    }

    if (pose.silkOpacity > 0.015) {
      bodyRoot.updateMatrixWorld(true);
      silkOrigin.getWorldPosition(_silkStart);
      group.worldToLocal(_silkStart);
      _silkEnd.set(0, 0.012, pose.silkAnchorZ);
      _silkDir.subVectors(_silkStart, _silkEnd);
      const len = _silkDir.length();
      if (len > 0.02) {
        silkMesh.visible = true;
        silkMesh.position.copy(_silkEnd);
        silkMesh.scale.set(1, len, 1);
        silkMesh.quaternion.setFromUnitVectors(_upAxis, _silkDir.normalize());
        silkMat.opacity = pose.silkOpacity;
      } else {
        silkMesh.visible = false;
      }
    } else {
      silkMesh.visible = false;
    }
  }

  applyPoseToRig(currentPose);

  function setAction(actionId, { instant = false } = {}) {
    if (!SPIDER_ACTIONS.some((a) => a.id === actionId)) return;
    activeActionId = actionId;
    actionElapsed = 0;
    if (instant) {
      evaluateSpiderAction(activeActionId, 0, currentPose);
      applyPoseToRig(currentPose);
    }
  }

  function setVariant(variantId) {
    const nextPal = getSpiderPalette(variantId);
    if (nextPal.id === activeVariantId) return;
    activeVariantId = nextPal.id;
    palette = nextPal;

    const oldSet = texSet;
    texSet = buildTextureSet(palette);

    carapaceMat.map = texSet.carapace;
    carapaceMat.needsUpdate = true;
    abdomenMat.map = texSet.abdomen;
    abdomenMat.needsUpdate = true;
    legMat.map = texSet.leg;
    legMat.needsUpdate = true;
    mittenMat.map = texSet.mitten;
    mittenMat.needsUpdate = true;

    pawTipMat.color.set(palette.pawTipColor);
    cheliceraMat.color.set(palette.cheliceraColor);
    cheliceraMat.emissive.set(palette.cheliceraEmissive);

    syncEyeMaterialPalette(primaryEyeMat, palette);
    syncEyeMaterialPalette(secondaryEyeMat, palette);

    Object.values(oldSet).forEach((t) => {
      t.dispose();
      const idx = textures.indexOf(t);
      if (idx >= 0) textures.splice(idx, 1);
    });
    Object.values(texSet).forEach(trackTex);
  }

  function update(dt, elapsed, ctx = {}) {
    const nightFactor = ctx.nightFactor ?? 0;
    const continuousWalk = Boolean(ctx.continuousWalk);
    actionElapsed += dt;

    evaluateSpiderAction(activeActionId, actionElapsed, targetPose, { continuousWalk });
    const blendAlpha = 1.0 - Math.exp(-dt * 12.5);
    blendPoseState(currentPose, targetPose, blendAlpha);

    primaryEyeMat.uniforms.uNightFactor.value = nightFactor;
    secondaryEyeMat.uniforms.uNightFactor.value = nightFactor;

    const shimmer = 0.88 + 0.12 * Math.sin(elapsed * 2.4);
    cheliceraMat.emissiveIntensity =
      THREE.MathUtils.lerp(palette.cheliceraEmissiveDay, palette.cheliceraEmissiveNight, nightFactor) * shimmer;

    silkMat.color.setRGB(
      THREE.MathUtils.lerp(0.92, 0.72, nightFactor),
      THREE.MathUtils.lerp(0.98, 0.94, nightFactor),
      THREE.MathUtils.lerp(0.9, 1.0, nightFactor)
    );

    applyPoseToRig(currentPose);
  }

  function dispose() {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  }

  return {
    group,
    actions: SPIDER_ACTIONS,
    variants: SPIDER_VARIANTS,
    defaultAction: activeActionId,
    defaultVariant: activeVariantId,
    getAction: () => activeActionId,
    getVariant: () => activeVariantId,
    setAction,
    setVariant,
    update,
    dispose
  };
}
