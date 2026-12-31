import * as THREE from 'three';
import { createPixelForestMaterial, forestUniforms, setForestHeroPools } from '../../art/forestMaterial.js';
import { createProtagonistSpider6L, PROTAGONIST_POSES } from '../../entities/protagonist-spider/index.js';

const WORKBENCH_MOODS = {
  studio: {
    label: '标准光',
    clearColor: '#182422',
    fogColor: '#182422',
    skirtInner: '#0e1715',
    keyColor: '#fff7ea',
    keyIntensity: 32,
    rimColor: '#ffe3b4',
    rimIntensity: 1.45,
    kickerColor: '#ffdcb0',
    kickerIntensity: 0.65,
    forestRim: [1.0, 0.91, 0.74],
    bounceColor: '#8a9688',
    bounceIntensity: 3.8,
    hemiSky: '#526c64',
    hemiGround: '#1c2623',
    hemiIntensity: 0.56,
    shadowTint: [0.0022, 0.0044, 0.0048],
    edgeTint: [1.04, 1.00, 0.84],
    gradeShadow: [-0.003, 0.004, 0.006],
    gradeHighlight: [0.010, 0.010, 0.004],
    exposure: 1.04,
    bloomThreshold: 0.76,
    pedestalTint: '#b4beb6'
  },
  noon: {
    label: '正午',
    clearColor: '#091411',
    fogColor: '#091411',
    skirtInner: '#050b09',
    keyColor: '#f6f6e2',
    keyIntensity: 38,
    rimColor: '#eae8c2',
    rimIntensity: 1.15,
    kickerColor: '#cbe0c8',
    kickerIntensity: 0.42,
    forestRim: [0.96, 0.98, 0.80],
    bounceColor: '#88aa82',
    bounceIntensity: 4.0,
    hemiSky: '#24463a',
    hemiGround: '#09130f',
    hemiIntensity: 0.34,
    shadowTint: [0.0014, 0.0040, 0.0044],
    edgeTint: [1.02, 1.02, 0.82],
    gradeShadow: [-0.005, 0.006, 0.009],
    gradeHighlight: [0.011, 0.012, 0.003],
    exposure: 1.06,
    bloomThreshold: 0.68,
    pedestalTint: '#aab6a4'
  },
  dusk: {
    label: '黄昏',
    clearColor: '#120f0e',
    fogColor: '#120f0e',
    skirtInner: '#090707',
    keyColor: '#ffd98a',
    keyIntensity: 40,
    rimColor: '#ffd28e',
    rimIntensity: 1.25,
    kickerColor: '#e8b474',
    kickerIntensity: 0.46,
    forestRim: [1.0, 0.82, 0.52],
    bounceColor: '#9c8c68',
    bounceIntensity: 3.9,
    hemiSky: '#393430',
    hemiGround: '#0e0c0b',
    hemiIntensity: 0.32,
    shadowTint: [0.0018, 0.0022, 0.0028],
    edgeTint: [1.12, 1.00, 0.56],
    gradeShadow: [0.000, 0.003, 0.004],
    gradeHighlight: [0.019, 0.015, -0.010],
    exposure: 1.07,
    bloomThreshold: 0.64,
    pedestalTint: '#b4a892'
  },
  moon: {
    label: '月光',
    clearColor: '#081019',
    fogColor: '#081019',
    skirtInner: '#040910',
    keyColor: '#b8dcff',
    keyIntensity: 32,
    rimColor: '#92c6ec',
    rimIntensity: 1.15,
    kickerColor: '#6ea4cc',
    kickerIntensity: 0.40,
    forestRim: [0.64, 0.84, 1.0],
    bounceColor: '#4e7c9c',
    bounceIntensity: 3.6,
    hemiSky: '#1e3854',
    hemiGround: '#060c14',
    hemiIntensity: 0.34,
    shadowTint: [0.0012, 0.0032, 0.0066],
    edgeTint: [0.74, 0.92, 1.16],
    gradeShadow: [-0.006, 0.003, 0.016],
    gradeHighlight: [-0.004, 0.008, 0.022],
    exposure: 1.07,
    bloomThreshold: 0.60,
    pedestalTint: '#94a8b8'
  }
};

