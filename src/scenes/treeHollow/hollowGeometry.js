import * as THREE from 'three';
import { fbm2D, ridged2D, fbm3D } from '../../utils/noise.js';

/**
 * Spatial anchors for the portrait sanctuary (sunlit floor clearing, overhead light origin,
 * and cradling root-bark rear alcove).
 */
export const HOLLOW_LAYOUT = {
  floorY: 0.0,
  skylightOrigin: new THREE.Vector3(-0.56, 6.50, -0.62),
  poolCenter: new THREE.Vector3(0.18, 0.0, 0.22)
};

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Evaluates gentle undulating floor micro-topography at world (x, z).
 * Keeps relief subtle and organic so pixel-art humus and moss mounds catch the overhead light
 * without creating an artificial horizon lip behind the clearing.
 */
export function sampleHollowFloorHeight(x, z) {
  const r = Math.hypot(x / 3.4, z / 3.1);
  const gentleRise = Math.pow(Math.min(1.2, r), 2.4) * 0.16;
  const softClearing = -Math.exp(-((x - 0.18) * (x - 0.18) + (z - 0.22) * (z - 0.22)) * 0.35) * 0.06;
  const hummocks = (fbm2D(x * 0.78 + 4.3, z * 0.78 + 9.1, 3) - 0.5) * 0.24;
  const micro = (ridged2D(x * 1.85 + 11.2, z * 1.85 + 2.7, 2) - 0.5) * 0.07;
  const frontDip = smoothstep(2.1, 4.8, z) * -0.35;
  return HOLLOW_LAYOUT.floorY + gentleRise + softClearing + hummocks + micro + frontDip;
}

/**
 * Sculpted organic floor patch that dissolves smoothly into the surrounding darkness.
 * Vertex colors focus warm legibility around the sunlit landing spot and taper cleanly to zero
 * before the plane perimeter so no outer edge ever reveals itself against the dark void.
 */
