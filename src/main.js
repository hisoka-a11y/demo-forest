import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './style.css';

import { createForestTextures } from './art/pixelTextures.js';
import { forestUniforms } from './art/forestMaterial.js';
import { createForestTerrain } from './world/forestTerrain.js';
import { createFallenTrees } from './world/fallenTrees.js';
import { createLogFerns } from './world/logFerns.js';
import { createLogFungiAndVines } from './world/logFungiAndVines.js';
import { createForestSkyDome, createForestCanopyAndFlora } from './world/forestCanopy.js';
import { createTyndallBeams } from './atmosphere/tyndallBeams.js';
import { createForestSpores } from './atmosphere/forestSpores.js';
import { PixelDofPipeline } from './render/pixelDofPipeline.js';

// =========================================================================
// 1. RENDERER & CAMERA SETUP (CLASSIC 3D PIXEL GAME ELEVATED OVERVIEW)
// =========================================================================
const canvas = document.getElementById('forest-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance'
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setSize(window.innerWidth, window.innerHeight, false);

// Telephoto-ish FOV (~30°) gives the unmistakable miniature 3D pixel diorama depth
const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.5, 130);

const CAMERA_PRESETS = {
  // 1. Default classic 3D pixel game elevated top-down overview with stately diorama distance
  //    Showcases BOTH colossal crossing fallen ancient trees, lush top-deck flora & elevation drop!
  overview: {
    pos: new THREE.Vector3(1.8, 15.2, 27.6),
    target: new THREE.Vector3(-0.1, 2.65, 0.3),
    focusRange: 8.4
  },
  // 2. Closer macro tilt-shift view of the lush sunlit garden crowning the upper colossal log
  macro: {
    pos: new THREE.Vector3(3.1, 9.6, 16.4),
    target: new THREE.Vector3(0.4, 4.15, -0.45),
    focusRange: 5.4
  },
  // 3. Elevated side angle highlighting the monumental thickness & vertical elevation drop
  elevation: {
    pos: new THREE.Vector3(16.6, 10.2, 20.2),
    target: new THREE.Vector3(-0.3, 2.7, 0.5),
    focusRange: 8.6
  },
  // 4. Higher isometric diorama bird's-eye view over both colossal mossy decks & forest hollow
  aerial: {
    pos: new THREE.Vector3(-3.2, 22.4, 24.4),
    target: new THREE.Vector3(0.1, 2.35, 0.4),
    focusRange: 10.0
  }
};

camera.position.copy(CAMERA_PRESETS.overview.pos);

const controls = new OrbitControls(camera, canvas);
controls.target.copy(CAMERA_PRESETS.overview.target);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.rotateSpeed = 0.65;
controls.panSpeed = 0.6;
controls.zoomSpeed = 0.8;
controls.minDistance = 9.0;
controls.maxDistance = 42.0;
controls.minPolarAngle = 0.32; // Prevent straight-down gimbal flip
controls.maxPolarAngle = 1.38; // Prevent going underground
controls.update();

// =========================================================================
// 2. BUILD THE PRIMORDIAL PIXEL FOREST WORLD (ZERO CREATURES, PURE FLORA)
// =========================================================================
const worldScene = new THREE.Scene();
const overlayScene = new THREE.Scene();

const textures = createForestTextures();

// Lighting: Warm slanting golden canopy sunlight + cool emerald-sage forest bounce
const sunDir = forestUniforms.uSunDir.value;
const sunLight = new THREE.DirectionalLight('#fff0c0', 2.65);
sunLight.position.copy(sunDir).multiplyScalar(34);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 6;
sunLight.shadow.camera.far = 75;
sunLight.shadow.camera.left = -20;
sunLight.shadow.camera.right = 20;
sunLight.shadow.camera.top = 18;
sunLight.shadow.camera.bottom = -16;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.038;
worldScene.add(sunLight);

const hemiLight = new THREE.HemisphereLight('#92d2a8', '#223626', 1.25);
worldScene.add(hemiLight);

// Natural sunlit canopy bounce onto the broad sunlit moss terraces of both fallen ancient logs
const heroBounceUpper = new THREE.PointLight('#e8ffa8', 1.45, 12.5, 1.65);
heroBounceUpper.position.set(1.2, 6.45, -0.5);
worldScene.add(heroBounceUpper);

const heroBounceLower = new THREE.PointLight('#dcf898', 0.95, 8.8, 1.75);
heroBounceLower.position.set(-5.2, 4.1, 3.4);
worldScene.add(heroBounceLower);

