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
    beamMid: '#cce6e0',
    beamEdge: '#68a2ae',
    beamIntensity: 1.0,
    spotColor: '#ffebd2',
    spotIntensity: 56,
    hotspotColor: '#fff5e4',
    hotspotIntensity: 48,
    bounceColor: '#8cb699',
    bounceIntensity: 6.2,
    stageBounceColor: '#9eb6a4',
    stageBounceIntensity: 8.8,
    hemiSky: '#152b30',
    hemiGround: '#04080a',
    hemiIntensity: 0.09,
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
    beamMid: '#e6f4dc',
    beamEdge: '#86bda8',
    beamIntensity: 1.06,
    spotColor: '#f5f2dc',
    spotIntensity: 58,
    hotspotColor: '#fff8dc',
    hotspotIntensity: 56,
    bounceColor: '#a6ca7c',
    bounceIntensity: 7.2,
    stageBounceColor: '#bfa272',
    stageBounceIntensity: 10.6,
    hemiSky: '#112520',
    hemiGround: '#030706',
    hemiIntensity: 0.08,
    clearColor: '#030807',
    fogSunColor: '#0e1b17',
    shadowTint: [0.0012, 0.0032, 0.0036],
    edgeTint: [1.04, 1.0, 0.76],
    gradeShadow: [-0.004, 0.005, 0.007],
    gradeHighlight: [0.013, 0.011, 0.001]
  },
  dusk: {
    label: '黄昏暖金',
    beamCore: '#ffebb8',
    beamMid: '#e8a862',
    beamEdge: '#7d625c',
    beamIntensity: 1.08,
    spotColor: '#f2b86d',
    spotIntensity: 60,
    hotspotColor: '#ffe09c',
    hotspotIntensity: 60,
    bounceColor: '#ba894c',
    bounceIntensity: 7.0,
    stageBounceColor: '#c9864c',
    stageBounceIntensity: 11.2,
    hemiSky: '#1e1a28',
    hemiGround: '#060408',
    hemiIntensity: 0.085,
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
    beamMid: '#96c4e8',
    beamEdge: '#447699',
    beamIntensity: 0.94,
    spotColor: '#9ec8f0',
    spotIntensity: 44,
    hotspotColor: '#dcefff',
    hotspotIntensity: 42,
    bounceColor: '#548ca6',
    bounceIntensity: 5.4,
    stageBounceColor: '#6694b4',
    stageBounceIntensity: 7.6,
    hemiSky: '#0d1d2e',
    hemiGround: '#020509',
    hemiIntensity: 0.09,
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
    topX: -1.98,
    topZ: -1.90,
    height: 5.5,
    baseRadius: 0.44,
    topRadius: 0.22,
    seed: 1.7
  });
  const rightRibGeo = createRootButtressRibGeometry({
    baseX: 1.50,
    baseZ: -0.90,
    topX: 2.10,
    topZ: -1.84,
    height: 5.6,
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

  // Outer clearing fill SpotLight (Tier 2: mid-lit damp moss apron around the sunlit focal point)
  const skylightSpot = new THREE.SpotLight('#f5f2dc', 58, 18, 0.215, 0.82, 1.35);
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

  // Tight Hero Sweet-Spot SpotLight (Tier 1: crisp warm focal jewel where the primary sun-ribbon lands)
  const heroHotspot = new THREE.SpotLight('#fff8dc', 56, 18, 0.095, 0.62, 1.35);
  heroHotspot.position.copy(skylightSpot.position);
  heroHotspot.target.position.copy(HOLLOW_LAYOUT.poolCenter);
  worldScene.add(heroHotspot);
  worldScene.add(heroHotspot.target);

  // Layer 3A: Soft floor-clearing moss bounce lifting lower root toes & surrounding moss apron
  const floorBounce = new THREE.PointLight('#a6ca7c', 7.2, 6.8, 1.52);
  floorBounce.position.set(HOLLOW_LAYOUT.poolCenter.x, 0.82, HOLLOW_LAYOUT.poolCenter.z - 0.18);
  worldScene.add(floorBounce);

  // Layer 3B: Dedicated Stage Bounce GI illuminating the Chapter-1 vertical root-bark alcove
  // Decoupled from overhead sunbeam width/height so slender natural shafts can coexist with a legible root stage
  const alcoveStageBounce = new THREE.PointLight('#bfa272', 10.6, 7.6, 1.45);
  alcoveStageBounce.position.set(0.06, 2.05, 0.32);
  worldScene.add(alcoveStageBounce);

  // 4. Single Volumetric Shaft of Light in High-Res Overlay Pass (decoupled from stage GI)
  const DEFAULT_LIGHT_CONFIG = {
    mood: 'noon',
    x: -0.78,
    y: 7.90,
    z: -0.82,
    tiltXDeg: 6.5,
    tiltZDeg: 6.5,
    beamWidth: 1.70,
    beamSpread: 1.80,
    stageBounce: 1.80
  };
  const lightConfig = { ...DEFAULT_LIGHT_CONFIG };
  let activePipeline = null;
  let activeSpotBaseIntensity = LIGHT_MOODS.noon.spotIntensity;
  let activeHotspotBaseIntensity = LIGHT_MOODS.noon.hotspotIntensity;
  let activeBounceBaseIntensity = LIGHT_MOODS.noon.bounceIntensity;
  let activeStageBounceBaseIntensity = LIGHT_MOODS.noon.stageBounceIntensity;

  const tmpOrigin = new THREE.Vector3();
  const tmpRayDir = new THREE.Vector3();
  const tmpSpotPos = new THREE.Vector3();
  const tmpLandPos = new THREE.Vector3();
  const tmpHotspotTarget = new THREE.Vector3();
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

    heroHotspot.color.set(m.hotspotColor);
    activeHotspotBaseIntensity = m.hotspotIntensity;
    heroHotspot.intensity = m.hotspotIntensity;

    floorBounce.color.set(m.bounceColor);
    activeBounceBaseIntensity = m.bounceIntensity;
    floorBounce.intensity = m.bounceIntensity * lightConfig.stageBounce;

    alcoveStageBounce.color.set(m.stageBounceColor);
    activeStageBounceBaseIntensity = m.stageBounceIntensity;
    alcoveStageBounce.intensity = m.stageBounceIntensity * lightConfig.stageBounce;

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
    // Match outer clearing cone + tight hero hotspot cone to the parallel multi-ribbon bundle footprint
    const bundleBottomR = (0.86 + 0.56 * lightConfig.beamSpread) * lightConfig.beamWidth;
    const outerAngle = THREE.MathUtils.clamp(Math.atan((bundleBottomR * 1.48) / Math.max(2.0, rayLen)), 0.065, 0.72);
    skylightSpot.angle = outerAngle;
    skylightSpot.penumbra = THREE.MathUtils.clamp(0.62 + 0.24 * lightConfig.beamSpread, 0.45, 0.94);
    skylightSpot.distance = Math.max(18, rayLen + 9);
    skylightSpot.shadow.camera.far = Math.max(16, rayLen + 7);
    skylightSpot.shadow.camera.updateProjectionMatrix();

    // Offset tight hero hotspot slightly toward the primary hero sun-ribbon landing spot
    tmpHotspotTarget.set(tmpLandPos.x - 0.08 * lightConfig.beamWidth, tmpLandPos.y, tmpLandPos.z + 0.05 * lightConfig.beamWidth);
    heroHotspot.position.copy(tmpSpotPos);
    heroHotspot.target.position.copy(tmpHotspotTarget);
    heroHotspot.target.updateMatrixWorld();
    heroHotspot.angle = THREE.MathUtils.clamp(outerAngle * 0.48, 0.04, 0.36);
    heroHotspot.penumbra = 0.60;
    heroHotspot.distance = skylightSpot.distance;

    // Decoupled stage GI: gently follows landing bias horizontally without collapsing when sunbeams are slender
    const poolScale = bundleBottomR / 1.06;
    const clampedBounceX = THREE.MathUtils.clamp(tmpLandPos.x, -1.2, 1.2);
    const clampedBounceZ = THREE.MathUtils.clamp(tmpLandPos.z, -0.8, 0.9);
    floorBounce.position.set(clampedBounceX, tmpLandPos.y + 0.82, clampedBounceZ - 0.18);
    floorBounce.distance = 6.8;
    floorBounce.intensity = activeBounceBaseIntensity * lightConfig.stageBounce;

    alcoveStageBounce.position.set(clampedBounceX * 0.45, 2.05, 0.32 + clampedBounceZ * 0.2);
    alcoveStageBounce.intensity = activeStageBounceBaseIntensity * lightConfig.stageBounce;

    // Sync shader sun direction and hero light pool with the active beam vector
    tmpSunDir.copy(tmpRayDir).negate();
    forestUniforms.uSunDir.value.copy(tmpSunDir);
    if (activePipeline) activePipeline.sunDir.copy(tmpSunDir);
    const poolFalloff = 0.46 / Math.max(0.32, poolScale * poolScale);
    setForestHeroPools([{ x: tmpHotspotTarget.x, z: tmpHotspotTarget.z, falloff: poolFalloff, gain: 1.05 }]);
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
    skylightBeam.uniforms.uDpr.value = state.dpr;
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
    heroHotspot.intensity = activeHotspotBaseIntensity * (0.98 + 0.05 * sunBreath);
    floorBounce.intensity = activeBounceBaseIntensity * lightConfig.stageBounce * (0.96 + 0.04 * sunBreath);
    alcoveStageBounce.intensity = activeStageBounceBaseIntensity * lightConfig.stageBounce * (0.97 + 0.03 * sunBreath);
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
    lights: { ambientHemi, skylightSpot, heroHotspot, floorBounce, alcoveStageBounce },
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
      if (typeof partial.stageBounce === 'number') lightConfig.stageBounce = partial.stageBounce;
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