export function createHollowFloorGeometry() {
  const segsX = 72;
  const segsZ = 72;
  const size = 11.2;
  const geo = new THREE.PlaneGeometry(size, size, segsX, segsZ);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const pool = HOLLOW_LAYOUT.poolCenter;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleHollowFloorHeight(x, z);
    pos.setY(i, y);

    const dx = x - pool.x;
    const dz = z - pool.z;
    const dist = Math.hypot(dx, dz);

    // Subtle organic distortion keeps the outer darkness fade non-circular and hand-carved,
    // focusing slightly warmer value concentration near the hero sun-ribbon landing spot
    const edgeWarp = (fbm2D(x * 0.65 + 7.2, z * 0.65 + 3.8, 2) - 0.5) * 0.58;
    const hotspotDist = Math.hypot((x - (pool.x - 0.08)) * 1.15, (z - (pool.z + 0.04)) * 1.05);
    const heroHotspot = Math.exp(-hotspotDist * hotspotDist * 0.85) * 0.28;
    const corePool = Math.exp(-dist * dist * 0.34) * 0.66;
    const bounceApron = Math.exp(-dist * dist * 0.11) * 0.30;
    const outerFade = 1.0 - smoothstep(1.75, 3.45, dist + edgeWarp);
    const shade = Math.max(0.0, Math.min(1.0, (0.06 + heroHotspot + corePool + bounceApron) * outerFade));

    colors[i * 3] = shade * (0.95 + heroHotspot * 0.24 + corePool * 0.06);
    colors[i * 3 + 1] = shade * (0.98 + heroHotspot * 0.16 + corePool * 0.04);
    colors[i * 3 + 2] = shade * (0.95 - heroHotspot * 0.14 - corePool * 0.06);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Restrained curved ancient root-bark backdrop cradling the back of the sunlit floor clearing.
 * Positioned far enough back behind center (z ≈ -2.0) that the overhead volumetric light shaft
 * never clips, while lower root toes flare forward into the mossy floor to ground the sanctuary.
 * Vertex colors keep ~85-90% submerged in quiet darkness so only lower root ridges facing the
 * floor pool emerge subtly in 1-2 pixel-art cel steps.
 */
export function createAlcoveBackWallGeometry() {
  const segsU = 96;
  const segsV = 56;
  const thetaSpan = Math.PI * 0.56; // ±101° wide cradling arc, flaring cleanly off-screen
  const yMin = -0.85;
  const yMax = 7.8;

  const vertCount = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices = [];

  const pool = HOLLOW_LAYOUT.poolCenter;
  let ptr = 0;
  let uvPtr = 0;

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    const y = THREE.MathUtils.lerp(yMin, yMax, v);

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      const theta = THREE.MathUtils.lerp(-thetaSpan, thetaSpan, u);
      const st = Math.sin(theta);
      const ct = Math.cos(theta);

      // Gentle cradling ellipse slightly recessed behind the light shaft at center, widening at flanks
      const flankFlare = smoothstep(0.30 * Math.PI, 0.56 * Math.PI, Math.abs(theta)) * 1.45;
      const baseRx = 2.75 + flankFlare;
      const baseRz = 2.08 + flankFlare * 0.22;

      // Broad asymmetric gnarled vertical root-buttress swells that twist subtly as they rise
      const twistedTheta = theta + Math.sin(y * 0.34 + 0.6) * 0.14;
      const primaryRibs =
        Math.sin(twistedTheta * 5.2 + 0.85) * 0.24 +
        Math.cos(twistedTheta * 8.6 - y * 0.22 + 1.9) * 0.12;
      const roughBark = (ridged2D(twistedTheta * 2.6 + 4.4, y * 0.58 + 1.8, 3) - 0.48) * 0.28;
      const knotBump = (fbm3D(st * 2.2 + 3.1, y * 0.72, ct * 2.2 + 6.4, 3) - 0.5) * 0.22;

      // Root-toe swell where buttress ridges meet and sink organically into the mossy floor
      const ribPositive = Math.max(0, primaryRibs + 0.12);
      const floorContact = 1.0 - smoothstep(-0.1, 1.35, y);
      const rootToeAdvance = floorContact * floorContact * (0.20 + ribPositive * 1.15);

      // Pull radial surface inward toward the clearing on ridges & root toes
      const radialOffset = primaryRibs + roughBark + knotBump;
      const rx = baseRx - radialOffset * 0.75 - rootToeAdvance * 0.55;
      const rz = baseRz - radialOffset * 0.92 - rootToeAdvance * 0.95;

      const x = st * rx;
      const z = -ct * rz;

      positions[ptr] = x;
      positions[ptr + 1] = y;
      positions[ptr + 2] = z;

      uvs[uvPtr] = u * 1.15;
      uvs[uvPtr + 1] = v * 1.15;

      // Chiaroscuro vertex-color mask:
      // - Upper 35% fades organically into quiet sanctuary darkness (preserving negative space around sunbeams)
      // - Lower/mid Chapter-1 root stage (y = 0..3.8) stays receptive to indirect bounce GI with crisp dark crevices
      const ridgeCrest = smoothstep(-0.28, 0.34, radialOffset + rootToeAdvance * 0.45);
      const heightWarp = (fbm2D(x * 0.75 + 5.2, y * 0.38 + 1.4, 2) - 0.5) * 1.15;
      const heightVisibility = 1.0 - smoothstep(1.85, 5.15, y + heightWarp);
      const sideFade = 1.0 - smoothstep(0.35 * Math.PI, 0.55 * Math.PI, Math.abs(theta));

      const distToStage = Math.hypot((x - pool.x) * 0.65, (y - 1.35) * 0.68, (z - (pool.z - 0.55)) * 0.62);
      const bounceReach = Math.exp(-distToStage * distToStage * 0.062);

      const creviceShade = 0.14 + ridgeCrest * 0.86;
      const shade = Math.max(0.0, Math.min(0.98, bounceReach * heightVisibility * sideFade * creviceShade * 1.48));

      // Subtle cool-shadow crevice to warm-umber ridge tint
      colors[ptr] = shade * (0.94 + ridgeCrest * 0.12);
      colors[ptr + 1] = shade * (0.96 + ridgeCrest * 0.04);
      colors[ptr + 2] = shade * (1.02 - ridgeCrest * 0.10);

      ptr += 3;
      uvPtr += 2;
    }
  }

  // Inward-facing winding (+Z toward the clearing & camera: (b - a) x (d - a) = +X x (+X,+Y) = +Z)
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
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Secondary organic gnarled root-buttress rib tucked against the rear-flank corner of the alcove.
 * Adds overlapping 3D depth separation (1px depth creases + subtle parallax during thumb drag)
 * while fading seamlessly into the upper darkness so the silhouette stays restrained.
 */
