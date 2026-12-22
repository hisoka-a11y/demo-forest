import * as THREE from 'three';
import { makePixelCanvas, toPixelTexture } from '../art/pixelCanvas.js';
import { createPixelForestMaterial } from '../art/forestMaterial.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const WORLD_DOWN = new THREE.Vector3(0, -1, 0);
const WORLD_RIGHT = new THREE.Vector3(1, 0, 0);

export const SPECIES_META = Object.freeze({
  dew: Object.freeze({
    id: 'dew',
    name: '晨露玉珠',
    periodLabel: '全天',
    hint: '沿古木与苔石漫步或轻跳拾取',
    accent: '#dff7ef',
    targetCount: 4
  }),
  beetle: Object.freeze({
    id: 'beetle',
    name: '琥珀小甲虫',
    periodLabel: '日间',
    hint: '直走靠近会吓跑，蓄力跳起扑中才能捕获',
    accent: '#f4c468',
    targetCount: 3
  }),
  moth: Object.freeze({
    id: 'moth',
    name: '幽光萤蛾',
    periodLabel: '夜晚 / 午夜',
    hint: '入夜后现身于荧光菌上方，蓄力跳起凌空拦截',
    accent: '#6ef2dc',
    targetCount: 3
  })
});

// =========================================================================
// PROCEDURAL PIXEL-ART MICRO-SPECIES TEXTURES
// =========================================================================
function createDewTexture() {
  const w = 24;
  const h = 24;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const pal = ['#223b38', '#3f635d', '#729c93', '#b4dcd1', '#f5fffc'];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x + 0.5) / w;
      const ny = (y + 0.5) / h;
      const topLight = (1.0 - ny) * 0.62 + (1.0 - nx) * 0.14 + 0.08;
      const glint = Math.hypot(nx - 0.32, ny - 0.3) < 0.14 ? 0.48 : 0;
      const dither = ((x & 1) ^ (y & 1)) ? 0.02 : -0.02;
      const idx = Math.max(0, Math.min(pal.length - 1, Math.floor((topLight + glint + dither) * pal.length)));
      ctx.fillStyle = pal[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return toPixelTexture(canvas, { clamp: true });
}