const CAMERA_PRESETS = {
  threeQuarter: { label: '3/4 视角', yaw: 0.64, pitch: 0.30, distance: 3.05, targetY: 0.13 },
  front: { label: '正面大眼', yaw: 0.0, pitch: 0.11, distance: 2.62, targetY: 0.15 },
  side: { label: '侧面轮廓', yaw: Math.PI * 0.52, pitch: 0.16, distance: 2.85, targetY: 0.14 },
  top: { label: '顶部背纹', yaw: 0.0, pitch: 1.32, distance: 2.85, targetY: 0.02 },
  macroEyes: { label: '微距眼部', yaw: 0.0, pitch: 0.07, distance: 1.42, targetY: 0.16 },
  ingame: { label: '远景实机', yaw: 0.42, pitch: 0.46, distance: 4.30, targetY: 0.08 }
};

/**
 * Generates a crisp low-res pixel-art turntable surface texture (NearestFilter).
 * Neutral matte moss-slate tone gives clear contrast for both dark jet-black eyes/legs
 * and pale cream/amber markings; optional scale rings & a +Z front chevron aid proportion checks.
 */
function createTurntableTexture({ showGuides = true } = {}) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const cx = size * 0.5;
  const cy = size * 0.5;
  const maxR = size * 0.5;

  // Matte pixel-dithered moss-slate studio surface
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - cx) / maxR;
      const dy = (y + 0.5 - cy) / maxR;
      const r = Math.hypot(dx, dy);
      const checker = ((x ^ y) & 1) === 0 ? 1 : -1;

      // Slight radial darkening toward turntable rim so center stays softly anchored
      let shade = 1.0 - r * 0.24 + checker * 0.015;
      if (r > 0.91) shade *= 0.68;

      const R = Math.round(THREE.MathUtils.clamp(52 * shade, 14, 96));
      const G = Math.round(THREE.MathUtils.clamp(63 * shade, 18, 108));
      const B = Math.round(THREE.MathUtils.clamp(58 * shade, 16, 102));
      ctx.fillStyle = `rgb(${R},${G},${B})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  if (showGuides) {
    // Subtle concentric calibration rings (0.25r, 0.55r, 0.85r) + cardinal crosshairs
    ctx.strokeStyle = 'rgba(176, 206, 184, 0.26)';
    ctx.lineWidth = 1;

    for (const frac of [0.26, 0.56, 0.86]) {
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(176, 206, 184, 0.20)';
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.10);
    ctx.lineTo(cx, size * 0.90);
    ctx.moveTo(size * 0.10, cy);
    ctx.lineTo(size * 0.90, cy);
    ctx.stroke();

    // Small pixel chevron pointing toward +Z (UV bottom -> world +Z front face direction)
    ctx.fillStyle = 'rgba(202, 232, 166, 0.68)';
    const tipY = Math.round(size * 0.88);
    ctx.fillRect(cx - 1, tipY, 2, 2);
    ctx.fillRect(cx - 3, tipY - 2, 6, 2);
    ctx.fillRect(cx - 5, tipY - 4, 10, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Empty HD-2D Character Sculpting Workbench ("跳蛛工作台").
 * Provides an isolated 360° orbitable turntable calibrated to the exact same `PixelDofPipeline`
 * and 4-mood color grading as the Tree Hollow sanctuary, ready for iterative jumping-spider modeling.
 */
export function buildSpiderWorkbenchScene({ canvas }) {
  const worldScene = new THREE.Scene();
  const overlayScene = new THREE.Scene();
  const disposables = [];

  const keyDir = new THREE.Vector3(-0.55, 0.78, 0.48).normalize();
  forestUniforms.uSunDir.value.copy(keyDir);
  forestUniforms.uFogLowColor.value.set('#0e1615');
  forestUniforms.uFogHighColor.value.set('#0e1615');
  forestUniforms.uFogSunColor.value.set('#1a2824');
  forestUniforms.uFogNear.value = 14.0;
  forestUniforms.uFogFar.value = 32.0;
  forestUniforms.uRimColor.value.set(0.84, 0.96, 0.86);
  forestUniforms.uShadowTint.value.set(0.0020, 0.0042, 0.0048);
  forestUniforms.uCelestialPresence.value = 1.0;
  forestUniforms.uWindIntensity.value = 0.0;
  forestUniforms.uFocusFadeStrength.value = 0.0;
  setForestHeroPools([{ x: 0, z: 0, falloff: 0.25, gain: 1.0 }]);

  // 1. Turntable Root (rotates gently when autoSpin is enabled; spiderMount sits at exact y = 0 center)
  const turntableRoot = new THREE.Group();
  turntableRoot.name = 'WorkbenchTurntableRoot';
  worldScene.add(turntableRoot);

  const spiderMount = new THREE.Group();
  spiderMount.name = 'SpiderMount';
  turntableRoot.add(spiderMount);

  // Mount our newly sculpted 6L Hero Jumping Spider onto the turntable center (y = 0, facing +Z)
  const spider = createProtagonistSpider6L({ scale: 1.0, initialPose: 'idle' });
  spiderMount.add(spider.group);
  disposables.push(spider);

  const guideTex = createTurntableTexture({ showGuides: true });
  const cleanTex = createTurntableTexture({ showGuides: false });
  disposables.push(guideTex, cleanTex);

  const pedestalTopMat = createPixelForestMaterial({
    map: guideTex,
    color: '#b8c0b8',
    dappleStrength: 0.0,
    celSteps: 5.0,
    rimStrength: 0.0,
    fogScale: 0.25
  });
  const pedestalSideMat = createPixelForestMaterial({
    color: '#222b28',
    dappleStrength: 0.0,
    celSteps: 4.0,
    rimStrength: 0.0,
    fogScale: 0.25
  });
  const plinthRimMat = createPixelForestMaterial({
    color: '#161e1b',
    dappleStrength: 0.0,
    celSteps: 4.0,
    rimStrength: 0.0,
    fogScale: 0.30
  });
  disposables.push(pedestalTopMat, pedestalSideMat, plinthRimMat);

  // Main matte turntable platter: top surface rests strictly at y = 0 so future spider feet contact cleanly
  const topDiscGeo = new THREE.CylinderGeometry(0.54, 0.56, 0.055, 48, 1, false);
  topDiscGeo.translate(0, -0.0275, 0);
  disposables.push(topDiscGeo);

  const topDiscMesh = new THREE.Mesh(topDiscGeo, [pedestalSideMat, pedestalTopMat, plinthRimMat]);
  topDiscMesh.name = 'TurntablePlatter';
  topDiscMesh.receiveShadow = true;
  turntableRoot.add(topDiscMesh);

  // Recessed dark plinth base grounding the platter visually
  const baseGeo = new THREE.CylinderGeometry(0.49, 0.52, 0.048, 48);
  baseGeo.translate(0, -0.079, 0);
  disposables.push(baseGeo);
  const baseMesh = new THREE.Mesh(baseGeo, plinthRimMat);
  baseMesh.name = 'TurntableBase';
  baseMesh.receiveShadow = true;
  turntableRoot.add(baseMesh);

  // Soft studio backdrop ground skirt dissolving smoothly into clearColor beneath the pedestal
  const floorSkirtGeo = new THREE.CircleGeometry(3.8, 48);
  floorSkirtGeo.rotateX(-Math.PI * 0.5);
  floorSkirtGeo.translate(0, -0.105, 0);
  disposables.push(floorSkirtGeo);

  const floorSkirtMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uInnerColor: { value: new THREE.Color('#09100f') },
      uOuterColor: { value: new THREE.Color('#0e1615') }
    },
    vertexShader: `
      varying vec2 vPos;
      void main() {
        vPos = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uInnerColor;
      uniform vec3 uOuterColor;
      varying vec2 vPos;
      void main() {
        float r = length(vPos);
        float ao = smoothstep(0.46, 0.92, r);
        float fade = 1.0 - smoothstep(1.3, 3.6, r);
        vec3 col = mix(uInnerColor, uOuterColor, ao);
        float alpha = mix(0.68, 0.0, ao) + fade * 0.22;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.82));
      }
    `
  });
  disposables.push(floorSkirtMat);
  const floorSkirtMesh = new THREE.Mesh(floorSkirtGeo, floorSkirtMat);
  worldScene.add(floorSkirtMesh);

  // 2. Calibrated 3-Point Sculpting Studio Lighting Rig
  const ambientHemi = new THREE.HemisphereLight('#3b524c', '#131a18', 0.42);
  worldScene.add(ambientHemi);

  const keySpot = new THREE.SpotLight('#fff8ec', 48, 16, 0.42, 0.72, 1.35);
  keySpot.position.set(-2.3, 3.4, 2.2);
  keySpot.target.position.set(0, 0.08, 0);
  keySpot.castShadow = true;
  keySpot.shadow.mapSize.set(1024, 1024);
  keySpot.shadow.camera.near = 1.0;
  keySpot.shadow.camera.far = 11.0;
  keySpot.shadow.bias = -0.0005;
  keySpot.shadow.normalBias = 0.02;
  worldScene.add(keySpot);
  worldScene.add(keySpot.target);

  // Primary warm backlit silhouette rim light (brings out the golden sunlit fuzz halo!)
  const rimLight = new THREE.DirectionalLight('#ffe3b4', 1.45);
  rimLight.position.set(1.8, 2.5, -2.8);
  worldScene.add(rimLight);

  // Subtle back-left warm kicker balances both sides of the plush crown & cheeks
  const backKicker = new THREE.DirectionalLight('#ffdcb0', 0.65);
  backKicker.position.set(-2.0, 2.1, -2.6);
  worldScene.add(backKicker);

  const fillBounce = new THREE.PointLight('#8a9688', 3.8, 6.5, 1.5);
  fillBounce.position.set(1.4, 0.75, 1.6);
  worldScene.add(fillBounce);

  // 3. Free 360° Orbit + Zoom Camera (Mouse Drag + Single-Finger Touch + Wheel + Pinch)
  const camera = new THREE.PerspectiveCamera(34, 9 / 16, 0.08, 40);
  const orbitTarget = new THREE.Vector3(0, CAMERA_PRESETS.threeQuarter.targetY, 0);

  let state = {
    mood: 'studio',
    preset: 'threeQuarter',
    pixelScale: 2,
    autoSpin: false,
    showGuides: true
  };

  let targetYaw = CAMERA_PRESETS.threeQuarter.yaw;
  let targetPitch = CAMERA_PRESETS.threeQuarter.pitch;
  let targetDistance = CAMERA_PRESETS.threeQuarter.distance;
  let targetCenterY = CAMERA_PRESETS.threeQuarter.targetY;

  let currentYaw = targetYaw;
  let currentPitch = targetPitch;
  let currentDistance = targetDistance;
  let currentCenterY = targetCenterY;

  let activePipeline = null;

  function applyMood() {
    const m = WORKBENCH_MOODS[state.mood] || WORKBENCH_MOODS.studio;
    keySpot.color.set(m.keyColor);
    keySpot.intensity = m.keyIntensity;
    rimLight.color.set(m.rimColor);
    rimLight.intensity = m.rimIntensity;
    backKicker.color.set(m.kickerColor);
    backKicker.intensity = m.kickerIntensity;
    fillBounce.color.set(m.bounceColor);
    fillBounce.intensity = m.bounceIntensity;
    ambientHemi.color.set(m.hemiSky);
    ambientHemi.groundColor.set(m.hemiGround);
    ambientHemi.intensity = m.hemiIntensity;
    pedestalTopMat.color.set(m.pedestalTint);

    floorSkirtMat.uniforms.uInnerColor.value.set(m.skirtInner);
    floorSkirtMat.uniforms.uOuterColor.value.set(m.clearColor);
    forestUniforms.uFogLowColor.value.set(m.fogColor);
    forestUniforms.uFogHighColor.value.set(m.fogColor);
    forestUniforms.uRimColor.value.set(...m.forestRim);
    forestUniforms.uShadowTint.value.set(...m.shadowTint);

    if (activePipeline) {
      activePipeline.clearColor.set(m.clearColor);
      activePipeline.edgeHighlightTint.set(...m.edgeTint);
      activePipeline.gradeShadow.set(...m.gradeShadow);
      activePipeline.gradeHighlight.set(...m.gradeHighlight);
      activePipeline.exposure = m.exposure;
      activePipeline.bloomThreshold = m.bloomThreshold;
    }
  }

  function applyCameraPose() {
    orbitTarget.set(0, currentCenterY, 0);
    const cosP = Math.cos(currentPitch);
    camera.position.set(
      orbitTarget.x + Math.sin(currentYaw) * cosP * currentDistance,
      orbitTarget.y + Math.sin(currentPitch) * currentDistance,
      orbitTarget.z + Math.cos(currentYaw) * cosP * currentDistance
    );
    camera.lookAt(orbitTarget);
  }

  // Pointer orbit + two-finger pinch zoom
  const activePointers = new Map();
  let lastPinchDist = 0;

  function onPointerDown(e) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture?.(e.pointerId);
    if (activePointers.size === 2) {
      const [a, b] = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  function onPointerMove(e) {
    const prev = activePointers.get(e.pointerId);
    if (!prev) return;

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    prev.x = e.clientX;
    prev.y = e.clientY;

    if (activePointers.size === 1) {
      targetYaw -= dx * 0.0085;
      targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.007, -0.10, 1.38);
      state.preset = '';
    } else if (activePointers.size === 2) {
      const [a, b] = Array.from(activePointers.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (lastPinchDist > 1) {
        const ratio = lastPinchDist / Math.max(1, dist);
        targetDistance = THREE.MathUtils.clamp(targetDistance * ratio, 0.65, 4.8);
        state.preset = '';
      }
      lastPinchDist = dist;
    }
  }

  function onPointerUp(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) lastPinchDist = 0;
  }

  function onWheel(e) {
    e.preventDefault();
    const factor = Math.exp(e.deltaY * 0.0012);
    targetDistance = THREE.MathUtils.clamp(targetDistance * factor, 0.65, 4.8);
    state.preset = '';
  }

  function setCameraPreset(presetKey) {
    const p = CAMERA_PRESETS[presetKey];
    if (!p) return;
    state.preset = presetKey;
    targetYaw = p.yaw;
    targetPitch = p.pitch;
    targetDistance = p.distance;
    targetCenterY = p.targetY;
  }

  function onDoubleClick() {
    setCameraPreset('threeQuarter');
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDoubleClick);

  applyCameraPose();

  function configurePipeline(pipeline) {
    activePipeline = pipeline;
    pipeline.setPixelScale(state.pixelScale);
    pipeline.focusDistance = currentDistance;
    pipeline.focusRange = 6.0;
    pipeline.dofStrength = 0.0;
    pipeline.tiltStrength = 0.0;
    pipeline.bloomStrength = 0.24;
    pipeline.bloomBoost = 1.0;
    pipeline.vignetteMin = 0.72;
    pipeline.sunDir.copy(keyDir);
    pipeline.celestialPresence = 1.0;
    pipeline.shroud.strength = 0.0;
    applyMood();
  }

  function update(dt, elapsed) {
    if (state.autoSpin && activePointers.size === 0) {
      targetYaw += dt * 0.42;
    }

    const damp = 1.0 - Math.exp(-dt * 9.0);
    currentYaw += (targetYaw - currentYaw) * damp;
    currentPitch += (targetPitch - currentPitch) * damp;
    currentDistance += (targetDistance - currentDistance) * damp;
    currentCenterY += (targetCenterY - currentCenterY) * damp;

    applyCameraPose();

    if (activePipeline) {
      activePipeline.focusDistance = currentDistance;
    }
    forestUniforms.uTime.value = elapsed;
    spider.update(dt, elapsed);
  }

  function dispose() {
    activePipeline = null;
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('dblclick', onDoubleClick);
    keySpot.shadow.map?.dispose();
    for (const item of disposables) item.dispose();
  }

  return {
    worldScene,
    overlayScene,
    camera,
    ownsPointerInput: true,
    spiderMount,
    configurePipeline,
    update,
    dispose,
    getState() {
      return {
        ...state,
        pose: spider.getPose(),
        hasSpiderModel: spiderMount.children.length > 0
      };
    },
    setPose(poseId) {
      return spider.setPose(poseId);
    },
    setMood(mood) {
      if (!WORKBENCH_MOODS[mood]) return state.mood;
      state.mood = mood;
      applyMood();
      return state.mood;
    },
    setCameraPreset,
    setPixelScale(scale) {
      const clamped = scale === 1 || scale === 3 ? scale : 2;
      state.pixelScale = clamped;
      activePipeline?.setPixelScale(clamped);
      return state.pixelScale;
    },
    setAutoSpin(enabled) {
      state.autoSpin = Boolean(enabled);
      return state.autoSpin;
    },
    setShowGuides(enabled) {
      state.showGuides = Boolean(enabled);
      pedestalTopMat.map = state.showGuides ? guideTex : cleanTex;
      pedestalTopMat.needsUpdate = true;
      return state.showGuides;
    },
    resetView() {
      setCameraPreset('threeQuarter');
      turntableRoot.rotation.set(0, 0, 0);
    }
  };
}

export { WORKBENCH_MOODS, CAMERA_PRESETS, PROTAGONIST_POSES };