export function createRootButtressRibGeometry({
  baseX = -1.45,
  baseZ = -1.15,
  topX = -1.95,
  topZ = -2.05,
  height = 4.6,
  baseRadius = 0.46,
  topRadius = 0.24,
  seed = 1.7
} = {}) {
  const segsRadial = 16;
  const segsHeight = 28;
  const pool = HOLLOW_LAYOUT.poolCenter;

  const vertCount = (segsRadial + 1) * (segsHeight + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices = [];

  let ptr = 0;
  let uvPtr = 0;

  for (let iv = 0; iv <= segsHeight; iv++) {
    const v = iv / segsHeight;
    const y = THREE.MathUtils.lerp(-0.55, height, v);

    // Sweeping S-curve climbing out of the floor and tucking back into the shadowed alcove wall
    const ease = smoothstep(0.0, 1.0, v);
    const swayX = Math.sin(v * Math.PI * 1.15 + seed) * 0.22;
    const swayZ = Math.cos(v * Math.PI * 0.9 + seed * 1.4) * 0.14;
    const cx = THREE.MathUtils.lerp(baseX, topX, ease) + swayX;
    const cz = THREE.MathUtils.lerp(baseZ, topZ, ease) + swayZ;

    // Gentle flaring root foot at floor level
    const rootFoot = Math.pow(1.0 - smoothstep(0.0, 0.30, v), 2.0) * 0.26;
    const radius = THREE.MathUtils.lerp(baseRadius, topRadius, ease) + rootFoot;

    for (let iu = 0; iu <= segsRadial; iu++) {
      const u = iu / segsRadial;
      const ang = u * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);

      const barkRough = (ridged2D(ca * 1.8 + seed * 3.1, v * 4.5 + sa * 1.4, 2) - 0.45) * 0.14;
      const r = Math.max(0.08, radius + barkRough);

      const x = cx + ca * r;
      const z = cz + sa * r;

      positions[ptr] = x;
      positions[ptr + 1] = y;
      positions[ptr + 2] = z;

      uvs[uvPtr] = u * 0.65;
      uvs[uvPtr + 1] = v * 1.35;

      // Facing the floor pool gently illuminates the inner side of the root; outer side & top melt into darkness
      const toPoolX = pool.x - x;
      const toPoolZ = pool.z - z;
      const toPoolLen = Math.max(0.001, Math.hypot(toPoolX, toPoolZ));
      const facingPool = Math.max(0, (ca * toPoolX + sa * toPoolZ) / toPoolLen);

      const heightFade = 1.0 - smoothstep(1.65, 4.65, y);
      const distToStage = Math.hypot((x - pool.x) * 0.68, (y - 1.25) * 0.72, (z - (pool.z - 0.45)) * 0.68);
      const bounceReach = Math.exp(-distToStage * distToStage * 0.072);

      const shade = Math.max(
        0.0,
        Math.min(0.98, bounceReach * heightFade * (0.16 + Math.pow(facingPool, 0.72) * 0.98))
      );

      colors[ptr] = shade * 1.02;
      colors[ptr + 1] = shade * 0.99;
      colors[ptr + 2] = shade * 0.94;

      ptr += 3;
      uvPtr += 2;
    }
  }

  // Outward-facing winding (at +Z face ang=PI/2: (d - a) x (b - a) = (-X,+Y) x (-X) = +Z)
  const stride = segsRadial + 1;
  for (let iv = 0; iv < segsHeight; iv++) {
    for (let iu = 0; iu < segsRadial; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
