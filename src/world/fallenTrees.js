import * as THREE from 'three';
import { createRng, range, fbm2D, fbm3D, ridged2D } from '../utils/noise.js';
import { createPixelForestMaterial } from '../art/forestMaterial.js';

/**
 * Shared exact radial & axial trunk surface displacement function so the
 * bark trunk mesh, continuous moss mantle, micro-tufts, and edge fringes
 * register to the exact same gnarled flutes & knots with millimeter precision.
 * Strictly periodic in theta (mod 2*PI) so the UV seam at theta=0/2*PI is 100% watertight.
 */
function evalTrunkSurfaceOffset(t, theta, baseR, dirY, { fluteScale = 0.17, seedOffset = 0, hollowEnd = false } = {}) {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const twist = theta + t * 2.1 + seedOffset;
  const flute = ridged2D(Math.cos(twist) * 1.9 + seedOffset, Math.sin(twist) * 1.9 + t * 4.5, 3);
  // Periodic 3D circular domain in (cos(theta), sin(theta)) -> zero seam discontinuity at theta = 0 / 2*PI!
  const burl = fbm3D(t * 7.5 + seedOffset, ct * 1.15 + 3.1, st * 1.15 + 5.7, 3);
  const rootFlare =
    Math.pow(Math.max(0, 1.0 - t * 4.5), 2.0) * (0.22 + 0.18 * Math.sin(theta * 5.0 + seedOffset));

  let axialOffset = 0;
  if (hollowEnd && t > 0.88) {
    const endMask = (t - 0.88) / 0.12;
    const jag = (ridged2D(ct * 1.85 + seedOffset, st * 1.85 + 4.2, 2) - 0.35) * 1.65;
    axialOffset = endMask * endMask * jag;
  }

  let r = baseR * (0.88 + flute * fluteScale * 1.9 + (burl - 0.5) * 0.18 + rootFlare);
  if (dirY > 0.45) {
    r *= 0.93; // broad organic weathered top terrace
  }

  return { r, flute, burl, axialOffset };
}

/**
 * Welds vertex normals cleanly across the j=0 / j=radialSegments UV wrap seam
 * so tubular bark and moss meshes have neither geometric cracks nor shading seams.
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
 * Evaluates natural, organic MOTTLED moss coverage & thickness on an ancient fallen trunk.
 * Rather than wrapping the whole trunk like a uniform green sleeve, moss grows in irregular
 * mottled colonies, diagonal draped saddles, and tiny bark-crevice flecks — leaving ~55-65%
 * of the sculpted warm ancient bark proudly exposed (matching bg-02.jpeg!).
 */