function createBeetleShellTexture() {
  const w = 32;
  const h = 32;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const amberPal = ['#4a230b', '#7c3f14', '#b4651f', '#e0962d', '#f7ca59', '#fff0a4'];

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const centerDist = Math.abs(u - 0.5) * 2.0;

      // Center wing-case seam & subtle emerald iridescent trim
      if (Math.abs(x - 15.5) < 0.8 && y > 4 && y < 29) {
        ctx.fillStyle = '#2a160c';
        ctx.fillRect(x, y, 1, 1);
        continue;
      }

      if (centerDist > 0.78 && v > 0.2 && v < 0.85) {
        ctx.fillStyle = v < 0.52 ? '#599d44' : '#32632d';
        ctx.fillRect(x, y, 1, 1);
        continue;
      }

      // Glossy amber-gold carapace with sunlit dome sheen
      const dome = (1.0 - centerDist * centerDist) * 0.48 + (1.0 - Math.abs(v - 0.38)) * 0.42;
      const spec = Math.hypot(u - 0.36, v - 0.32) < 0.14 ? 0.32 : 0;
      const dither = ((x & 1) ^ (y & 1)) ? 0.025 : -0.025;
      const idx = Math.max(0, Math.min(amberPal.length - 1, Math.floor((dome + spec + dither) * amberPal.length)));
      ctx.fillStyle = amberPal[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return toPixelTexture(canvas, { clamp: true });
}

function createMothWingTexture() {
  const w = 16;
  const h = 16;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const pal = ['#2d9c8b', '#4cc4ae', '#85ecd6'];
  const outline = '#0d2f2c';
  const eyeRing = '#16463f';
  const eyeCore = '#d9fff4';

  // Hand-pixeled 16x16 wing row spans anchored along hinge x=0 (y grows toward local +Z front forewing)
  const ends = [0, 3, 5, 7, 9, 10, 10, 10, 11, 13, 14, 14, 13, 11, 8, 4];

  const filled = (x, y) => y >= 0 && y < h && x >= 0 && x < ends[y];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < ends[y]; x++) {
      const isEdge = !filled(x + 1, y) || !filled(x - 1, y) || !filled(x, y + 1) || !filled(x, y - 1);
      if (isEdge) {
        ctx.fillStyle = outline;
      } else {
        const u = x / Math.max(1, ends[y] - 1);
        const tone = 0.25 + u * 0.5 + (y > 8 ? 0.2 : 0);
        const eyeD2 = (x - 9) * (x - 9) + (y - 10) * (y - 10);
        ctx.fillStyle = eyeD2 <= 2 ? eyeCore : eyeD2 <= 5 ? eyeRing : pal[Math.min(2, Math.floor(tone * 3))];
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return toPixelTexture(canvas, { clamp: true });
}

// =========================================================================
// MICRO-SPECIES MESH BUILDERS
// =========================================================================
function buildDewdropMesh(dewMat, glintMat, ringMat) {
  const root = new THREE.Group();

  // Rounded low-poly water droplet silhouette (plump base, soft point) instead of faceted crystal
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.072, 0.012),
    new THREE.Vector2(0.108, 0.048),
    new THREE.Vector2(0.116, 0.088),
    new THREE.Vector2(0.098, 0.132),
    new THREE.Vector2(0.062, 0.172),
    new THREE.Vector2(0.024, 0.205),
    new THREE.Vector2(0.0, 0.218)
  ];
  const dropGeo = new THREE.LatheGeometry(profile, 10);
  const dropMesh = new THREE.Mesh(dropGeo, dewMat);
  dropMesh.castShadow = false;
  dropMesh.receiveShadow = true;
  root.add(dropMesh);

  // Tiny crisp pixel specular sparkle bead on upper-left shoulder
  const glint = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.038), glintMat);
  glint.position.set(-0.042, 0.148, 0.052);
  root.add(glint);

  // Dark moist contact halo anchoring the droplet onto the moss
  const ringGeo = new THREE.RingGeometry(0.115, 0.165, 12);
  ringGeo.rotateX(-Math.PI * 0.5);
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.015;
  root.add(ring);

  root.userData.dropMesh = dropMesh;
  root.userData.glint = glint;
  root.userData.ring = ring;
  return root;
}

function buildAmberBeetleMesh(shellMat, darkMat, alertMat) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Domed amber-gold pixel carapace
  const elytraGeo = new THREE.SphereGeometry(0.145, 8, 6);
  elytraGeo.scale(0.88, 0.62, 1.24);
  const elytra = new THREE.Mesh(elytraGeo, shellMat);
  elytra.position.set(0, 0.115, -0.02);
  body.add(elytra);

  // Dark pronotum & head
  const headGeo = new THREE.BoxGeometry(0.14, 0.09, 0.11);
  const head = new THREE.Mesh(headGeo, darkMat);
  head.position.set(0, 0.095, 0.155);
  body.add(head);

  // Two cute tiny pixel antennae
  const antGeo = new THREE.BoxGeometry(0.022, 0.022, 0.095);
  const antL = new THREE.Mesh(antGeo, darkMat);
  antL.position.set(-0.045, 0.115, 0.225);
  antL.rotation.y = 0.35;
  antL.rotation.x = -0.25;
  body.add(antL);

  const antR = new THREE.Mesh(antGeo, darkMat);
  antR.position.set(0.045, 0.115, 0.225);
  antR.rotation.y = -0.35;
  antR.rotation.x = -0.25;
  body.add(antR);

  // 6 tiny animated pixel legs
  const legGeo = new THREE.BoxGeometry(0.085, 0.026, 0.026);
  const legs = [];
  for (let side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const leg = new THREE.Mesh(legGeo, darkMat);
      const zOff = (1 - k) * 0.095;
      leg.position.set(side * 0.135, 0.042, zOff);
      leg.rotation.z = -side * 0.32;
      body.add(leg);
      legs.push({ mesh: leg, side, idx: k });
    }
  }

  // Crisp pixel exclamation mark shown whenever the beetle is fleeing
  const alertGroup = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.06), alertMat);
  bar.position.y = 0.11;
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), alertMat);
  dot.position.y = 0.0;
  alertGroup.add(bar, dot);
  alertGroup.position.set(0, 0.38, 0.06);
  alertGroup.visible = false;
  root.add(alertGroup);

  root.userData.body = body;
  root.userData.legs = legs;
  root.userData.alertGroup = alertGroup;
  return root;
}