// Sunlit mossy valley hollow bounce light under Tree B's arch (echoing bg-02 lower-right glade!)
const hollowBounce = new THREE.PointLight('#a6e46a', 1.15, 11.0, 1.8);
hollowBounce.position.set(4.8, 0.3, 1.0);
worldScene.add(hollowBounce);

// World Geometry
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

// High-res Volumetric Atmosphere Overlay (depth-occluded against the low-res pixel scene!)
const tyndall = createTyndallBeams({ sunDir });
tyndall.uniforms.uIntensity.value = 1.15;
overlayScene.add(tyndall.group);

const spores = createForestSpores({ count: 440 });
overlayScene.add(spores.points);

// =========================================================================
// 3. PIXEL-ART + TILT-SHIFT MACRO DOF + BLOOM RENDERING PIPELINE
// =========================================================================
const pipeline = new PixelDofPipeline(renderer, {
  pixelScale: 3,
  dofStrength: 1.05,
  tiltStrength: 0.38,
  bloomStrength: 0.65
});

function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  pipeline.resize(w, h, dpr);
}
window.addEventListener('resize', handleResize);
handleResize();

// =========================================================================
// 4. CAMERA TRANSITIONS, KEYBOARD PANNING & MINIMAL OPTICS UI
// =========================================================================
let activeTransition = null;
let targetFocusRange = CAMERA_PRESETS.overview.focusRange;
let userInteracting = false;

controls.addEventListener('start', () => {
  activeTransition = null;
  userInteracting = true;
});
controls.addEventListener('end', () => {
  userInteracting = false;
});

function selectPreset(key) {
  const preset = CAMERA_PRESETS[key];
  if (!preset) return;
  activeTransition = {
    startPos: camera.position.clone(),
    endPos: preset.pos.clone(),
    startTarget: controls.target.clone(),
    endTarget: preset.target.clone(),
    progress: 0,
    duration: 1.15
  };
  targetFocusRange = preset.focusRange;

  document.querySelectorAll('.camera-presets .pill-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === key);
  });
}

document.querySelectorAll('.camera-presets .pill-btn').forEach((btn) => {
  btn.addEventListener('click', () => selectPreset(btn.dataset.preset));
});

document.getElementById('btn-reset').addEventListener('click', () => selectPreset('overview'));

// Optics panel toggle & live sliders
const opticsPanel = document.getElementById('optics-panel');
const btnOptics = document.getElementById('btn-optics');
const btnCloseOptics = document.getElementById('btn-close-optics');

function toggleOptics(forceState) {
  const shouldOpen = forceState !== undefined ? forceState : opticsPanel.classList.contains('hidden');
  opticsPanel.classList.toggle('hidden', !shouldOpen);
  btnOptics.classList.toggle('active', shouldOpen);
  btnOptics.setAttribute('aria-expanded', String(shouldOpen));
}

btnOptics.addEventListener('click', () => toggleOptics());
btnCloseOptics.addEventListener('click', () => toggleOptics(false));

const ctrlPixel = document.getElementById('ctrl-pixel');
const valPixel = document.getElementById('val-pixel');
ctrlPixel.addEventListener('input', () => {
  const v = Number(ctrlPixel.value);
  valPixel.textContent = `${v} px`;
  pipeline.setPixelScale(v);
});

const ctrlDof = document.getElementById('ctrl-dof');
const valDof = document.getElementById('val-dof');
ctrlDof.addEventListener('input', () => {
  const v = Number(ctrlDof.value);
  valDof.textContent = `${v}%`;
  pipeline.dofStrength = v / 100;
});

const ctrlBeams = document.getElementById('ctrl-beams');
const valBeams = document.getElementById('val-beams');
ctrlBeams.addEventListener('input', () => {
  const v = Number(ctrlBeams.value);
  valBeams.textContent = `${v}%`;
  tyndall.uniforms.uIntensity.value = v / 100;
});

const ctrlBloom = document.getElementById('ctrl-bloom');
const valBloom = document.getElementById('val-bloom');
ctrlBloom.addEventListener('input', () => {
  const v = Number(ctrlBloom.value);
  valBloom.textContent = `${v}%`;
  pipeline.bloomStrength = v / 100;
});