function evalMossGrowth(
  t,
  theta,
  dirY,
  {
    seedOffset = 0,
    sunCenterT = 0.52,
    sunSpread = 0.22,
    colonies = [],
    hollowEnd = false,
    maxCoverage = 1.0
  } = {}
) {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);

  // Diagonal warp along the trunk so moss patches drape asymmetrically across top & shoulders
  const diagT = t + ct * 0.045;
  const macroNoise = fbm2D(diagT * 5.4 + seedOffset * 1.3, ct * 1.4 + st * 1.4 + 3.7, 4);
  const patchNoise = fbm2D(t * 11.2 + seedOffset * 2.1, ct * 2.5 + st * 2.5 + 8.4, 3);
  const fleckNoise = fbm2D(t * 21.0 + seedOffset * 0.9, ct * 4.8 + st * 4.8 + 1.9, 3);

  // 1. Curated organic moss colony saddles with strongly fractured archipelago borders!
  let colonyMask = 0.0;
  let extraDrape = 0.0;
  for (const col of colonies) {
    const [cCenter, cHalfW, cStrength, cDrape = 0.0, cLean = 0.0] = col;
    const skewedT = t + ct * cLean;
    const dist = Math.abs(skewedT - cCenter) / Math.max(0.01, cHalfW);
    if (dist < 2.1) {
      // Strong irregular fractured edge breakup so patches look organically grown, never neat stripes!
      const edgeBreak = (macroNoise - 0.5) * 0.95 + (patchNoise - 0.5) * 0.62 + (fleckNoise - 0.5) * 0.34;
      const radial = 1.0 - THREE.MathUtils.smoothstep(dist + edgeBreak * 0.72, 0.25, 1.18);
      const localVal = radial * cStrength;
      if (localVal > colonyMask) {
        colonyMask = localVal;
        extraDrape = Math.max(extraDrape, radial * cDrape);
      }
    }
  }

  // 2. Vertical drape profile: moss stays primarily along the upper ridge & sunlit shoulders,
  //    dipping lower ONLY inside draping moss saddles so massive warm bark flanks stay boldly visible!
  const baseDrape = 0.44 - extraDrape + (macroNoise - 0.5) * 0.58 + (patchNoise - 0.5) * 0.38;
  const heightMask = THREE.MathUtils.smoothstep(dirY, baseDrape - 0.18, baseDrape + 0.32);

  let coverage = colonyMask * heightMask;

  // 3. Scattered organic satellite moss patches & tiny crevice flecks bridging bare-bark gaps
  const satelliteHeight = THREE.MathUtils.smoothstep(dirY, 0.16, 0.64);
  const midIslands = THREE.MathUtils.smoothstep(patchNoise, 0.62, 0.78) * THREE.MathUtils.smoothstep(macroNoise, 0.44, 0.72);
  const tinyFlecks = THREE.MathUtils.smoothstep(fleckNoise, 0.59, 0.75) * THREE.MathUtils.smoothstep(patchNoise, 0.4, 0.68);
  const satelliteMoss = Math.max(midIslands * 0.82, tinyFlecks * 0.68) * satelliteHeight;
  coverage = Math.max(coverage, satelliteMoss);

  // Taper cleanly & organically before the snapped splintered hollow tip
  if (hollowEnd && t > 0.74) {
    const endWave = (macroNoise - 0.5) * 0.09;
    coverage *= 1.0 - THREE.MathUtils.smoothstep(t, 0.77 + endWave, 0.88 + endWave);
  }
  if (t < 0.03) {
    coverage *= THREE.MathUtils.smoothstep(t, 0.0, 0.03);
  }

  coverage = THREE.MathUtils.clamp(coverage * maxCoverage, 0, 1);

  const sunBoost = Math.exp(-Math.pow((t - sunCenterT) / sunSpread, 2)) * THREE.MathUtils.smoothstep(dirY, 0.15, 0.85);

  // Tight, low-profile velvety moss coat hugging the bark flutes seamlessly
  const velvetSwell =
    fbm2D(t * 14.0 + seedOffset * 0.7, ct * 3.4 + st * 3.4 + 11.2, 3) * 0.72 +
    fbm2D(t * 28.0 + seedOffset * 1.9, ct * 6.8 + st * 6.8 + 4.3, 2) * 0.28;
  const thickCore = Math.pow(THREE.MathUtils.smoothstep(coverage, 0.14, 0.94), 1.15);
  const thickness = 0.015 + thickCore * (0.042 + velvetSwell * 0.088 + sunBoost * 0.028);

  return { coverage, thickness, velvetSwell, sunBoost };
}

/**
 * Helper to compute stable world-up oriented frames along a CatmullRomCurve3
 */
function buildCurveUpFrames(curve, tubularSegments) {
  const frenet = curve.computeFrenetFrames(tubularSegments, false);
  const up = new THREE.Vector3(0, 1, 0);
  const points = [];
  const tangents = [];
  const sides = [];
  const localUps = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const P = curve.getPointAt(t);
    const T = frenet.tangents[i].clone().normalize();
    const side = new THREE.Vector3().crossVectors(T, up);
    if (side.lengthSq() < 0.0001) side.set(1, 0, 0);
    side.normalize();
    const localUp = new THREE.Vector3().crossVectors(side, T).normalize();

    points.push(P);
    tangents.push(T);
    sides.push(side);
    localUps.push(localUp);
  }
  return { points, tangents, sides, localUps };
}

/**
 * Builds an organically sculpted, gnarled tubular log geometry along a CatmullRomCurve3
 * with bark flutes, root flares, knots, damp bark staining along moss borders, and outward winding.
 */
