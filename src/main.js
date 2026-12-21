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
import { createFallingLeaves } from './world/fallingLeaves.js';
import { createTyndallBeams } from './atmosphere/tyndallBeams.js';
import { createForestSpores } from './atmosphere/forestSpores.js';
import { createForestAudio } from './atmosphere/forestAudio.js';
import {
  TIME_PRESETS,
  cloneTimeState,
  copyTimeState,
  lerpTimeState,
  evaluateTimeOfDay,
  getClosestTimeKey,
  formatHour24
} from './atmosphere/timeOfDay.js';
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

const fallingLeaves = createFallingLeaves(textures, fallenTrees);
worldScene.add(fallingLeaves.group);

const DEFAULT_SETTINGS = {
  pixelScale: 3,
  dofPercent: 105,
  beamsPercent: 115,
  bloomPercent: 65,
  windPercent: 100,
  timeKey: 'noon',
  timeFlow: false,
  timeSpeed: 1.0,
  bgmPercent: 75,
  ambiencePercent: 80
};

const forestAudio = createForestAudio({
  bgmUrl: `${import.meta.env.BASE_URL}audio/the-ancient-canopy.mp3`,
  defaultBgmVolume: DEFAULT_SETTINGS.bgmPercent / 100,
  defaultAmbienceVolume: DEFAULT_SETTINGS.ambiencePercent / 100
});
window.forestAudio = forestAudio;

// High-res Volumetric Atmosphere Overlay (depth-occluded against the low-res pixel scene!)
const tyndall = createTyndallBeams({ sunDir });
tyndall.uniforms.uIntensity.value = DEFAULT_SETTINGS.beamsPercent / 100;
overlayScene.add(tyndall.group);

const spores = createForestSpores({ count: 260 });
overlayScene.add(spores.points);

