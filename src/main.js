import * as THREE from 'three';
import './style.css';

import { forestUniforms } from './art/forestMaterial.js';
import { LEVEL_CONFIG } from './world/levelConfig.js';
import { buildForestWorld } from './world/buildForestWorld.js';
import { getForestGroundHeight } from './world/forestTerrain.js';
import { createTyndallBeams } from './atmosphere/tyndallBeams.js';
import { createForestSpores } from './atmosphere/forestSpores.js';
import { createForestAudio } from './atmosphere/forestAudio.js';
import { PixelDofPipeline } from './render/pixelDofPipeline.js';
import { DEFAULT_SETTINGS, QUALITY_TIERS, createSettingsStore } from './state/settings.js';
import { createCameraRig } from './camera/cameraRig.js';
import { createTimeDirector } from './core/timeDirector.js';
import { createInputController } from './core/input.js';
import { bindForestHud } from './ui/hud.js';

const loadingCurtain = document.getElementById('loading-curtain');
const loadingStatus = document.getElementById('loading-status');

function setLoadingState(visible, statusText) {
  if (loadingStatus && statusText) loadingStatus.textContent = statusText;
  if (loadingCurtain) loadingCurtain.classList.toggle('is-ready', !visible);
}

function bootstrapForest() {
  // =========================================================================
  // 1. RENDERER, CAMERA & SETTINGS STORE
  // =========================================================================
  const canvas = document.getElementById('forest-canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    setLoadingState(true, '当前设备暂不支持 WebGL 2，无法渲染林境场景。');
    console.error('[demo-forest] WebGL initialization failed:', err);
    return;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const camera = new THREE.PerspectiveCamera(
    LEVEL_CONFIG.camera.fov,
    window.innerWidth / window.innerHeight,
    LEVEL_CONFIG.camera.near,
    LEVEL_CONFIG.camera.far
  );

  const settings = createSettingsStore(DEFAULT_SETTINGS);

  // =========================================================================
  // 2. WORLD, ATMOSPHERE OVERLAY, AUDIO & PIXEL-DOF PIPELINE
  // =========================================================================
  const world = buildForestWorld(LEVEL_CONFIG);
  const { worldScene, lights, skyDome, logFungiAndVines, fallingLeaves, surfaceCollider, lucasCtrl, microEcology } = world;
  const spiderLucas = lucasCtrl.spider;

  const overlayScene = new THREE.Scene();
  const tyndall = createTyndallBeams({ sunDir: forestUniforms.uSunDir.value });
  tyndall.uniforms.uIntensity.value = settings.get('beamsPercent') / 100;
  overlayScene.add(tyndall.group);

  const spores = createForestSpores({ count: LEVEL_CONFIG.atmosphere.sporeCount });
  overlayScene.add(spores.points);

  const forestAudio = createForestAudio({
    bgmUrl: `${import.meta.env.BASE_URL}audio/the-ancient-canopy.mp3`,
    defaultBgmVolume: settings.get('bgmPercent') / 100,
    defaultAmbienceVolume: settings.get('ambiencePercent') / 100
  });

  const initialQuality = QUALITY_TIERS[settings.get('qualityTier')] || QUALITY_TIERS.ultra;
  const pipeline = new PixelDofPipeline(renderer, {
    pixelScale: settings.get('pixelScale'),
    dofStrength: settings.get('dofPercent') / 100,
    tiltStrength: LEVEL_CONFIG.atmosphere.tiltStrength,
    bloomStrength: settings.get('bloomPercent') / 100,
    dofScale: initialQuality.dofScale,
    overlayScale: initialQuality.overlayScale
  });

  function getActiveQuality() {
    return QUALITY_TIERS[settings.get('qualityTier')] || QUALITY_TIERS.ultra;
  }

  function handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const maxDpr = getActiveQuality().maxDpr;
    const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    pipeline.resize(w, h, dpr);
    camera.aspect = pipeline.getAspect();
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', handleResize);
  handleResize();

  // =========================================================================
  // 3. CAMERA RIG, TIME DIRECTOR, HUD & INPUT WIRING
  // =========================================================================
  const LUCAS_CLICK_CYCLE = ['curious', 'wave', 'charge', 'jump', 'walk', 'idle'];
  let lucasClickIdx = 0;
  let windIntensity = settings.get('windPercent') / 100;
  let hud = null;

  const clock = new THREE.Clock();

  const cameraRig = createCameraRig({
    camera,
    canvas,
    cameraConfig: LEVEL_CONFIG.camera,
    getFollowTarget: (out) => lucasCtrl.getLookTarget(out),
    getDynamicPreset: (key) => {
      if (key === 'lucas') return lucasCtrl.getGameplayFollowPose(LEVEL_CONFIG.camera.followGameplay);
      if (key === 'portrait') return lucasCtrl.getCloseupCameraPose();
      return null;
    },
    onPresetChange: (key) => hud?.setActivePreset(key)
  });

  const timeDirector = createTimeDirector({
    defaultTimeKey: DEFAULT_SETTINGS.timeKey,
    baseHoursPerSec: LEVEL_CONFIG.atmosphere.baseHoursPerSec,
    lights,
    tyndall,
    spores,
    fallingLeaves,
    logFungiAndVines,
    pipeline,
    onTimeKeyChange: (key) => hud?.setActiveTime(key),
    onClockChange: (text) => hud?.setClockText(text)
  });

  function applyLucasVariant(variantId) {
    lucasCtrl.setVariant(variantId);
    hud?.setActiveLucasVariant(spiderLucas.getVariant());
  }

  function applyLucasAction(actionId) {
    lucasCtrl.setManualAction(actionId);
  }

  lucasCtrl.setOnActionSync((current) => {
    hud?.setActiveLucasAction(current);
    const cyclePos = LUCAS_CLICK_CYCLE.indexOf(current);
    if (cyclePos >= 0) lucasClickIdx = (cyclePos + 1) % LUCAS_CLICK_CYCLE.length;
  });

  function toggleSound() {
    const isOn = forestAudio.toggle();
    hud?.setSoundOn(isOn);
  }

  function resetSceneAndParams() {
    hud?.toggleHudHidden(false);
    settings.reset([
      'pixelScale',
      'dofPercent',
      'beamsPercent',
      'bloomPercent',
      'windPercent',
      'bgmPercent',
      'ambiencePercent',
      'timeFlow',
      'timeSpeed'
    ]);
    lucasCtrl.reset();
    applyLucasVariant(DEFAULT_SETTINGS.lucasVariant);
    hud?.setActiveLucasAction(DEFAULT_SETTINGS.lucasAction);
    timeDirector.selectPreset(DEFAULT_SETTINGS.timeKey);
    cameraRig.selectPreset('overview');
  }

  function resetEcology() {
    microEcology.reset();
    hud?.updateEcologyProgress(microEcology.getProgress());
    hud?.showEcologyToast('林间微生态已刷新，重新开始寻觅', { duration: 1800 });
  }

  microEcology.setOnCapture((evt) => {
    hud?.updateEcologyProgress(evt.progress);
    lucasCtrl.playCelebrationWave();
    forestAudio.playCollectChime(evt.species, evt.progress.allComplete);

    if (evt.progress.allComplete) {
      hud?.showEcologyToast('★ 林间微生态图鉴已集齐！（10/10）', { celebrate: true, duration: 3600 });
    } else if (evt.isStealthPounce) {
      hud?.showEcologyToast(`精准潜扑！捕获${evt.speciesMeta.name} · ${evt.speciesCount}/${evt.speciesTotal}`);
    } else if (evt.isAerialIntercept) {
      hud?.showEcologyToast(`凌空捕光！捕获${evt.speciesMeta.name} · ${evt.speciesCount}/${evt.speciesTotal}`);
    } else if (evt.species === 'dew') {
      hud?.showEcologyToast(`拾得${evt.speciesMeta.name} · ${evt.speciesCount}/${evt.speciesTotal}`);
    } else {
      hud?.showEcologyToast(`捕获${evt.speciesMeta.name} · ${evt.speciesCount}/${evt.speciesTotal}`);
    }
  });

  hud = bindForestHud({
    settings,
    onSelectPreset: (key) => cameraRig.selectPreset(key),
    onSelectTimePreset: (key) => timeDirector.selectPreset(key),
    onToggleSound: toggleSound,
    onReset: resetSceneAndParams,
    onLucasVariant: applyLucasVariant,
    onLucasAction: applyLucasAction,
    onEcologyReset: resetEcology
  });
  hud.setClockText(timeDirector.getClockText());
  hud.updateEcologyProgress(microEcology.getProgress());

  // Subscribe subsystems cleanly to settings state changes
  settings.subscribe('qualityTier', (tierKey) => {
    const tier = QUALITY_TIERS[tierKey] || QUALITY_TIERS.ultra;
    pipeline.setQuality({ dofScale: tier.dofScale, overlayScale: tier.overlayScale });
    const shadowSize = tier.shadowMapSize;
    if (lights.sunLight.shadow.mapSize.x !== shadowSize) {
      lights.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      if (lights.sunLight.shadow.map) {
        lights.sunLight.shadow.map.dispose();
        lights.sunLight.shadow.map = null;
      }
    }
    handleResize();
  });
  settings.subscribe('pixelScale', (v) => {
    pipeline.setPixelScale(v);
    camera.aspect = pipeline.getAspect();
    camera.updateProjectionMatrix();
  });
  settings.subscribe('dofPercent', (v) => {
    pipeline.dofStrength = v / 100;
  });
  settings.subscribe('beamsPercent', (v) => {
    tyndall.uniforms.uIntensity.value = v / 100;
  });
  settings.subscribe('bloomPercent', (v) => {
    pipeline.bloomStrength = v / 100;
  });
  settings.subscribe('windPercent', (v) => {
    windIntensity = v / 100;
    forestUniforms.uWindIntensity.value = windIntensity;
    tyndall.uniforms.uWindIntensity.value = windIntensity;
    spores.uniforms.uWindIntensity.value = windIntensity;
  });
  settings.subscribe('timeFlow', (enabled) => timeDirector.setFlow(enabled));
  settings.subscribe('timeSpeed', (speed) => timeDirector.setSpeed(speed));
  settings.subscribe('bgmPercent', (v) => forestAudio.setBgmVolume(v / 100));
  settings.subscribe('ambiencePercent', (v) => forestAudio.setAmbienceVolume(v / 100));

  function onLucasMoveStart() {
    // Keep camera 100% free — never hijack scenic/manual framing when moving Lucas
    hud?.markLucasDiscovered();
  }

  const input = createInputController({
    canvas,
    camera,
    getInteractObject: () => spiderLucas.group,
    isPointerBlocked: () => cameraRig.isUserInteracting(),
    onPreset: (key) => cameraRig.selectPreset(key),
    onReset: resetSceneAndParams,
    onToggleSound: toggleSound,
    onToggleHud: () => hud.toggleHudHidden(),
    onLucasMoveStart,
    onJumpChargeStart: () => lucasCtrl.beginJumpCharge(),
    onJumpChargeRelease: () => lucasCtrl.releaseJumpCharge(),
    onJumpChargeCancel: () => lucasCtrl.cancelJumpCharge(),
    onPanStart: () => cameraRig.cancelAutoTracking(),
    onInteractHit: () => applyLucasAction(LUCAS_CLICK_CYCLE[lucasClickIdx])
  });

  if (import.meta.env.DEV) {
    window.forestAudio = forestAudio;
    window.forestSettings = settings;
    window.forestLucas = {
      spider: spiderLucas,
      controller: lucasCtrl,
      setVariant: applyLucasVariant,
      setAction: applyLucasAction,
      beginCharge: () => lucasCtrl.beginJumpCharge(),
      releaseCharge: () => lucasCtrl.releaseJumpCharge(),
      jump: () => lucasCtrl.triggerJump(),
      getState: () => lucasCtrl.getState(),
      getCameraPreset: () => cameraRig.getActivePreset(),
      getCameraPosition: () => camera.position.toArray(),
      colliderStats: surfaceCollider.stats
    };
    window.forestTime = {
      selectPreset: (key, opts) => timeDirector.selectPreset(key, { ...opts, elapsed: clock.elapsedTime }),
      setFlow: (enabled) => settings.set('timeFlow', Boolean(enabled)),
      setSpeed: (speed) => settings.set('timeSpeed', Number(speed)),
      setHour: (hour24) => timeDirector.setHour(hour24, clock.elapsedTime)
    };
    window.forestEco = {
      getProgress: () => microEcology.getProgress(),
      getSpecimens: () => microEcology.getDebugSpecimens(),
      reset: resetEcology
    };
  }

  // =========================================================================
  // 4. MAIN ANIMATION LOOP + LIFECYCLE GUARDS (BACKGROUND PAUSE & CONTEXT LOSS)
  // =========================================================================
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

  let rafId = 0;
  let loopPaused = false;
  let contextLost = false;
  let firstFramePainted = false;

  function animate() {
    if (loopPaused || contextLost) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(animate);

    const dt = Math.min(0.05, clock.getDelta());
    const elapsed = clock.elapsedTime;

    timeDirector.advance(dt);
    const timeState = timeDirector.getState();
    const effectiveWind = windIntensity * timeState.windMultiplier;
    const focusTarget = cameraRig.getTarget();

    const musicBreath = forestAudio.update(dt, {
      elapsed,
      effectiveWind,
      cameraDistance: cameraRig.getDistanceToTarget(),
      targetX: focusTarget.x,
      targetZ: focusTarget.z,
      nightFactor: timeState.sporeNightFactor,
      hour24: timeDirector.getHour()
    });

    timeDirector.applyState(elapsed, musicBreath);

    forestUniforms.uTime.value = elapsed;
    forestUniforms.uWindIntensity.value = effectiveWind;
    tyndall.uniforms.uTime.value = elapsed;
    tyndall.uniforms.uWindIntensity.value = effectiveWind;
    spores.uniforms.uTime.value = elapsed;
    spores.uniforms.uWindIntensity.value = effectiveWind;

    fallingLeaves.update(dt, elapsed, effectiveWind);
    lucasCtrl.update(dt, elapsed, {
      keysDown: input.lucasKeysDown,
      camera,
      nightFactor: timeState.sporeNightFactor
    });
    microEcology.update(dt, elapsed, {
      lucasCtrl,
      nightFactor: timeState.sporeNightFactor
    });

    cameraRig.update(dt, { panKeysDown: input.panKeysDown, pipeline });
    skyDome.position.copy(camera.position);

    pipeline.render(worldScene, overlayScene, camera, [syncOverlayUniforms]);

    if (!firstFramePainted) {
      firstFramePainted = true;
      setLoadingState(false);
    }
  }

  function startLoop() {
    if (rafId || loopPaused || contextLost) return;
    clock.getDelta();
    rafId = requestAnimationFrame(animate);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  document.addEventListener('visibilitychange', () => {
    loopPaused = document.hidden;
    if (loopPaused) {
      stopLoop();
    } else {
      startLoop();
    }
  });

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    stopLoop();
    setLoadingState(true, '渲染上下文暂时中断，正在恢复林境…');
  });

  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    handleResize();
    setLoadingState(false);
    startLoop();
  });

  startLoop();
}

// Yield 1 paint frame so the atmospheric loading curtain renders cleanly before procedural world synthesis
requestAnimationFrame(() => {
  bootstrapForest();
});
