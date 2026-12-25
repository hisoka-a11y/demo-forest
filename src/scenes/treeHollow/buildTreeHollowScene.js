import * as THREE from 'three';
import { createPixelForestMaterial, forestUniforms, setForestHeroPools } from '../../art/forestMaterial.js';
import { createHollowTextures } from './hollowTextures.js';
import {
  HOLLOW_LAYOUT,
  sampleHollowFloorHeight,
  createHollowFloorGeometry,
  createAlcoveBackWallGeometry,
  createRootButtressRibGeometry
} from './hollowGeometry.js';
import { createHollowSkylightBeam } from './skylightBeam.js';

const LIGHT_MOODS = {
  dawn: {
    label: '清晨',
    beamCore: '#fff6ea',
    beamMid: '#cde8e2',
    beamEdge: '#6aa4b0',
    beamIntensity: 1.04,
    spotColor: '#ffebd2',
    spotIntensity: 76,
    bounceColor: '#8eb89b',
    bounceIntensity: 5.8,
    hemiSky: '#152b30',
    hemiGround: '#04080a',
    hemiIntensity: 0.095,
    clearColor: '#040a0c',
    fogSunColor: '#122226',
    shadowTint: [0.0014, 0.0036, 0.0050],
    edgeTint: [1.04, 0.94, 0.78],
    gradeShadow: [-0.004, 0.006, 0.012],
    gradeHighlight: [0.016, 0.010, 0.000]
  },
  noon: {
    label: '正午清光',
    beamCore: '#fffef6',
    beamMid: '#e8f5dc',
    beamEdge: '#8ec4b0',
    beamIntensity: 1.12,
    spotColor: '#fff8e6',
    spotIntensity: 84,
    bounceColor: '#a8cc7e',
    bounceIntensity: 6.6,
    hemiSky: '#112520',
    hemiGround: '#030706',
    hemiIntensity: 0.085,
    clearColor: '#030807',
    fogSunColor: '#0e1b17',
    shadowTint: [0.0012, 0.0032, 0.0036],
    edgeTint: [1.04, 1.0, 0.76],
    gradeShadow: [-0.004, 0.005, 0.007],
    gradeHighlight: [0.012, 0.011, 0.002]
  },
  dusk: {
    label: '黄昏暖金',
    beamCore: '#ffebb8',
    beamMid: '#eaac68',
    beamEdge: '#7d625c',
    beamIntensity: 1.12,
    spotColor: '#ffca7c',
    spotIntensity: 88,
    bounceColor: '#ba894c',
    bounceIntensity: 6.4,
    hemiSky: '#1e1a28',
    hemiGround: '#060408',
    hemiIntensity: 0.09,
    clearColor: '#060609',
    fogSunColor: '#1f1614',
    shadowTint: [0.0024, 0.0020, 0.0042],
    edgeTint: [1.14, 0.84, 0.48],
    gradeShadow: [0.004, -0.002, 0.010],
    gradeHighlight: [0.026, 0.010, -0.012]
  },
  moon: {
    label: '月光',
    beamCore: '#eaf5ff',
    beamMid: '#98c6ea',
    beamEdge: '#447699',
    beamIntensity: 0.96,
    spotColor: '#b8dcff',
    spotIntensity: 64,
    bounceColor: '#568ea8',
    bounceIntensity: 4.8,
    hemiSky: '#0d1d2e',
    hemiGround: '#020509',
    hemiIntensity: 0.095,
    clearColor: '#02060a',
    fogSunColor: '#0a1826',
    shadowTint: [0.0010, 0.0028, 0.0058],
    edgeTint: [0.76, 0.92, 1.14],
    gradeShadow: [-0.004, 0.004, 0.014],
    gradeHighlight: [-0.006, 0.006, 0.020]
  }
};

/**
 * Portrait Sanctuary Scene ("Quiet Darkness + Single Shaft of Light + Floor + Shadowed Root Alcove").
 * A restrained curved ancient root-bark backdrop cradles the rear of the sunlit floor clearing:
 * ~85-90% stays quietly submerged in deep forest shadow while floor bounce gently reveals lower
 * gnarled root ridges and natural grounding around the lit clearing.
 */