// =========================================================================
// 3. PIXEL-ART + TILT-SHIFT MACRO DOF + BLOOM RENDERING PIPELINE
// =========================================================================
const pipeline = new PixelDofPipeline(renderer, {
  pixelScale: DEFAULT_SETTINGS.pixelScale,
  dofStrength: DEFAULT_SETTINGS.dofPercent / 100,
  tiltStrength: 0.38,
  bloomStrength: DEFAULT_SETTINGS.bloomPercent / 100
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
const ctrlDof = document.getElementById('ctrl-dof');
const valDof = document.getElementById('val-dof');
const ctrlBeams = document.getElementById('ctrl-beams');
const valBeams = document.getElementById('val-beams');
const ctrlBloom = document.getElementById('ctrl-bloom');
const valBloom = document.getElementById('val-bloom');
const ctrlWind = document.getElementById('ctrl-wind');
const valWind = document.getElementById('val-wind');
const ctrlTimeFlow = document.getElementById('ctrl-timeflow');
const ctrlTimeSpeed = document.getElementById('ctrl-timespeed');
const valTimeSpeed = document.getElementById('val-timespeed');
const valClock = document.getElementById('val-clock');
const rowTimeSpeed = document.getElementById('row-timespeed');
const btnSound = document.getElementById('btn-sound');
const ctrlBgm = document.getElementById('ctrl-bgm');
const valBgm = document.getElementById('val-bgm');
const rowBgm = document.getElementById('row-bgm');
const ctrlAmbience = document.getElementById('ctrl-ambience');
const valAmbience = document.getElementById('val-ambience');
const rowAmbience = document.getElementById('row-ambience');

let windIntensity = DEFAULT_SETTINGS.windPercent / 100;
let timeFlowEnabled = DEFAULT_SETTINGS.timeFlow;
let timeFlowSpeed = DEFAULT_SETTINGS.timeSpeed;
const BASE_HOURS_PER_SEC = 24 / 96; // 1.0x = 96 seconds per full 24h day-night cycle

function applyPixelScale(v) {
  ctrlPixel.value = String(v);
  valPixel.textContent = `${v} px`;
  pipeline.setPixelScale(v);
}

function applyDof(v) {
  ctrlDof.value = String(v);
  valDof.textContent = `${v}%`;
  pipeline.dofStrength = v / 100;
}

function applyBeams(v) {
  ctrlBeams.value = String(v);
  valBeams.textContent = `${v}%`;
  tyndall.uniforms.uIntensity.value = v / 100;
}

function applyBloom(v) {
  ctrlBloom.value = String(v);
  valBloom.textContent = `${v}%`;
  pipeline.bloomStrength = v / 100;
}

function applyWind(v) {
  ctrlWind.value = String(v);
  valWind.textContent = `${v}%`;
  windIntensity = v / 100;
  forestUniforms.uWindIntensity.value = windIntensity;
  tyndall.uniforms.uWindIntensity.value = windIntensity;
  spores.uniforms.uWindIntensity.value = windIntensity;
}

function syncSoundUI(isOn) {
  btnSound.classList.toggle('active', isOn);
  btnSound.setAttribute('aria-pressed', String(isOn));
  rowBgm.classList.toggle('is-dimmed', !isOn);
  rowAmbience.classList.toggle('is-dimmed', !isOn);
}

function applyBgmVolume(v) {
  ctrlBgm.value = String(v);
  valBgm.textContent = `${v}%`;
  forestAudio.setBgmVolume(v / 100);
}

function applyAmbienceVolume(v) {
  ctrlAmbience.value = String(v);
  valAmbience.textContent = `${v}%`;
  forestAudio.setAmbienceVolume(v / 100);
}

btnSound.addEventListener('click', () => {
  const isOn = forestAudio.toggle();
  syncSoundUI(isOn);
});
ctrlBgm.addEventListener('input', () => applyBgmVolume(Number(ctrlBgm.value)));
ctrlAmbience.addEventListener('input', () => applyAmbienceVolume(Number(ctrlAmbience.value)));

// =========================================================================
// 4B. TIME-OF-DAY STATE & SMOOTH TRANSITIONS (READY FOR FUTURE REAL-TIME SYNC)
// =========================================================================
const currentTimeState = cloneTimeState(TIME_PRESETS[DEFAULT_SETTINGS.timeKey]);
let activeTimeKey = DEFAULT_SETTINGS.timeKey;
let currentHour = TIME_PRESETS[DEFAULT_SETTINGS.timeKey].hour;
let timeTransition = null;

function syncTimeButtons(key) {
  activeTimeKey = key;
  document.querySelectorAll('.time-presets .time-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.time === key);
  });
}

function applyTimeFlow(enabled) {
  timeFlowEnabled = Boolean(enabled);
  ctrlTimeFlow.checked = timeFlowEnabled;
  rowTimeSpeed.classList.toggle('is-dimmed', !timeFlowEnabled);
  if (timeFlowEnabled) {
    // Resume smoothly from the exact current simulated hour
    timeTransition = null;
  }
}

function applyTimeSpeed(speed) {
  timeFlowSpeed = speed;
  ctrlTimeSpeed.value = String(speed);
  valTimeSpeed.textContent = `${speed.toFixed(1)}×`;
}

function applyTimeOfDayState(state, elapsed = 0, musicBreath = 0) {
  // 1. Directional sun/moon light + shared shader sun vector + volumetric Tyndall beam angle
  forestUniforms.uSunDir.value.copy(state.sunDir);
  sunLight.position.copy(state.sunDir).multiplyScalar(34);
  sunLight.color.copy(state.sunColor);
  sunLight.intensity = state.sunIntensity;
  tyndall.setSunDirection(state.sunDir);

  // 2. Hemisphere & local bounce lights (with living breath pulse + ultra-gentle music sigh)
  hemiLight.color.copy(state.hemiSky);
  hemiLight.groundColor.copy(state.hemiGround);
  hemiLight.intensity = state.hemiIntensity;

  const upperBreath = 1.0 + Math.sin(elapsed * 0.9) * 0.095;
  const lowerBreath = 1.0 + Math.cos(elapsed * 0.78 + 1.1) * 0.105;
  heroBounceUpper.color.copy(state.bounceUpperColor);
  heroBounceUpper.intensity = state.bounceUpperIntensity * upperBreath * (1.0 + musicBreath * 0.055);
  heroBounceLower.color.copy(state.bounceLowerColor);
  heroBounceLower.intensity = state.bounceLowerIntensity * lowerBreath * (1.0 + musicBreath * 0.045);
  hollowBounce.color.copy(state.bounceHollowColor);
  hollowBounce.intensity = state.bounceHollowIntensity;

  // 3. 3-tone vertical forest mist, pixel rim/shadow tint & starry night sky
  forestUniforms.uFogLowColor.value.copy(state.fogLow);
  forestUniforms.uFogHighColor.value.copy(state.fogHigh);
  forestUniforms.uFogSunColor.value.copy(state.fogSun);
  forestUniforms.uFogNear.value = state.fogNear;
  forestUniforms.uFogFar.value = state.fogFar;
  forestUniforms.uRimColor.value.copy(state.rimColor);
  forestUniforms.uShadowTint.value.copy(state.shadowTint);
  forestUniforms.uStarStrength.value = state.starStrength;
  forestUniforms.uCelestialPresence.value = state.celestialPresence;

  // 4. Tyndall sunbeam / moonbeam color & intensity scaling (glacial +0..8.5% crescendo warmth, zero strobe!)
  tyndall.uniforms.uTimeScale.value = state.beamScale * (1.0 + musicBreath * 0.085);
  tyndall.uniforms.uTimeWarmColor.value.copy(state.beamWarmTint);
  tyndall.uniforms.uTimeTipColor.value.copy(state.beamTipTint);

  // 5. Daytime dust -> nocturnal fireflies & bioluminescent Mycena mushrooms
  spores.uniforms.uNightFactor.value = state.sporeNightFactor;
  spores.uniforms.uDayTint.value.copy(state.sporeDayTint);
  spores.uniforms.uGlowBoost.value = state.sporeGlowBoost * (1.0 + musicBreath * 0.14);
  fallingLeaves.setNightFactor(state.sporeNightFactor);
  if (logFungiAndVines.userData.updateFungiGlow) {
    logFungiAndVines.userData.updateFungiGlow(state.fungiGlow * (1.0 + musicBreath * 0.12), elapsed);
  }

  // 6. Camera / Post-processing filmic color grade, exposure, bloom & vignette
  pipeline.clearColor.copy(state.skyClear);
  pipeline.exposure = state.exposure;
  pipeline.bloomThreshold = state.bloomThreshold;
  pipeline.bloomBoost = state.bloomBoost * (1.0 + musicBreath * 0.075);
  pipeline.gradeShadow.copy(state.gradeShadow);
  pipeline.gradeHighlight.copy(state.gradeHighlight);
  pipeline.vignetteMin = state.vignetteMin;
}

function selectTimePreset(key, { instant = false } = {}) {
  const target = TIME_PRESETS[key];
  if (!target) return;
  syncTimeButtons(key);

  if (instant) {
    timeTransition = null;
    copyTimeState(currentTimeState, target);
    currentHour = target.hour;
    valClock.textContent = formatHour24(currentHour);
    applyTimeOfDayState(currentTimeState, clock ? clock.elapsedTime : 0);
  } else {
    timeTransition = {
      from: cloneTimeState(currentTimeState),
      to: target,
      startHour: currentHour,
      endHour: target.hour,
      progress: 0,
      duration: 1.35
    };
  }
}

document.querySelectorAll('.time-presets .time-btn').forEach((btn) => {
  btn.addEventListener('click', () => selectTimePreset(btn.dataset.time));
});

ctrlTimeFlow.addEventListener('change', () => applyTimeFlow(ctrlTimeFlow.checked));
ctrlTimeSpeed.addEventListener('input', () => applyTimeSpeed(Number(ctrlTimeSpeed.value)));

// Expose continuous 24h evaluation hook for future real-time clock synchronization or debugging
window.forestTime = {
  selectPreset: selectTimePreset,
  setFlow: applyTimeFlow,
  setSpeed: applyTimeSpeed,
  setHour(hour24) {
    timeTransition = null;
    currentHour = ((hour24 % 24) + 24) % 24;
    evaluateTimeOfDay(currentHour, currentTimeState);
    syncTimeButtons(currentTimeState.key);
    valClock.textContent = formatHour24(currentHour);
    applyTimeOfDayState(currentTimeState, clock.elapsedTime);
  }
};

function resetSceneAndParams() {
  applyPixelScale(DEFAULT_SETTINGS.pixelScale);
  applyDof(DEFAULT_SETTINGS.dofPercent);
  applyBeams(DEFAULT_SETTINGS.beamsPercent);
  applyBloom(DEFAULT_SETTINGS.bloomPercent);
  applyWind(DEFAULT_SETTINGS.windPercent);
  applyBgmVolume(DEFAULT_SETTINGS.bgmPercent);
  applyAmbienceVolume(DEFAULT_SETTINGS.ambiencePercent);
  applyTimeFlow(DEFAULT_SETTINGS.timeFlow);
  applyTimeSpeed(DEFAULT_SETTINGS.timeSpeed);
  selectTimePreset(DEFAULT_SETTINGS.timeKey);
  selectPreset('overview');
}

document.getElementById('btn-reset').addEventListener('click', resetSceneAndParams);

ctrlPixel.addEventListener('input', () => applyPixelScale(Number(ctrlPixel.value)));
ctrlDof.addEventListener('input', () => applyDof(Number(ctrlDof.value)));
ctrlBeams.addEventListener('input', () => applyBeams(Number(ctrlBeams.value)));
ctrlBloom.addEventListener('input', () => applyBloom(Number(ctrlBloom.value)));
ctrlWind.addEventListener('input', () => applyWind(Number(ctrlWind.value)));

// Keyboard shortcuts (1-4 presets, R reset camera & params, WASD / Arrows gentle pan)
const keysDown = new Set();
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === '1') selectPreset('overview');
  else if (k === '2') selectPreset('macro');
  else if (k === '3') selectPreset('elevation');
  else if (k === '4') selectPreset('aerial');
  else if (k === 'r') resetSceneAndParams();
  else if (k === 'm') syncSoundUI(forestAudio.toggle());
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

