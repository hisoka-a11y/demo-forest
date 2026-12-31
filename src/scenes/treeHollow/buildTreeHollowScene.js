import * as THREE from 'three';
import { createPixelForestMaterial, forestUniforms, setForestHeroPools } from '../../art/forestMaterial.js';
import { createHollowTextures } from './hollowTextures.js';
import {
  HOLLOW_LAYOUT,
  evalHollowMossGrowth,
  sampleHollowFloorHeight,
  sampleHollowSurface,
  createHollowFloorGeometry,
  createHollowMossMantleGeometry,
  createAlcoveBackWallGeometry,
  createGnarledRootFlareGeometry,
  createForegroundThresholdRootGeometry,
  createForegroundRightRootGeometry,
  createHalfTuckedDryLeafGeometry
} from './hollowGeometry.js';
import { createHollowSkylightBeam } from './skylightBeam.js';
import { createCanopyCrevice } from './canopyCrevice.js';
import { createHollowSpiderSilk } from './spiderSilk.js';

const LIGHT_MOODS = {
  dawn: {
    label: '清晨',
    beamCore: '#fff1dc',
    beamMid: '#c6e8e0',
    beamEdge: '#5c9aa6',
    beamIntensity: 1.08,
    spotColor: '#f6e2ca',
    spotIntensity: 56,
    hotspotColor: '#ffebd0',
    hotspotIntensity: 58,
    bounceColor: '#86baa6',
    bounceIntensity: 7.6,
    stageBounceColor: '#7ea4a4',
    stageBounceIntensity: 9.2,
    hemiSky: '#1e4248',
    hemiGround: '#040a0c',
    hemiIntensity: 0.13,
    clearColor: '#040c0e',
    fogSunColor: '#152a2e',
    shadowTint: [0.0020, 0.0052, 0.0066],
    rimColor: [1.04, 0.94, 0.78],
    edgeTint: [1.08, 0.96, 0.82],
    gradeShadow: [-0.006, 0.009, 0.016],
    gradeHighlight: [0.018, 0.011, 0.002],
    floorTint: '#b8bcb6',
    mossTint: '#96b2a6',
    barkTint: '#acb2b0',
    rootTint: '#8a9292',
    leafTint: '#8a887c',
    exposure: 1.05,
    bloomThreshold: 0.66,
    // 3-stop perceptual sRGB [0..255] dark-hollow ramp (deep corner -> mid dark -> near-stage air)
    shroudFarSrgb: [1, 5, 7],
    shroudMidSrgb: [5, 13, 17],
    shroudNearSrgb: [13, 19, 18],
    creviceRimWarm: '#c8dfd8',
    creviceRimCool: '#5b8286',
    creviceRimIntensity: 0.165
  },
  noon: {
    label: '正午清光',
    beamCore: '#fff9e6',
    beamMid: '#e6f0d0',
    beamEdge: '#6da8b6',
    beamIntensity: 1.06,
    spotColor: '#fff1d4',
    spotIntensity: 66,
    hotspotColor: '#ffe9b8',
    hotspotIntensity: 80,
    bounceColor: '#8eb68c',
    bounceIntensity: 7.4,
    // Cool slate-teal forest-shadow fill eliminates olive mud on rear timber while warm sunlit
    // spotlights carve a luminous daytime clearing pool (classic cool-shadow / warm-light split)
    stageBounceColor: '#7e9fb2',
    stageBounceIntensity: 10.6,
    hemiSky: '#162d42',
    hemiGround: '#04080e',
    hemiIntensity: 0.16,
    clearColor: '#03080e',
    fogSunColor: '#102432',
    shadowTint: [0.0020, 0.0052, 0.0108],
    rimColor: [1.02, 0.96, 0.76],
    edgeTint: [1.06, 0.99, 0.78],
    gradeShadow: [-0.007, 0.004, 0.017],
    gradeHighlight: [0.020, 0.015, -0.006],
    floorTint: '#c2b9a8',
    mossTint: '#a6be92',
    barkTint: '#b0b2ae',
    rootTint: '#889298',
    leafTint: '#968a74',
    exposure: 1.07,
    bloomThreshold: 0.66,
    // Deep forest pine-indigo air near stage -> twilight indigo -> velvet near-black corners
    shroudFarSrgb: [1, 4, 8],
    shroudMidSrgb: [5, 12, 19],
    shroudNearSrgb: [12, 19, 22],
    creviceRimWarm: '#d6d8b4',
    creviceRimCool: '#4d7084',
    creviceRimIntensity: 0.17
  },
  dusk: {
    label: '黄昏暖金',
    beamCore: '#fff4cc',
    beamMid: '#f2c978',
    beamEdge: '#8c7b64',
    beamIntensity: 1.15,
    spotColor: '#f5ce7c',
    spotIntensity: 60,
    hotspotColor: '#ffe59c',
    hotspotIntensity: 72,
    bounceColor: '#bda35c',
    bounceIntensity: 7.8,
    // Warm ochre-olive bounce paired with smoky ash-umber shadows gives evening golden wood without plum/burgundy shift
    stageBounceColor: '#a29a7c',
    stageBounceIntensity: 9.2,
    hemiSky: '#252628',
    hemiGround: '#070606',
    hemiIntensity: 0.12,
    clearColor: '#060607',
    fogSunColor: '#211c16',
    shadowTint: [0.0018, 0.0022, 0.0028],
    rimColor: [1.00, 0.82, 0.52],
    edgeTint: [1.12, 1.00, 0.56],
    gradeShadow: [0.000, 0.003, 0.004],
    gradeHighlight: [0.019, 0.015, -0.010],
    floorTint: '#b8b098',
    mossTint: '#aaac84',
    barkTint: '#a09c88',
    rootTint: '#827c6c',
    leafTint: '#96886c',
    exposure: 1.07,
    bloomThreshold: 0.64,
    // Warm smoky ochre-umber near lit soil -> muted dusk ash-brown -> deep charcoal corners
    shroudFarSrgb: [4, 4, 5],
    shroudMidSrgb: [12, 11, 10],
    shroudNearSrgb: [21, 16, 11],
    creviceRimWarm: '#dfb278',
    creviceRimCool: '#6c6258',
    creviceRimIntensity: 0.185
  },
  moon: {
    label: '月光',
    beamCore: '#eef7ff',
    beamMid: '#8ec2e6',
    beamEdge: '#3d6f8e',
    beamIntensity: 1.02,
    spotColor: '#9ac6ee',
    spotIntensity: 52,
    hotspotColor: '#dff0ff',
    hotspotIntensity: 60,
    bounceColor: '#4e88a2',
    bounceIntensity: 7.2,
    stageBounceColor: '#6694b4',
    stageBounceIntensity: 10.2,
    hemiSky: '#12263c',
    hemiGround: '#02060b',
    hemiIntensity: 0.12,
    clearColor: '#02070d',
    fogSunColor: '#0b1b2b',
    shadowTint: [0.0012, 0.0032, 0.0066],
    rimColor: [0.64, 0.84, 1.00],
    edgeTint: [0.74, 0.92, 1.16],
    gradeShadow: [-0.006, 0.003, 0.016],
    gradeHighlight: [-0.004, 0.008, 0.022],
    floorTint: '#9eb0be',
    mossTint: '#84a6aa',
    barkTint: '#a0b0be',
    rootTint: '#7e8fa0',
    leafTint: '#64727e',
    exposure: 1.07,
    bloomThreshold: 0.60,
    // Misty moonlit slate-blue hugging stage -> deep navy -> midnight velvet corners
    shroudFarSrgb: [1, 3, 7],
    shroudMidSrgb: [3, 9, 17],
    shroudNearSrgb: [8, 14, 23],
    creviceRimWarm: '#92bce0',
    creviceRimCool: '#3e6284',
    creviceRimIntensity: 0.165
  }
};

