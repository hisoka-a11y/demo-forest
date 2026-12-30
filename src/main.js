import * as THREE from 'three';
import './style.css';

import { PixelDofPipeline } from './render/pixelDofPipeline.js';
import { QUALITY_TIERS } from './state/settings.js';
import { SCENE_REGISTRY, resolveInitialSceneId } from './scenes/index.js';
import { SceneManager } from './scenes/sceneManager.js';
import { createProtagonistStageHost } from './scenes/protagonistStageHost.js';

const stageFrame = document.getElementById('stage-frame');
const loadingCurtain = document.getElementById('loading-curtain');
const loadingStatus = document.getElementById('loading-status');

function setLoadingState(visible, statusText = '') {
  if (loadingStatus) loadingStatus.textContent = statusText;
  if (loadingCurtain) loadingCurtain.classList.toggle('is-ready', !visible);
}

function bootstrapGame() {
  const canvas = document.getElementById('forest-canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    setLoadingState(true, '当前设备暂不支持 WebGL 2');
    console.error('[demo-forest] WebGL initialization failed:', err);
    return;
  }

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const quality = QUALITY_TIERS.ultra;
  const pipeline = new PixelDofPipeline(renderer, {
    pixelScale: 2,
    dofStrength: 0.72,
    tiltStrength: 0.12,
    bloomStrength: 0.62,
    dofScale: quality.dofScale,
    overlayScale: quality.overlayScale
  });

  const protagonistHost = createProtagonistStageHost({
    defaultInstar: '6L',
    defaultPose: 'idle',
    mountDevOverlay: import.meta.env.DEV
  });

  const sceneManager = new SceneManager({
    registry: SCENE_REGISTRY,
    canvas,
    pipeline,
    actorHost: protagonistHost
  });

  function handleResize() {
    const w = Math.max(1, Math.floor(stageFrame.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.floor(stageFrame.clientHeight || window.innerHeight));
    const dpr = Math.min(quality.maxDpr, window.devicePixelRatio || 1);

    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    pipeline.resize(w, h, dpr);
    sceneManager.resize(w, h);
  }

  const resizeObserver = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(handleResize)
    : null;
  resizeObserver?.observe(stageFrame);
  window.addEventListener('resize', handleResize);
  handleResize();

  sceneManager.switchTo(resolveInitialSceneId());

  if (import.meta.env.DEV) {
    window.gameDebug = {
      sceneManager,
      pipeline,
      protagonist: protagonistHost,
      listScenes: () => sceneManager.listScenes(),
      switchScene: (id) => sceneManager.switchTo(id),
      get activeScene() {
        return sceneManager.getActiveScene();
      }
    };
    window.hollowDebug = {
      get scene() {
        return sceneManager.getActiveScene();
      },
      pipeline,
      setViewAngles: (yaw, pitch) => sceneManager.getActiveScene()?.setViewAngles?.(yaw, pitch)
    };
  }

  const clock = new THREE.Clock();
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

    sceneManager.update(dt, elapsed);
    sceneManager.render();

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
    if (loopPaused) stopLoop();
    else startLoop();
  });

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    stopLoop();
    setLoadingState(true, '渲染上下文恢复中…');
  });

  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    handleResize();
    setLoadingState(false);
    startLoop();
  });

  startLoop();
}

requestAnimationFrame(() => {
  bootstrapGame();
});
