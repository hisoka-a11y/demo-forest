import * as THREE from 'three';
import { fbm2D, ridged2D } from '../../utils/noise.js';

/**
 * Ultra-subtle upper hollow crevice overhang ("Prospect-Refuge" implied shelter ceiling).
 *
 * Design principles:
 * - Lives in `worldScene` (low-res NearestFilter pixel grid, depthWrite = true) positioned just in
 *   front of the overhead beam depth (~z = +0.50, inside the focal band CoC = 0) so the dark
 *   silhouette stays pixel-crisp, never blurs into grey fog, and naturally depth-occludes outer
 *   stray beam mist via `skylightBeam`'s softOcc check.
 * - Boldly asymmetric, craggy overhanging brows (one primary gnarled upper-right overhang framing
 *   the secondary ray without slicing it off; one small, high, stepped upper-left brow — zero
 *   symmetric "stage curtains").
 * - ~95% of the silhouette mass AND ~65% of the edge output pure `vec3(0.0)`, merging seamlessly
 *   into the Step-1 Bayer-dithered darkness shroud. Only 2-3 protruding, beam-facing underside
 *   facets closest to the light shafts catch quiet, chunky 2-4px Bayer-dithered skylight flecks
 *   (no continuous 1px dotted wireframe outline, no glowing screen borders, strictly below stage
 *   brightness and Bloom threshold).
 */
