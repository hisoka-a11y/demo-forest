import * as THREE from 'three';
import { fbm2D, ridged2D, fbm3D } from '../../utils/noise.js';

/**
 * Spatial anchors for the portrait sanctuary (sunlit floor clearing, overhead light origin,
 * and cradling root-bark rear alcove).
 */
export const HOLLOW_LAYOUT = {
  floorY: 0.0,
  skylightOrigin: new THREE.Vector3(-0.56, 6.50, -0.62),
  poolCenter: new THREE.Vector3(0.14, 0.0, 0.14)
};

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Welds vertex normals cleanly across tubular wrap seams (j = 0 / j = radialSegments)
 * so gnarled roots and creeping root toes show zero geometric or shading seams.
 */
function weldTubularSeamNormals(geo, tubularSegments, radialSegments) {
  const normalAttr = geo.attributes.normal;
  const stride = radialSegments + 1;
  const n0 = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  for (let i = 0; i <= tubularSegments; i++) {
    const idx0 = i * stride;
    const idx1 = i * stride + radialSegments;
    n0.fromBufferAttribute(normalAttr, idx0);
    n1.fromBufferAttribute(normalAttr, idx1);
    n0.add(n1);
    if (n0.lengthSq() > 0.000001) n0.normalize();
    normalAttr.setXYZ(idx0, n0.x, n0.y, n0.z);
    normalAttr.setXYZ(idx1, n0.x, n0.y, n0.z);
  }
  normalAttr.needsUpdate = true;
}

/**
 * Evaluates gentle undulating floor micro-topography at world (x, z).
 * Keeps relief subtle and organic so humus channels and elevated moss cushions catch
 * oblique skylight without creating an artificial horizon lip behind the clearing.
 */
export function sampleHollowFloorHeight(x, z) {
  const r = Math.hypot(x / 3.4, z / 3.1);
  const gentleRise = Math.pow(Math.min(1.2, r), 2.4) * 0.16;
  const softClearing = -Math.exp(-((x - 0.14) * (x - 0.14) + (z - 0.14) * (z - 0.14)) * 0.32) * 0.07;
  const hummocks = (fbm2D(x * 0.78 + 4.3, z * 0.78 + 9.1, 3) - 0.5) * 0.24;
  const micro = (ridged2D(x * 1.85 + 11.2, z * 1.85 + 2.7, 2) - 0.5) * 0.07;
  // Asymmetric foreground cradle berms gently drop away into void without creating a flat horizontal lip
  const bermLeft = Math.exp(-(((x + 1.24) / 1.15) ** 2 + ((z - 2.38) / 0.56) ** 2)) * 0.16;
  const bermRight = Math.exp(-(((x - 1.42) / 1.05) ** 2 + ((z - 2.46) / 0.54) ** 2)) * 0.12;
  const bermSaddle = Math.exp(-(((x - 0.08) / 2.20) ** 2 + ((z - 2.44) / 0.50) ** 2)) * 0.02;
  const frontDrop = smoothstep(2.45, 4.55, z) * -0.48;
  return (
    HOLLOW_LAYOUT.floorY +
    gentleRise +
    softClearing +
    hummocks +
    micro +
    bermLeft +
    bermRight +
    bermSaddle +
    frontDrop
  );
}

/**
 * Shared world-space moss colony evaluator used by BOTH the humus underbed (for damp contact AO)
 * and the elevated 3D moss cushion mantle (for pillow height, cutout edge mask, and shading).
 * Carves asymmetric colonies + two restrained rear root-collar pockets while preserving exposed
 * warm wood-humus channels around the clearing center.
 */
const MOSS_COLONIES = [
  { cx: -0.34, cz: 0.26, rx: 1.14, rz: 0.92, rot: -0.28, strength: 1.0 },   // Hero center-left cushion
  { cx: 0.86, cz: -0.15, rx: 0.92, rz: 0.78, rot: 0.34, strength: 0.86 },   // Mid-right cushion (shelters dry leaf)
  { cx: -0.96, cz: -1.04, rx: 0.84, rz: 0.68, rot: 0.16, strength: 0.78 },  // Rear-left root-crevice cushion
  { cx: 0.84, cz: -1.06, rx: 0.66, rz: 0.48, rot: -0.24, strength: 0.70 }   // Restrained rear-right root-cove tuft
];