export function buildTreeHollowScene({ canvas }) {
  const worldScene = new THREE.Scene();
  const overlayScene = new THREE.Scene();
  const disposables = [];

  const beamDir = new THREE.Vector3()
    .subVectors(HOLLOW_LAYOUT.skylightOrigin, HOLLOW_LAYOUT.poolCenter)
    .normalize();

  // Align fog tint directly with clearColor (#030706) so outer edges dissolve invisibly into darkness
  forestUniforms.uSunDir.value.copy(beamDir);
  forestUniforms.uFogLowColor.value.set('#030706');
  forestUniforms.uFogHighColor.value.set('#030706');
  forestUniforms.uFogSunColor.value.set('#0b1512');
  forestUniforms.uFogNear.value = 13.0;
  forestUniforms.uFogFar.value = 26.0;
  forestUniforms.uRimColor.value.set(1.0, 0.94, 0.62);
  forestUniforms.uShadowTint.value.set(0.0012, 0.0030, 0.0034);
  forestUniforms.uCelestialPresence.value = 1.0;
  forestUniforms.uWindIntensity.value = 0.25;
  forestUniforms.uFocusFadeStrength.value = 0.0;
  setForestHeroPools([
    { x: HOLLOW_LAYOUT.poolCenter.x, z: HOLLOW_LAYOUT.poolCenter.z, falloff: 0.42, gain: 1.0 }
  ]);

  // 1. Textures & HD-2D Pixel Materials
  const textures = createHollowTextures();
  disposables.push(textures.alcoveBark, textures.hollowFloor);

  const floorMat = createPixelForestMaterial({
    map: textures.hollowFloor,
    color: '#cfd4be',
    vertexColors: true,
    dappleStrength: 0.08,
    celSteps: 4.0,
    rimStrength: 0.0,
    fogScale: 0.40
  });
  disposables.push(floorMat);

  const alcoveBarkMat = createPixelForestMaterial({
    map: textures.alcoveBark,
    color: '#c9b39a',
    vertexColors: true,
    dappleStrength: 0.0,
    celSteps: 4.0,
    rimStrength: 0.0,
    fogScale: 0.42
  });
  disposables.push(alcoveBarkMat);

  // 2. Sculpted Floor + Shadowed Root-Bark Rear Alcove
  const floorGeo = createHollowFloorGeometry();
  disposables.push(floorGeo);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = true;
  worldScene.add(floorMesh);

  const backWallGeo = createAlcoveBackWallGeometry();
  disposables.push(backWallGeo);
  const backWallMesh = new THREE.Mesh(backWallGeo, alcoveBarkMat);
  backWallMesh.castShadow = true;
  backWallMesh.receiveShadow = true;
  worldScene.add(backWallMesh);

  // Two asymmetric gnarled flank root ribs create subtle overlapping 3D depth and parallax
  const leftRibGeo = createRootButtressRibGeometry({
    baseX: -1.36,
    baseZ: -0.96,
    topX: -1.96,
    topZ: -1.88,
    height: 4.8,
    baseRadius: 0.44,
    topRadius: 0.22,
    seed: 1.7
  });
  const rightRibGeo = createRootButtressRibGeometry({
    baseX: 1.50,
    baseZ: -0.90,
    topX: 2.08,
    topZ: -1.82,
    height: 5.0,
    baseRadius: 0.40,
    topRadius: 0.20,
    seed: 4.9
  });
  disposables.push(leftRibGeo, rightRibGeo);

  const leftRibMesh = new THREE.Mesh(leftRibGeo, alcoveBarkMat);
  leftRibMesh.castShadow = true;
  leftRibMesh.receiveShadow = true;
  worldScene.add(leftRibMesh);

  const rightRibMesh = new THREE.Mesh(rightRibGeo, alcoveBarkMat);
  rightRibMesh.castShadow = true;
  rightRibMesh.receiveShadow = true;
  worldScene.add(rightRibMesh);

  // 3. Minimal Chiaroscuro Lighting Rig
  const ambientHemi = new THREE.HemisphereLight('#0f221c', '#030605', 0.08);
  worldScene.add(ambientHemi);

  // Focused overhead SpotLight painting the soft sunlit floor clearing
  const skylightSpot = new THREE.SpotLight('#ffefc0', 82, 18, 0.215, 0.74, 1.35);
  skylightSpot.position.set(
    HOLLOW_LAYOUT.skylightOrigin.x - 0.30,
    HOLLOW_LAYOUT.skylightOrigin.y + 2.15,
    HOLLOW_LAYOUT.skylightOrigin.z - 0.34
  );
  skylightSpot.target.position.copy(HOLLOW_LAYOUT.poolCenter);
  skylightSpot.castShadow = true;
  skylightSpot.shadow.mapSize.set(1024, 1024);
  skylightSpot.shadow.camera.near = 1.2;
  skylightSpot.shadow.camera.far = 16.0;
  skylightSpot.shadow.bias = -0.0008;
  skylightSpot.shadow.normalBias = 0.04;
  worldScene.add(skylightSpot);
  worldScene.add(skylightSpot.target);

  // Soft warm-moss indirect bounce from the sunlit clearing kissing the floor apron & lower root ridges
  const floorBounce = new THREE.PointLight('#b8cc7d', 6.8, 6.2, 1.55);
  floorBounce.position.set(HOLLOW_LAYOUT.poolCenter.x, 0.78, HOLLOW_LAYOUT.poolCenter.z - 0.26);
  worldScene.add(floorBounce);

  // 4. Single Volumetric Shaft of Light in High-Res Overlay Pass
  const DEFAULT_LIGHT_CONFIG = {
    mood: 'noon',
    x: -0.72,
    y: 7.55,
    z: -0.80,
    tiltXDeg: 6.5,
    tiltZDeg: 7.4,
    beamWidth: 1.0,
    beamSpread: 0.65
  };
  const lightConfig = { ...DEFAULT_LIGHT_CONFIG };
  let activePipeline = null;
  let activeSpotBaseIntensity = LIGHT_MOODS.noon.spotIntensity;
  let activeBounceBaseIntensity = LIGHT_MOODS.noon.bounceIntensity;

  const tmpOrigin = new THREE.Vector3();
  const tmpRayDir = new THREE.Vector3();
  const tmpSpotPos = new THREE.Vector3();
  const tmpLandPos = new THREE.Vector3();
  const tmpBeamEnd = new THREE.Vector3();
  const tmpSunDir = new THREE.Vector3();

  const skylightBeam = createHollowSkylightBeam({
    topPoint: new THREE.Vector3(lightConfig.x, lightConfig.y, lightConfig.z),
    bottomPoint: new THREE.Vector3(
      HOLLOW_LAYOUT.poolCenter.x,
      HOLLOW_LAYOUT.poolCenter.y - 0.35,
      HOLLOW_LAYOUT.poolCenter.z
    ),
    intensity: LIGHT_MOODS.noon.beamIntensity
  });
  overlayScene.add(skylightBeam.group);

  function applyLightMood() {
    const m = LIGHT_MOODS[lightConfig.mood] || LIGHT_MOODS.noon;
    skylightBeam.uniforms.uCoreColor.value.set(m.beamCore);
    skylightBeam.uniforms.uMidColor.value.set(m.beamMid);
    skylightBeam.uniforms.uEdgeColor.value.set(m.beamEdge);
    skylightBeam.uniforms.uIntensity.value = m.beamIntensity;

    skylightSpot.color.set(m.spotColor);
    activeSpotBaseIntensity = m.spotIntensity;
    skylightSpot.intensity = m.spotIntensity;

    floorBounce.color.set(m.bounceColor);
    activeBounceBaseIntensity = m.bounceIntensity;
    floorBounce.intensity = m.bounceIntensity;

    ambientHemi.color.set(m.hemiSky);
    ambientHemi.groundColor.set(m.hemiGround);
    ambientHemi.intensity = m.hemiIntensity;

    forestUniforms.uFogLowColor.value.set(m.clearColor);
    forestUniforms.uFogHighColor.value.set(m.clearColor);
    forestUniforms.uFogSunColor.value.set(m.fogSunColor);
    forestUniforms.uShadowTint.value.set(...m.shadowTint);

    if (activePipeline) {
      activePipeline.clearColor.set(m.clearColor);
      activePipeline.edgeHighlightTint.set(...m.edgeTint);
      activePipeline.gradeShadow.set(...m.gradeShadow);
      activePipeline.gradeHighlight.set(...m.gradeHighlight);
    }
  }

  function applyLightConfig() {
    tmpOrigin.set(lightConfig.x, lightConfig.y, lightConfig.z);
    const tx = Math.tan(THREE.MathUtils.degToRad(lightConfig.tiltXDeg));
    const tz = Math.tan(THREE.MathUtils.degToRad(lightConfig.tiltZDeg));
    tmpRayDir.set(tx, -1, tz).normalize();

    // Intersect ray with approximate floor plane then refine against sculpted floor relief
    const tPlane = Math.max(1.2, (HOLLOW_LAYOUT.floorY - tmpOrigin.y) / tmpRayDir.y);
    const estX = tmpOrigin.x + tmpRayDir.x * tPlane;
    const estZ = tmpOrigin.z + tmpRayDir.z * tPlane;
    const floorY = sampleHollowFloorHeight(estX, estZ);
    const tHit = Math.max(1.2, (floorY - tmpOrigin.y) / tmpRayDir.y);
    tmpLandPos.set(
      tmpOrigin.x + tmpRayDir.x * tHit,
      floorY,
      tmpOrigin.z + tmpRayDir.z * tHit
    );

    // Extend beam slightly beneath landing point so soft depth-buffer feathering hugs the floor
    tmpBeamEnd.copy(tmpLandPos).addScaledVector(tmpRayDir, 0.38);
    skylightBeam.setEndpoints(tmpOrigin, tmpBeamEnd);
    skylightBeam.setProfile(lightConfig.beamWidth, lightConfig.beamSpread);

    // Position SpotLight slightly behind the visible top aperture along -rayDir
    tmpSpotPos.copy(tmpOrigin).addScaledVector(tmpRayDir, -1.15);
    skylightSpot.position.copy(tmpSpotPos);
    skylightSpot.target.position.copy(tmpLandPos);
    skylightSpot.target.updateMatrixWorld();

    const rayLen = tmpSpotPos.distanceTo(tmpLandPos);
    const coreBottomR = (0.46 + 0.72 * lightConfig.beamSpread) * lightConfig.beamWidth;
    skylightSpot.angle = THREE.MathUtils.clamp(Math.atan((coreBottomR * 1.65) / Math.max(2.0, rayLen)), 0.055, 0.74);
    skylightSpot.penumbra = THREE.MathUtils.clamp(0.45 + 0.29 * lightConfig.beamSpread, 0.32, 0.94);
    skylightSpot.distance = Math.max(18, rayLen + 9);
    skylightSpot.shadow.camera.far = Math.max(16, rayLen + 7);
    skylightSpot.shadow.camera.updateProjectionMatrix();

    // Keep floor bounce hovering gently above the actual sunlit landing zone and scaled with pool radius
    const poolScale = coreBottomR / 1.18;
    floorBounce.position.set(tmpLandPos.x, tmpLandPos.y + 0.78, tmpLandPos.z - 0.26);
    floorBounce.distance = THREE.MathUtils.clamp(3.6 + 2.6 * poolScale, 3.2, 9.5);

    // Sync shader sun direction and hero light pool with the active beam vector
    tmpSunDir.copy(tmpRayDir).negate();
    forestUniforms.uSunDir.value.copy(tmpSunDir);
    if (activePipeline) activePipeline.sunDir.copy(tmpSunDir);
    const poolFalloff = 0.42 / Math.max(0.25, poolScale * poolScale);
    setForestHeroPools([{ x: tmpLandPos.x, z: tmpLandPos.z, falloff: poolFalloff, gain: 1.0 }]);
  }
  applyLightMood();
  applyLightConfig();

  // 5. Portrait 9:16 Telephoto Camera & Gentle Single-Finger Parallax Drag (±14° yaw, ±6° pitch)
  const camera = new THREE.PerspectiveCamera(38, 9 / 16, 0.3, 60);
  const baseTarget = new THREE.Vector3(0.0, 2.15, -0.25);
  const baseDistance = 12.2;
  const basePitch = 0.105;
  let targetYaw = 0;
  let targetPitch = 0;
  let currentYaw = 0;
  let currentPitch = 0;

  let dragging = false;
  let activePointerId = null;
  let lastX = 0;
  let lastY = 0;

  function onPointerDown(e) {
    if (dragging) return;
    dragging = true;
    activePointerId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    if (!dragging || e.pointerId !== activePointerId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    targetYaw = THREE.MathUtils.clamp(targetYaw - dx * 0.0022, -0.24, 0.24);
    targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.0016, -0.09, 0.11);
  }

  function onPointerUp(e) {
    if (e.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
  }

  function onDoubleClick() {
    targetYaw = 0;
    targetPitch = 0;
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('dblclick', onDoubleClick);

  function applyCameraPose(elapsed = 0) {
    const idleYaw = Math.sin(elapsed * 0.22) * 0.010;
    const idlePitch = Math.cos(elapsed * 0.17) * 0.005;

    const yaw = currentYaw + idleYaw;
    const pitch = basePitch + currentPitch + idlePitch;

    const horiz = Math.cos(pitch) * baseDistance;
    camera.position.set(
      baseTarget.x + Math.sin(yaw) * horiz,
      baseTarget.y + Math.sin(pitch) * baseDistance,
      baseTarget.z + Math.cos(yaw) * horiz
    );
    camera.lookAt(baseTarget);
  }
  applyCameraPose(0);

  function configurePipeline(pipeline) {
    activePipeline = pipeline;
    pipeline.focusDistance = 12.2;
    pipeline.focusRange = 6.8;
    pipeline.dofStrength = 0.35;
    pipeline.tiltStrength = 0.0;
    pipeline.bloomThreshold = 0.66;
    pipeline.bloomStrength = 0.64;
    pipeline.bloomBoost = 1.0;
    pipeline.exposure = 1.08;
    pipeline.vignetteMin = 0.56;
    pipeline.sunDir.copy(forestUniforms.uSunDir.value);
    pipeline.celestialPresence = 1.0;
    applyLightMood();
  }

  function syncOverlayUniforms(state) {
    skylightBeam.uniforms.uSceneDepth.value = state.depthTexture;
    skylightBeam.uniforms.uResolution.value.set(state.overlayWidth, state.overlayHeight);
    skylightBeam.uniforms.uCameraNear.value = state.cameraNear;
    skylightBeam.uniforms.uCameraFar.value = state.cameraFar;
  }

  function update(dt, elapsed) {
    const damp = 1.0 - Math.exp(-dt * 6.5);
    currentYaw += (targetYaw - currentYaw) * damp;
    currentPitch += (targetPitch - currentPitch) * damp;
    applyCameraPose(elapsed);

    forestUniforms.uTime.value = elapsed;
    skylightBeam.uniforms.uTime.value = elapsed;

    const sunBreath = 1.0 + Math.sin(elapsed * 0.40) * 0.035 + Math.cos(elapsed * 0.68) * 0.016;
    skylightSpot.intensity = activeSpotBaseIntensity * sunBreath;
    floorBounce.intensity = activeBounceBaseIntensity * (0.96 + 0.04 * sunBreath);
  }

  function dispose() {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('dblclick', onDoubleClick);
    skylightBeam.dispose();
    for (const item of disposables) item.dispose();
  }

  return {
    worldScene,
    overlayScene,
    camera,
    lights: { ambientHemi, skylightSpot, floorBounce },
    skylightBeam,
    configurePipeline,
    syncOverlayUniforms,
    update,
    setViewAngles(yaw, pitch) {
      targetYaw = THREE.MathUtils.clamp(yaw, -0.24, 0.24);
      targetPitch = THREE.MathUtils.clamp(pitch, -0.09, 0.11);
    },
    getLightConfig() {
      return { ...lightConfig };
    },
    setLightConfig(partial = {}) {
      let moodChanged = false;
      if (typeof partial.mood === 'string' && LIGHT_MOODS[partial.mood] && partial.mood !== lightConfig.mood) {
        lightConfig.mood = partial.mood;
        moodChanged = true;
      }
      if (typeof partial.x === 'number') lightConfig.x = partial.x;
      if (typeof partial.y === 'number') lightConfig.y = partial.y;
      if (typeof partial.z === 'number') lightConfig.z = partial.z;
      if (typeof partial.tiltXDeg === 'number') lightConfig.tiltXDeg = partial.tiltXDeg;
      if (typeof partial.tiltZDeg === 'number') lightConfig.tiltZDeg = partial.tiltZDeg;
      if (typeof partial.beamWidth === 'number') lightConfig.beamWidth = partial.beamWidth;
      if (typeof partial.beamSpread === 'number') lightConfig.beamSpread = partial.beamSpread;
      if (moodChanged) applyLightMood();
      applyLightConfig();
      return { ...lightConfig };
    },
    resetLightConfig() {
      Object.assign(lightConfig, DEFAULT_LIGHT_CONFIG);
      applyLightMood();
      applyLightConfig();
      return { ...lightConfig };
    },
    dispose
  };
}