function buildLunarMothMesh(wingMat, bodyMat, lanternMat) {
  const root = new THREE.Group();

  // Slender velvety thorax + luminous firefly-moth lantern abdomen
  const thorax = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.16), bodyMat);
  root.add(thorax);

  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), lanternMat);
  lantern.position.set(0, -0.01, -0.105);
  root.add(lantern);

  // Left & right hinged pixel-art wings
  const wingGeo = new THREE.PlaneGeometry(0.30, 0.30);
  wingGeo.rotateX(-Math.PI * 0.5);
  wingGeo.translate(0.15, 0, 0); // Hinge cleanly at x = 0

  const rightPivot = new THREE.Group();
  rightPivot.position.set(0.025, 0.015, 0.01);
  const rightWing = new THREE.Mesh(wingGeo, wingMat);
  rightPivot.add(rightWing);
  root.add(rightPivot);

  const leftPivot = new THREE.Group();
  leftPivot.position.set(-0.025, 0.015, 0.01);
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.scale.x = -1;
  leftPivot.add(leftWing);
  root.add(leftPivot);

  root.userData.leftPivot = leftPivot;
  root.userData.rightPivot = rightPivot;
  root.userData.lantern = lantern;
  return root;
}

/**
 * Restrained, poetic Day/Night Micro-Ecology Gameplay Loop ("林间微生态图鉴"):
 *
 * - 4 Morning Dewdrops (all day): serene exploration across Upper Log, Lower Log & Valley Boulder.
 * - 3 Amber Leaf-Beetles (dawn/noon/dusk): alert to upright footsteps -> rewards stealth crouch & charged pounce!
 * - 3 Lunar Firefly-Moths (dusk/night/midnight): gentle figure-8 aerial hover above Mycena fungi -> rewards mid-air intercept leaps!
 *
 * Strictly zero hot-path allocations, BVH surface-grounded, and faithful to the GEMINI.md Art Baseline.
 */