export function evalHollowMossGrowth(x, z) {
  const macroNoise = fbm2D(x * 1.42 + 4.8, z * 1.42 + 9.2, 3);
  const patchNoise = fbm2D(x * 3.1 + 11.4, z * 3.1 + 2.7, 3);
  const fleckNoise = fbm2D(x * 6.2 + 1.9, z * 6.2 + 14.3, 2);

  let colonyMask = 0.0;
  for (let i = 0; i < MOSS_COLONIES.length; i++) {
    const c = MOSS_COLONIES[i];
    const dx = x - c.cx;
    const dz = z - c.cz;
    const cr = Math.cos(c.rot);
    const sr = Math.sin(c.rot);
    const lx = (dx * cr + dz * sr) / c.rx;
    const lz = (-dx * sr + dz * cr) / c.rz;
    const dist = Math.hypot(lx, lz);
    if (dist < 1.85) {
      const edgeBreak = (macroNoise - 0.5) * 0.78 + (patchNoise - 0.5) * 0.48 + (fleckNoise - 0.5) * 0.24;
      const radial = 1.0 - smoothstep(0.26, 1.18, dist + edgeBreak * 0.72);
      colonyMask = Math.max(colonyMask, radial * c.strength);
    }
  }

  // Tiny satellite moss flecks bridging the warm exposed humus channel around (+0.22, +0.18)
  const channelDist = Math.hypot(x - 0.22, z - 0.18);
  const channelCarve = Math.exp(-channelDist * channelDist * 2.1) * 0.36;
  const satellite =
    smoothstep(0.64, 0.80, patchNoise) * smoothstep(0.45, 0.72, macroNoise) * 0.72;

  const frontEdgeFade = 1.0 - smoothstep(1.48, 2.04, z + (macroNoise - 0.5) * 0.28);
  // Slightly extended rear reach allows patchy moss pockets to tuck naturally into rear root coves
  const radialFade = 1.0 - smoothstep(1.68, 2.30, Math.hypot(x - 0.08, (z + 0.24) * 0.82));

  let coverage = Math.max(colonyMask - channelCarve, satellite * (1.0 - smoothstep(0.0, 0.65, channelDist) * 0.4));
  coverage = Math.max(0.0, Math.min(1.0, coverage * frontEdgeFade * radialFade));

  const velvetSwell =
    fbm2D(x * 2.8 + 7.1, z * 2.8 + 3.4, 3) * 0.68 +
    fbm2D(x * 5.6 + 15.2, z * 5.6 + 8.7, 2) * 0.32;
  const thickCore = Math.pow(smoothstep(0.10, 0.88, coverage), 1.20);
  const thickness = 0.008 + thickCore * (0.040 + velvetSwell * 0.044);

  return { coverage, thickness, velvetSwell };
}

/**
 * Evaluates the exact visible top surface height at world (x, z), accounting for both the
 * sculpted humus underbed and any elevated 3D moss cushion sitting above it.
 */
export function sampleHollowSurfaceHeight(x, z) {
  const baseY = sampleHollowFloorHeight(x, z);
  const moss = evalHollowMossGrowth(x, z);
  const mossWeight = smoothstep(0.06, 0.26, moss.coverage);
  return baseY + moss.thickness * mossWeight;
}

/**
 * Returns the world-space surface height and unit normal at (x, z) so any staged actor or prop
 * can ground cleanly onto humus channels or mossy cushions without knowing hollow geometry internals.
 */
export function sampleHollowSurface(x, z, outNormal = new THREE.Vector3()) {
  const eps = 0.06;
  const y = sampleHollowSurfaceHeight(x, z);
  const hL = sampleHollowSurfaceHeight(x - eps, z);
  const hR = sampleHollowSurfaceHeight(x + eps, z);
  const hB = sampleHollowSurfaceHeight(x, z - eps);
  const hF = sampleHollowSurfaceHeight(x, z + eps);
  outNormal.set(hL - hR, 2.0 * eps, hB - hF).normalize();
  return { y, normal: outNormal };
}

/**
 * Analytic fit to the curved rear alcove wall base contour `z(x)` at `y ≈ 0` (accurate within ±4cm
 * across `x ∈ [-1.5, +1.4]`), driving wide, soft two-sided corner AO across the rear floor apron.
 */
function sampleRearWallBaseZ(x) {
  return -1.52 + 0.13 * x + 0.095 * x * x;
}

/**
 * Shared floor vertex-color evaluator used by BOTH `createHollowFloorGeometry()` and the
 * `groundBlend` lower-skirt hem of the rear bark wall & flanking roots so soil pixels on the
 * intersecting bark meshes match the floor's exact brightness & humus patina at clearance = 0.
 */