function buildCreviceApronGeometry({
  lipPoints,
  topY = 7.6,
  seed = 1.3,
  segsU = 84,
  segsV = 18,
  beamSide = -1 // -1 for right overhang (beam is to its -X left), +1 for left overhang (beam is to its +X right)
}) {
  const curve = new THREE.CatmullRomCurve3(
    lipPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
  );

  // Pre-sample sculpted lip points so we can compute exact 2D lip tangents & beam-facing underside normals
  const lipSampled = [];
  const pt = new THREE.Vector3();
  for (let iu = 0; iu <= segsU; iu++) {
    const u = iu / segsU;
    curve.getPointAt(u, pt);
    // Chunky, organic gnarled brow undulations (3-6 low-res pixels of real craggy silhouette shape)
    const gnarledSwell =
      Math.sin(pt.x * 4.2 + seed) * 0.11 +
      Math.cos(pt.x * 8.6 - seed * 1.4) * 0.055;
    const barkNotch = (ridged2D(pt.x * 2.6 + seed * 3.1, seed * 1.7 + 0.5, 2) - 0.50) * 0.14;
    const fineJag = (fbm2D(pt.x * 6.4 + seed * 5.3, seed * 2.4, 2) - 0.50) * 0.065;
    lipSampled.push(new THREE.Vector3(pt.x, pt.y + gnarledSwell + barkNotch + fineJag, pt.z));
  }

  const stride = segsU + 1;
  const vertCount = stride * (segsV + 1);
  const positions = new Float32Array(vertCount * 3);
  const edgeDists = new Float32Array(vertCount);
  const facetCatches = new Float32Array(vertCount);
  const indices = [];

  // Direction pointing from the overhang lip toward the incoming skylight shaft
  const toBeam2D = new THREE.Vector2(beamSide * 0.78, -0.62).normalize();
  const tang2D = new THREE.Vector2();
  const lipNormal2D = new THREE.Vector2();

  for (let iu = 0; iu <= segsU; iu++) {
    const curr = lipSampled[iu];
    const prev = lipSampled[Math.max(0, iu - 1)];
    const next = lipSampled[Math.min(segsU, iu + 1)];

    // Since lipPoints run left -> right (+X), rotating tangent (tx, ty) 90° CW gives outward-downward normal (ty, -tx)
    tang2D.set(next.x - prev.x, next.y - prev.y).normalize();
    lipNormal2D.set(tang2D.y, -tang2D.x).normalize();

    // Protruding lobes curve lower than neighbors -> stronger grazing catch; recessed clefts curve higher -> shadowed
    const localArch = (prev.y + next.y) * 0.5 - curr.y; // > 0 on downward-protruding gnarled knobs
    const knobBoost = THREE.MathUtils.clamp(0.50 + localArch * 14.0, 0.0, 1.0);
    const beamFacing = THREE.MathUtils.clamp((lipNormal2D.dot(toBeam2D) - 0.10) / 0.78, 0.0, 1.0);
    // Clumped organic patch modulation ensures broken natural light catches instead of an unbroken border stroke
    const clumpMask = THREE.MathUtils.smoothstep(
      fbm2D(curr.x * 2.15 + seed * 4.1, curr.y * 1.4 + seed, 2),
      0.34,
      0.74
    );
    const lipCatch = THREE.MathUtils.clamp(
      Math.pow(beamFacing, 1.35) * (0.38 + 0.62 * knobBoost) * (0.28 + 0.72 * clumpMask),
      0.0,
      1.0
    );

    const spanY = Math.max(1.2, topY - curr.y);

    for (let iv = 0; iv <= segsV; iv++) {
      const tv = iv / segsV;
      const riseCurve = Math.pow(tv, 1.85);
      const distFromLip = riseCurve * spanY;
      const y = curr.y + distFromLip;

      // Subtle rolled 3D bevel right along the underside lip (~0.18m)
      const lipTuck = Math.exp(-distFromLip * 5.8) * -0.10;
      const z = curr.z + lipTuck;

      const idx = iv * stride + iu;
      positions[idx * 3] = curr.x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      edgeDists[idx] = distFromLip;
      facetCatches[idx] = lipCatch;
    }
  }

  // lipPoints are ordered left -> right (+X), iv goes bottom -> top (+Y), so (b-a) x (c-a) = +Z (toward camera)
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
  geo.setAttribute('aEdgeDist', new THREE.BufferAttribute(edgeDists, 1));
  geo.setAttribute('aFacetCatch', new THREE.BufferAttribute(facetCatches, 1));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createCanopyCrevice() {
  const group = new THREE.Group();
  group.name = 'CanopyCreviceOverhang';

  const uniforms = {
    uRimWarmColor: { value: new THREE.Color('#c8d2ae') },
    uRimCoolColor: { value: new THREE.Color('#4c6454') },
    uRimIntensity: { value: 0.145 },
    uBeamOrigin: { value: new THREE.Vector3(-0.78, 7.9, -0.82) },
    uBeamDir: { value: new THREE.Vector3(0.11, -0.98, 0.11).normalize() },
    uBeamBundleHalfW: { value: 0.72 },
    uBreath: { value: 1.0 }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
    vertexShader: `
      attribute float aEdgeDist;
      attribute float aFacetCatch;
      varying vec3 vWorldPos;
      varying float vEdgeDist;
      varying float vFacetCatch;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vEdgeDist = aEdgeDist;
        vFacetCatch = aFacetCatch;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uRimWarmColor;
      uniform vec3 uRimCoolColor;
      uniform float uRimIntensity;
      uniform vec3 uBeamOrigin;
      uniform vec3 uBeamDir;
      uniform float uBeamBundleHalfW;
      uniform float uBreath;

      varying vec3 vWorldPos;
      varying float vEdgeDist;
      varying float vFacetCatch;

      float bayer2(vec2 a) {
        a = floor(a);
        return fract(dot(a, vec2(0.5, a.y * 0.75)));
      }
      float bayer4(vec2 a) {
        return bayer2(0.5 * a) * 0.25 + bayer2(a);
      }

      void main() {
        // Pure zero silhouette mass away from the lip -> melts 100% seamlessly into the Step-1 darkness shroud
        if (vEdgeDist > 0.22) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }

        // Tight lateral proximity to the active skylight bundle so outer screen borders stay pure shadow
        vec3 toFrag = vWorldPos - uBeamOrigin;
        float along = dot(toFrag, uBeamDir);
        vec3 closestOnAxis = uBeamOrigin + uBeamDir * along;
        float lateralDist = abs(vWorldPos.x - closestOnAxis.x);
        float outsideBundle = max(0.0, lateralDist - uBeamBundleHalfW);
        float beamProx = exp(-(outsideBundle * outsideBundle) / (0.36 * 0.36));

        // Keep grazing light away from extreme screen margins (|x| > 1.32) and low flanks
        float marginFade = 1.0 - smoothstep(1.05, 1.48, abs(vWorldPos.x));
        float heightFocus = smoothstep(3.55, 4.45, vWorldPos.y);
        float lightReach = beamProx * marginFade * heightFocus * vFacetCatch;

        // World-space blocky pixel bark-grain breaks up edges into chunky pixel clusters (never a 1px wire)
        vec2 chunkCoord = floor(vWorldPos.xy * 11.5);
        float chunkNoise = fract(sin(dot(chunkCoord, vec2(12.9898, 78.233))) * 43758.5453);
        float patchGate = smoothstep(0.16, 0.78, lightReach * (0.72 + 0.48 * chunkNoise));

        if (patchGate < 0.04) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }

        // Chunky 2-4px painterly grazing shelf (0.0m -> 0.16m) stepped cleanly with 4x4 Bayer dithering
        float shelfDepth = mix(0.065, 0.165, patchGate);
        float falloff = clamp(1.0 - vEdgeDist / shelfDepth, 0.0, 1.0);
        float field = pow(falloff, 1.35) * patchGate;

        // Quantize into 2 muted painterly shadow-rim tiers via 4x4 Bayer dither (zero smooth grey gradient)
        float bayer = bayer4(gl_FragCoord.xy) + 0.03125;
        float v = field * 2.3;
        float band = floor(v);
        float stepped = clamp((band + step(bayer, v - band)) / 2.3, 0.0, 1.0);

        if (stepped < 0.05) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }

        // Warm tint strictly on the innermost 1-2px crest flecks; outer stepped pixels stay cool & hushed
        float warmT = smoothstep(0.52, 0.92, stepped) * smoothstep(0.075, 0.015, vEdgeDist);
        vec3 col = mix(uRimCoolColor, uRimWarmColor, warmT);
        col *= stepped * uRimIntensity * uBreath;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  // 1. Primary asymmetric upper-right gnarled overhang:
  //    Tucks behind/beside the secondary right sunbeam (x ~ +0.65 at top) with natural stepped root/bark
  //    lobes jutting in around top 4%..22% on the right — breaks horizontal symmetry without slicing the beam.
  const rightArchGeo = buildCreviceApronGeometry({
    lipPoints: [
      [0.62, 5.42, 0.42],  // rises cleanly off top edge just right of the secondary ray core
      [0.84, 4.94, 0.50],  // upper-inner gnarled brow kissing the right side of the secondary ray
      [1.04, 4.58, 0.55],  // protruding dark brow lobe
      [1.24, 4.38, 0.48],  // recessed organic cleft
      [1.42, 3.84, 0.46],  // bold overhanging lower-right shoulder jutting into upper-right dark void
      [1.70, 3.64, 0.32],  // gnarled step
      [2.08, 3.18, 0.04],  // sweeps cleanly off right frame border
      [3.60, 2.90, -0.35]
    ],
    topY: 7.6,
    seed: 1.85,
    beamSide: -1
  });

  // 2. Small, high, non-curtain upper-left dark brow spur:
  //    Stays strictly high (top 0%..8%) and horizontal-stepped rather than a concave mirror of the right side.
  const leftLipGeo = buildCreviceApronGeometry({
    lipPoints: [
      [-3.55, 4.35, -0.25],
      [-2.05, 4.46, 0.16],
      [-1.56, 4.62, 0.44],
      [-1.30, 4.54, 0.50], // subtle gnarled dip well inside left margin
      [-1.06, 4.82, 0.48], // stepped cleft
      [-0.86, 4.88, 0.52], // small inner spur closest to hero sunbeam left edge
      [-0.68, 5.42, 0.42]  // exits off top edge well clear of hero sunbeam
    ],
    topY: 7.6,
    seed: 4.75,
    beamSide: 1
  });

  const rightArchMesh = new THREE.Mesh(rightArchGeo, mat);
  rightArchMesh.name = 'CanopyCreviceRightArch';
  rightArchMesh.frustumCulled = false;
  group.add(rightArchMesh);

  const leftLipMesh = new THREE.Mesh(leftLipGeo, mat);
  leftLipMesh.name = 'CanopyCreviceLeftLip';
  leftLipMesh.frustumCulled = false;
  group.add(leftLipMesh);

  function setBeamAxis(origin, dir, beamWidth = 1.7) {
    uniforms.uBeamOrigin.value.copy(origin);
    uniforms.uBeamDir.value.copy(dir).normalize();
    uniforms.uBeamBundleHalfW.value = THREE.MathUtils.clamp(0.42 * beamWidth, 0.30, 1.05);
  }

  function setMood({ rimWarm, rimCool, rimIntensity }) {
    if (rimWarm) uniforms.uRimWarmColor.value.set(rimWarm);
    if (rimCool) uniforms.uRimCoolColor.value.set(rimCool);
    if (typeof rimIntensity === 'number') uniforms.uRimIntensity.value = rimIntensity;
  }

  function setVisible(visible) {
    group.visible = Boolean(visible);
  }

  function dispose() {
    rightArchGeo.dispose();
    leftLipGeo.dispose();
    mat.dispose();
  }

  return {
    group,
    uniforms,
    setBeamAxis,
    setMood,
    setVisible,
    dispose
  };
}