function buildGnarledTrunkGeometry(
  curve,
  {
    tubularSegments = 96,
    radialSegments = 34,
    radiusAt = () => 1.5,
    fluteScale = 0.17,
    seedOffset = 0,
    hollowEnd = false,
    capStart = true,
    capEnd = false,
    mossConfig = null
  } = {}
) {
  const { points, tangents, sides, localUps } = buildCurveUpFrames(curve, tubularSegments);
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const dir = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const P = points[i];
    const T = tangents[i];
    const N = sides[i];
    const B = localUps[i];
    const baseR = radiusAt(t);

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      // Pin j === radialSegments to exact theta = 0 so wrap vertices match bit-for-bit
      const theta = j === radialSegments ? 0 : v * Math.PI * 2;
      dir.set(0, 0, 0).addScaledVector(N, Math.cos(theta)).addScaledVector(B, Math.sin(theta)).normalize();

      const surf = evalTrunkSurfaceOffset(t, theta, baseR, dir.y, { fluteScale, seedOffset, hollowEnd });
      const vx = P.x + dir.x * surf.r + T.x * surf.axialOffset;
      const vy = P.y + dir.y * surf.r + T.y * surf.axialOffset;
      const vz = P.z + dir.z * surf.r + T.z * surf.axialOffset;

      positions.push(vx, vy, vz);
      normals.push(dir.x, dir.y, dir.z);
      uvs.push(t * 3.8, v);

      // Rich weathered ancient bark shading: golden-cinnamon sunlit top ridges vs deep cool umber belly
      const topness = dir.y * 0.5 + 0.5;
      const sunTopBark = THREE.MathUtils.smoothstep(dir.y, 0.18, 0.92);
      const groove = 0.76 + surf.flute * 0.36;
      let damp = 1.0;
      let mossTint = 0.0;
      if (mossConfig) {
        const mg = evalMossGrowth(t, theta, dir.y, mossConfig);
        const borderDamp = THREE.MathUtils.smoothstep(mg.coverage, 0.02, 0.35);
        damp = 1.0 - borderDamp * 0.26;
        mossTint = THREE.MathUtils.smoothstep(mg.coverage, 0.08, 0.52) * (1.0 - surf.flute * 0.58);
      }

      let rCol = (0.46 + topness * 0.56 + sunTopBark * 0.22) * groove * damp;
      let gCol = (0.41 + topness * 0.48 + sunTopBark * 0.17) * groove * damp;
      let bCol = (0.38 + topness * 0.35 + sunTopBark * 0.08) * groove * damp;

      // Subtle mossy patina creeping into deep shaded bark cracks near moss edges
      if (mossTint > 0.01) {
        rCol = THREE.MathUtils.lerp(rCol, 0.27, mossTint * 0.42);
        gCol = THREE.MathUtils.lerp(gCol, 0.5, mossTint * 0.42);
        bCol = THREE.MathUtils.lerp(bCol, 0.23, mossTint * 0.42);
      }

      colors.push(rCol, gCol, bCol);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      // Outward-facing winding
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const addCap = (ringIdx, flip) => {
    const centerIndex = positions.length / 3;
    const center = points[ringIdx];
    const T = tangents[ringIdx];
    const nDir = flip ? T.clone().negate() : T.clone();

    positions.push(center.x, center.y, center.z);
    normals.push(nDir.x, nDir.y, nDir.z);
    uvs.push(0.5, 0.5);
    colors.push(0.32, 0.26, 0.22);

    const baseOffset = ringIdx * stride;
    for (let j = 0; j < radialSegments; j++) {
      const a = baseOffset + j;
      const b = baseOffset + j + 1;
      if (flip) indices.push(centerIndex, a, b);
      else indices.push(centerIndex, b, a);
    }
  };

  if (capStart) addCap(0, true);
  if (capEnd) addCap(tubularSegments, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldTubularSeamNormals(geo, tubularSegments, radialSegments);
  return geo;
}

/**
 * LAYER 1: Builds ONE seamless, continuous, variable-thickness velvet moss mantle mesh
 * conformed tightly to the exact gnarled trunk geometry — zero discrete bread-roll seams!
 * Its outer skirt tapers smoothly down onto the bark and dissolves pixel-by-pixel via
 * `aMossEdge` ragged Bayer + noise cutout.
 */
function buildContinuousMossMantleGeometry(
  curve,
  {
    tubularSegments = 128,
    radialSegments = 48,
    radiusAt = () => 1.5,
    fluteScale = 0.17,
    seedOffset = 0,
    hollowEnd = false,
    mossConfig
  }
) {
  const { points, tangents, sides, localUps } = buildCurveUpFrames(curve, tubularSegments);
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const mossEdges = [];
  const coverages = [];
  const indices = [];
  const dir = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const P = points[i];
    const T = tangents[i];
    const N = sides[i];
    const B = localUps[i];
    const baseR = radiusAt(t);

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      // Pin j === radialSegments to exact theta = 0 so wrap vertices match bit-for-bit
      const theta = j === radialSegments ? 0 : v * Math.PI * 2;
      dir.set(0, 0, 0).addScaledVector(N, Math.cos(theta)).addScaledVector(B, Math.sin(theta)).normalize();

      const surf = evalTrunkSurfaceOffset(t, theta, baseR, dir.y, { fluteScale, seedOffset, hollowEnd });
      const mg = evalMossGrowth(t, theta, dir.y, mossConfig);
      const rOut = surf.r + mg.thickness;

      const vx = P.x + dir.x * rOut + T.x * surf.axialOffset;
      const vy = P.y + dir.y * rOut + T.y * surf.axialOffset;
      const vz = P.z + dir.z * rOut + T.z * surf.axialOffset;

      positions.push(vx, vy, vz);
      normals.push(dir.x, dir.y, dir.z);
      uvs.push(t * 4.5, v * 2.4);
      coverages.push(mg.coverage);

      // Wider feathery mottled edge opacity attribute so colonies dissolve organically into bark cracks
      const edgeMask = THREE.MathUtils.smoothstep(mg.coverage, 0.03, 0.68);
      mossEdges.push(edgeMask);

      // Painterly multi-species moss carpet coloration:
      // - Deep damp pine-emerald along lower creeping edges & shaded furrows
      // - Rich velvety woodland green across main blanket
      // - Warm sunlit golden-chartreuse swells right under overhead Tyndall sunbeams!
      const topness = THREE.MathUtils.smoothstep(dir.y, -0.1, 0.92);
      const skirtAO = THREE.MathUtils.smoothstep(mg.coverage, 0.06, 0.58);
      const microTone = 0.84 + mg.velvetSwell * 0.34;

      let rCol = THREE.MathUtils.lerp(0.36, 0.94, topness * 0.62 + mg.sunBoost * 0.52) * microTone;
      let gCol = THREE.MathUtils.lerp(0.54, 1.08, topness * 0.55 + mg.sunBoost * 0.46) * microTone;
      let bCol = THREE.MathUtils.lerp(0.38, 0.58, topness * 0.45 + mg.sunBoost * 0.25) * microTone;

      // Soften & deepen color where moss thins into dark bark fissures
      rCol *= 0.56 + skirtAO * 0.44;
      gCol *= 0.62 + skirtAO * 0.38;
      bCol *= 0.58 + skirtAO * 0.42;

      colors.push(rCol, gCol, bCol);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);

      // Skip triangles completely outside the moss zone for clean performance & zero overdraw
      if (coverages[a] <= 0.03 && coverages[b] <= 0.03 && coverages[c] <= 0.03 && coverages[d] <= 0.03) {
        continue;
      }
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aMossEdge', new THREE.Float32BufferAttribute(mossEdges, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  weldTubularSeamNormals(geo, tubularSegments, radialSegments);
  return geo;
}