const SHADING_MODES = {
  cel: { label: '4阶像素', celBlend: 0.92 },
  soft: { label: '柔阶微光', celBlend: 0.42 },
  hdr: { label: '丝滑HDR', celBlend: 0.0 }
};

// Dithered Darkness Shroud envelope (shared across moods; 3-stop sRGB ramps live in LIGHT_MOODS).
// Anchored to the heart of the 3D stage (0.04, 0.85, -0.55) so the hollow cavity & skylight corridor
// drift naturally with ±14° single-finger parallax instead of acting as a screen-locked vignette.
const SHROUD_ANCHOR = new THREE.Vector3(0.04, 0.85, -0.55);
const SHROUD_SHAPE = {
  radii: [0.33, 0.185, 0.205],
  tilts: [0.22, 0.07],
  fade: [0.75, 2.35],
  warp: 0.065,
  levels: 5,
  sceneFloor: 0.28,
  beamStrength: 0.48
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

  // Calibrate depth-fog onset right behind the midground hero clearing (dist ~10.8) so foreground
  // roots & spider stay 100% crisp while the rear bark wall (dist ~12.7-13.4) recedes subtly into mist
  forestUniforms.uSunDir.value.copy(beamDir);
  forestUniforms.uFogLowColor.value.set('#030706');
  forestUniforms.uFogHighColor.value.set('#030706');
  forestUniforms.uFogSunColor.value.set('#0b1512');
  forestUniforms.uFogNear.value = 11.75;
  forestUniforms.uFogFar.value = 19.2;
  forestUniforms.uRimColor.value.set(1.0, 0.94, 0.62);
  forestUniforms.uShadowTint.value.set(0.0012, 0.0030, 0.0034);
  forestUniforms.uCelestialPresence.value = 1.0;
  forestUniforms.uWindIntensity.value = 0.25;
  forestUniforms.uFocusFadeStrength.value = 0.0;
  setForestHeroPools([
    { x: HOLLOW_LAYOUT.poolCenter.x, z: HOLLOW_LAYOUT.poolCenter.z, falloff: 0.42, gain: 1.0 }
  ]);

  // 1. Textures & HD-2D Pixel Materials (separated across Foreground / Midground / Background depth planes)
  const textures = createHollowTextures();
  disposables.push(textures.alcoveBark, textures.hollowHumus, textures.hollowMoss, textures.dryLeaf);

  const floorMat = createPixelForestMaterial({
    map: textures.hollowHumus,
    color: '#cbbba6',
    vertexColors: true,
    dappleStrength: 0.06,
    celSteps: 4.0,
    rimStrength: 0.0,
    fogScale: 0.28
  });
  disposables.push(floorMat);

  const mossMat = createPixelForestMaterial({
    map: textures.hollowMoss,
    color: '#9ca88e',
    vertexColors: true,
    mossEdgeCutout: true,
    dappleStrength: 0.10,
    celSteps: 4.0,
    rimStrength: 0.0,
    fogScale: 0.25
  });
  disposables.push(mossMat);

  // Rear climbable bark wall: authentic carved ancient timber with Method 1 (normal transfer) +
  // Method 2 (world-space 4x4 Bayer soil-to-bark seam dithering) so bark & humus fuse seamlessly
  const alcoveBarkMat = createPixelForestMaterial({
    map: textures.alcoveBark,
    color: '#b0b2ae',
    vertexColors: true,
    dappleStrength: 0.0,
    celSteps: 4.0,
    rimStrength: 0.0,
    fogScale: 0.44,
    groundBlend: true,
    groundMap: textures.hollowHumus,
    groundTint: '#c2b9a8',
    groundTileSpan: 11.6,
    groundTileRepeat: 3.2
  });
  disposables.push(alcoveBarkMat);

  // Foreground framing roots: shares the exact same carved ancient-bark texture & Bayer soil blend
  // while sitting ~20% deeper in shadow value so flanking roots frame the clearing with clear depth
  const foregroundRootMat = createPixelForestMaterial({
    map: textures.alcoveBark,
    color: '#889298',
    vertexColors: true,
    dappleStrength: 0.0,
    celSteps: 4.0,
    rimStrength: 0.0,
    fogScale: 0.14,
    groundBlend: true,
    groundMap: textures.hollowHumus,
    groundTint: '#c2b9a8',
    groundTileSpan: 11.6,
    groundTileRepeat: 3.2
  });
  disposables.push(foregroundRootMat);

  const dryLeafMat = createPixelForestMaterial({
    map: textures.dryLeaf,
    color: '#968670',
    emissiveIntensity: 0.0,
    vertexColors: true,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    foliageDome: true,
    subsurface: 0.08,
    dappleStrength: 0.06,
    celSteps: 4.0,
    rimStrength: 0.0,
    fogScale: 0.40
  });
  disposables.push(dryLeafMat);

  // 2. Double-Layer Floor (Humus Underbed + 3D Moss Cushions) & Asymmetric Root Alcove
  const floorGeo = createHollowFloorGeometry();
  disposables.push(floorGeo);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.receiveShadow = true;
  worldScene.add(floorMesh);

  const mossGeo = createHollowMossMantleGeometry();
  disposables.push(mossGeo);
  const mossCushionMesh = new THREE.Mesh(mossGeo, mossMat);
  mossCushionMesh.castShadow = false;
  mossCushionMesh.receiveShadow = true;
  worldScene.add(mossCushionMesh);

  const backWallGeo = createAlcoveBackWallGeometry();
  disposables.push(backWallGeo);
  const backWallMesh = new THREE.Mesh(backWallGeo, alcoveBarkMat);
  backWallMesh.castShadow = true;
  backWallMesh.receiveShadow = true;
  worldScene.add(backWallMesh);

  // Asymmetric spine-driven diagonal root flares break the old vertical twin-post silhouette
  const leftHeroRootGeo = createGnarledRootFlareGeometry({
    points: [
      [-2.05, 3.05, -1.72],
      [-1.62, 1.55, -1.16],
      [-1.38, 0.36, -0.58],
      [-1.26, sampleHollowFloorHeight(-1.26, 0.06) + 0.16, 0.06],
      [-1.02, sampleHollowFloorHeight(-1.02, 0.62) + 0.10, 0.62],
      [-0.68, sampleHollowFloorHeight(-0.68, 0.96) - 0.14, 0.96]
    ],
    radii: [0.22, 0.29, 0.33, 0.24, 0.16, 0.09],
    fluteScale: 0.16,
    seed: 1.7,
    lightBias: 1.08
  });
  const rightAlcoveRootGeo = createGnarledRootFlareGeometry({
    points: [
      [2.05, 2.75, -1.72],
      [1.72, 1.38, -1.26],
      [1.42, 0.42, -0.82],
      [1.28, sampleHollowFloorHeight(1.28, -0.32) + 0.11, -0.32],
      [1.16, sampleHollowFloorHeight(1.16, 0.08) - 0.13, 0.08]
    ],
    radii: [0.16, 0.22, 0.24, 0.17, 0.09],
    fluteScale: 0.14,
    seed: 4.9,
    lightBias: 0.94
  });
  const rightLowSpurGeo = createGnarledRootFlareGeometry({
    points: [
      [2.22, 0.95, -0.52],
      [1.82, 0.42, -0.06],
      [1.52, sampleHollowFloorHeight(1.52, 0.32) + 0.09, 0.32],
      [1.26, sampleHollowFloorHeight(1.26, 0.72) - 0.12, 0.72]
    ],
    radii: [0.17, 0.18, 0.13, 0.07],
    fluteScale: 0.13,
    seed: 8.3,
    lightBias: 0.88
  });
  disposables.push(leftHeroRootGeo, rightAlcoveRootGeo, rightLowSpurGeo);

  const leftHeroRootMesh = new THREE.Mesh(leftHeroRootGeo, foregroundRootMat);
  leftHeroRootMesh.castShadow = true;
  leftHeroRootMesh.receiveShadow = true;
  worldScene.add(leftHeroRootMesh);

  const rightAlcoveRootMesh = new THREE.Mesh(rightAlcoveRootGeo, foregroundRootMat);
  rightAlcoveRootMesh.castShadow = true;
  rightAlcoveRootMesh.receiveShadow = true;
  worldScene.add(rightAlcoveRootMesh);

  const rightLowSpurMesh = new THREE.Mesh(rightLowSpurGeo, foregroundRootMat);
  rightLowSpurMesh.castShadow = true;
  rightLowSpurMesh.receiveShadow = true;
  worldScene.add(rightLowSpurMesh);

  // Two broad, low, asymmetric root toes rooted deep inside the rear trunk wall so they emerge
  // tangentially (no detached top ends, no parallel stick lines) and cradle the sunlit clearing
  const rearCenterRootToeGeo = createGnarledRootFlareGeometry({
    points: [
      [-0.58, 0.56, -1.94],
      [-0.46, 0.14, -1.56],
      [-0.24, sampleHollowFloorHeight(-0.24, -1.16) + 0.046, -1.16],
      [-0.02, sampleHollowFloorHeight(-0.02, -0.82) - 0.09, -0.82]
    ],
    radii: [0.23, 0.195, 0.135, 0.048],
    fluteScale: 0.12,
    seed: 12.4,
    lightBias: 0.60,
    flattenY: 0.50,
    groundBlendMode: 'creeping'
  });
  const rearRightRootToeGeo = createGnarledRootFlareGeometry({
    points: [
      [0.86, 0.48, -1.68],
      [0.68, 0.11, -1.36],
      [0.48, sampleHollowFloorHeight(0.48, -1.04) + 0.032, -1.04],
      [0.32, sampleHollowFloorHeight(0.32, -0.78) - 0.09, -0.78]
    ],
    radii: [0.22, 0.175, 0.115, 0.042],
    fluteScale: 0.11,
    seed: 21.7,
    lightBias: 0.54,
    flattenY: 0.45,
    groundBlendMode: 'creeping'
  });
  disposables.push(rearCenterRootToeGeo, rearRightRootToeGeo);

  const rearCenterRootToeMesh = new THREE.Mesh(rearCenterRootToeGeo, alcoveBarkMat);
  rearCenterRootToeMesh.castShadow = false;
  rearCenterRootToeMesh.receiveShadow = true;
  worldScene.add(rearCenterRootToeMesh);

  const rearRightRootToeMesh = new THREE.Mesh(rearRightRootToeGeo, alcoveBarkMat);
  rearRightRootToeMesh.castShadow = false;
  rearRightRootToeMesh.receiveShadow = true;
  worldScene.add(rearRightRootToeMesh);

  // Asymmetric foreground creeping root toes anchor both lower corners softly while letting center humus melt into void
  const foregroundRootGeo = createForegroundThresholdRootGeometry();
  const foregroundRightRootGeo = createForegroundRightRootGeometry();
  disposables.push(foregroundRootGeo, foregroundRightRootGeo);
  const foregroundRootMesh = new THREE.Mesh(foregroundRootGeo, foregroundRootMat);
  foregroundRootMesh.castShadow = false;
  foregroundRootMesh.receiveShadow = true;
  worldScene.add(foregroundRootMesh);

  const foregroundRightRootMesh = new THREE.Mesh(foregroundRightRootGeo, foregroundRootMat);
  foregroundRightRootMesh.castShadow = false;
  foregroundRightRootMesh.receiveShadow = true;
  worldScene.add(foregroundRightRootMesh);

  // Single half-tucked curled dry leaf at the right twilight moss border as a ~3cm micro-scale anchor
  const dryLeafGeo = createHalfTuckedDryLeafGeometry(0.42, 0.62);
  disposables.push(dryLeafGeo);
  const dryLeafMesh = new THREE.Mesh(dryLeafGeo, dryLeafMat);
  dryLeafMesh.castShadow = false;
  dryLeafMesh.receiveShadow = true;
  const leafBaseX = 0.88;
  const leafBaseZ = 0.48;
  dryLeafMesh.position.set(leafBaseX, sampleHollowFloorHeight(leafBaseX, leafBaseZ) + 0.016, leafBaseZ);
  dryLeafMesh.rotation.set(0.02, 0.48, -0.05);
  worldScene.add(dryLeafMesh);

  // Generic stage container for decoupled actors/protagonists (zero entity imports in scene code)
  const actorRoot = new THREE.Group();
  actorRoot.name = 'HollowStageActorRoot';
  worldScene.add(actorRoot);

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

  // Layer 3A: Soft floor-clearing moss bounce lifting lower root toes & surrounding moss apron.
  // Suspended high enough (y = 1.85, gentle decay) that foreground actors standing in the clearing
  // receive smooth ambient bounce rather than close-range inverse-square forehead overexposure.
  const floorBounce = new THREE.PointLight('#a6ca7c', 8.4, 8.4, 1.12);
  floorBounce.position.set(HOLLOW_LAYOUT.poolCenter.x, 1.85, HOLLOW_LAYOUT.poolCenter.z + 0.14);
  worldScene.add(floorBounce);

  // Layer 3B: Dedicated Stage Bounce GI illuminating the Chapter-1 vertical root-bark stage
  // Positioned higher & aligned with the overhead skylight vector so ancient bark reads as
  // top-lit daytime forest shelter (never a low center-floor campfire radiating outward).
  const alcoveStageBounce = new THREE.PointLight('#92ae98', 12.2, 9.2, 1.32);
  alcoveStageBounce.position.set(-0.18, 2.55, 0.72);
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
  let pixelScale = 2;
  // A/B toggles (`?shroud=0` / `?crevice=0` / `?silk=0` / `?shading=cel|soft|hdr`)
  const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  let shadingMode = SHADING_MODES[searchParams?.get('shading')] ? searchParams.get('shading') : 'soft';
  let shroudEnabled = !searchParams || searchParams.get('shroud') !== '0';
  let creviceEnabled = !searchParams || searchParams.get('crevice') !== '0';
  let silkEnabled = !searchParams || searchParams.get('silk') !== '0';
  const tmpShroudAnchor = new THREE.Vector3();
  const tmpShroudBeamTop = new THREE.Vector3();
  const tmpShroudBeamBot = new THREE.Vector3();
  const beamCorridorTopWorld = new THREE.Vector3(-0.45, 5.0, -0.49);
  const beamCorridorBotWorld = new THREE.Vector3(HOLLOW_LAYOUT.poolCenter.x, 0.0, HOLLOW_LAYOUT.poolCenter.z);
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

  // Ultra-subtle overhanging hollow crevice silhouette + 1-2px grazing skylight rim in worldScene
  const canopyCrevice = createCanopyCrevice();
  canopyCrevice.setVisible(creviceEnabled);
  worldScene.add(canopyCrevice.group);

  // Backlit micro-scale jumping-spider dragline silk threads in high-res overlayScene
  const spiderSilk = createHollowSpiderSilk();
  spiderSilk.setVisible(silkEnabled);
  overlayScene.add(spiderSilk.group);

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

    floorMat.color.set(m.floorTint);
    mossMat.color.set(m.mossTint);
    alcoveBarkMat.color.set(m.barkTint);
    alcoveBarkMat.userData.groundTint?.set(m.floorTint);
    foregroundRootMat.color.set(m.rootTint);
    foregroundRootMat.userData.groundTint?.set(m.floorTint);
    dryLeafMat.color.set(m.leafTint);

    forestUniforms.uFogLowColor.value.set(m.clearColor);
    forestUniforms.uFogHighColor.value.set(m.clearColor);
    forestUniforms.uFogSunColor.value.set(m.fogSunColor);
    forestUniforms.uShadowTint.value.set(...m.shadowTint);
    forestUniforms.uRimColor.value.set(...m.rimColor);
    forestUniforms.uCelBlend.value = (SHADING_MODES[shadingMode] || SHADING_MODES.soft).celBlend;

    canopyCrevice.setMood({
      rimWarm: m.creviceRimWarm,
      rimCool: m.creviceRimCool,
      rimIntensity: m.creviceRimIntensity
    });
    spiderSilk.setMood({
      coreColor: m.beamCore,
      midColor: m.beamMid,
      intensity: m.beamIntensity
    });

    if (activePipeline) {
      const sh = activePipeline.shroud;
      sh.strength = shroudEnabled ? 1.0 : 0.0;
      sh.radii.set(...SHROUD_SHAPE.radii);
      sh.tilts.set(...SHROUD_SHAPE.tilts);
      sh.fade.set(...SHROUD_SHAPE.fade);
      sh.warp = SHROUD_SHAPE.warp;
      sh.levels = SHROUD_SHAPE.levels;
      sh.sceneFloor = SHROUD_SHAPE.sceneFloor;
      sh.beamStrength = SHROUD_SHAPE.beamStrength;
      sh.farSrgb.set(m.shroudFarSrgb[0] / 255, m.shroudFarSrgb[1] / 255, m.shroudFarSrgb[2] / 255);
      sh.midSrgb.set(m.shroudMidSrgb[0] / 255, m.shroudMidSrgb[1] / 255, m.shroudMidSrgb[2] / 255);
      sh.nearSrgb.set(m.shroudNearSrgb[0] / 255, m.shroudNearSrgb[1] / 255, m.shroudNearSrgb[2] / 255);
      activePipeline.clearColor.set(m.clearColor);
      activePipeline.edgeHighlightTint.set(...m.edgeTint);
      activePipeline.gradeShadow.set(...m.gradeShadow);
      activePipeline.gradeHighlight.set(...m.gradeHighlight);
      activePipeline.exposure = m.exposure;
      activePipeline.bloomThreshold = m.bloomThreshold;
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

    // Track world-space upper beam entry & landing point so the darkness shroud's skylight corridor follows the beam
    const tCorridorTop = Math.max(0.0, (5.0 - tmpOrigin.y) / Math.min(-0.1, tmpRayDir.y));
    beamCorridorTopWorld.copy(tmpOrigin).addScaledVector(tmpRayDir, tCorridorTop);
    beamCorridorBotWorld.copy(tmpLandPos);
    canopyCrevice.setBeamAxis(tmpOrigin, tmpRayDir, lightConfig.beamWidth);
    spiderSilk.setBeamAxis(tmpOrigin, tmpRayDir, lightConfig.beamWidth);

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
    floorBounce.position.set(clampedBounceX, tmpLandPos.y + 1.85, clampedBounceZ + 0.14);
    floorBounce.distance = 8.4;
    floorBounce.intensity = activeBounceBaseIntensity * lightConfig.stageBounce;

    alcoveStageBounce.position.set(clampedBounceX * 0.45 - 0.18, 2.55, 0.72 + clampedBounceZ * 0.16);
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

  // 5. Portrait 9:16 Macro-Telephoto Pure Free Camera (±14° gentle parallax driven by unified gesture dispatcher)
  const camera = new THREE.PerspectiveCamera(36, 9 / 16, 0.3, 60);
  const baseTarget = new THREE.Vector3(0.04, 1.58, -0.08);
  const stageFocalPoint = new THREE.Vector3(HOLLOW_LAYOUT.poolCenter.x, 0.12, HOLLOW_LAYOUT.poolCenter.z + 0.06);
  const baseDistance = 10.6;
  const basePitch = 0.245;
  let targetYaw = 0;
  let targetPitch = 0;
  let currentYaw = 0;
  let currentPitch = 0;

  function onCameraDrag(dx, dy) {
    targetYaw = THREE.MathUtils.clamp(targetYaw - dx * 0.0022, -0.24, 0.24);
    targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.0016, -0.08, 0.10);
  }

  function onCameraReset() {
    targetYaw = 0;
    targetPitch = 0;
  }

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
    pipeline.focusDistance = camera.position.distanceTo(stageFocalPoint);
    pipeline.focusRange = 3.8;
    pipeline.dofStrength = 0.44;
    pipeline.tiltStrength = 0.0;
    pipeline.bloomThreshold = 0.68;
    pipeline.bloomStrength = 0.60;
    pipeline.bloomBoost = 1.0;
    pipeline.exposure = 1.06;
    pipeline.vignetteMin = 0.56;
    pipeline.sunDir.copy(forestUniforms.uSunDir.value);
    pipeline.celestialPresence = 1.0;
    pipeline.setPixelScale(pixelScale);
    applyLightMood();
  }

  function syncOverlayUniforms(state) {
    skylightBeam.uniforms.uSceneDepth.value = state.depthTexture;
    skylightBeam.uniforms.uResolution.value.set(state.overlayWidth, state.overlayHeight);
    skylightBeam.uniforms.uCameraNear.value = state.cameraNear;
    skylightBeam.uniforms.uCameraFar.value = state.cameraFar;
    skylightBeam.uniforms.uDpr.value = state.dpr;

    spiderSilk.uniforms.uSceneDepth.value = state.depthTexture;
    spiderSilk.uniforms.uResolution.value.set(state.overlayWidth, state.overlayHeight);
    spiderSilk.uniforms.uCameraNear.value = state.cameraNear;
    spiderSilk.uniforms.uCameraFar.value = state.cameraFar;
    spiderSilk.uniforms.uDpr.value = state.dpr;
  }

  function update(dt, elapsed) {
    const damp = 1.0 - Math.exp(-dt * 6.5);
    currentYaw += (targetYaw - currentYaw) * damp;
    currentPitch += (targetPitch - currentPitch) * damp;
    applyCameraPose(elapsed);
    if (activePipeline) {
      activePipeline.focusDistance = camera.position.distanceTo(stageFocalPoint);
      camera.updateMatrixWorld();
      tmpShroudAnchor.copy(SHROUD_ANCHOR).project(camera);
      activePipeline.shroud.center.set(tmpShroudAnchor.x * 0.5 + 0.5, tmpShroudAnchor.y * 0.5 + 0.5);
      tmpShroudBeamTop.copy(beamCorridorTopWorld).project(camera);
      tmpShroudBeamBot.copy(beamCorridorBotWorld).project(camera);
      activePipeline.shroud.beamTop.set(tmpShroudBeamTop.x * 0.5 + 0.5, tmpShroudBeamTop.y * 0.5 + 0.5);
      activePipeline.shroud.beamBot.set(tmpShroudBeamBot.x * 0.5 + 0.5, tmpShroudBeamBot.y * 0.5 + 0.5);
    }

    forestUniforms.uTime.value = elapsed;
    skylightBeam.uniforms.uTime.value = elapsed;
    spiderSilk.uniforms.uTime.value = elapsed;

    const sunBreath = 1.0 + Math.sin(elapsed * 0.40) * 0.035 + Math.cos(elapsed * 0.68) * 0.016;
    skylightSpot.intensity = activeSpotBaseIntensity * sunBreath;
    heroHotspot.intensity = activeHotspotBaseIntensity * (0.98 + 0.05 * sunBreath);
    floorBounce.intensity = activeBounceBaseIntensity * lightConfig.stageBounce * (0.96 + 0.04 * sunBreath);
    alcoveStageBounce.intensity = activeStageBounceBaseIntensity * lightConfig.stageBounce * (0.97 + 0.03 * sunBreath);
    canopyCrevice.uniforms.uBreath.value = 0.96 + 0.04 * sunBreath;
  }

  function dispose() {
    activePipeline = null;
    skylightSpot.shadow.map?.dispose();
    skylightBeam.dispose();
    canopyCrevice.dispose();
    spiderSilk.dispose();
    for (const item of disposables) item.dispose();
  }

  // Standard 3D diorama stage contract consumed by SceneManager's decoupled actor host.
  // Declares walkable/climbable 3D meshes (floor + moss + lower-mid root-bark wall + flanking roots)
  // and visible sanctuary bounds so generic locomotion works identically across all future scenes.
  const walkableMeshes = [
    mossCushionMesh,
    floorMesh,
    backWallMesh,
    rearCenterRootToeMesh,
    rearRightRootToeMesh,
    leftHeroRootMesh,
    rightAlcoveRootMesh,
    rightLowSpurMesh
  ];

  const stage = {
    id: 'tree-hollow',
    camera,
    actorRoot,
    walkableMeshes,
    sampleSurface: sampleHollowSurface,
    // Excludes alpha-discarded invisible outer moss skirts from BOTH tap picking AND solid obstacle checks
    isSolidHit(hit) {
      if (hit.object === mossCushionMesh && evalHollowMossGrowth(hit.point.x, hit.point.z).coverage < 0.16) {
        return false;
      }
      return true;
    },
    isWalkableHit(hit) {
      if (!stage.isSolidHit(hit)) return false;
      const p = hit.point;
      const n = hit.worldNormal;
      // Keep movement strictly inside the sunlit lower-mid 3D sanctuary stage (no blind dark-void edges)
      if (n.y < -0.22) return false;
      if (n.z < -0.25 && n.y < 0.35) return false;
      if (p.y < -0.32 || p.y > 2.55) return false;
      if (p.z < -2.35 || p.z > 1.38) return false;
      const highT = THREE.MathUtils.clamp((p.y - 1.05) / 1.50, 0, 1);
      const maxX = THREE.MathUtils.lerp(1.58, 1.24, highT);
      return Math.abs(p.x) <= maxX;
    },
    anchors: {
      // Sunlit warm humus pocket between left & right moss cushions, scaled to palm-miniature 6L (~8-10mm vs ~3cm dry leaf)
      home: { x: 0.08, z: 0.22, yaw: -0.24, scale: 0.82 }
    }
  };

  return {
    worldScene,
    overlayScene,
    camera,
    stage,
    onCameraDrag,
    onCameraReset,
    lights: { ambientHemi, skylightSpot, heroHotspot, floorBounce, alcoveStageBounce },
    skylightBeam,
    configurePipeline,
    syncOverlayUniforms,
    update,
    setViewAngles(yaw, pitch) {
      targetYaw = THREE.MathUtils.clamp(yaw, -0.24, 0.24);
      targetPitch = THREE.MathUtils.clamp(pitch, -0.08, 0.10);
    },
    getLightConfig() {
      return { ...lightConfig };
    },
    getPixelScale() {
      return pixelScale;
    },
    setPixelScale(scale) {
      const clamped = scale === 1 || scale === 3 ? scale : 2;
      pixelScale = clamped;
      activePipeline?.setPixelScale(clamped);
      return pixelScale;
    },
    getShadingMode() {
      return shadingMode;
    },
    setShadingMode(mode) {
      const next = SHADING_MODES[mode] ? mode : 'soft';
      shadingMode = next;
      forestUniforms.uCelBlend.value = SHADING_MODES[next].celBlend;
      return shadingMode;
    },
    getShroudEnabled() {
      return shroudEnabled;
    },
    setShroudEnabled(enabled) {
      shroudEnabled = Boolean(enabled);
      applyLightMood();
      return shroudEnabled;
    },
    getCreviceEnabled() {
      return creviceEnabled;
    },
    setCreviceEnabled(enabled) {
      creviceEnabled = Boolean(enabled);
      canopyCrevice.setVisible(creviceEnabled);
      return creviceEnabled;
    },
    getSilkEnabled() {
      return silkEnabled;
    },
    setSilkEnabled(enabled) {
      silkEnabled = Boolean(enabled);
      spiderSilk.setVisible(silkEnabled);
      return silkEnabled;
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
      pixelScale = 2;
      shadingMode = 'soft';
      activePipeline?.setPixelScale(2);
      applyLightMood();
      applyLightConfig();
      return { ...lightConfig };
    },
    dispose
  };
}
