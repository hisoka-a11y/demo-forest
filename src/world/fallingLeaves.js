import * as THREE from 'three';
import { createRng, range } from '../utils/noise.js';
import { createPixelForestMaterial } from '../art/forestMaterial.js';
import { getForestGroundHeight } from './forestTerrain.js';
import { WIND_DIR, sampleWindGust } from '../atmosphere/windField.js';

/**
 * 3D slightly cupped & S-curled pixel leaf geometry so tumbling leaves never vanish
 * edge-on and catch warm backlit subsurface highlights cleanly in worldScene.
 */
function buildCurvedLeafGeo(width = 0.34, length = 0.42) {
  const geo = new THREE.PlaneGeometry(width, length, 2, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5);
    const ny = y / (length * 0.5); // -1 base -> +1 tip
    // Natural boat-cup across width + subtle S-curl along midrib
    const cup = nx * nx * 0.045;
    const arch = Math.sin(ny * 1.45) * 0.042 - ny * ny * 0.028;
    pos.setXYZ(i, x, y, cup + arch);
  }
  geo.computeVertexNormals();
  return geo;
}

// 4 tiles in our 2x2 pixel-art fallen leaf atlas (WebGL flipY = true):
// [0, 0.5]: golden-ochre pointed, [0.5, 0.5]: olive-lime slender,
// [0, 0.0]: cinnamon-russet broad, [0.5, 0.0]: pale honey-sage teardrop
const ATLAS_TILES = [
  [0.0, 0.5],
  [0.5, 0.5],
  [0.0, 0.0],
  [0.5, 0.0]
];

/**
 * Poetic, restrained Primordial Forest Falling Leaves System ("偏幽静微风 · 三五落叶"):
 *
 * Rendered inside `worldScene` so every leaf inherits:
 * - Crisp NearestFilter pixel silhouettes + Bayer cel-shading
 * - Real backlit golden illumination when gliding through Tyndall sunbeam pools
 * - Authentic depth-of-field bokeh (dreamy foreground bokeh, razor-sharp focal pixels, misty far drift)
 *
 * Two complementary layers:
 * 1. Airborne drifting leaves (~26 spread across 3 depth bands -> ~4-7 visible at once in frame)
 *    with aerodynamic pendulum-glide motion, gust-coupled buoyancy, and gentle touchdown rest.
 * 2. Curated resting leaves (~38) tucked naturally into moss cradles & bark pockets on the two
 *    ancient logs, with subtle gust trembling and rare poetic lift-offs into the canyon breeze.
 */
