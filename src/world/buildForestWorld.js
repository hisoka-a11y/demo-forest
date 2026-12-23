import * as THREE from 'three';
import { createForestTextures } from '../art/pixelTextures.js';
import { forestUniforms, setForestHeroPools } from '../art/forestMaterial.js';
import { createForestTerrain } from './forestTerrain.js';
import { createFallenTrees } from './fallenTrees.js';
import { createLogFerns } from './logFerns.js';
import { createLogFungiAndVines } from './logFungiAndVines.js';
import { createForestCanopyAndFlora, createForestSkyDome } from './forestCanopy.js';
import { createFallingLeaves } from './fallingLeaves.js';
import { createForestSurfaceCollider } from './surfaceCollider.js';
import { createLucasController } from './lucasController.js';
import { createMicroEcology } from './microEcology.js';

/**
 * Assembles the 3D pixel-art primordial forest world scene, lighting rig,
 * flora ecosystems, falling leaves, and protagonist Lucas controller from level data.
 */
export function buildForestWorld(levelConfig) {
  const worldScene = new THREE.Scene();

  setForestHeroPools(levelConfig.heroLightPools);
  const textures = createForestTextures();

  // Primary directional sun/moon light + hemisphere fill + local canopy bounce lights
  const { lighting } = levelConfig;
  const sunDir = forestUniforms.uSunDir.value;

  const sunLight = new THREE.DirectionalLight(lighting.sunColor, lighting.sunIntensity);
  const shadowAnchor = new THREE.Vector3(0, 3.0, 0.5);
  sunLight.target.position.copy(shadowAnchor);
  sunLight.position.copy(shadowAnchor).addScaledVector(sunDir, lighting.sunDistance);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(lighting.shadow.mapSize, lighting.shadow.mapSize);
  sunLight.shadow.camera.near = lighting.shadow.near;
  sunLight.shadow.camera.far = lighting.shadow.far;
  sunLight.shadow.camera.left = lighting.shadow.left;
  sunLight.shadow.camera.right = lighting.shadow.right;
  sunLight.shadow.camera.top = lighting.shadow.top;
  sunLight.shadow.camera.bottom = lighting.shadow.bottom;
  sunLight.shadow.bias = lighting.shadow.bias;
  sunLight.shadow.normalBias = lighting.shadow.normalBias;
  worldScene.add(sunLight);
  worldScene.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(
    lighting.hemi.skyColor,
    lighting.hemi.groundColor,
    lighting.hemi.intensity
  );
  worldScene.add(hemiLight);

  const { upper, lower, hollow } = lighting.bounceLights;
  const heroBounceUpper = new THREE.PointLight(upper.color, upper.intensity, upper.distance, upper.decay);
  heroBounceUpper.position.set(...upper.pos);
  worldScene.add(heroBounceUpper);

  const heroBounceLower = new THREE.PointLight(lower.color, lower.intensity, lower.distance, lower.decay);
  heroBounceLower.position.set(...lower.pos);
  worldScene.add(heroBounceLower);

  const hollowBounce = new THREE.PointLight(hollow.color, hollow.intensity, hollow.distance, hollow.decay);
  hollowBounce.position.set(...hollow.pos);
  worldScene.add(hollowBounce);

  // World geometry & flora ecosystems
  const skyDome = createForestSkyDome();
  worldScene.add(skyDome);

  const terrain = createForestTerrain(textures);
  worldScene.add(terrain);

  const fallenTrees = createFallenTrees(textures);
  worldScene.add(fallenTrees.group);

  const logFerns = createLogFerns(textures, fallenTrees);
  worldScene.add(logFerns);

  const logFungiAndVines = createLogFungiAndVines(textures, fallenTrees);
  worldScene.add(logFungiAndVines);

  const canopyAndFlora = createForestCanopyAndFlora(textures);
  worldScene.add(canopyAndFlora);

  const fallingLeaves = createFallingLeaves(textures, fallenTrees);
  worldScene.add(fallingLeaves.group);

  // Unified BVH surface collision proxy (fallen logs, moss, exposed roots, forest floor, boulders, shelf fungi)
  const surfaceCollider = createForestSurfaceCollider({
    fallenTrees,
    terrainGroup: terrain,
    fungiGroup: logFungiAndVines,
    playableBounds: levelConfig.playableBounds
  });

  // Resolve exact world-space perch on Upper Log so initial placement aligns flush with sculpted moss/bark.
  const homeCfg = levelConfig.lucasHome;
  const homeSample = fallenTrees.sampleExactTrunkPoint(
    fallenTrees.upperCurve,
    fallenTrees.upperRadius,
    homeCfg.t,
    Math.PI * 0.5 + homeCfg.dTheta,
    fallenTrees.upperTrunkOpts,
    fallenTrees.upperMossConfig
  );
  const spawnPos = (homeSample.moss.coverage > 0.16 ? homeSample.mossPos : homeSample.barkPos).clone();
  const spawnUp = homeSample.normal.clone().normalize();

  // Protagonist Jumping Spider Lucas V3 (general BVH surface crawling + ballistic jump)
  const lucasCtrl = createLucasController(surfaceCollider, {
    spawnPos,
    spawnUp,
    spawnYaw: homeCfg.yaw,
    scale: homeCfg.scale,
    variant: homeCfg.variant,
    action: homeCfg.action
  });
  worldScene.add(lucasCtrl.group);

  // Day/Night Micro-Ecology interactive specimens (morning dew, alert amber beetles, nocturnal lunar moths)
  const microEcology = createMicroEcology({ surfaceCollider, fallenTrees });
  worldScene.add(microEcology.group);

  return {
    worldScene,
    textures,
    lights: {
      sunLight,
      hemiLight,
      heroBounceUpper,
      heroBounceLower,
      hollowBounce,
      sunDistance: lighting.sunDistance,
      shadowAnchor
    },
    skyDome,
    terrain,
    fallenTrees,
    logFerns,
    logFungiAndVines,
    canopyAndFlora,
    fallingLeaves,
    surfaceCollider,
    lucasCtrl,
    microEcology
  };
}
