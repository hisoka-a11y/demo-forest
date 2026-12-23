import * as THREE from 'three';
import { createRng, range, fbm3D } from '../utils/noise.js';
import { createPixelForestMaterial } from '../art/forestMaterial.js';

/**
 * Low-profile mossy-brown fibrous rhizome nest nestled snugly INTO the moss mantle
 * (subtle organic grounding without reading as a dark detached pebble).
 */
function buildRhizomeCrownGeo() {
  const geo = new THREE.IcosahedronGeometry(0.19, 1);
  const pos = geo.attributes.position;
  const cols = [];
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const n = fbm3D(x * 5.0 + 1.2, y * 5.0 + 3.4, z * 5.0 + 2.1, 2);
    const s = 0.8 + n * 0.42;
    x *= s * 1.22;
    y = y > 0 ? y * s * 0.45 : y * 0.22;
    z *= s * 1.22;
    pos.setXYZ(i, x, y, z);

    const top = THREE.MathUtils.clamp((y + 0.08) * 3.5, 0, 1);
    // Mossy olive-umber tint so the root nest blends softly into the velvet moss around it
    cols.push(0.24 + top * 0.16, 0.34 + top * 0.22, 0.16 + top * 0.09);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * True botanical arching Plume Fern frond:
 * Fans cleanly outward right from the base, peaks gently around 60% length,
 * and gracefully arcs downward toward the feathery tip (never bunches into a narrow funnel!).
 */
function buildPlumeFrondGeo(length = 2.05, width = 1.02, arch = 0.85) {
  const geo = new THREE.PlaneGeometry(width, length, 2, 10);
  const pos = geo.attributes.position;
  const normals = new Float32Array(pos.count * 3);
  const nTmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + length * 0.5;
    const t = Math.max(0, Math.min(1, y / length));
    // Sweeps outward right from the base, then curves into a graceful arching bow
    const droopZ = (t * 0.52 + Math.pow(t, 1.65) * 0.48) * length * arch;
    // Passes apex smoothly around t=0.58 and nods gracefully downward toward the tip!
    const riseY = Math.sin(t * Math.PI * 0.86) * length * 0.64;
    const vFold = Math.abs(x) * 0.13 * (1.0 - t * 0.3);
    const naturalTwist = x * Math.sin(t * Math.PI) * 0.07;
    const vy = riseY + vFold + naturalTwist;
    pos.setXYZ(i, x, vy, droopZ);

    // Base-anchored radial rosette dome normal: shades all fronds in a fern cluster as one
    // cohesive 3D hemispherical pixel volume with clear sun-side vs shadow-side form!
    nTmp.set(x * 0.38, vy * 0.72 + length * 0.24, droopZ * 0.92).normalize();
    normals[i * 3] = nTmp.x;
    normals[i * 3 + 1] = nTmp.y;
    normals[i * 3 + 2] = nTmp.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * Gently S-curved vertical blade for coiled young Fiddlehead shoots
 */
function buildFiddleheadGeo(width = 0.46, height = 0.68) {
  const geo = new THREE.PlaneGeometry(width, height, 2, 5);
  const pos = geo.attributes.position;
  const normals = new Float32Array(pos.count * 3);
  const nTmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + height * 0.5;
    const t = Math.max(0, Math.min(1, y / height));
    const z = Math.sin(t * Math.PI * 0.85) * height * 0.12;
    pos.setXYZ(i, x, y, z);

    nTmp.set(x * 0.32, 0.86, z * 0.45 + 0.24).normalize();
    normals[i * 3] = nTmp.x;
    normals[i * 3 + 1] = nTmp.y;
    normals[i * 3 + 2] = nTmp.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * Broad, glossy, gently rippled strap leaf for Epiphytic Bird's-Nest Fern rosettes
 */
function buildNestLeafGeo(width = 0.68, length = 1.42, arch = 0.38) {
  const geo = new THREE.PlaneGeometry(width, length, 4, 9);
  const pos = geo.attributes.position;
  const normals = new Float32Array(pos.count * 3);
  const nTmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + length * 0.5;
    const t = Math.max(0, Math.min(1, y / length));
    const nx = x / (width * 0.5);

    // Graceful outward vase flare rising cleanly above the velvet moss
    const zOut = Math.pow(t, 1.55) * length * arch;
    const yRise = Math.sin(t * Math.PI * 0.68) * length * 0.96;
    const gutter = Math.abs(nx) * 0.09 * Math.sin(t * Math.PI);
    const marginWave = Math.sin(t * 15.0) * 0.032 * Math.abs(nx) * Math.sin(t * Math.PI);
    const vy = yRise + gutter + marginWave;
    const vz = zOut - Math.abs(nx) * 0.03;
    pos.setXYZ(i, x, vy, vz);

    // Sculpted lotus-cup dome normal radiating cleanly outward for rich 3-tone rosette depth
    nTmp.set(x * 0.38, vy * 0.58 + length * 0.2, vz * 0.96 + 0.18).normalize();
    normals[i * 3] = nTmp.x;
    normals[i * 3 + 1] = nTmp.y;
    normals[i * 3 + 2] = nTmp.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * Gracefully cascading S-curved hanging Ribbon / Cliff Fern frond anchored at top (y=0).
 * Bows cleanly OUTWARD (+Z) to clear the thick colossal trunk belly, then drapes into the
 * sunlit canyon gap with softly upturned feathery tips!
 */
function buildRibbonFrondGeo(width = 0.84, length = 2.25) {
  const geo = new THREE.PlaneGeometry(width, length, 2, 11);
  const pos = geo.attributes.position;
  const normals = new Float32Array(pos.count * 3);
  const nTmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const yTop = pos.getY(i) - length * 0.5; // 0 at top -> -length at tip
    const t = Math.max(0, Math.min(1, -yTop / length));

    // Clears the massive curved trunk belly cleanly, then cascades gracefully downward & flicks outward!
    const zArc = Math.sin(Math.pow(t, 0.7) * Math.PI * 0.72) * 0.68 + Math.pow(t, 2.0) * 0.38;
    const yDrop = -t * length * (0.94 - Math.pow(t, 2.5) * 0.1);
    const cup = Math.abs(x) * 0.08;
    pos.setXYZ(i, x, yDrop, zArc + cup);

    // Gentle outward-upward hanging dome normal so cascading strands never flip black on orbit
    nTmp.set(x * 0.25, 0.42 + (1.0 - t) * 0.22, 0.86).normalize();
    normals[i * 3] = nTmp.x;
    normals[i * 3 + 1] = nTmp.y;
    normals[i * 3 + 2] = nTmp.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * Curated, restrained 3-archetype epiphytic fern ecosystem planted strictly on
 * moist mottled moss colonies atop the two colossal fallen ancient trees:
 *   1. Hero Plume Ferns + curled young Fiddlehead shoots (3 fountain clusters)
 *   2. Epiphytic Bird's-Nest Ferns in golden-angle spiral rosettes (4 glossy vase jewels)
 *   3. Cascading Ribbon / Cliff Ferns draping clear of the trunk into the sunlit canyon gap (2 drapes)
 */
export function createLogFerns(textures, fallenTrees) {
  const group = new THREE.Group();
  group.name = 'CuratedLogFerns';
  const rng = createRng(9042);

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

  // =========================================================================
  // 1. MATERIALS (BRIGHT SUN-TRANSLUCENT WOODLAND GREENS + CRISP PIXEL EDGES)
  // =========================================================================
  const rhizomeMat = createPixelForestMaterial({
    color: '#6b7042',
    vertexColors: true,
    dappleStrength: 0.55,
    celSteps: 3.0,
    rimStrength: 0.06
  });

  const plumeMat = createPixelForestMaterial({
    map: textures.fernPlume,
    color: '#b4d69c',
    emissive: '#264412',
    emissiveIntensity: 0.04,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    windStrength: 0.12,
    windSpeed: 1.25,
    subsurface: 0.26,
    dappleStrength: 0.68,
    celSteps: 4.0,
    rimStrength: 0.02,
    occluderFade: true,
    foliageDome: true
  });

  const fiddleMat = createPixelForestMaterial({
    map: textures.fernFiddlehead,
    color: '#c0dc9c',
    emissive: '#345816',
    emissiveIntensity: 0.06,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    windStrength: 0.055,
    windSpeed: 1.45,
    subsurface: 0.24,
    dappleStrength: 0.65,
    celSteps: 4.0,
    rimStrength: 0.04,
    occluderFade: true,
    foliageDome: true
  });

  const nestMat = createPixelForestMaterial({
    map: textures.fernNest,
    color: '#9ec888',
    emissive: '#224010',
    emissiveIntensity: 0.03,
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    windStrength: 0.055,
    windSpeed: 1.1,
    subsurface: 0.22,
    dappleStrength: 0.7,
    celSteps: 4.0,
    rimStrength: 0.02,
    occluderFade: true,
    foliageDome: true
  });

  const ribbonMat = createPixelForestMaterial({
    map: textures.fernRibbon,
    color: '#d4eca8',
    emissive: '#244412',
    emissiveIntensity: 0.08,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    windStrength: 0.13,
    windSpeed: 1.05,
    windAxis: 'down',
    subsurface: 0.34,
    dappleStrength: 0.68,
    celSteps: 4.0,
    rimStrength: 0.14,
    occluderFade: true,
    foliageDome: true
  });

  // =========================================================================
  // 2. INSTANCE COLLECTIONS
  // =========================================================================
  const rhizomeMatrices = [];
  const plumeOuterEntries = [];
  const plumeInnerEntries = [];
  const fiddleEntries = [];
  const nestEntries = [];
  const ribbonEntries = [];

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  const worldUp = new THREE.Vector3(0, 1, 0);

  function getAnchor(logId, t, theta) {
    if (logId === 'upper') {
      return sampleExactTrunkPoint(upperCurve, upperRadius, t, theta, upperTrunkOpts, upperMossConfig);
    }
    return sampleExactTrunkPoint(lowerCurve, lowerRadius, t, theta, lowerTrunkOpts, lowerMossConfig);
  }

  // =========================================================================
  // ARCHETYPE 1: HERO ARCHING PLUME FERN + COILED FIDDLEHEAD CORE
  // =========================================================================
  function addPlumeFernCluster({ logId, t, theta, scale = 1.0, outerCount = 6, innerCount = 4, fiddleCount = 3, biasYaw = 0 }) {
    const s = getAnchor(logId, t, theta);
    // Sink root crown snugly down into the velvet moss so fronds emerge directly out of the moss cushion!
    const rootPos = s.mossPos.clone().addScaledVector(s.normal, -0.14);
    const growUp = s.normal.clone().lerp(worldUp, 0.72).normalize();
    const baseQ = new THREE.Quaternion().setFromUnitVectors(worldUp, growUp);

    // Subtle sunken mossy rhizome nest
    dummy.position.copy(rootPos).addScaledVector(growUp, 0.04);
    dummy.quaternion.copy(baseQ);
    dummy.scale.set(scale * 0.85, scale * 0.58, scale * 0.85);
    dummy.updateMatrix();
    rhizomeMatrices.push(dummy.matrix.clone());

    // A. Outer Wide-Spreading Arching Fronds (sweeps low & gracefully over the moss with airy separation!)
    const startYaw = biasYaw + range(rng, -0.2, 0.2);
    for (let i = 0; i < outerCount; i++) {
      const yaw = startYaw + (i / outerCount) * Math.PI * 2 + range(rng, -0.22, 0.22);
      const pitch = range(rng, 0.22, 0.42); // Combined with wide arch geometry -> sweeps low & wide over moss!
      const roll = range(rng, -0.16, 0.16);
      const sc = scale * range(rng, 0.88, 1.18);
      const spreadR = 0.1 * scale;

      dummy.position
        .copy(rootPos)
        .addScaledVector(growUp, 0.04)
        .add(new THREE.Vector3(Math.sin(yaw) * spreadR, 0, Math.cos(yaw) * spreadR));
      dummy.quaternion.copy(baseQ);
      dummy.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')));
      dummy.scale.set(sc * range(rng, 0.9, 1.1), sc * range(rng, 0.9, 1.14), sc);
      dummy.updateMatrix();

      colorTmp
        .set('#447e2c')
        .lerp(new THREE.Color('#82ba42'), range(rng, 0.2, 0.76) + s.moss.sunBoost * 0.2);
      plumeOuterEntries.push({ matrix: dummy.matrix.clone(), color: colorTmp.clone() });
    }

    // B. Inner Buoyant Sunlit Fronds (slightly taller open arch, airy gaps so every pinna reads crisp!)
    for (let i = 0; i < innerCount; i++) {
      const yaw = startYaw + ((i + 0.5) / innerCount) * Math.PI * 2 + range(rng, -0.26, 0.26);
      const pitch = range(rng, -0.06, 0.14);
      const roll = range(rng, -0.12, 0.12);
      const sc = scale * range(rng, 0.72, 0.94);

      dummy.position.copy(rootPos).addScaledVector(growUp, 0.07);
      dummy.quaternion.copy(baseQ);
      dummy.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')));
      dummy.scale.set(sc * 0.92, sc * range(rng, 0.92, 1.12), sc);
      dummy.updateMatrix();

      colorTmp
        .set('#609e36')
        .lerp(new THREE.Color('#a4d450'), range(rng, 0.28, 0.85) + s.moss.sunBoost * 0.18);
      plumeInnerEntries.push({ matrix: dummy.matrix.clone(), color: colorTmp.clone() });
    }

    // C. Core Curled Fiddlehead Shoots (coiled tender spiral buds emerging clearly from the open center!)
    for (let i = 0; i < fiddleCount; i++) {
      const yaw = range(rng, -0.45, 0.45) + (i - 1) * 0.48;
      const pitch = range(rng, 0.05, 0.2);
      const sc = scale * range(rng, 0.95, 1.25);
      const offsetR = range(rng, 0.08, 0.2) * scale;
      const offAng = (i / Math.max(1, fiddleCount)) * Math.PI * 2 + 0.5;

      dummy.position
        .copy(rootPos)
        .addScaledVector(growUp, 0.08)
        .add(new THREE.Vector3(Math.cos(offAng) * offsetR, 0, Math.sin(offAng) * offsetR));
      dummy.quaternion.copy(baseQ);
      dummy.quaternion.multiply(
        new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, range(rng, -0.18, 0.18), 'YXZ'))
      );
      dummy.scale.set(sc, sc * range(rng, 0.95, 1.2), sc);
      dummy.updateMatrix();

      colorTmp.set('#8cc446').lerp(new THREE.Color('#c0e468'), range(rng, 0.25, 0.85));
      fiddleEntries.push({ matrix: dummy.matrix.clone(), color: colorTmp.clone() });
    }
  }

  // =========================================================================
  // ARCHETYPE 2: EPIPHYTIC BIRD'S-NEST FERN (GOLDEN-ANGLE SPIRAL VASE ROSETTE)
  // =========================================================================
  function addNestFernRosette({ logId, t, theta, scale = 1.0, leafCount = 11, leanBias = 0.62 }) {
    const s = getAnchor(logId, t, theta);
    const rootPos = s.mossPos.clone().addScaledVector(s.normal, -0.07);
    const growUp = s.normal.clone().lerp(worldUp, leanBias).normalize();
    const baseQ = new THREE.Quaternion().setFromUnitVectors(worldUp, growUp);

    // Subtle sunken mossy nest base
    dummy.position.copy(rootPos).addScaledVector(growUp, 0.0);
    dummy.quaternion.copy(baseQ);
    dummy.scale.set(scale * 0.78, scale * 0.55, scale * 0.78);
    dummy.updateMatrix();
    rhizomeMatrices.push(dummy.matrix.clone());

    const GOLDEN_ANGLE = 2.39996323;
    const baseSpin = range(rng, 0, Math.PI * 2);

    for (let i = 0; i < leafCount; i++) {
      const rank = i / Math.max(1, leafCount - 1); // 0 = innermost tender leaf, 1 = outermost wide glossy strap
      const yaw = baseSpin + i * GOLDEN_ANGLE + range(rng, -0.07, 0.07);
      const pitch = THREE.MathUtils.lerp(0.1, 0.56, Math.pow(rank, 0.82)) + range(rng, -0.04, 0.04);
      const sc = scale * THREE.MathUtils.lerp(0.48, 1.08, Math.pow(rank, 0.7));

      dummy.position.copy(rootPos).addScaledVector(growUp, 0.02 + (1.0 - rank) * 0.03);
      dummy.quaternion.copy(baseQ);
      dummy.quaternion.multiply(
        new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, range(rng, -0.07, 0.07), 'YXZ'))
      );
      dummy.scale.set(sc * range(rng, 0.92, 1.12), sc * range(rng, 0.92, 1.1), sc);
      dummy.updateMatrix();

      // Inner tender apple-chartreuse cup flaring out to glossy lush mid-emerald straps!
      colorTmp
        .set('#84c046')
        .lerp(new THREE.Color('#3f7a2c'), rank * 0.78)
        .lerp(new THREE.Color('#acd858'), s.moss.sunBoost * 0.22 * (1.0 - rank * 0.45));
      nestEntries.push({ matrix: dummy.matrix.clone(), color: colorTmp.clone() });
    }
  }

  // =========================================================================
  // ARCHETYPE 3: CASCADING RIBBON / CLIFF FERN (CLEARS BELLY INTO CANYON GAP!)
  // =========================================================================
  function addCascadingRibbonCluster({ logId, t, theta, count = 4, scale = 1.0, spreadT = 0.042 }) {
    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const ti = t + frac * spreadT + range(rng, -0.005, 0.005);
      const thetai = theta + range(rng, -0.06, 0.06);
      const s = getAnchor(logId, ti, thetai);

      // Anchor cleanly on the outer mossy lip so S-curved fronds drape completely clear of the thick bark belly!
      const anchor = s.mossPos.clone().addScaledVector(s.normal, 0.06);
      const outDir = new THREE.Vector3(s.normal.x, 0, s.normal.z);
      if (outDir.lengthSq() < 0.001) outDir.set(0, 0, 1);
      outDir.normalize();
      const baseYaw = Math.atan2(outDir.x, outDir.z);

      const scW = scale * range(rng, 0.84, 1.22);
      const scH = scale * (1.0 - Math.abs(frac) * 0.3) * range(rng, 0.86, 1.24);

      dummy.position.copy(anchor);
      dummy.rotation.set(range(rng, -0.04, 0.08), baseYaw + range(rng, -0.35, 0.35), range(rng, -0.08, 0.08), 'YXZ');
      dummy.scale.set(scW, scH, scW);
      dummy.updateMatrix();

      colorTmp
        .set('#5fa037')
        .lerp(new THREE.Color('#b6e456'), range(rng, 0.22, 0.85) + s.moss.sunBoost * 0.25);
      ribbonEntries.push({ matrix: dummy.matrix.clone(), color: colorTmp.clone() });
    }
  }

  // =========================================================================
  // 3. CURATED RESTRAINED LAYOUT (STRICTLY ON MOIST MOSS COLONIES!)
  // =========================================================================

  // --- 1) HERO PLUME FERNS + FIDDLEHEADS (3 iconic fountain anchors) ---
  // #1 Upper-right crest before the bare splintered broken trunk crown:
  // Shifted gently right & slightly rear of Lucas (t=0.675) so fronds frame the right side
  // without draping across Lucas's silhouette or triggering Bayer occluder mesh in Preset 5!
  addPlumeFernCluster({
    logId: 'upper',
    t: 0.785,
    theta: Math.PI * 0.5 + 0.14,
    scale: 1.14,
    outerCount: 6,
    innerCount: 4,
    fiddleCount: 3,
    biasYaw: 0.52
  });
  // #2 Lower-left mossy saddle anchor (pulled slightly inward so its fountain sweeps into hero frame!)
  addPlumeFernCluster({
    logId: 'lower',
    t: 0.275,
    theta: Math.PI * 0.5 + 0.16,
    scale: 1.18,
    outerCount: 6,
    innerCount: 5,
    fiddleCount: 3,
    biasYaw: -0.3
  });
  // #3 Lower-right shaded moss patch accent
  addPlumeFernCluster({
    logId: 'lower',
    t: 0.855,
    theta: Math.PI * 0.5 - 0.12,
    scale: 0.96,
    outerCount: 5,
    innerCount: 4,
    fiddleCount: 2,
    biasYaw: 0.75
  });

  // --- 2) EPIPHYTIC BIRD'S-NEST FERNS (4 lush glossy golden-angle vase rosettes) ---
  // #1 Nestled right inside the mossy fork crotch where the upward broken limb meets Tree B!
  addNestFernRosette({
    logId: 'upper',
    t: 0.78,
    theta: Math.PI * 0.5 + 0.28,
    scale: 1.18,
    leafCount: 11,
    leanBias: 0.68
  });
  // #2 Upper Log sunlit terrace shoulder (visibly front-and-center in "2 古树微距"!)
  addNestFernRosette({
    logId: 'upper',
    t: 0.455,
    theta: Math.PI * 0.5 - 0.32,
    scale: 1.12,
    leafCount: 11,
    leanBias: 0.58
  });
  // #3 Mid-right draped moss saddle on Tree A (keeps the bare wood gap completely open!)
  addNestFernRosette({
    logId: 'lower',
    t: 0.575,
    theta: Math.PI * 0.5 - 0.2,
    scale: 1.14,
    leafCount: 11,
    leanBias: 0.62
  });
  // #4 Quiet left moss pocket on Tree B near the crossing
  addNestFernRosette({
    logId: 'upper',
    t: 0.22,
    theta: Math.PI * 0.5 - 0.15,
    scale: 0.96,
    leafCount: 10,
    leanBias: 0.58
  });

  // --- 3) CASCADING RIBBON / CLIFF FERNS (2 restrained asymmetric drapes leaving warm bark negative space) ---
  // #1 Upper-right canyon arch overhang (2 airy asymmetric planes so strands cascade organically without walling off bark)
  addCascadingRibbonCluster({
    logId: 'upper',
    t: 0.728,
    theta: Math.PI * 0.5 - 1.15,
    count: 2,
    scale: 1.02,
    spreadT: 0.036
  });
  // #2 Delicate shorter trailing fern tips at the sunlit front-lower rim of Tree B's central moss terrace
  addCascadingRibbonCluster({
    logId: 'upper',
    t: 0.535,
    theta: Math.PI * 0.5 - 1.05,
    count: 2,
    scale: 0.85,
    spreadT: 0.032
  });

  // =========================================================================
  // 4. BUILD INSTANCED MESHES
  // =========================================================================
  const rhizomeGeo = buildRhizomeCrownGeo();
  const rhizomeInst = new THREE.InstancedMesh(rhizomeGeo, rhizomeMat, rhizomeMatrices.length);
  rhizomeInst.castShadow = true;
  rhizomeInst.receiveShadow = true;
  rhizomeMatrices.forEach((m, i) => rhizomeInst.setMatrixAt(i, m));
  rhizomeInst.instanceMatrix.needsUpdate = true;
  group.add(rhizomeInst);

  const plumeOuterGeo = buildPlumeFrondGeo(2.05, 1.04, 0.92);
  const plumeOuterInst = new THREE.InstancedMesh(plumeOuterGeo, plumeMat, plumeOuterEntries.length);
  plumeOuterInst.castShadow = true;
  plumeOuterInst.receiveShadow = true;
  plumeOuterEntries.forEach((e, i) => {
    plumeOuterInst.setMatrixAt(i, e.matrix);
    plumeOuterInst.setColorAt(i, e.color);
  });
  plumeOuterInst.instanceMatrix.needsUpdate = true;
  if (plumeOuterInst.instanceColor) plumeOuterInst.instanceColor.needsUpdate = true;
  group.add(plumeOuterInst);

  const plumeInnerGeo = buildPlumeFrondGeo(1.65, 0.86, 0.68);
  const plumeInnerInst = new THREE.InstancedMesh(plumeInnerGeo, plumeMat, plumeInnerEntries.length);
  plumeInnerInst.castShadow = true;
  plumeInnerInst.receiveShadow = true;
  plumeInnerEntries.forEach((e, i) => {
    plumeInnerInst.setMatrixAt(i, e.matrix);
    plumeInnerInst.setColorAt(i, e.color);
  });
  plumeInnerInst.instanceMatrix.needsUpdate = true;
  if (plumeInnerInst.instanceColor) plumeInnerInst.instanceColor.needsUpdate = true;
  group.add(plumeInnerInst);

  const fiddleGeo = buildFiddleheadGeo(0.46, 0.68);
  const fiddleInst = new THREE.InstancedMesh(fiddleGeo, fiddleMat, fiddleEntries.length);
  fiddleInst.castShadow = true;
  fiddleEntries.forEach((e, i) => {
    fiddleInst.setMatrixAt(i, e.matrix);
    fiddleInst.setColorAt(i, e.color);
  });
  fiddleInst.instanceMatrix.needsUpdate = true;
  if (fiddleInst.instanceColor) fiddleInst.instanceColor.needsUpdate = true;
  group.add(fiddleInst);

  const nestGeo = buildNestLeafGeo(0.68, 1.42, 0.38);
  const nestInst = new THREE.InstancedMesh(nestGeo, nestMat, nestEntries.length);
  nestInst.castShadow = true;
  nestInst.receiveShadow = true;
  nestEntries.forEach((e, i) => {
    nestInst.setMatrixAt(i, e.matrix);
    nestInst.setColorAt(i, e.color);
  });
  nestInst.instanceMatrix.needsUpdate = true;
  if (nestInst.instanceColor) nestInst.instanceColor.needsUpdate = true;
  group.add(nestInst);

  const ribbonGeo = buildRibbonFrondGeo(0.84, 2.25);
  const ribbonInst = new THREE.InstancedMesh(ribbonGeo, ribbonMat, ribbonEntries.length);
  ribbonInst.castShadow = true;
  ribbonEntries.forEach((e, i) => {
    ribbonInst.setMatrixAt(i, e.matrix);
    ribbonInst.setColorAt(i, e.color);
  });
  ribbonInst.instanceMatrix.needsUpdate = true;
  if (ribbonInst.instanceColor) ribbonInst.instanceColor.needsUpdate = true;
  group.add(ribbonInst);

  return group;
}