export function createMicroEcology({ surfaceCollider, fallenTrees }) {
  const group = new THREE.Group();
  group.name = 'PrimordialMicroEcology';

  // Shared materials
  const dewTex = createDewTexture();
  const beetleTex = createBeetleShellTexture();
  const mothWingTex = createMothWingTexture();

  const dewMat = createPixelForestMaterial({
    map: dewTex,
    color: '#f2fff9',
    emissive: '#7aa79e',
    emissiveIntensity: 0.08,
    dappleStrength: 0.35,
    celSteps: 4.0,
    rimStrength: 0.34
  });

  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const dewRingMat = new THREE.MeshBasicMaterial({
    color: '#10261f',
    transparent: true,
    opacity: 0.36,
    depthWrite: false
  });

  const beetleShellMat = createPixelForestMaterial({
    map: beetleTex,
    color: '#ffffff',
    emissive: '#4d2b08',
    emissiveIntensity: 0.14,
    dappleStrength: 0.65,
    celSteps: 4.0,
    rimStrength: 0.35
  });

  const beetleDarkMat = createPixelForestMaterial({
    color: '#251a14',
    dappleStrength: 0.4,
    celSteps: 3.0,
    rimStrength: 0.18
  });

  const alertMat = new THREE.MeshBasicMaterial({ color: '#ffe57a' });

  const mothWingMat = createPixelForestMaterial({
    map: mothWingTex,
    color: '#f0fffb',
    emissive: '#3cc8b0',
    emissiveIntensity: 0.42,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    dappleStrength: 0.2,
    celSteps: 4.0,
    rimStrength: 0.3
  });

  const mothBodyMat = createPixelForestMaterial({
    color: '#12312e',
    emissive: '#1f6a5e',
    emissiveIntensity: 0.24,
    celSteps: 3.0
  });

  const mothLanternMat = new THREE.MeshBasicMaterial({ color: '#8afce2' });

  // Scratch objects (zero per-frame allocation)
  const _hit = {
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(0, 1, 0),
    distance: 0,
    faceIndex: -1,
    kind: 0,
    kindName: 'moss'
  };
  const _rayOrig = new THREE.Vector3();
  const _lucasPos = new THREE.Vector3();
  const _delta = new THREE.Vector3();
  const _stepDir = new THREE.Vector3();
  const _probePos = new THREE.Vector3();
  const _quatA = new THREE.Quaternion();
  const _quatB = new THREE.Quaternion();
  const _matBasis = new THREE.Matrix4();
  const _xAxis = new THREE.Vector3();
  const _yAxis = new THREE.Vector3();
  const _zAxis = new THREE.Vector3();

  // Helper: resolve exact BVH-grounded perch point on a log or world XZ coordinate
  function resolveLogAnchor(logId, t, dTheta = 0) {
    const isUpper = logId === 'upper';
    const sample = fallenTrees.sampleExactTrunkPoint(
      isUpper ? fallenTrees.upperCurve : fallenTrees.lowerCurve,
      isUpper ? fallenTrees.upperRadius : fallenTrees.lowerRadius,
      t,
      Math.PI * 0.5 + dTheta,
      isUpper ? fallenTrees.upperTrunkOpts : fallenTrees.lowerTrunkOpts,
      isUpper ? fallenTrees.upperMossConfig : fallenTrees.lowerMossConfig
    );
    const rawPos = (sample.moss.coverage > 0.16 ? sample.mossPos : sample.barkPos).clone();
    const rawNormal = sample.normal.clone().normalize();
    const tangent = sample.tangent.clone().normalize();

    // Confirm flush against the exact baked BVH collider
    _rayOrig.copy(rawPos).addScaledVector(rawNormal, 0.55);
    _stepDir.copy(rawNormal).negate();
    if (surfaceCollider.raycast(_rayOrig, _stepDir, 1.4, _hit)) {
      return { pos: _hit.point.clone(), normal: _hit.normal.clone(), tangent };
    }
    return { pos: rawPos, normal: rawNormal, tangent };
  }

  function resolveGroundAnchor(x, z) {
    _rayOrig.set(x, 8.5, z);
    if (surfaceCollider.raycast(_rayOrig, WORLD_DOWN, 18.0, _hit)) {
      return { pos: _hit.point.clone(), normal: _hit.normal.clone(), tangent: new THREE.Vector3(1, 0, 0) };
    }
    return { pos: new THREE.Vector3(x, -1.0, z), normal: WORLD_UP.clone(), tangent: new THREE.Vector3(1, 0, 0) };
  }

  function orientOnSurface(obj, pos, normal, forwardDir) {
    _yAxis.copy(normal).normalize();
    _zAxis.copy(forwardDir).addScaledVector(_yAxis, -forwardDir.dot(_yAxis));
    if (_zAxis.lengthSq() < 1e-5) {
      _zAxis.set(1, 0, 0).addScaledVector(_yAxis, -_yAxis.x);
    }
    _zAxis.normalize();
    _xAxis.crossVectors(_yAxis, _zAxis).normalize();
    _matBasis.makeBasis(_xAxis, _yAxis, _zAxis);
    obj.position.copy(pos);
    obj.quaternion.setFromRotationMatrix(_matBasis);
  }

  // =========================================================================
  // POOLED PIXEL CAPTURE SPARKLE BURST (ZERO ALLOCATION)
  // =========================================================================
  const BURST_POOL_SIZE = 28;
  const burstGeo = new THREE.BoxGeometry(0.068, 0.068, 0.068);
  const bursts = [];
  for (let i = 0; i < BURST_POOL_SIZE; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(burstGeo, mat);
    mesh.visible = false;
    group.add(mesh);
    bursts.push({
      mesh,
      mat,
      vel: new THREE.Vector3(),
      age: 0,
      life: 0.65,
      active: false
    });
  }

  function spawnCaptureBurst(origin, speciesId) {
    const baseHex = SPECIES_META[speciesId]?.accent || '#d8ff98';
    let spawned = 0;
    for (let i = 0; i < BURST_POOL_SIZE && spawned < 14; i++) {
      const b = bursts[i];
      if (b.active) continue;
      b.active = true;
      b.age = 0;
      b.life = 0.55 + (spawned % 4) * 0.11;
      const ang = (spawned / 14) * Math.PI * 2 + (spawned % 3) * 0.25;
      const spd = 1.15 + (spawned % 5) * 0.34;
      b.vel.set(Math.cos(ang) * spd, 1.45 + (spawned % 3) * 0.55, Math.sin(ang) * spd);
      b.mesh.position.copy(origin).addScaledVector(WORLD_UP, 0.16);
      b.mesh.scale.setScalar(0.95 + (spawned % 3) * 0.2);
      b.mat.color.set(spawned % 3 === 0 ? '#fffef0' : baseHex);
      b.mat.opacity = 0.96;
      b.mesh.visible = true;
      spawned++;
    }
  }

  function updateBursts(dt) {
    for (let i = 0; i < BURST_POOL_SIZE; i++) {
      const b = bursts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const u = b.age / b.life;
      b.vel.y -= 3.6 * dt;
      b.vel.multiplyScalar(Math.max(0, 1 - dt * 2.2));
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.y += dt * 4.5;
      b.mesh.rotation.x += dt * 3.2;
      const sc = Math.max(0.05, 1.0 - u * 0.72);
      b.mesh.scale.setScalar(sc);
      b.mat.opacity = (1.0 - u * u) * 0.96;
    }
  }

  // =========================================================================
  // INSTANTIATE ALL 10 CURATED FOREST SPECIMENS
  // =========================================================================
  const specimens = [];

  // --- 1. Morning Dewdrops (4) ---
  const dewConfigs = [
    { id: 'dew-1', anchor: resolveLogAnchor('upper', 0.56, -0.05), phase: 0.4 },
    { id: 'dew-2', anchor: resolveLogAnchor('upper', 0.34, 0.08), phase: 1.9 },
    { id: 'dew-3', anchor: resolveLogAnchor('lower', 0.48, -0.04), phase: 3.1 },
    { id: 'dew-4', anchor: resolveGroundAnchor(1.4, 4.9), phase: 4.7 }
  ];

  for (const cfg of dewConfigs) {
    const mesh = buildDewdropMesh(dewMat, glintMat, dewRingMat);
    orientOnSurface(mesh, cfg.anchor.pos, cfg.anchor.normal, cfg.anchor.tangent);
    group.add(mesh);
    specimens.push({
      id: cfg.id,
      species: 'dew',
      mesh,
      homePos: cfg.anchor.pos.clone(),
      homeNormal: cfg.anchor.normal.clone(),
      homeTangent: cfg.anchor.tangent.clone(),
      pos: cfg.anchor.pos.clone(),
      normal: cfg.anchor.normal.clone(),
      forward: cfg.anchor.tangent.clone(),
      phase: cfg.phase,
      collected: false,
      activeWeight: 1.0
    });
  }

  // --- 2. Amber Leaf-Beetles (3, diurnal: startled by footsteps, calm during crouch/pounce!) ---
  const beetleConfigs = [
    { id: 'beetle-1', anchor: resolveLogAnchor('upper', 0.79, -0.08), patrolSpan: 1.1, phase: 0.8 },
    { id: 'beetle-2', anchor: resolveLogAnchor('lower', 0.31, 0.06), patrolSpan: 1.15, phase: 2.4 },
    { id: 'beetle-3', anchor: resolveGroundAnchor(6.4, 4.5), patrolSpan: 0.95, phase: 4.1 }
  ];

  for (const cfg of beetleConfigs) {
    const mesh = buildAmberBeetleMesh(beetleShellMat, beetleDarkMat, alertMat);
    orientOnSurface(mesh, cfg.anchor.pos, cfg.anchor.normal, cfg.anchor.tangent);
    group.add(mesh);
    specimens.push({
      id: cfg.id,
      species: 'beetle',
      mesh,
      homePos: cfg.anchor.pos.clone(),
      homeNormal: cfg.anchor.normal.clone(),
      homeTangent: cfg.anchor.tangent.clone(),
      pos: cfg.anchor.pos.clone(),
      normal: cfg.anchor.normal.clone(),
      forward: cfg.anchor.tangent.clone(),
      patrolSpan: cfg.patrolSpan,
      patrolDir: 1,
      pauseTimer: 0.6,
      alertTimer: 0,
      walkPhase: cfg.phase * 4,
      phase: cfg.phase,
      collected: false,
      activeWeight: 1.0
    });
  }

  // --- 3. Lunar Firefly-Moths (3, dusk/night/midnight aerial hoverers) ---
  const mothConfigs = [
    { id: 'moth-1', anchor: resolveLogAnchor('upper', 0.47, 0.0), hoverY: 0.58, radius: 0.72, phase: 0.2 },
    { id: 'moth-2', anchor: resolveLogAnchor('upper', 0.73, -0.04), hoverY: 0.64, radius: 0.68, phase: 2.3 },
    { id: 'moth-3', anchor: resolveLogAnchor('lower', 0.56, 0.02), hoverY: 0.54, radius: 0.76, phase: 4.5 }
  ];

  for (const cfg of mothConfigs) {
    const mesh = buildLunarMothMesh(mothWingMat, mothBodyMat, mothLanternMat);
    const startPos = cfg.anchor.pos.clone().addScaledVector(WORLD_UP, cfg.hoverY);
    mesh.position.copy(startPos);
    mesh.visible = false; // Hidden by bright noon until dusk/night/midnight
    group.add(mesh);
    specimens.push({
      id: cfg.id,
      species: 'moth',
      mesh,
      homePos: startPos.clone(),
      homeNormal: WORLD_UP.clone(),
      homeTangent: cfg.anchor.tangent.clone(),
      pos: startPos.clone(),
      normal: WORLD_UP.clone(),
      forward: cfg.anchor.tangent.clone(),
      hoverY: cfg.hoverY,
      radius: cfg.radius,
      phase: cfg.phase,
      collected: false,
      activeWeight: 0.0
    });
  }

  // =========================================================================
  // PROGRESS TRACKING & EVENT CALLBACK
  // =========================================================================
  let onCaptureCallback = null;

  function getProgress() {
    const counts = { dew: 0, beetle: 0, moth: 0 };
    const totals = {
      dew: SPECIES_META.dew.targetCount,
      beetle: SPECIES_META.beetle.targetCount,
      moth: SPECIES_META.moth.targetCount
    };
    for (let i = 0; i < specimens.length; i++) {
      if (specimens[i].collected) counts[specimens[i].species]++;
    }
    const collectedTotal = counts.dew + counts.beetle + counts.moth;
    const grandTotal = totals.dew + totals.beetle + totals.moth;
    return {
      counts,
      totals,
      collectedTotal,
      grandTotal,
      allComplete: collectedTotal >= grandTotal
    };
  }

  function reset() {
    for (let i = 0; i < specimens.length; i++) {
      const s = specimens[i];
      s.collected = false;
      s.pos.copy(s.homePos);
      s.normal.copy(s.homeNormal);
      s.forward.copy(s.homeTangent);
      if (s.species === 'beetle') {
        s.alertTimer = 0;
        s.pauseTimer = 0.5;
        s.patrolDir = 1;
        s.mesh.userData.alertGroup.visible = false;
      }
      if (s.species !== 'moth') {
        orientOnSurface(s.mesh, s.pos, s.normal, s.forward);
        s.mesh.visible = true;
        s.mesh.scale.setScalar(1);
      }
    }
  }

  function captureSpecimen(s, isAirborne) {
    if (s.collected) return;
    s.collected = true;
    s.mesh.visible = false;
    spawnCaptureBurst(s.pos, s.species);

    const progress = getProgress();
    const isStealthPounce = s.species === 'beetle' && isAirborne;
    const isAerialIntercept = s.species === 'moth' && isAirborne;

    if (onCaptureCallback) {
      onCaptureCallback({
        id: s.id,
        species: s.species,
        speciesMeta: SPECIES_META[s.species],
        speciesCount: progress.counts[s.species],
        speciesTotal: progress.totals[s.species],
        isStealthPounce,
        isAerialIntercept,
        progress
      });
    }
  }

  function stepBeetleAlongSurface(s, dir, dist) {
    _probePos.copy(s.pos).addScaledVector(dir, dist).addScaledVector(s.normal, 0.35);
    _stepDir.copy(s.normal).negate();
    if (surfaceCollider.raycast(_probePos, _stepDir, 0.95, _hit) && _hit.normal.y > 0.25) {
      // Keep beetle within cozy range of its home bark/boulder territory
      if (_hit.point.distanceTo(s.homePos) <= 2.9) {
        s.pos.copy(_hit.point);
        s.normal.lerp(_hit.normal, 0.45).normalize();
        s.forward.copy(dir).addScaledVector(s.normal, -dir.dot(s.normal));
        if (s.forward.lengthSq() > 1e-5) s.forward.normalize();
        return true;
      }
    }
    return false;
  }

  // =========================================================================
  // PER-FRAME UPDATE
  // =========================================================================
  function update(dt, elapsed, { lucasCtrl, nightFactor = 0 } = {}) {
    updateBursts(dt);
    if (!lucasCtrl) return;

    lucasCtrl.getPosition(_lucasPos);
    const lucasAirborne = lucasCtrl.isAirborne();
    const lucasPounce = lucasCtrl.isPounceActive ? lucasCtrl.isPounceActive() : lucasAirborne;
    const lucasWindup = lucasCtrl.isJumpWindup ? lucasCtrl.isJumpWindup() : false;
    const lucasCharging = lucasCtrl.isCharging();
    const lucasWalking = lucasCtrl.isWalking();
    const lucasJumping = lucasCtrl.isJumping();

    // Diurnal & nocturnal smooth ecological emergence curves
    const beetleTargetVis = 1.0 - THREE.MathUtils.smoothstep(nightFactor, 0.45, 0.78);
    const mothTargetVis = THREE.MathUtils.smoothstep(nightFactor, 0.22, 0.56);

    for (let i = 0; i < specimens.length; i++) {
      const s = specimens[i];
      if (s.collected) continue;

      if (s.species === 'dew') {
        // Water droplet sits nearly flush on moss with subtle surface-tension shimmer
        const bob = Math.sin(elapsed * 2.4 + s.phase) * 0.004;
        s.mesh.userData.dropMesh.position.y = bob;
        s.mesh.userData.glint.position.y = 0.148 + bob;
        s.mesh.userData.ring.scale.setScalar(1.0 + Math.sin(elapsed * 2.0 + s.phase) * 0.03);
        dewMat.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.22, nightFactor);

        const dist = s.pos.distanceTo(_lucasPos);
        if (dist < (lucasAirborne ? 0.95 : 0.78)) {
          captureSpecimen(s, lucasAirborne);
        }
      } else if (s.species === 'beetle') {
        s.activeWeight = THREE.MathUtils.lerp(s.activeWeight, beetleTargetVis, 1 - Math.exp(-dt * 4.0));
        if (s.activeWeight < 0.05) {
          s.mesh.visible = false;
          continue;
        }
        s.mesh.visible = true;
        s.mesh.scale.setScalar(s.activeWeight);

        const dist = s.pos.distanceTo(_lucasPos);
        // Airborne + touchdown pounce window captures cleanly; walking straight up startles instead
        if (s.activeWeight > 0.65 && lucasPounce && dist < 1.12) {
          captureSpecimen(s, true);
          continue;
        }

        if (s.activeWeight > 0.65 && !lucasCharging && !lucasPounce && !lucasWindup) {
          if ((lucasWalking && dist < 2.45) || (!lucasJumping && dist < 0.95)) {
            s.alertTimer = 1.6;
          }
        }

        let moved = false;
        if (s.alertTimer > 0) {
          s.alertTimer = Math.max(0, s.alertTimer - dt);
          s.mesh.userData.alertGroup.visible = s.alertTimer > 0.2 || Math.floor(elapsed * 12) % 2 === 0;
          s.mesh.userData.alertGroup.position.y = 0.38 + Math.sin(elapsed * 22.0) * 0.025;

          // Scuttle away faster than Lucas's crawl speed so running on foot cannot run it down
          _delta.subVectors(s.pos, _lucasPos);
          _delta.addScaledVector(s.normal, -_delta.dot(s.normal));
          if (_delta.lengthSq() > 1e-4) {
            _delta.normalize();
            moved = stepBeetleAlongSurface(s, _delta, 2.9 * dt);
          }
        } else {
          s.mesh.userData.alertGroup.visible = false;
          if (s.pauseTimer > 0) {
            s.pauseTimer -= dt;
          } else {
            _delta.copy(s.homeTangent).multiplyScalar(s.patrolDir);
            const stepped = stepBeetleAlongSurface(s, _delta, 0.42 * dt);
            const fromHome = s.pos.distanceTo(s.homePos);
            if (!stepped || fromHome > s.patrolSpan) {
              s.patrolDir *= -1;
              s.pauseTimer = 0.8 + (i % 3) * 0.35;
            } else {
              moved = true;
            }
          }
        }

        // Cute 6-leg pixel scuttle animation
        if (moved) {
          s.walkPhase += dt * (s.alertTimer > 0 ? 28.0 : 12.0);
        }
        const legs = s.mesh.userData.legs;
        for (let l = 0; l < legs.length; l++) {
          const item = legs[l];
          const phaseOff = (item.idx + (item.side > 0 ? 1 : 0)) * 1.5;
          item.mesh.rotation.y = moved ? Math.sin(s.walkPhase + phaseOff) * 0.34 : 0;
        }
        orientOnSurface(s.mesh, s.pos, s.normal, s.forward);
      } else if (s.species === 'moth') {
        s.activeWeight = THREE.MathUtils.lerp(s.activeWeight, mothTargetVis, 1 - Math.exp(-dt * 3.5));
        if (s.activeWeight < 0.05) {
          s.mesh.visible = false;
          continue;
        }
        s.mesh.visible = true;
        s.mesh.scale.setScalar(s.activeWeight);

        // Graceful nocturnal figure-8 flight hovering above logs & glowing Mycena
        const t = elapsed * 0.72 + s.phase;
        const ox = Math.sin(t) * s.radius;
        const oz = Math.sin(t * 2.0) * (s.radius * 0.52);
        const oy = Math.sin(t * 1.5 + 0.8) * 0.22;

        const prevX = s.pos.x;
        const prevZ = s.pos.z;
        s.pos.set(s.homePos.x + ox, s.homePos.y + oy, s.homePos.z + oz);

        // Orient moth cleanly along horizontal flight heading
        const vx = s.pos.x - prevX;
        const vz = s.pos.z - prevZ;
        if (vx * vx + vz * vz > 1e-7) {
          const targetYaw = Math.atan2(vx, vz);
          _quatA.setFromAxisAngle(WORLD_UP, targetYaw);
          _quatB.setFromAxisAngle(WORLD_RIGHT, 0.18);
          s.mesh.quaternion.slerp(_quatA.multiply(_quatB), 1 - Math.exp(-dt * 8.0));
        }
        s.mesh.position.copy(s.pos);

        // Shallow V-dihedral wingbeat keeps wing silhouette readable instead of edge-on flicker
        const flap = Math.sin(elapsed * 13.0 + s.phase * 3.0) * 0.48 + 0.34;
        s.mesh.userData.leftPivot.rotation.z = -flap;
        s.mesh.userData.rightPivot.rotation.z = flap;
        s.mesh.userData.lantern.scale.setScalar(0.92 + Math.sin(elapsed * 5.0 + s.phase) * 0.16);

        // Mid-air intercept only: walking underneath does not vacuum moths
        const dist = s.pos.distanceTo(_lucasPos);
        if (s.activeWeight > 0.55 && lucasAirborne && dist < 1.22) {
          captureSpecimen(s, true);
        }
      }
    }
  }

  return {
    group,
    update,
    reset,
    getProgress,
    setOnCapture(fn) {
      onCaptureCallback = fn;
    },
    getDebugSpecimens: () =>
      specimens.map((s) => ({
        id: s.id,
        species: s.species,
        collected: s.collected,
        visible: s.mesh.visible,
        pos: s.pos.toArray().map((v) => Number(v.toFixed(2)))
      }))
  };
}