// Ensure initial frame strictly reflects DEFAULT_SETTINGS.timeKey ('noon')
applyTimeOfDayState(currentTimeState, 0);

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

  // Smooth time-of-day transitions or continuous uniform time flow
  if (timeTransition) {
    timeTransition.progress += dt / timeTransition.duration;
    const t = Math.min(1, timeTransition.progress);
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    lerpTimeState(currentTimeState, timeTransition.from, timeTransition.to, ease);
    // Shortest modular clock path for display readout during manual preset transition
    let deltaH = timeTransition.endHour - timeTransition.startHour;
    if (deltaH > 12) deltaH -= 24;
    else if (deltaH < -12) deltaH += 24;
    currentHour = (((timeTransition.startHour + deltaH * ease) % 24) + 24) % 24;
    valClock.textContent = formatHour24(currentHour);
    if (t >= 1) {
      currentHour = timeTransition.endHour;
      valClock.textContent = formatHour24(currentHour);
      timeTransition = null;
    }
  } else if (timeFlowEnabled) {
    currentHour = (currentHour + dt * BASE_HOURS_PER_SEC * timeFlowSpeed) % 24;
    evaluateTimeOfDay(currentHour, currentTimeState);
    valClock.textContent = formatHour24(currentHour);
    const nearestKey = getClosestTimeKey(currentHour);
    if (nearestKey !== activeTimeKey) {
      syncTimeButtons(nearestKey);
    }
  }
  // Update live world & atmosphere time + unified breeze field uniforms (modulated by time-of-day cadence)
  const effectiveWind = windIntensity * currentTimeState.windMultiplier;
  const distToFocus = camera.position.distanceTo(controls.target);

  // Sync Ori-style adaptive soundscape (wind gusts, camera acoustic DOF, day/night wildlife)
  const musicBreath = forestAudio.update(dt, {
    elapsed,
    effectiveWind,
    cameraDistance: distToFocus,
    targetX: controls.target.x,
    targetZ: controls.target.z,
    nightFactor: currentTimeState.sporeNightFactor,
    hour24: currentHour
  });

  applyTimeOfDayState(currentTimeState, elapsed, musicBreath);

  forestUniforms.uTime.value = elapsed;
  forestUniforms.uWindIntensity.value = effectiveWind;
  tyndall.uniforms.uTime.value = elapsed;
  tyndall.uniforms.uWindIntensity.value = effectiveWind;
  spores.uniforms.uTime.value = elapsed;
  spores.uniforms.uWindIntensity.value = effectiveWind;

  // Update aerodynamic drifting leaves & resting moss-bed leaf micro-tremors/lift-offs
  fallingLeaves.update(dt, elapsed, effectiveWind);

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
  const postDistToFocus = camera.position.distanceTo(controls.target);
  pipeline.focusDistance = THREE.MathUtils.lerp(pipeline.focusDistance, postDistToFocus, Math.min(1, dt * 8.0));
  pipeline.focusRange = THREE.MathUtils.lerp(pipeline.focusRange, targetFocusRange, Math.min(1, dt * 4.0));

  // Render full HD-2D Pixel + Tilt-Shift DOF + Tyndall Sunbeams + Bokeh Spores pipeline
  pipeline.render(worldScene, overlayScene, camera, [syncOverlayUniforms]);
}

animate();