function sampleHollowFloorVertexColor(x, z, outRgb) {
  const pool = HOLLOW_LAYOUT.poolCenter;
  const dx = x - pool.x;
  const dz = z - pool.z;
  const stageDist = Math.hypot(dx * 1.04, dz * 0.88);

  const edgeWarp = (fbm2D(x * 0.65 + 7.2, z * 0.65 + 3.8, 2) - 0.5) * 0.58;
  const frontBreakup = (fbm2D(x * 1.15 + 3.7, z * 0.85 + 9.2, 3) - 0.5) * 0.72;
  const hotspotDist = Math.hypot((x - (pool.x - 0.08)) * 1.15, (z - (pool.z + 0.04)) * 1.05);
  const heroHotspot = Math.exp(-hotspotDist * hotspotDist * 0.85) * 0.21;
  const corePool = Math.exp(-stageDist * stageDist * 0.34) * 0.56;
  const bounceApron = Math.exp(-stageDist * stageDist * 0.11) * 0.22;
  // Long contoured twilight dissolution across the front humus skirt (z > 0.95): eliminates any
  // straight horizontal "pancake slice" edge while keeping the walkable clearing (z <= 1.38) lush
  const frontContour = z + frontBreakup + Math.abs(x) * 0.14;
  const frontEdgeFade = Math.pow(1.0 - smoothstep(0.92, 2.48, frontContour), 1.45);
  const outerFade = (1.0 - smoothstep(1.94, 3.12, stageDist + edgeWarp * 0.78)) * frontEdgeFade;

  // Wide, soft, organically warped rear-wall corner AO (~1.05m forward apron, never a narrow black line!)
  // Uses smooth max-combining with moss dampAO so rear-cove moss borders never crush into a black hole
  const distFromWall = z - sampleRearWallBaseZ(x);
  const wallAoWarp = (fbm2D(x * 1.35 + 6.4, z * 1.25 + 2.1, 2) - 0.5) * 0.42;
  const wallProximity = 1.0 - smoothstep(-0.08, 1.05, distFromWall + wallAoWarp);

  // Analytic moisture / contact AO darkening along moss cushion borders
  const moss = evalHollowMossGrowth(x, z);
  const mossAoAmt = smoothstep(0.03, 0.42, moss.coverage) * 0.28;
  const wallAoAmt = wallProximity * 0.17;
  // Softly combine moss & wall AO (cap total darkening so shaded rear-right pockets retain legible earth)
  const combinedAO = 1.0 - Math.min(0.32, Math.max(mossAoAmt, wallAoAmt) + Math.min(mossAoAmt, wallAoAmt) * 0.35);

  const shade = Math.max(
    0.0,
    Math.min(1.0, (0.05 + heroHotspot + corePool + bounceApron) * outerFade * combinedAO)
  );

  // Harmonize rear floor humus gently toward weathered root-umber near the trunk base, and cool
  // moss borders toward olive-loam so soil, bark, and moss meet in one unified woodland palette
  const mossPatina = smoothstep(0.02, 0.48, moss.coverage) * 0.32;
  const wallPatina = wallProximity * 0.28;
  let rTint = THREE.MathUtils.lerp(1.03 + heroHotspot * 0.16, 0.80, mossPatina);
  let gTint = THREE.MathUtils.lerp(0.95 + heroHotspot * 0.09, 0.88, mossPatina);
  let bTint = THREE.MathUtils.lerp(0.88 - heroHotspot * 0.07, 0.74, mossPatina);
  rTint = THREE.MathUtils.lerp(rTint, 0.92, wallPatina);
  gTint = THREE.MathUtils.lerp(gTint, 0.91, wallPatina);
  bTint = THREE.MathUtils.lerp(bTint, 0.88, wallPatina);
  outRgb[0] = shade * rTint;
  outRgb[1] = shade * gTint;
  outRgb[2] = shade * bTint;
  return outRgb;
}

/**
 * Pure decayed wood-humus & loam underbed mesh dissolving invisibly into surrounding darkness.
 * Darkens damp contact rims immediately beneath the elevated 3D moss cushions while letting
 * exposed warm humus channels breathe naturally between colonies.
 */