export function createFallingLeaves(textures, fallenTrees) {
  const group = new THREE.Group();
  group.name = 'PrimordialFallingLeaves';
  const rng = createRng(5280);

  const airborneBaseGeo = buildCurvedLeafGeo(0.44, 0.54);
  const restingBaseGeo = buildCurvedLeafGeo(0.38, 0.46);

  // World-space pixel-art leaf material with strong sunbeam translucency (no shader vertex sway;
  // aerodynamics are driven directly per-leaf by the unified wind field!)
  const leafMat = createPixelForestMaterial({
    map: textures.fallenLeafAtlas,
    color: '#ffffff',
    emissive: '#483a18',
    emissiveIntensity: 0.05,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    windStrength: 0.0,
    subsurface: 1.05,
    dappleStrength: 0.95,
    celSteps: 4.0,
    rimStrength: 0.38,
    cameraFadeDist: 2.2,
    uvAtlasScale: 0.5
  });

  // =========================================================================
  // 1. AIRBORNE DRIFTING LEAVES ("三五落叶" across 3 depth bands)
  // =========================================================================
  const AIRBORNE_COUNT = 22;
  const airborneGeo = airborneBaseGeo.clone();
  const airborneOffsets = new Float32Array(AIRBORNE_COUNT * 2);

  const airborneLeaves = [];
  const windPerpX = -WIND_DIR.y;
  const windPerpZ = WIND_DIR.x;

  // Color variation tints (subtle modulation on top of rich atlas palettes)
  const leafTints = [
    new THREE.Color('#fff4d4'), // warm sunlit cream-gold
    new THREE.Color('#f7e8b5'), // golden ochre boost
    new THREE.Color('#e8f8be'), // fresh sunlit moss-lime
    new THREE.Color('#f2d6b6'), // aged warm sienna
    new THREE.Color('#d9ebb0')  // quiet woodland olive
  ];

  function pickTileIndex() {
    const r = rng();
    if (r < 0.36) return 0; // golden-ochre pointed (primary warm accent)
    if (r < 0.64) return 1; // fresh olive-lime slender canopy leaf
    if (r < 0.84) return 2; // weathered cinnamon-russet broad leaf
    return 3;               // delicate honey-sage teardrop
  }

  function spawnAirborneLeaf(leaf, initialScatter = false) {
    const band = leaf.band;
    let x, z, yTop;

    if (band === 'hero') {
      // Drifts gently strictly inside the crisp focal plane over both ancient logs & Tyndall beams!
      x = range(rng, -9.5, 7.2);
      z = range(rng, -2.8, 4.6);
      yTop = range(rng, 9.6, 13.8);
    } else if (band === 'foreground') {
      // Ultra-sparse delicate framing leaves strictly near outer left/right edges (never blocking hero logs!)
      const side = rng() > 0.5 ? 1 : -1;
      x = side * range(rng, 7.2, 11.2);
      z = range(rng, 6.2, 9.8);
      yTop = range(rng, 9.2, 13.0);
    } else {
      // Misty distant glade between primordial giants
      x = range(rng, -14.5, 10.5);
      z = range(rng, -13.0, -4.5);
      yTop = range(rng, 10.8, 15.5);
    }

    const groundY = getForestGroundHeight(x, z) + 0.08;
    const y = initialScatter ? range(rng, Math.max(groundY + 1.2, 1.2), yTop - 1.2) : yTop;

    leaf.pos.set(x, y, z);
    leaf.vel.set(WIND_DIR.x * 0.25, -range(rng, 0.36, 0.62), WIND_DIR.y * 0.25);
    leaf.fallBase = range(rng, 0.34, 0.62);
    leaf.flutterFreq = range(rng, 1.35, 2.25);
    leaf.flutterAmp = range(rng, 0.45, 0.92);
    leaf.phase = range(rng, 0, Math.PI * 2);
    leaf.spinYaw = range(rng, 0, Math.PI * 2);
    leaf.spinSpeed = range(rng, -0.7, 0.7);
    leaf.baseScale = band === 'foreground' ? range(rng, 0.58, 0.78) : range(rng, 0.76, 1.12);
    leaf.state = 'falling'; // 'falling' | 'resting'
    leaf.restTimer = 0;
    leaf.restDuration = range(rng, 2.4, 4.4);
    leaf.age = initialScatter ? range(rng, 1.2, 8.0) : 0;
    leaf.restNormalYaw = range(rng, 0, Math.PI * 2);
  }

  for (let i = 0; i < AIRBORNE_COUNT; i++) {
    const band = i < 15 ? 'hero' : i < 17 ? 'foreground' : 'background';
    const tileIdx = pickTileIndex();
    airborneOffsets[i * 2] = ATLAS_TILES[tileIdx][0];
    airborneOffsets[i * 2 + 1] = ATLAS_TILES[tileIdx][1];

    const leaf = {
      band,
      tileIdx,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      fallBase: 0.5,
      flutterFreq: 1.8,
      flutterAmp: 0.6,
      phase: 0,
      spinYaw: 0,
      spinSpeed: 0.3,
      baseScale: 1.0,
      state: 'falling',
      restTimer: 0,
      restDuration: 3.0,
      age: 0,
      restNormalYaw: 0,
      tint: leafTints[Math.floor(rng() * leafTints.length)].clone()
    };
    spawnAirborneLeaf(leaf, true);
    airborneLeaves.push(leaf);
  }

  airborneGeo.setAttribute('aAtlasOffset', new THREE.InstancedBufferAttribute(airborneOffsets, 2));
  const airborneInst = new THREE.InstancedMesh(airborneGeo, leafMat, AIRBORNE_COUNT);
  airborneInst.castShadow = false;
  airborneInst.receiveShadow = true;
  airborneInst.frustumCulled = false;
  airborneLeaves.forEach((leaf, i) => airborneInst.setColorAt(i, leaf.tint));
  if (airborneInst.instanceColor) airborneInst.instanceColor.needsUpdate = true;
  group.add(airborneInst);

  // =========================================================================
  // 2. CURATED SETTLED LEAVES ON THE ANCIENT LOGS + RARE GUST LIFT-OFFS
  // =========================================================================
  const {
    upperCurve,
    lowerCurve,
    upperRadius,
    lowerRadius,
    upperTrunkOpts,
    lowerTrunkOpts,
    upperMossConfig,
    lowerMossConfig,
    sampleExactTrunkPoint
  } = fallenTrees;

  const restingLeaves = [];
  const worldUp = new THREE.Vector3(0, 1, 0);

  function addRestingLeafOnLog(logId, t, theta, canLift = false) {
    const s =
      logId === 'upper'
        ? sampleExactTrunkPoint(upperCurve, upperRadius, t, theta, upperTrunkOpts, upperMossConfig)
        : sampleExactTrunkPoint(lowerCurve, lowerRadius, t, theta, lowerTrunkOpts, lowerMossConfig);

    // Keep settled leaves strictly on upper cradles & shoulders so gravity looks 100% believable
    if (s.normal.y < 0.36) return;

    const basePos = (s.moss.coverage > 0.16 ? s.mossPos : s.barkPos)
      .clone()
      .addScaledVector(s.normal, 0.045);

    const alignQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), s.normal);
    const spinQ = new THREE.Quaternion().setFromAxisAngle(s.normal, range(rng, 0, Math.PI * 2));
    const tiltQ = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(range(rng, -0.14, 0.14), 0, range(rng, -0.14, 0.14))
    );
    const restQuat = spinQ.multiply(alignQ).multiply(tiltQ);

    restingLeaves.push({
      homePos: basePos.clone(),
      homeNormal: s.normal.clone(),
      homeQuat: restQuat,
      pos: basePos.clone(),
      vel: new THREE.Vector3(),
      scale: range(rng, 0.62, 1.05),
      tileIdx: pickTileIndex(),
      phase: range(rng, 0, Math.PI * 2),
      canLift,
      mode: 'rest', // 'rest' | 'lifted' | 'regrow'
      flightTime: 0,
      regrowTimer: 0,
      tint: leafTints[Math.floor(rng() * leafTints.length)].clone()
    });
  }

  // Hand-curated pockets on Upper Colossal Log (mossy sunlit terrace, crevices, fork crotch)
  const upperSpots = [
    [0.15, 0.12, false], [0.18, -0.22, false],
    [0.39, 0.18, false], [0.43, -0.15, true], [0.46, 0.25, false], [0.49, -0.08, true],
    [0.52, 0.22, true], [0.55, -0.18, false], [0.58, 0.1, true],
    [0.64, -0.24, false], [0.71, 0.14, true], [0.74, -0.1, false],
    [0.77, 0.32, false], [0.80, 0.05, false]
  ];
  for (const [t, dTheta, canLift] of upperSpots) {
    addRestingLeafOnLog('upper', t, Math.PI * 0.5 + dTheta, canLift);
  }

  // Hand-curated pockets on Lower Foreground Log (sunlit moss saddles & bare-bark crevices)
  const lowerSpots = [
    [0.21, 0.15, false], [0.25, -0.18, true], [0.28, 0.24, false], [0.31, -0.06, true],
    [0.41, 0.08, false], [0.48, -0.14, false],
    [0.54, 0.2, true], [0.58, -0.12, true], [0.62, 0.15, false],
    [0.71, -0.1, false], [0.83, 0.12, false], [0.87, -0.18, false]
  ];
  for (const [t, dTheta, canLift] of lowerSpots) {
    addRestingLeafOnLog('lower', t, Math.PI * 0.5 + dTheta, canLift);
  }

  // Subtle scatter of resting leaves in the sunlit mossy hollow below Tree B's arch
  for (let i = 0; i < 12; i++) {
    const hx = range(rng, -2.5, 8.5);
    const hz = range(rng, -1.8, 3.8);
    const hy = getForestGroundHeight(hx, hz) + 0.06;
    const alignQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), worldUp);
    const spinQ = new THREE.Quaternion().setFromAxisAngle(worldUp, range(rng, 0, Math.PI * 2));
    const tiltQ = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(range(rng, -0.16, 0.16), 0, range(rng, -0.16, 0.16))
    );
    restingLeaves.push({
      homePos: new THREE.Vector3(hx, hy, hz),
      homeNormal: worldUp.clone(),
      homeQuat: spinQ.multiply(alignQ).multiply(tiltQ),
      pos: new THREE.Vector3(hx, hy, hz),
      vel: new THREE.Vector3(),
      scale: range(rng, 0.68, 1.15),
      tileIdx: pickTileIndex(),
      phase: range(rng, 0, Math.PI * 2),
      canLift: false,
      mode: 'rest',
      flightTime: 0,
      regrowTimer: 0,
      tint: leafTints[Math.floor(rng() * leafTints.length)].clone()
    });
  }

  const restingCount = restingLeaves.length;
  const restingGeo = restingBaseGeo.clone();
  const restingOffsets = new Float32Array(restingCount * 2);
  restingLeaves.forEach((leaf, i) => {
    restingOffsets[i * 2] = ATLAS_TILES[leaf.tileIdx][0];
    restingOffsets[i * 2 + 1] = ATLAS_TILES[leaf.tileIdx][1];
  });
  restingGeo.setAttribute('aAtlasOffset', new THREE.InstancedBufferAttribute(restingOffsets, 2));

  const restingInst = new THREE.InstancedMesh(restingGeo, leafMat, restingCount);
  restingInst.castShadow = false;
  restingInst.receiveShadow = true;
  restingInst.frustumCulled = false;
  restingLeaves.forEach((leaf, i) => restingInst.setColorAt(i, leaf.tint));
  if (restingInst.instanceColor) restingInst.instanceColor.needsUpdate = true;
  group.add(restingInst);

  // =========================================================================
  // 3. PER-FRAME AERODYNAMIC UPDATE COUPLED TO THE UNIFIED WIND FIELD
  // =========================================================================
  const dummy = new THREE.Object3D();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpQuat = new THREE.Quaternion();
  let liftCooldown = 5.5; // Wait a few serene seconds after load before first poetic lift-off

  function update(dt, elapsed, windIntensity = 1.0) {
    // --- A. Update Airborne Drifting Leaves ---
    for (let i = 0; i < AIRBORNE_COUNT; i++) {
      const leaf = airborneLeaves[i];
      leaf.age += dt;

      if (leaf.state === 'falling') {
        const gust = sampleWindGust(leaf.pos.x, leaf.pos.z, elapsed, windIntensity);

        // Aerodynamic pendulum rocking: banking angle drives smooth side-to-side glide!
        const flutterArg = elapsed * leaf.flutterFreq + leaf.phase;
        const swing = Math.sin(flutterArg);
        const swingDeriv = Math.cos(flutterArg);

        // Target velocity: gentle gravity + pendulum glide + unified traveling gust push & thermal lift
        const glideCross = swingDeriv * leaf.flutterAmp * (0.65 + gust * 0.35);
        const gustPush = gust * (1.28 + 0.35 * Math.sin(elapsed * 0.9 + leaf.phase));
        const targetVx = WIND_DIR.x * gustPush + windPerpX * glideCross;
        const targetVz = WIND_DIR.y * gustPush + windPerpZ * glideCross;

        // Leaves fall slower when flat at pendulum peaks and get brief gentle updraft lift in gusts!
        const flatSlowdown = 0.68 + 0.32 * Math.abs(swing);
        const updraft = Math.max(0, gust - 0.55) * (0.28 + 0.16 * Math.sin(elapsed * 1.4 + leaf.phase));
        const targetVy = -leaf.fallBase * flatSlowdown + updraft;

        const damp = Math.min(1, dt * 2.6);
        leaf.vel.x += (targetVx - leaf.vel.x) * damp;
        leaf.vel.y += (targetVy - leaf.vel.y) * damp;
        leaf.vel.z += (targetVz - leaf.vel.z) * damp;

        leaf.pos.addScaledVector(leaf.vel, dt);

        // Smooth fade-in near canopy entry so leaves materialize softly out of upper mist
        const spawnFade = THREE.MathUtils.smoothstep(leaf.age, 0.0, 0.9);
        const sc = leaf.baseScale * spawnFade;

        // Natural tumbling orientation coupled to banking & gentle breeze spin
        leaf.spinYaw += (leaf.spinSpeed + gust * 0.45 * Math.sign(leaf.spinSpeed || 1)) * dt;
        const bankPitch = 0.42 + swing * 0.58 + Math.sin(flutterArg * 0.5) * 0.18;
        const bankRoll = swingDeriv * 0.72 + gust * 0.22;

        dummy.position.copy(leaf.pos);
        tmpEuler.set(bankPitch, leaf.spinYaw, bankRoll, 'YXZ');
        dummy.quaternion.setFromEuler(tmpEuler);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        airborneInst.setMatrixAt(i, dummy.matrix);

        // Check ground touchdown or drifting well out of clearing bounds
        const groundY = getForestGroundHeight(leaf.pos.x, leaf.pos.z) + 0.08;
        if (leaf.pos.y <= groundY) {
          leaf.pos.y = groundY;
          leaf.state = 'resting';
          leaf.restTimer = 0;
        } else if (leaf.pos.x > 19.5 || leaf.pos.z > 19.5 || leaf.pos.x < -19.5) {
          spawnAirborneLeaf(leaf, false);
        }
      } else {
        // Resting softly on mossy ground before melting back into forest floor & respawning aloft
        leaf.restTimer += dt;
        const remain = leaf.restDuration - leaf.restTimer;
        if (remain <= 0) {
          spawnAirborneLeaf(leaf, false);
          dummy.scale.set(0.0001, 0.0001, 0.0001);
          dummy.updateMatrix();
          airborneInst.setMatrixAt(i, dummy.matrix);
        } else {
          const fadeOut = THREE.MathUtils.smoothstep(remain, 0.0, 1.15);
          const sc = leaf.baseScale * fadeOut;
          dummy.position.copy(leaf.pos);
          tmpEuler.set(-Math.PI * 0.48, leaf.restNormalYaw, 0.06, 'YXZ');
          dummy.quaternion.setFromEuler(tmpEuler);
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          airborneInst.setMatrixAt(i, dummy.matrix);
        }
      }
    }
    airborneInst.instanceMatrix.needsUpdate = true;

    // --- B. Update Curated Settled Leaves + Poetic Gust-Triggered Lift-Offs ---
    liftCooldown = Math.max(0, liftCooldown - dt);

    for (let i = 0; i < restingCount; i++) {
      const leaf = restingLeaves[i];
      const gust = sampleWindGust(leaf.pos.x, leaf.pos.z, elapsed, windIntensity);

      if (leaf.mode === 'rest') {
        // Rare micro-delight: when a breeze crest sweeps the upper/lower log, lift 1 resting leaf!
        if (leaf.canLift && liftCooldown <= 0 && windIntensity > 0.45 && gust > 0.88) {
          leaf.mode = 'lifted';
          leaf.flightTime = 0;
          leaf.pos.copy(leaf.homePos);
          leaf.vel.set(
            WIND_DIR.x * (0.9 + gust * 0.45),
            0.65 + gust * 0.22,
            WIND_DIR.y * (0.9 + gust * 0.45)
          );
          // Longer poetic interval at default 100% breeze (~11s), slightly livelier at high wind
          liftCooldown = Math.max(4.0, 11.5 / Math.max(0.6, windIntensity));
        }

        // Delicate edge tremble in place when breeze ripples over the moss pillow
        const tremble = Math.max(0, gust - 0.35) * 0.14;
        const flutter = Math.sin(elapsed * 5.2 + leaf.phase) * tremble;

        dummy.position.copy(leaf.homePos);
        dummy.position.y += Math.max(0, flutter * 0.05);
        tmpQuat.setFromEuler(tmpEuler.set(flutter * 0.6, 0, flutter * 0.45, 'YXZ'));
        dummy.quaternion.copy(leaf.homeQuat).multiply(tmpQuat);
        dummy.scale.set(leaf.scale, leaf.scale, leaf.scale);
        dummy.updateMatrix();
        restingInst.setMatrixAt(i, dummy.matrix);
      } else if (leaf.mode === 'lifted') {
        leaf.flightTime += dt;
        const flutterArg = elapsed * 2.2 + leaf.phase;
        const swing = Math.sin(flutterArg);
        const swingDeriv = Math.cos(flutterArg);

        const targetVx = WIND_DIR.x * (0.55 + gust * 1.35) + windPerpX * swingDeriv * 0.65;
        const targetVz = WIND_DIR.y * (0.55 + gust * 1.35) + windPerpZ * swingDeriv * 0.65;
        const targetVy = -0.52 + Math.max(0, gust - 0.6) * 0.25;

        const damp = Math.min(1, dt * 2.1);
        leaf.vel.x += (targetVx - leaf.vel.x) * damp;
        leaf.vel.y += (targetVy - leaf.vel.y) * damp;
        leaf.vel.z += (targetVz - leaf.vel.z) * damp;
        leaf.pos.addScaledVector(leaf.vel, dt);

        const groundY = getForestGroundHeight(leaf.pos.x, leaf.pos.z) + 0.08;
        const maxFlight = 7.5;
        const fade = 1.0 - THREE.MathUtils.smoothstep(leaf.flightTime, maxFlight - 1.4, maxFlight);
        const sc = leaf.scale * fade;

        dummy.position.copy(leaf.pos);
        tmpEuler.set(0.45 + swing * 0.65, leaf.phase + leaf.flightTime * 1.35, swingDeriv * 0.78, 'YXZ');
        dummy.quaternion.setFromEuler(tmpEuler);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        restingInst.setMatrixAt(i, dummy.matrix);

        if (leaf.flightTime >= maxFlight || leaf.pos.y <= groundY) {
          leaf.mode = 'regrow';
          leaf.regrowTimer = 0;
          leaf.pos.copy(leaf.homePos);
        }
      } else {
        // Quietly wait off-stage then softly reappear back in the moss pocket on a later cycle
        leaf.regrowTimer += dt;
        const waitBeforeFade = 6.0;
        const fadeIn = THREE.MathUtils.smoothstep(leaf.regrowTimer, waitBeforeFade, waitBeforeFade + 2.2);
        const sc = Math.max(0.0001, leaf.scale * fadeIn);

        dummy.position.copy(leaf.homePos);
        dummy.quaternion.copy(leaf.homeQuat);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        restingInst.setMatrixAt(i, dummy.matrix);

        if (leaf.regrowTimer >= waitBeforeFade + 2.2) {
          leaf.mode = 'rest';
        }
      }
    }
    restingInst.instanceMatrix.needsUpdate = true;
  }

  // Run one initial tick at t=0 so all matrices are initialized cleanly before first frame
  update(0.016, 0, 1.0);

  function setNightFactor(nightFactor = 0.0) {
    // Restrained daytime glow (relying on sunlit subsurface scatter) so shaded leaves never read like orange lanterns
    leafMat.emissiveIntensity = THREE.MathUtils.lerp(0.05, 0.02, THREE.MathUtils.clamp(nightFactor, 0, 1));
  }

  return {
    group,
    update,
    setNightFactor
  };
}