// Keyboard shortcuts (1-4 presets, R reset, WASD / Arrows gentle pan)
const keysDown = new Set();
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === '1') selectPreset('overview');
  else if (k === '2') selectPreset('macro');
  else if (k === '3') selectPreset('elevation');
  else if (k === '4') selectPreset('aerial');
  else if (k === 'r') selectPreset('overview');
  else if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keysDown.add(k);
    activeTransition = null;
  }
});
window.addEventListener('keyup', (e) => {
  keysDown.delete(e.key.toLowerCase());
});

// =========================================================================
// 5. ANIMATION LOOP
// =========================================================================
const clock = new THREE.Clock();
const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveDelta = new THREE.Vector3();

function clampPanTarget() {
  controls.target.x = THREE.MathUtils.clamp(controls.target.x, -7.5, 7.5);
  controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.2, 5.4);
  controls.target.z = THREE.MathUtils.clamp(controls.target.z, -5.5, 6.5);
}

function syncOverlayUniforms(state) {
  tyndall.uniforms.uSceneDepth.value = state.depthTexture;
  tyndall.uniforms.uResolution.value.set(state.overlayWidth, state.overlayHeight);
  tyndall.uniforms.uCameraNear.value = state.cameraNear;
  tyndall.uniforms.uCameraFar.value = state.cameraFar;

  spores.uniforms.uSceneDepth.value = state.depthTexture;
  spores.uniforms.uResolution.value.set(state.overlayWidth, state.overlayHeight);
  spores.uniforms.uCameraNear.value = state.cameraNear;
  spores.uniforms.uCameraFar.value = state.cameraFar;
  spores.uniforms.uFocusDistance.value = state.focusDistance;
  spores.uniforms.uFocusRange.value = state.focusRange;
  spores.uniforms.uDofStrength.value = state.dofStrength;
  spores.uniforms.uDpr.value = state.dpr;
}

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  // Update live world & atmosphere time uniforms
  forestUniforms.uTime.value = elapsed;
  tyndall.uniforms.uTime.value = elapsed;
  spores.uniforms.uTime.value = elapsed;

  // Subtle living pulse on sunlit canopy bounce lights
  heroBounceUpper.intensity = 1.45 + Math.sin(elapsed * 0.9) * 0.14;
  heroBounceLower.intensity = 0.95 + Math.cos(elapsed * 0.78 + 1.1) * 0.1;

  // Smooth camera preset transitions
  if (activeTransition) {
    activeTransition.progress += dt / activeTransition.duration;
    const t = Math.min(1, activeTransition.progress);
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    camera.position.lerpVectors(activeTransition.startPos, activeTransition.endPos, ease);
    controls.target.lerpVectors(activeTransition.startTarget, activeTransition.endTarget, ease);
    if (t >= 1) activeTransition = null;
  }

  // Smooth WASD / Arrow panning relative to camera horizontal view
  if (keysDown.size > 0) {
    camera.getWorldDirection(forwardVec);
    forwardVec.y = 0;
    if (forwardVec.lengthSq() > 0.0001) forwardVec.normalize();
    rightVec.crossVectors(forwardVec, THREE.Object3D.DEFAULT_UP).normalize();

    moveDelta.set(0, 0, 0);
    const speed = 5.5 * dt;
    if (keysDown.has('w') || keysDown.has('arrowup')) moveDelta.addScaledVector(forwardVec, speed);
    if (keysDown.has('s') || keysDown.has('arrowdown')) moveDelta.addScaledVector(forwardVec, -speed);
    if (keysDown.has('d') || keysDown.has('arrowright')) moveDelta.addScaledVector(rightVec, speed);
    if (keysDown.has('a') || keysDown.has('arrowleft')) moveDelta.addScaledVector(rightVec, -speed);

    camera.position.add(moveDelta);
    controls.target.add(moveDelta);
  }

  clampPanTarget();
  controls.update();

  // Keep sky dome centered on camera
  skyDome.position.copy(camera.position);

  // Dynamic auto-focus keeps the two fallen ancient trees razor-sharp across every zoom & orbit
  const distToFocus = camera.position.distanceTo(controls.target);
  pipeline.focusDistance = THREE.MathUtils.lerp(pipeline.focusDistance, distToFocus, Math.min(1, dt * 8.0));
  pipeline.focusRange = THREE.MathUtils.lerp(pipeline.focusRange, targetFocusRange, Math.min(1, dt * 4.0));

  // Render full HD-2D Pixel + Tilt-Shift DOF + Tyndall Sunbeams + Bokeh Spores pipeline
  pipeline.render(worldScene, overlayScene, camera, [syncOverlayUniforms]);
}

animate();