export function createHollowFloorGeometry() {
  const segsX = 80;
  const segsZ = 80;
  const size = 11.6;
  const geo = new THREE.PlaneGeometry(size, size, segsX, segsZ);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tmpRgb = [0, 0, 0];

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleHollowFloorHeight(x, z);
    pos.setY(i, y);

    sampleHollowFloorVertexColor(x, z, tmpRgb);
    colors[i * 3] = tmpRgb[0];
    colors[i * 3 + 1] = tmpRgb[1];
    colors[i * 3 + 2] = tmpRgb[2];
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Elevated 3D velvet moss cushion mantle sitting above the humus underbed.
 * Uses `aMossEdge` so `forestMaterial`'s world-space Bayer cutout carves ragged pixel-cluster
 * colony borders with real height separation and zero camouflage flatness.
 */
export function createHollowMossMantleGeometry() {
  const segsX = 76;
  const segsZ = 76;
  const spanX = 5.2; // x ∈ [-2.6, +2.6]
  const spanZ = 4.6; // z ∈ [-2.3, +2.3]
  const pool = HOLLOW_LAYOUT.poolCenter;

  const stride = segsX + 1;
  const vertCount = stride * (segsZ + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const mossEdges = new Float32Array(vertCount);
  const coverages = new Float32Array(vertCount);
  const indices = [];

  for (let iz = 0; iz <= segsZ; iz++) {
    const vz = iz / segsZ;
    const z = THREE.MathUtils.lerp(-spanZ * 0.5, spanZ * 0.5, vz);
    for (let ix = 0; ix <= segsX; ix++) {
      const vx = ix / segsX;
      const x = THREE.MathUtils.lerp(-spanX * 0.5, spanX * 0.5, vx);

      const idx = iz * stride + ix;
      const baseY = sampleHollowFloorHeight(x, z);
      const moss = evalHollowMossGrowth(x, z);

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = baseY + moss.thickness;
      positions[idx * 3 + 2] = z;

      // Uniform world-space UVs prevent texture distortion across colonies
      uvs[idx * 2] = x * 0.22 + 0.5;
      uvs[idx * 2 + 1] = z * 0.22 + 0.5;

      coverages[idx] = moss.coverage;
      mossEdges[idx] = smoothstep(0.03, 0.80, moss.coverage) * 0.97;

      const dx = x - pool.x;
      const dz = z - pool.z;
      const stageDist = Math.hypot(dx * 1.04, dz * 0.88);
      const edgeWarp = (fbm2D(x * 0.65 + 7.2, z * 0.65 + 3.8, 2) - 0.5) * 0.52;
      const hotspotDist = Math.hypot((x - (pool.x - 0.08)) * 1.15, (z - (pool.z + 0.04)) * 1.05);
      const heroHotspot = Math.exp(-hotspotDist * hotspotDist * 1.05) * 0.26;
      const corePool = Math.exp(-stageDist * stageDist * 0.52) * 0.52;
      const bounceApron = Math.exp(-stageDist * stageDist * 0.16) * 0.16;
      const frontEdgeFade = Math.pow(1.0 - smoothstep(1.22, 2.04, z + edgeWarp * 0.44), 1.25);
      const outerFade = (1.0 - smoothstep(1.62, 2.58, stageDist + edgeWarp * 0.65)) * frontEdgeFade;
      const litPool = Math.max(0.0, Math.min(0.92, (0.04 + heroHotspot + corePool + bounceApron) * outerFade));

      // Blend thin outer skirts into dark earthy olive-umber so moss grows seamlessly out of humus
      const skirtT = smoothstep(0.04, 0.62, moss.coverage);
      const microTone = 0.86 + moss.velvetSwell * 0.24;
      const warmMix = Math.max(0.0, Math.min(1.0, heroHotspot * 2.1 + corePool * 0.48)) * skirtT;
      const baseR = THREE.MathUtils.lerp(0.36, 0.62, skirtT);
      const baseG = THREE.MathUtils.lerp(0.38, 0.70, skirtT);
      const baseB = THREE.MathUtils.lerp(0.28, 0.52, skirtT);
      const rCol = THREE.MathUtils.lerp(baseR, 0.90, warmMix) * microTone * litPool;
      const gCol = THREE.MathUtils.lerp(baseG, 0.92, warmMix) * microTone * litPool;
      const bCol = THREE.MathUtils.lerp(baseB, 0.60, warmMix) * microTone * litPool;

      colors[idx * 3] = rCol;
      colors[idx * 3 + 1] = gCol;
      colors[idx * 3 + 2] = bCol;
    }
  }

  for (let iz = 0; iz < segsZ; iz++) {
    for (let ix = 0; ix < segsX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (coverages[a] <= 0.03 && coverages[b] <= 0.03 && coverages[c] <= 0.03 && coverages[d] <= 0.03) {
        continue;
      }
      // Outward +Y winding: (c - a) x (b - a) = +Z x +X = +Y
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aMossEdge', new THREE.BufferAttribute(mossEdges, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Restrained curved ancient root-bark backdrop cradling the back of the sunlit floor clearing.
 * Sculpted into broad painterly swells and quiet horizontal bark terraces (no vertical barcode ribs)
 * while fading cleanly below the upper ~35% dark negative space.
 */
export function createAlcoveBackWallGeometry() {
  const segsU = 96;
  const segsV = 64;
  const thetaSpan = Math.PI * 0.56;
  const yMin = -0.85;
  const yMax = 7.8;

  const vertCount = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const groundBlends = new Float32Array(vertCount);
  const groundColors = new Float32Array(vertCount * 3);
  const indices = [];

  const pool = HOLLOW_LAYOUT.poolCenter;
  const tmpFloorRgb = [0, 0, 0];
  let ptr = 0;
  let uvPtr = 0;
  let vIdx = 0;

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    // Pack slightly finer vertical resolution near the floor contact band so normal transfer &
    // Bayer ground-blend attributes interpolate smoothly while keeping world UVs 100% unchanged.
    const y = THREE.MathUtils.lerp(yMin, yMax, Math.pow(v, 1.32));
    const uvY = (y - yMin) / (yMax - yMin);

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      const theta = THREE.MathUtils.lerp(-thetaSpan, thetaSpan, u);
      const st = Math.sin(theta);
      const ct = Math.cos(theta);

      const flankFlare = smoothstep(0.30 * Math.PI, 0.56 * Math.PI, Math.abs(theta)) * 1.45;
      const baseRx = 2.75 + flankFlare;
      const baseRz = 2.08 + flankFlare * 0.22;

      // Broad calm hollows & weathered horizontal terraces replace dense vertical pinstriping
      const twistedTheta = theta + Math.sin(y * 0.34 + 0.6) * 0.14;
      const broadSwells =
        Math.sin(twistedTheta * 2.3 + 0.45) * 0.28 +
        Math.cos(twistedTheta * 3.7 - y * 0.26 + 1.4) * 0.14;
      const barkTerrace = Math.sin(y * 1.85 + twistedTheta * 1.6) * 0.065;
      const roughBark = (ridged2D(twistedTheta * 1.45 + 4.4, y * 0.42 + 1.8, 3) - 0.48) * 0.18;
      const knotBump = (fbm3D(st * 1.6 + 3.1, y * 0.55, ct * 1.6 + 6.4, 2) - 0.5) * 0.16;

      const swellPositive = Math.max(0, broadSwells + 0.14);
      const floorContact = 1.0 - smoothstep(-0.1, 1.35, y);
      const rootToeAdvance = floorContact * floorContact * (0.20 + swellPositive * 1.05);

      const radialOffset = broadSwells + barkTerrace + roughBark + knotBump;
      const rx = baseRx - radialOffset * 0.72 - rootToeAdvance * 0.55;
      const rz = baseRz - radialOffset * 0.88 - rootToeAdvance * 0.90;

      const x = st * rx;
      const z = -ct * rz;

      positions[ptr] = x;
      positions[ptr + 1] = y;
      positions[ptr + 2] = z;

      uvs[uvPtr] = u * 1.0;
      uvs[uvPtr + 1] = uvY;

      // Tall, deeply scalloped ground-contact blend mask & matching floor color (zero horizontal ruler line!)
      const clearance = y - sampleHollowFloorHeight(x, z);
      const swellRidge = Math.max(0, broadSwells + 0.10);
      const coveHollow = Math.max(0, -(broadSwells - 0.06));
      const macroDrift = (fbm2D(x * 1.15 + 4.1, z * 1.05 + 8.3, 3) - 0.5) * 0.42;
      // Recessed concave coves pull humus/loam up to ~1.08m while convex root ribs taper gently to ~0.42m
      const blendHeight = THREE.MathUtils.clamp(
        0.64 + coveHollow * 0.62 - swellRidge * 0.26 + macroDrift,
        0.42,
        1.08
      );
      groundBlends[vIdx] = Math.pow(1.0 - smoothstep(-0.06, blendHeight, clearance), 1.15);
      sampleHollowFloorVertexColor(x, z, tmpFloorRgb);
      groundColors[ptr] = tmpFloorRgb[0];
      groundColors[ptr + 1] = tmpFloorRgb[1];
      groundColors[ptr + 2] = tmpFloorRgb[2];

      // Upper 35% fades cleanly into quiet sanctuary darkness; lower ~1.25m softens unevenly toward
      // rear-floor luminance so even proud golden bark ribs mellow smoothly instead of stopping abruptly.
      const ridgeCrest = smoothstep(-0.34, 0.38, radialOffset + rootToeAdvance * 0.38);
      const heightWarp = (fbm2D(x * 0.75 + 5.2, y * 0.38 + 1.4, 2) - 0.5) * 1.10;
      const heightVisibility = 1.0 - smoothstep(1.16, 3.30, y + heightWarp * 0.74);
      const sideFade = 1.0 - smoothstep(0.35 * Math.PI, 0.55 * Math.PI, Math.abs(theta));

      const distToStage = Math.hypot((x - pool.x) * 0.65, (y - 1.00) * 0.68, (z - (pool.z - 0.55)) * 0.62);
      const bounceReach = Math.exp(-distToStage * distToStage * 0.065);

      const baseSoftenTop = Math.max(0.88, 1.28 - swellRidge * 0.24 + macroDrift * 0.32);
      const baseValueSoften = THREE.MathUtils.lerp(0.56, 1.0, smoothstep(-0.06, baseSoftenTop, clearance));

      const creviceShade = 0.50 + ridgeCrest * 0.50;
      const shade = Math.max(
        0.0,
        Math.min(0.86, bounceReach * heightVisibility * sideFade * creviceShade * baseValueSoften * 1.04)
      );

      colors[ptr] = shade * (0.95 + ridgeCrest * 0.10);
      colors[ptr + 1] = shade * (0.95 + ridgeCrest * 0.03);
      colors[ptr + 2] = shade * (1.00 - ridgeCrest * 0.08);

      ptr += 3;
      uvPtr += 2;
      vIdx += 1;
    }
  }

  // Inward-facing winding (+Z toward the clearing & camera)
  const stride = segsU + 1;
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aGroundBlend', new THREE.BufferAttribute(groundBlends, 1));
  geo.setAttribute('aGroundColor', new THREE.BufferAttribute(groundColors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Spine-driven asymmetric gnarled root-flare builder using a CatmullRomCurve3 and
 * parallel-transport frames so vertical-to-horizontal root knees bend smoothly without twisting.
 */
export function createGnarledRootFlareGeometry({
  points,
  radii,
  fluteScale = 0.14,
  seed = 1.7,
  lightBias = 1.0,
  flattenY = 1.0,
  groundBlendMode = 'collar' // 'collar' (vertical flanking roots) | 'creeping' (low half-buried floor root toes)
}) {
  const tubularSegments = 40;
  const radialSegments = 16;
  const pool = HOLLOW_LAYOUT.poolCenter;
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const curveLen = Math.max(0.5, curve.getLength());

  function sampleRadius(t) {
    const scaled = Math.max(0, Math.min(1, t)) * (radii.length - 1);
    const idx = Math.min(radii.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const s = frac * frac * (3 - 2 * frac);
    return THREE.MathUtils.lerp(radii[idx], radii[idx + 1], s);
  }

  const avgRadius = radii.reduce((acc, r) => acc + r, 0) / radii.length;
  // Target ~0.35 texture repeats/m on both axes so flanking roots share 1:1 square ancient-bark
  // granularity with the rear alcove wall (2.95 / 2.45) and humus floor.
  const uWrapSpan = Math.max(0.11, 2 * Math.PI * avgRadius * (0.35 / 2.95));
  const vPerMeter = 0.35 / 2.45;

  const vertCount = (tubularSegments + 1) * (radialSegments + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const groundBlends = new Float32Array(vertCount);
  const groundColors = new Float32Array(vertCount * 3);
  const indices = [];

  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const seamHint = new THREE.Vector3(0, -0.55, -0.85).normalize();
  const radial = new THREE.Vector3();
  const toPool = new THREE.Vector3();
  const tmpFloorRgb = [0, 0, 0];

  let ptr = 0;
  let uvPtr = 0;
  let vIdx = 0;

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T).normalize();

    if (i === 0) {
      // Anchor theta=0 UV seam on the back/underside facing away from camera & into soil
      N.copy(seamHint).addScaledVector(T, -seamHint.dot(T));
      if (N.lengthSq() < 0.0001) N.set(0, 0, -1).cross(T);
      N.normalize();
      B.crossVectors(N, T).normalize();
    } else {
      // Parallel-transport previous normal N onto plane perpendicular to new tangent T
      N.addScaledVector(T, -N.dot(T));
      if (N.lengthSq() < 0.0001) N.crossVectors(T, B);
      N.normalize();
      B.crossVectors(N, T).normalize();
    }

    const baseR = sampleRadius(t);
    const buriedFade = 1.0 - smoothstep(0.84, 0.99, t);

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = j === radialSegments ? 0 : v * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);

      radial.set(
        N.x * ct + B.x * st,
        N.y * ct + B.y * st,
        N.z * ct + B.z * st
      ).normalize();

      // Organic longitudinal bark flutes twisting gently down the root knee & toe
      const twist = theta + t * 2.2 + seed;
      const flute = ridged2D(Math.cos(twist) * 1.9 + seed, Math.sin(twist) * 1.9 + t * 3.4, 2);
      const r = Math.max(0.03, baseR * (0.90 + flute * fluteScale * 1.4));

      const x = P.x + radial.x * r;
      const y = P.y + radial.y * r * flattenY;
      const z = P.z + radial.z * r;

      positions[ptr] = x;
      positions[ptr + 1] = y;
      positions[ptr + 2] = z;

      uvs[uvPtr] = v * uWrapSpan;
      uvs[uvPtr + 1] = t * (curveLen * vPerMeter);

      // Keep outer camera-facing flanks slightly deeper as a dark woody depth frame, while preserving
      // rich, unmistakable gnarled ancient-bark grain along the inner clearing-facing ribs & root knees.
      const heightFade = 1.0 - smoothstep(1.15, 3.18, y);
      toPool.set(pool.x - x, pool.y + 0.32 - y, pool.z - z).normalize();
      const facingPool = Math.max(0, radial.dot(toPool));
      const topFacing = smoothstep(0.22, 0.92, radial.y);
      const distToStage = Math.hypot((x - pool.x) * 0.65, (y - 0.85) * 0.72, (z - (pool.z - 0.35)) * 0.65);
      const bounceReach = Math.exp(-distToStage * distToStage * 0.070);

      const innerKiss = Math.pow(facingPool, 1.35) * 0.72 + Math.pow(topFacing, 1.25) * 0.48;
      const litFactor = 0.19 + innerKiss;
      const shade = Math.max(0.0, Math.min(0.94, bounceReach * heightFade * buriedFade * litFactor * lightBias));

      const rimWarm = Math.min(1.0, innerKiss * 1.10);
      colors[ptr] = shade * THREE.MathUtils.lerp(0.94, 1.08, rimWarm);
      colors[ptr + 1] = shade * THREE.MathUtils.lerp(0.94, 0.99, rimWarm);
      colors[ptr + 2] = shade * THREE.MathUtils.lerp(0.98, 0.86, rimWarm);

      // Seamless ground-to-root blend: vertical flanking roots melt at the collar; half-buried
      // creeping root toes expose a weathered wood spine on top while soil reclaims flanks & nose
      const clearance = y - sampleHollowFloorHeight(x, z);
      if (groundBlendMode === 'creeping') {
        const flankSoil = 1.0 - smoothstep(-0.18, 0.44, radial.y);
        const noseSink = smoothstep(0.56, 0.95, t);
        const lowSoil = 1.0 - smoothstep(-0.02, 0.075, clearance);
        groundBlends[vIdx] = Math.min(1.0, Math.max(flankSoil * 0.94, noseSink, lowSoil * 0.85));
      } else {
        groundBlends[vIdx] = (1.0 - smoothstep(-0.03, 0.28, clearance)) * smoothstep(0.32, 0.80, t);
      }
      sampleHollowFloorVertexColor(x, z, tmpFloorRgb);
      groundColors[ptr] = tmpFloorRgb[0];
      groundColors[ptr + 1] = tmpFloorRgb[1];
      groundColors[ptr + 2] = tmpFloorRgb[2];

      ptr += 3;
      uvPtr += 2;
      vIdx += 1;
    }
  }

  // Outward winding: (b - a) x (c - a) = tangent x d(radial)/dtheta = +radial
  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aGroundBlend', new THREE.BufferAttribute(groundBlends, 1));
  geo.setAttribute('aGroundColor', new THREE.BufferAttribute(groundColors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldTubularSeamNormals(geo, tubularSegments, radialSegments);
  return geo;
}

/**
 * Low-slung asymmetric foreground creeping root toe hugging the front-left basin lip.
 * Its upper-inner wood-grain spine gently catches warm clearing bounce (user decision #1)
 * while its camera-facing lower belly melts seamlessly into the bottom dark frame border.
 */
export function createForegroundThresholdRootGeometry() {
  const segsU = 36;
  const segsRadial = 16;

  const vertCount = (segsU + 1) * (segsRadial + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices = [];

  function sampleSpine(u, out) {
    const inv = 1.0 - u;
    const cx = inv * inv * -2.20 + 2.0 * inv * u * -1.04 + u * u * 0.12;
    const cz = inv * inv * 1.96 + 2.0 * inv * u * 2.40 + u * u * 2.34;
    // Gently raised rounded bark ridge (~+0.13 above soil) so warm wood-grain catches oblique bounce
    const yOff = inv * inv * -0.22 + 2.0 * inv * u * 0.46 + u * u * -0.19;
    const cy = sampleHollowFloorHeight(cx, cz) + yOff;
    out.set(cx, cy, cz);
    return out;
  }

  const center = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const next = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const upHint = new THREE.Vector3(0, 1, 0);
  const binormal = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const radial = new THREE.Vector3();

  let ptr = 0;
  let uvPtr = 0;

  for (let iu = 0; iu <= segsU; iu++) {
    const u = iu / segsU;
    sampleSpine(u, center);
    sampleSpine(Math.max(0.0, u - 0.02), prev);
    sampleSpine(Math.min(1.0, u + 0.02), next);

    tangent.subVectors(next, prev).normalize();
    binormal.crossVectors(tangent, upHint).normalize();
    normal.crossVectors(binormal, tangent).normalize();

    const baseRadius = THREE.MathUtils.lerp(0.21, 0.09, smoothstep(0.0, 1.0, u));
    const endFade = smoothstep(0.03, 0.20, u) * (1.0 - smoothstep(0.76, 0.98, u));

    for (let iv = 0; iv <= segsRadial; iv++) {
      const v = iv / segsRadial;
      // Anchor UV seam on the buried -Y underside so the visible top bark crest uses 1:1 square texels
      const ang = -Math.PI * 0.5 + (iv === segsRadial ? 0 : v * Math.PI * 2);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      radial.set(
        binormal.x * ca + normal.x * sa,
        binormal.y * ca + normal.y * sa,
        binormal.z * ca + normal.z * sa
      ).normalize();

      // Longitudinal sculpted bark flutes so the peeking crest carries genuine wood-grain relief
      const flute = ridged2D(ca * 2.4 + sa * 2.4 + 1.7, u * 3.6 + 4.1, 2);
      const barkRelief = (flute - 0.45) * 0.048;
      const r = Math.max(0.03, baseRadius + barkRelief);

      const x = center.x + radial.x * r;
      const y = center.y + radial.y * r;
      const z = center.z + radial.z * r;

      positions[ptr] = x;
      positions[ptr + 1] = y;
      positions[ptr + 2] = z;

      // 1:1 square pixel-cluster density matching rear alcove wall & humus floor
      uvs[uvPtr] = v * 0.12;
      uvs[uvPtr + 1] = u * 0.36;

      // Subtle warm aged-timber crest along upper-inner spine; lower camera-facing belly melts invisibly to void
      const topCrest = smoothstep(0.24, 0.84, radial.y);
      const frontCutoff = 1.0 - smoothstep(0.28, 0.78, radial.z);
      const ridgeMask = topCrest * frontCutoff;
      const grainBoost = 0.80 + flute * 0.34;
      const shade = Math.max(0.0, (0.01 + ridgeMask * 0.82 * grainBoost) * endFade);

      colors[ptr] = shade * 1.06;
      colors[ptr + 1] = shade * 0.94;
      colors[ptr + 2] = shade * 0.82;

      ptr += 3;
      uvPtr += 2;
    }
  }

  // Outward winding: (b - a) x (c - a) = tangent x d(radial)/da = +radial
  const stride = segsRadial + 1;
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsRadial; iv++) {
      const a = iu * stride + iv;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aGroundBlend', new THREE.BufferAttribute(new Float32Array(vertCount), 1));
  geo.setAttribute('aGroundColor', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldTubularSeamNormals(geo, segsU, segsRadial);
  return geo;
}

/**
 * Slender, low-slung asymmetric front-right trailing root spur counterbalancing the left creeping
 * root toe so the lower-right humus skirt dissolves organically into shadow without framing bloat.
 */
export function createForegroundRightRootGeometry() {
  const segsU = 28;
  const segsRadial = 14;

  const vertCount = (segsU + 1) * (segsRadial + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices = [];

  function sampleSpine(u, out) {
    const inv = 1.0 - u;
    const cx = inv * inv * 2.12 + 2.0 * inv * u * 1.38 + u * u * 0.56;
    const cz = inv * inv * 1.56 + 2.0 * inv * u * 1.98 + u * u * 2.18;
    const yOff = inv * inv * -0.14 + 2.0 * inv * u * 0.14 + u * u * -0.18;
    const cy = sampleHollowFloorHeight(cx, cz) + yOff;
    out.set(cx, cy, cz);
    return out;
  }

  const center = new THREE.Vector3();
  const prev = new THREE.Vector3();
  const next = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const upHint = new THREE.Vector3(0, 1, 0);
  const binormal = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const radial = new THREE.Vector3();

  let ptr = 0;
  let uvPtr = 0;

  for (let iu = 0; iu <= segsU; iu++) {
    const u = iu / segsU;
    sampleSpine(u, center);
    sampleSpine(Math.max(0.0, u - 0.02), prev);
    sampleSpine(Math.min(1.0, u + 0.02), next);

    tangent.subVectors(next, prev).normalize();
    binormal.crossVectors(tangent, upHint).normalize();
    normal.crossVectors(binormal, tangent).normalize();

    const baseRadius = THREE.MathUtils.lerp(0.145, 0.055, smoothstep(0.0, 1.0, u));
    const endFade = smoothstep(0.04, 0.24, u) * (1.0 - smoothstep(0.68, 0.98, u));

    for (let iv = 0; iv <= segsRadial; iv++) {
      const v = iv / segsRadial;
      const ang = -Math.PI * 0.5 + (iv === segsRadial ? 0 : v * Math.PI * 2);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      radial.set(
        binormal.x * ca + normal.x * sa,
        binormal.y * ca + normal.y * sa,
        binormal.z * ca + normal.z * sa
      ).normalize();

      const flute = ridged2D(ca * 2.2 + sa * 2.2 + 5.3, u * 3.2 + 2.4, 2);
      const barkRelief = (flute - 0.45) * 0.032;
      const r = Math.max(0.025, baseRadius + barkRelief);

      positions[ptr] = center.x + radial.x * r;
      positions[ptr + 1] = center.y + radial.y * r;
      positions[ptr + 2] = center.z + radial.z * r;

      uvs[uvPtr] = v * 0.10;
      uvs[uvPtr + 1] = u * 0.28;

      const topCrest = smoothstep(0.24, 0.84, radial.y);
      const frontCutoff = 1.0 - smoothstep(0.24, 0.74, radial.z);
      const ridgeMask = topCrest * frontCutoff;
      const grainBoost = 0.78 + flute * 0.34;
      const shade = Math.max(0.0, (0.01 + ridgeMask * 0.66 * grainBoost) * endFade);

      colors[ptr] = shade * 1.04;
      colors[ptr + 1] = shade * 0.94;
      colors[ptr + 2] = shade * 0.86;

      ptr += 3;
      uvPtr += 2;
    }
  }

  const stride = segsRadial + 1;
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsRadial; iv++) {
      const a = iu * stride + iv;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aGroundBlend', new THREE.BufferAttribute(new Float32Array(vertCount), 1));
  geo.setAttribute('aGroundColor', new THREE.BufferAttribute(new Float32Array(vertCount * 3), 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldTubularSeamNormals(geo, segsU, segsRadial);
  return geo;
}

/**
 * Single 3D boat-cupped & tip-curled dry woodland leaf geometry (`v=0` stem base -> `v=1` tip).
 * Basal ~45% darkens naturally so it blends seamlessly where tucked beneath Moss Colony 2.
 */
export function createHalfTuckedDryLeafGeometry(width = 0.42, length = 0.62) {
  const segsX = 4;
  const segsY = 6;
  const geo = new THREE.PlaneGeometry(width, length, segsX, segsY);
  // Orient flat along XZ with +Y normal, v=0 (stem base) at local z=0, and v=1 (pointed tip) at local z=+length
  geo.rotateX(-Math.PI * 0.5);
  geo.rotateY(Math.PI);
  geo.translate(0, 0, length * 0.5);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const nx = x / (width * 0.5);
    const v = uv.getY(i); // 0 stem base -> 1 pointed tip

    const cup = nx * nx * 0.060;
    const tipCurl = Math.pow(v, 1.60) * 0.078 - Math.sin(v * Math.PI) * 0.016;
    pos.setY(i, cup + tipCurl);

    // Subtle contact darkening on the tucked stem base warming toward the curled exposed tip
    const emerge = 0.24 + smoothstep(0.18, 0.62, v) * 0.76;
    colors[i * 3] = emerge * 1.04;
    colors[i * 3 + 1] = emerge * 0.98;
    colors[i * 3 + 2] = emerge * 0.90;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