/**
 * LAYER 2 geometry: Crossed fuzzy pixel moss micro-tuft cluster anchored at base y=0
 */
function buildMossTuftClusterGeometry(width = 0.32, height = 0.28) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let offset = 0;

  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  for (const ry of angles) {
    const p = new THREE.PlaneGeometry(width, height, 1, 1);
    p.translate(0, height * 0.46, 0);
    p.rotateY(ry);
    const pos = p.attributes.position;
    const uv = p.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      // Upward-biased fuzzy normal so velvet bristles catch dappled canopy sunlight softly
      normals.push(0, 1, 0);
      uvs.push(uv.getX(i), uv.getY(i));
    }
    const idx = p.index;
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + offset);
    }
    offset += pos.count;
    p.dispose();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * LAYER 3 geometry: Gently curved scalloped draping moss fringe lip anchored at top y=0
 */
function buildMossEdgeRuffleGeometry(width = 0.66, drop = 0.42) {
  const geo = new THREE.PlaneGeometry(width, drop, 2, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) - drop * 0.5; // shift top anchor to y = 0, hangs down to -drop
    const t = Math.max(0, Math.min(1, -y / drop));
    // Gentle inward curl hugging the curved underside of the bark shoulder
    const z = -Math.pow(t, 1.45) * drop * 0.28 + Math.abs(x) * -0.06;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: exact world point & frame on a trunk (matching evalTrunkSurfaceOffset + evalMossGrowth)
 */
function sampleExactTrunkPoint(curve, radiusAt, t, theta, trunkOpts, mossConfig) {
  const center = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(tangent, up);
  if (side.lengthSq() < 0.0001) side.set(1, 0, 0);
  side.normalize();
  const localUp = new THREE.Vector3().crossVectors(side, tangent).normalize();

  const dir = new THREE.Vector3()
    .addScaledVector(side, Math.cos(theta))
    .addScaledVector(localUp, Math.sin(theta))
    .normalize();

  const baseR = radiusAt(t);
  const surf = evalTrunkSurfaceOffset(t, theta, baseR, dir.y, trunkOpts);
  const mg = evalMossGrowth(t, theta, dir.y, mossConfig);

  const barkPos = center
    .clone()
    .addScaledVector(dir, surf.r)
    .addScaledVector(tangent, surf.axialOffset);
  const mossPos = center
    .clone()
    .addScaledVector(dir, surf.r + mg.thickness)
    .addScaledVector(tangent, surf.axialOffset);

  return { barkPos, mossPos, normal: dir, tangent, side, localUp, moss: mg };
}

/**
 * Constructs ONLY the two colossal crossing fallen ancient trees + our new
 * 3-Layer Seamless Velvety Moss System (zero other plants on the logs while tuning moss!).
 */
export function createFallenTrees(textures) {
  const group = new THREE.Group();
  group.name = 'HeroFallenAncientTrees';
  const rng = createRng(2026);

  // =========================================================================
  // 1. TWO COLOSSAL CROSSING FALLEN ANCIENT TITAN CURVES (ELEVATION DROP!)
  // =========================================================================
  const upperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-16.2, -0.35, -3.65),
    new THREE.Vector3(-9.2, 2.0, -2.45),
    new THREE.Vector3(-2.8, 3.62, -1.25),
    new THREE.Vector3(1.5, 4.58, -0.88),
    new THREE.Vector3(5.5, 5.55, -1.25),
    new THREE.Vector3(9.5, 6.55, -1.85)
  ]);
  const upperRadius = (t) => {
    const flare = Math.pow(Math.max(0, 1.0 - t * 3.2), 2.0) * 0.42;
    return 1.88 - t * 0.34 + flare + Math.sin(t * 9.0) * 0.07;
  };
  const upperTrunkOpts = { fluteScale: 0.17, seedOffset: 1.7, hollowEnd: true };
  // Mottled organic moss colonies on Upper Titan (Tree B) — matching bg-02's patchy balance!
  // Each entry: [centerT, halfWidth, strength, extraSideDrape, diagonalLean]
  const upperMossConfig = {
    seedOffset: 1.7,
    sunCenterT: 0.52,
    sunSpread: 0.22,
    hollowEnd: true,
    colonies: [
      [0.14, 0.085, 0.85, 0.14, 0.04],   // Small weathered mossy patch on far-left
      [0.48, 0.155, 1.0, 0.3, -0.05],    // Hero sunlit central draped moss blanket
      [0.75, 0.085, 0.92, 0.22, 0.06]    // Right-crest mossy patch before bare splintered wood end
    ]
  };

  const lowerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-15.8, 1.95, 1.85),
    new THREE.Vector3(-8.2, 2.02, 3.32),
    new THREE.Vector3(-2.0, 0.82, 4.02),
    new THREE.Vector3(2.9, -0.18, 4.26),
    new THREE.Vector3(7.7, -1.16, 4.58),
    new THREE.Vector3(12.5, -2.08, 5.18)
  ]);
  const lowerRadius = (t) => {
    const flare = Math.pow(Math.max(0, 1.0 - t * 3.4), 2.0) * 0.36;
    return 1.78 - t * 0.38 + flare + Math.cos(t * 7.5) * 0.06;
  };
  const lowerTrunkOpts = { fluteScale: 0.18, seedOffset: 6.2, hollowEnd: false };
  // Mottled diagonal moss saddles on Lower Titan (Tree A) — alternating lush moss & bare golden-brown wood
  // directly echoing the iconic striped bare-bark rhythm on the foreground log in bg-02.jpeg!
  const lowerMossConfig = {
    seedOffset: 6.2,
    sunCenterT: 0.31,
    sunSpread: 0.21,
    hollowEnd: false,
    colonies: [
      [0.26, 0.105, 0.98, 0.26, 0.055],  // Left-mid sunlit moss saddle (leaves far-left bark bare!)
      [0.57, 0.11, 0.96, 0.32, -0.065],  // Mid-right diagonal draping moss saddle (with full bare bark gap at t=0.38..0.46!)
      [0.86, 0.095, 0.84, 0.18, 0.04]    // Lower-right mossy patch (with second bare bark gap at t=0.69..0.77!)
    ]
  };

  // =========================================================================
  // 2. MATERIALS (BARK + 3-LAYER VELVET MOSS SYSTEM)
  // =========================================================================
  const barkMat = createPixelForestMaterial({
    map: textures.bark,
    color: '#f2ccb0',
    vertexColors: true,
    dappleStrength: 0.62,
    celSteps: 4.0,
    rimStrength: 0.2
  });

  const darkHollowMat = createPixelForestMaterial({
    map: textures.bark,
    color: '#3c291e',
    vertexColors: true,
    side: THREE.DoubleSide,
    dappleStrength: 0.25,
    celSteps: 3.0,
    rimStrength: 0.04
  });

  // Layer 1: Seamless Continuous Moss Mantle with organic pixel-dithered ragged edge!
  const mossMantleMat = createPixelForestMaterial({
    map: textures.mossCarpet,
    color: '#ffffff',
    vertexColors: true,
    mossEdgeCutout: true,
    dappleStrength: 0.72,
    celSteps: 4.0,
    rimStrength: 0.2,
    subsurface: 0.22
  });

  // Layer 2: Dense Fuzzy Pixel Moss Micro-Tufts breaking up silhouette into soft velvet!
  const mossTuftMat = createPixelForestMaterial({
    map: textures.mossTuft,
    color: '#f2fce0',
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    windStrength: 0.025,
    windSpeed: 1.5,
    subsurface: 0.42,
    dappleStrength: 0.74,
    celSteps: 4.0,
    rimStrength: 0.26
  });

  // Layer 3: Scalloped Bark-Hugging Moss Edge Fringes softening the creeping border
  const mossRuffleMat = createPixelForestMaterial({
    map: textures.mossEdgeRuffle,
    color: '#e8f7cc',
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    windStrength: 0.02,
    windSpeed: 1.2,
    windAxis: 'down',
    subsurface: 0.28,
    dappleStrength: 0.66,
    celSteps: 4.0,
    rimStrength: 0.14
  });

  // =========================================================================
  // 3. BUILD THE TWO COLOSSAL FALLEN TRUNKS + SPLINTERED CROWN + ROOTS
  // =========================================================================
  const upperGeo = buildGnarledTrunkGeometry(upperCurve, {
    tubularSegments: 100,
    radialSegments: 36,
    radiusAt: upperRadius,
    ...upperTrunkOpts,
    capStart: true,
    capEnd: false,
    mossConfig: upperMossConfig
  });
  const upperMesh = new THREE.Mesh(upperGeo, barkMat);
  upperMesh.castShadow = true;
  upperMesh.receiveShadow = true;
  group.add(upperMesh);

  // Dark hollow cavity inside Tree B's broken upper-right end
  const hollowCurve = new THREE.CatmullRomCurve3([
    upperCurve.getPointAt(0.84),
    upperCurve.getPointAt(0.92),
    upperCurve.getPointAt(0.995)
  ]);
  const hollowGeo = buildGnarledTrunkGeometry(hollowCurve, {
    tubularSegments: 16,
    radialSegments: 18,
    radiusAt: (t) => 1.0 + t * 0.24,
    fluteScale: 0.12,
    seedOffset: 9.4,
    capStart: true,
    capEnd: false
  });
  group.add(new THREE.Mesh(hollowGeo, darkHollowMat));

  // Chunky fractured wooden wedges projecting from Tree B's snapped upper-right end
  // (6 varied thick wedges instead of 18 parallel spikes for crisp pixel-art silhouettes)
  const endCenter = upperCurve.getPointAt(0.985);
  const endTan = upperCurve.getTangentAt(0.985).normalize();
  const endSide = new THREE.Vector3().crossVectors(endTan, new THREE.Vector3(0, 1, 0)).normalize();
  const endUp = new THREE.Vector3().crossVectors(endSide, endTan).normalize();

  const wedgeSpecs = [
    { ang: 0.32, len: 3.25, w: 0.78, flat: 0.56, splay: 0.22, inset: 0.52 },  // Hero upper-front jagged wedge
    { ang: 1.48, len: 2.35, w: 0.68, flat: 0.52, splay: 0.34, inset: 0.62 },  // Crown torn slab lifting slightly
    { ang: 2.52, len: 1.45, w: 0.72, flat: 0.62, splay: 0.18, inset: 0.48 },  // Stubby sheared back-top stub
    { ang: 3.68, len: 2.65, w: 0.74, flat: 0.5,  splay: 0.28, inset: 0.58 },  // Rear-lower heavy splinter beam
    { ang: 4.82, len: 1.05, w: 0.66, flat: 0.64, splay: 0.4,  inset: 0.42 },  // Short broken underside notch
    { ang: 5.58, len: 1.92, w: 0.62, flat: 0.54, splay: 0.14, inset: 0.55 }   // Lower-front torn bark tooth
  ];

  wedgeSpecs.forEach((spec, s) => {
    const ang = spec.ang + range(rng, -0.09, 0.09);
    const len = spec.len * range(rng, 0.94, 1.06);
    const w = spec.w * range(rng, 0.94, 1.06);
    const shardGeo = new THREE.ConeGeometry(w, len, 5, 2);
    shardGeo.translate(0, len * 0.4, 0);
    const spos = shardGeo.attributes.position;
    const scols = [];
    for (let k = 0; k < spos.count; k++) {
      const sy = spos.getY(k);
      const frac = Math.max(0, Math.min(1, sy / len));
      // Broad chunky plank cross-section with a slight organic twist near the sheared tip
      spos.setX(k, spos.getX(k) * spec.flat + Math.sin(frac * 2.4 + s * 1.7) * 0.08);
      spos.setZ(k, spos.getZ(k) * (1.0 - frac * 0.18));
      const shade = 0.56 + frac * 0.34;
      scols.push(shade * 0.94, shade * 0.85, shade * 0.76);
    }
    shardGeo.setAttribute('color', new THREE.Float32BufferAttribute(scols, 3));
    shardGeo.computeVertexNormals();

    const shard = new THREE.Mesh(shardGeo, barkMat);
    const radial = new THREE.Vector3()
      .addScaledVector(endSide, Math.cos(ang))
      .addScaledVector(endUp, Math.sin(ang))
      .normalize();
    const tangentAround = new THREE.Vector3().crossVectors(endTan, radial).normalize();
    shard.position
      .copy(endCenter)
      .addScaledVector(radial, upperRadius(0.98) * range(rng, 0.62, 0.8))
      .addScaledVector(endTan, -spec.inset);

    const dirOut = endTan
      .clone()
      .addScaledVector(radial, spec.splay)
      .addScaledVector(tangentAround, range(rng, -0.12, 0.12))
      .normalize();
    shard.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirOut);
    shard.castShadow = true;
    shard.receiveShadow = true;
    group.add(shard);
  });

  // Upward-reaching snapped fork stub on Tree B
  const stubOrigin = upperCurve.getPointAt(0.77);
  const stubCurve = new THREE.CatmullRomCurve3([
    stubOrigin.clone().add(new THREE.Vector3(0, 0.55, -0.12)),
    stubOrigin.clone().add(new THREE.Vector3(1.35, 2.3, -0.5)),
    stubOrigin.clone().add(new THREE.Vector3(2.65, 3.9, -0.95))
  ]);
  const stubMesh = new THREE.Mesh(
    buildGnarledTrunkGeometry(stubCurve, {
      tubularSegments: 24,
      radialSegments: 16,
      radiusAt: (t) => 0.92 * (1.0 - t * 0.66),
      fluteScale: 0.18,
      seedOffset: 14.3,
      hollowEnd: true,
      capStart: true,
      capEnd: false
    }),
    barkMat
  );
  stubMesh.castShadow = true;
  stubMesh.receiveShadow = true;
  group.add(stubMesh);

  // Lower snapped branch jutting down-right under Tree B's crown
  const underStubOrigin = upperCurve.getPointAt(0.84);
  const underStubCurve = new THREE.CatmullRomCurve3([
    underStubOrigin.clone().add(new THREE.Vector3(0, -0.5, 0.25)),
    underStubOrigin.clone().add(new THREE.Vector3(1.75, -0.82, 0.65)),
    underStubOrigin.clone().add(new THREE.Vector3(3.3, -1.35, 0.95))
  ]);
  const underStubMesh = new THREE.Mesh(
    buildGnarledTrunkGeometry(underStubCurve, {
      tubularSegments: 18,
      radialSegments: 14,
      radiusAt: (t) => 0.62 * (1.0 - t * 0.72),
      fluteScale: 0.16,
      seedOffset: 21.1,
      capStart: true,
      capEnd: true
    }),
    barkMat
  );
  underStubMesh.castShadow = true;
  underStubMesh.receiveShadow = true;
  group.add(underStubMesh);

  // Lower Foreground Colossal Ancient Log (Tree A)
  const lowerGeo = buildGnarledTrunkGeometry(lowerCurve, {
    tubularSegments: 96,
    radialSegments: 34,
    radiusAt: lowerRadius,
    ...lowerTrunkOpts,
    capStart: true,
    capEnd: true,
    mossConfig: lowerMossConfig
  });
  const lowerMesh = new THREE.Mesh(lowerGeo, barkMat);
  lowerMesh.castShadow = true;
  lowerMesh.receiveShadow = true;
  group.add(lowerMesh);

  // Gnarled exposed roots twisting down from Tree A's underside into the mossy gully
  const rootMeshes = [];
  for (let r = 0; r < 5; r++) {
    const rt = 0.2 + r * 0.13;
    const base = lowerCurve.getPointAt(rt);
    const rootCurve = new THREE.CatmullRomCurve3([
      base.clone().add(new THREE.Vector3(0, -0.78, range(rng, -0.55, 0.55))),
      base.clone().add(new THREE.Vector3(range(rng, -1.0, 1.2), -1.85, range(rng, -1.4, 1.4))),
      base.clone().add(new THREE.Vector3(range(rng, -1.5, 1.8), -3.05, range(rng, -2.2, 2.2)))
    ]);
    const rMesh = new THREE.Mesh(
      buildGnarledTrunkGeometry(rootCurve, {
        tubularSegments: 16,
        radialSegments: 12,
        radiusAt: (t) => 0.52 * (1 - t * 0.64),
        fluteScale: 0.16,
        seedOffset: 30 + r * 4,
        capStart: true,
        capEnd: true
      }),
      barkMat
    );
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    rootMeshes.push(rMesh);
    group.add(rMesh);
  }

  // =========================================================================
  // 4. SEAMLESS LOW-PROFILE VELVETY MOSS COAT (ZERO BREAD LOAVES, ZERO GRASS SPIKES!)
  // =========================================================================

  // --- LAYER 1: High-Resolution Continuous Moss Mantles hugging both ancient logs ---
  const upperMossMantle = new THREE.Mesh(
    buildContinuousMossMantleGeometry(upperCurve, {
      tubularSegments: 164,
      radialSegments: 56,
      radiusAt: upperRadius,
      ...upperTrunkOpts,
      mossConfig: upperMossConfig
    }),
    mossMantleMat
  );
  upperMossMantle.castShadow = true;
  upperMossMantle.receiveShadow = true;
  group.add(upperMossMantle);

  const lowerMossMantle = new THREE.Mesh(
    buildContinuousMossMantleGeometry(lowerCurve, {
      tubularSegments: 156,
      radialSegments: 52,
      radiusAt: lowerRadius,
      ...lowerTrunkOpts,
      mossConfig: lowerMossConfig
    }),
    mossMantleMat
  );
  lowerMossMantle.castShadow = true;
  lowerMossMantle.receiveShadow = true;
  group.add(lowerMossMantle);

  // Just a tiny organic mossy fleck clinging near the base crease of the snapped upward fork stub
  const stubRadiusFn = (t) => 0.92 * (1.0 - t * 0.66);
  const stubTrunkOpts = { fluteScale: 0.18, seedOffset: 14.3, hollowEnd: true };
  const stubMossConfig = {
    seedOffset: 14.3,
    sunCenterT: 0.22,
    sunSpread: 0.25,
    hollowEnd: true,
    maxCoverage: 0.9,
    colonies: [[0.22, 0.18, 0.92, 0.18, 0.03]]
  };
  const stubMossMantle = new THREE.Mesh(
    buildContinuousMossMantleGeometry(stubCurve, {
      tubularSegments: 36,
      radialSegments: 24,
      radiusAt: stubRadiusFn,
      ...stubTrunkOpts,
      mossConfig: stubMossConfig
    }),
    mossMantleMat
  );
  stubMossMantle.castShadow = true;
  stubMossMantle.receiveShadow = true;
  group.add(stubMossMantle);

  // --- LAYER 2: Flush, Subtle Bark-Hugging Creeping Moss Edge Lips (tight against the bark!) ---
  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();
  const ruffleGeo = buildMossEdgeRuffleGeometry(0.56, 0.24);
  const ruffleEntries = [];

  const scatterEdgeRuffles = (curve, radiusFn, trunkOpts, mossConfig, targetCount) => {
    let added = 0;
    let attempts = 0;
    const maxAttempts = targetCount * 8;
    const matBasis = new THREE.Matrix4();

    while (added < targetCount && attempts < maxAttempts) {
      attempts++;
      const t = range(rng, 0.03, 0.9);
      const sideSign = rng() > 0.45 ? 1 : -1;
      const theta = Math.PI * 0.5 + sideSign * range(rng, 0.48, 1.38);
      const s = sampleExactTrunkPoint(curve, radiusFn, t, theta, trunkOpts, mossConfig);
      if (s.moss.coverage < 0.14 || s.moss.coverage > 0.54) continue;

      const xAxis = s.tangent.clone().normalize();
      const zAxis = s.normal.clone().normalize();
      const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
      if (yAxis.y < 0) {
        yAxis.negate();
        xAxis.negate();
      }
      matBasis.makeBasis(xAxis, yAxis, zAxis);

      dummy.position.copy(s.mossPos).addScaledVector(s.normal, 0.01);
      dummy.quaternion.setFromRotationMatrix(matBasis);
      dummy.rotateZ(range(rng, -0.14, 0.14));
      dummy.rotateX(range(rng, -0.04, 0.06));

      const sw = range(rng, 0.65, 1.25);
      const sh = range(rng, 0.55, 1.15) * (0.7 + s.moss.coverage * 0.5);
      dummy.scale.set(sw, sh, 1.0);
      dummy.updateMatrix();

      colorTmp
        .set('#2c5825')
        .lerp(new THREE.Color('#629d38'), s.moss.coverage * 0.68 + range(rng, 0, 0.22))
        .lerp(new THREE.Color('#a4d44d'), s.moss.sunBoost * 0.48);

      ruffleEntries.push({ matrix: dummy.matrix.clone(), color: colorTmp.clone() });
      added++;
    }
  };

  scatterEdgeRuffles(upperCurve, upperRadius, upperTrunkOpts, upperMossConfig, 85);
  scatterEdgeRuffles(lowerCurve, lowerRadius, lowerTrunkOpts, lowerMossConfig, 80);

  const mossRuffleInst = new THREE.InstancedMesh(ruffleGeo, mossRuffleMat, ruffleEntries.length);
  mossRuffleInst.castShadow = false;
  mossRuffleInst.receiveShadow = true;
  ruffleEntries.forEach((e, i) => {
    mossRuffleInst.setMatrixAt(i, e.matrix);
    mossRuffleInst.setColorAt(i, e.color);
  });
  mossRuffleInst.instanceMatrix.needsUpdate = true;
  if (mossRuffleInst.instanceColor) mossRuffleInst.instanceColor.needsUpdate = true;
  group.add(mossRuffleInst);

  return {
    group,
    walkableMeshes: [upperMesh, lowerMesh, upperMossMantle, lowerMossMantle],
    barkCollisionMeshes: [upperMesh, lowerMesh, stubMesh, underStubMesh, ...rootMeshes],
    mossCollisionMeshes: [upperMossMantle, lowerMossMantle, stubMossMantle],
    upperCurve,
    lowerCurve,
    upperRadius,
    lowerRadius,
    upperTrunkOpts,
    lowerTrunkOpts,
    upperMossConfig,
    lowerMossConfig,
    sampleExactTrunkPoint
  };
}
