import * as THREE from 'three';
import { createRng, range, fbm2D } from '../utils/noise.js';
import { createPixelForestMaterial } from '../art/forestMaterial.js';

/**
 * True 3D sculpted ruffled Bracket / Shelf Fungus solid geometry:
 * - Thick woody wood-anchored base tapering to a thin ruffled scalloped growing margin
 * - Convex top cap maps UVs to the concentric annual-ring zone (v: 0.22..0.98)
 * - Concave underside spore-pore face maps UVs to the creamy-ivory pore strip (v: 0.06)
 * - Strictly verified outward triangle winding on both faces!
 */
function buildBracketFungusGeo(radius = 0.42) {
  const radSegs = 6;
  const angSegs = 16;
  const maxAng = Math.PI * 0.54;

  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  // Helper builds either top surface (isTop=true) or bottom spore-pore surface (isTop=false)
  const addSurface = (isTop) => {
    const startVert = positions.length / 3;
    for (let i = 0; i <= radSegs; i++) {
      const rFrac = i / radSegs;
      for (let j = 0; j <= angSegs; j++) {
        const u = j / angSegs;
        const ang = (u * 2.0 - 1.0) * maxAng;

        // Organic slightly irregular scalloped shell contour
        const ruffle = Math.sin(ang * 5.0 + 0.4) * 0.08 + Math.cos(ang * 9.0) * 0.035;
        const edgeR = radius * (0.94 + ruffle * rFrac);
        const r = rFrac * edgeR;

        const x = Math.sin(ang) * r;
        const z = Math.cos(ang) * r * 0.92; // projects outward along +Z

        // Thick rounded root base tapering to thin ruffled shelf edge
        const edgeRippleY = Math.sin(ang * 5.0 + 0.4) * 0.028 * rFrac * radius;
        let y;
        if (isTop) {
          const dome = Math.pow(1.0 - rFrac * 0.88, 1.35) * radius * 0.36;
          const shelfArch = Math.sin(rFrac * Math.PI) * radius * 0.08;
          y = dome + shelfArch + edgeRippleY;
        } else {
          // Slight rounded thickness underneath tapering cleanly to meet top rim at rFrac=1
          const belly = -Math.pow(1.0 - rFrac, 1.25) * radius * 0.26;
          y = belly + edgeRippleY;
        }

        positions.push(x, y, z);

        if (isTop) {
          // Map top cap radially across the concentric ring portion of bracketFungus texture (v = 0.22..0.98)
          uvs.push(u, 0.22 + rFrac * 0.76);
          const ao = 0.72 + rFrac * 0.28;
          colors.push(ao, ao, ao);
        } else {
          // Map bottom pore face cleanly into the creamy-ivory pore strip (v = 0.04..0.12)
          uvs.push(u, 0.04 + rFrac * 0.08);
          const poreAO = 0.68 + rFrac * 0.36;
          colors.push(poreAO * 1.04, poreAO * 1.01, poreAO * 0.92);
        }
      }
    }

    const stride = angSegs + 1;
    for (let i = 0; i < radSegs; i++) {
      for (let j = 0; j < angSegs; j++) {
        const a = startVert + i * stride + j;
        const b = startVert + (i + 1) * stride + j;
        const c = startVert + (i + 1) * stride + (j + 1);
        const d = startVert + i * stride + (j + 1);
        if (isTop) {
          // cross(b-a [+Z], d-a [+X]) = +Y outward!
          indices.push(a, b, d);
          indices.push(b, c, d);
        } else {
          // -Y outward!
          indices.push(a, d, b);
          indices.push(b, d, c);
        }
      }
    }
  };

  addSurface(true);
  addSurface(false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Delicate 3D sculpted miniature woodland umbrella mushroom (Mycena fairy-bonnet):
 * Slender gracefully curved stem emerging outward (+Z) & curving upright (+Y),
 * topped with a tiny translucent fluted bell parasol cap!
 */
function buildUmbrellaMushroomGeo(stemH = 0.34, capR = 0.115) {
  const positions = [];
  const normals = [];
  const colors = [];
  const indices = [];

  // 1. Curved slender stem along a gentle S-curve (emerges from dark bark crevice, turns up!)
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.02),
    new THREE.Vector3(0, stemH * 0.25, stemH * 0.24),
    new THREE.Vector3(0, stemH * 0.65, stemH * 0.28),
    new THREE.Vector3(0, stemH, stemH * 0.22)
  ]);
  const stemSegs = 10;
  const stemRadSegs = 6;
  const frames = stemCurve.computeFrenetFrames(stemSegs, false);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= stemSegs; i++) {
    const t = i / stemSegs;
    stemCurve.getPointAt(t, p);
    const r = THREE.MathUtils.lerp(0.036, 0.024, t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= stemRadSegs; j++) {
      const ang = (j / stemRadSegs) * Math.PI * 2;
      n.set(0, 0, 0).addScaledVector(N, Math.cos(ang)).addScaledVector(B, Math.sin(ang)).normalize();
      positions.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      normals.push(n.x, n.y, n.z);
      // Warm earthy-cream base brightening to pale ivory near the bell cap
      const shade = 0.56 + t * 0.42;
      colors.push(shade * 0.92, shade * 0.96, shade * 0.88);
    }
  }
  const sStride = stemRadSegs + 1;
  for (let i = 0; i < stemSegs; i++) {
    for (let j = 0; j < stemRadSegs; j++) {
      const a = i * sStride + j;
      const b = (i + 1) * sStride + j;
      const c = (i + 1) * sStride + (j + 1);
      const d = i * sStride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  // 2. Translucent fluted bell parasol cap crowning the stem apex
  const capCenter = stemCurve.getPointAt(1.0);
  const capRings = 6;
  const capSegs = 12;
  const capStart = positions.length / 3;

  for (let i = 0; i <= capRings; i++) {
    const t = i / capRings; // 0 apex -> 1 flared bell rim
    const r = Math.sin(t * Math.PI * 0.58) * capR;
    const h = Math.cos(t * Math.PI * 0.56) * capR * 0.92 - capR * 0.22;
    for (let j = 0; j <= capSegs; j++) {
      const ang = (j / capSegs) * Math.PI * 2;
      const flute = 1.0 + Math.sin(ang * 8.0) * 0.045 * t;
      const vx = capCenter.x + Math.cos(ang) * r * flute;
      const vy = capCenter.y + h;
      const vz = capCenter.z + Math.sin(ang) * r * flute;
      positions.push(vx, vy, vz);
      const nx = Math.cos(ang) * 0.7;
      const ny = 1.0 - t * 0.65;
      const nz = Math.sin(ang) * 0.7;
      const nl = Math.hypot(nx, ny, nz) || 1;
      normals.push(nx / nl, ny / nl, nz / nl);

      // Soft translucent porcelain-ivory cap with subtle warm-cream crown & cool dew-white rim
      const rimGlow = 0.86 + t * 0.24;
      colors.push(rimGlow * 0.94, rimGlow * 1.0, rimGlow * 0.94);
    }
  }
  const cStride = capSegs + 1;
  for (let i = 0; i < capRings; i++) {
    for (let j = 0; j < capSegs; j++) {
      const a = capStart + i * cStride + j;
      const b = capStart + (i + 1) * cStride + j;
      const c = capStart + (i + 1) * cStride + (j + 1);
      const d = capStart + i * cStride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Twisted gnarled woody liana geometry with subtle organic helical ridges & endpoint collar flare
 */
function buildTwistedLianaGeometry(curve, baseRadius = 0.075, tubularSegs = 40, radialSegs = 8, seed = 1.0) {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const P = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, P);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    // Slightly thicker woody grip near the anchored ends, slenderer across the hanging loop
    const endGrip = 1.0 + Math.pow(Math.abs(t - 0.5) * 2.0, 3.0) * 0.35;
    const knotWave = 0.92 + fbm2D(t * 9.0 + seed, seed * 1.7, 2) * 0.24;

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      dir.set(0, 0, 0).addScaledVector(N, Math.cos(theta)).addScaledVector(B, Math.sin(theta)).normalize();

      // Subtle helical woody vine twist
      const twistRidge = 0.92 + Math.sin(theta * 2.0 + t * 18.0 + seed) * 0.14;
      const r = baseRadius * endGrip * knotWave * twistRidge;

      positions.push(P.x + dir.x * r, P.y + dir.y * r, P.z + dir.z * r);
      normals.push(dir.x, dir.y, dir.z);
      // Note: uv.x strictly 0..1 along length so catenary wind pins both ends cleanly!
      uvs.push(t, v);

      const shade = 0.65 + (dir.y * 0.5 + 0.5) * 0.35;
      colors.push(shade, shade * 0.96, shade * 0.88);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Gently cupped, hanging pixel heart-shaped vine leaf anchored cleanly at top petiole (y = 0)
 */
function buildVineHeartLeafGeo(width = 0.36, height = 0.42) {
  const geo = new THREE.PlaneGeometry(width, height, 2, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) - height * 0.5; // top petiole at y = 0, hangs to -height
    const t = Math.max(0, Math.min(1, -y / height));
    const z = Math.sin(t * Math.PI * 0.85) * height * 0.16 - Math.abs(x) * 0.12;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Ultra-slender wavy tapered hanging aerial root tendril (anchored at top uv.y = 1, sways at bottom uv.y = 0)
 */
function buildAerialRootGeo(length = 2.4, topRadius = 0.028, seed = 1.0) {
  const segs = 14;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = Math.sin(t * 5.2 + seed) * 0.12 * t + Math.cos(t * 11.0 + seed * 2.1) * 0.04 * t;
    const z = Math.cos(t * 4.4 + seed * 1.4) * 0.1 * t;
    pts.push(new THREE.Vector3(x, -t * length, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const radialSegs = 5;
  const frames = curve.computeFrenetFrames(segs, false);

  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];
  const P = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, P);
    const r = THREE.MathUtils.lerp(topRadius, topRadius * 0.56, Math.pow(t, 0.85));
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const theta = v * Math.PI * 2;
      dir.set(0, 0, 0).addScaledVector(N, Math.cos(theta)).addScaledVector(B, Math.sin(theta)).normalize();
      positions.push(P.x + dir.x * r, P.y + dir.y * r, P.z + dir.z * r);
      // uv.y = 1 at top anchor, 0 at dangling tip -> matches windAxis: 'down'!
      uvs.push(v, 1.0 - t);
      const tipLight = 0.55 + t * 0.45;
      colors.push(tipLight * 0.72, tipLight * 0.76, tipLight * 0.48);
    }
  }
  const stride = radialSegs + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Crafts the shaded-bark fungal & hanging ancient liana layer:
 *   1. Sculpted 3D concentric-ring Woody Bracket Fungi in shingled staircase clusters (5 shaded bark spots)
 *   2. 2 hidden micro-surprise clusters of tiny translucent woodland Umbrella Mushrooms (Mycena)
 *   3. Twisted woody hanging lianas wrapping cleanly around the upper trunk + sparse heart-leaf sprigs
 *   4. Ultra-slender backlit aerial root tendrils swaying gently in the golden Tyndall shafts
 */
export function createLogFungiAndVines(textures, fallenTrees) {
  const group = new THREE.Group();
  group.name = 'LogFungiAndAncientVines';
  const rng = createRng(7318);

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

  function getPoint(logId, t, theta) {
    if (logId === 'upper') {
      return sampleExactTrunkPoint(upperCurve, upperRadius, t, theta, upperTrunkOpts, upperMossConfig);
    }
    return sampleExactTrunkPoint(lowerCurve, lowerRadius, t, theta, lowerTrunkOpts, lowerMossConfig);
  }

  // =========================================================================
  // 1. MATERIALS
  // =========================================================================
  const bracketMat = createPixelForestMaterial({
    map: textures.bracketFungus,
    color: '#fff6e4',
    vertexColors: true,
    dappleStrength: 0.58,
    celSteps: 4.0,
    rimStrength: 0.24
  });

  // Delicate porcelain-ivory translucent Mycena mini mushrooms (subtle soft inner luminosity in dark crevices)
  const umbrellaMat = createPixelForestMaterial({
    color: '#e8f0dc',
    emissive: '#bcdcc6',
    emissiveIntensity: 0.16,
    vertexColors: true,
    subsurface: 0.52,
    dappleStrength: 0.42,
    celSteps: 3.0,
    rimStrength: 0.3
  });

  const lianaCatenaryMat = createPixelForestMaterial({
    map: textures.lianaBark,
    color: '#ccb99e',
    vertexColors: true,
    windStrength: 0.045,
    windSpeed: 0.85,
    windAxis: 'catenary',
    dappleStrength: 0.55,
    celSteps: 3.0,
    rimStrength: 0.2
  });

  const lianaTrailMat = createPixelForestMaterial({
    map: textures.lianaBark,
    color: '#ccb99e',
    vertexColors: true,
    windStrength: 0.055,
    windSpeed: 0.85,
    windAxis: 'catenary',
    dappleStrength: 0.55,
    celSteps: 3.0,
    rimStrength: 0.2
  });

  const heartLeafMat = createPixelForestMaterial({
    map: textures.vineHeartLeaf,
    color: '#f5ffe2',
    emissive: '#35601a',
    emissiveIntensity: 0.2,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    windStrength: 0.065,
    windSpeed: 1.15,
    windAxis: 'down',
    subsurface: 0.82,
    dappleStrength: 0.68,
    celSteps: 4.0,
    rimStrength: 0.34
  });

  const aerialRootMat = createPixelForestMaterial({
    color: '#888a62',
    vertexColors: true,
    windStrength: 0.14,
    windSpeed: 0.95,
    windAxis: 'down',
    subsurface: 0.42,
    dappleStrength: 0.55,
    celSteps: 3.0,
    rimStrength: 0.45
  });

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  // =========================================================================
  // 2. SHINGLED STAIRCASE CLUSTERS OF 3D WOODY BRACKET FUNGI (5 SHADED SPOTS)
  // =========================================================================
  const bracketEntries = [];

  function addBracketStaircase({ logId, tCenter, thetaCenter, tiers = 6, baseScale = 1.0 }) {
    for (let k = 0; k < tiers; k++) {
      // Staircase progression along a damp bark fissure: larger mature shelves lower, smaller rising above!
      const frac = tiers > 1 ? k / (tiers - 1) : 0.5;
      const t = tCenter + (frac - 0.5) * 0.052 + range(rng, -0.008, 0.008);
      const theta = thetaCenter + (frac - 0.5) * 0.34 + range(rng, -0.06, 0.06);
      const s = getPoint(logId, t, theta);

      // Anchor slightly embedded inside bark so there is zero gap at the fungus root!
      const pos = s.barkPos.clone().addScaledVector(s.normal, -0.04);

      // Strictly gravitropic (level horizontal balcony!) facing horizontally outward from the bark!
      const horizOut = new THREE.Vector3(s.normal.x, 0, s.normal.z);
      if (horizOut.lengthSq() < 0.001) horizOut.set(0, 0, 1);
      horizOut.normalize();
      const yaw = Math.atan2(horizOut.x, horizOut.z) + range(rng, -0.28, 0.28);

      // Larger lower shelves, dainty smaller emerging shelves higher up
      const tierSize = THREE.MathUtils.lerp(1.22, 0.46, frac) * baseScale * range(rng, 0.85, 1.15);

      dummy.position.copy(pos);
      dummy.rotation.set(range(rng, -0.06, 0.06), yaw, range(rng, -0.06, 0.06), 'YXZ');
      dummy.scale.set(tierSize * range(rng, 0.9, 1.16), tierSize * range(rng, 0.85, 1.18), tierSize);
      dummy.updateMatrix();

      // Subtle natural warmth variation across rings (rich chestnut-amber to warm cream-ochre)
      colorTmp.set('#e8d4bc').lerp(new THREE.Color('#fff4dc'), range(rng, 0.25, 0.95));
      bracketEntries.push({ matrix: dummy.matrix.clone(), color: colorTmp.clone() });
    }
  }

  // Strictly on shaded bare ancient bark flanks & undersides (never on sunlit moss tops!):
  // #1 Upper Log center-right shaded flank (clearly admired in "2 古树微距" & "1 经典俯视"!)
  addBracketStaircase({ logId: 'upper', tCenter: 0.575, thetaCenter: -0.18, tiers: 7, baseScale: 1.12 });
  // #2 Upper Log raw bare bark flank near the broken right crown
  addBracketStaircase({ logId: 'upper', tCenter: 0.825, thetaCenter: -0.12, tiers: 6, baseScale: 1.04 });
  // #3 Upper Log shaded left-mid flank near the crossing arch
  addBracketStaircase({ logId: 'upper', tCenter: 0.31, thetaCenter: -0.22, tiers: 5, baseScale: 0.92 });
  // #4 Lower Log dramatic bare reddish-brown bark gap (shaded lower flank)
  addBracketStaircase({ logId: 'lower', tCenter: 0.435, thetaCenter: -0.14, tiers: 6, baseScale: 1.05 });
  // #5 Lower Log lower-right damp flank sloping into the ravine
  addBracketStaircase({ logId: 'lower', tCenter: 0.725, thetaCenter: -0.08, tiers: 5, baseScale: 0.95 });

  const bracketGeo = buildBracketFungusGeo(0.46);
  const bracketInst = new THREE.InstancedMesh(bracketGeo, bracketMat, bracketEntries.length);
  bracketInst.castShadow = true;
  bracketInst.receiveShadow = true;
  bracketEntries.forEach((e, i) => {
    bracketInst.setMatrixAt(i, e.matrix);
    bracketInst.setColorAt(i, e.color);
  });
  bracketInst.instanceMatrix.needsUpdate = true;
  if (bracketInst.instanceColor) bracketInst.instanceColor.needsUpdate = true;
  group.add(bracketInst);
  group.userData.bracketInst = bracketInst;

  // =========================================================================
  // 3. TWO HIDDEN MICRO-SURPRISE MINI UMBRELLA MUSHROOM CLUSTERS (MYCENA)
  // =========================================================================
  const umbrellaEntries = [];

  function addMiniUmbrellaCluster({ logId, tCenter, thetaCenter, count = 7, baseScale = 1.0 }) {
    for (let k = 0; k < count; k++) {
      const t = tCenter + range(rng, -0.018, 0.018);
      const theta = thetaCenter + range(rng, -0.16, 0.16);
      const s = getPoint(logId, t, theta);
      const pos = s.barkPos.clone().addScaledVector(s.normal, -0.02);

      const horizOut = new THREE.Vector3(s.normal.x, 0, s.normal.z);
      if (horizOut.lengthSq() < 0.001) horizOut.set(0, 0, 1);
      horizOut.normalize();
      const yaw = Math.atan2(horizOut.x, horizOut.z) + range(rng, -0.55, 0.55);

      const sc = baseScale * range(rng, 0.78, 1.24);
      dummy.position.copy(pos);
      dummy.rotation.set(range(rng, -0.12, 0.14), yaw, range(rng, -0.18, 0.18), 'YXZ');
      dummy.scale.set(sc, sc * range(rng, 0.85, 1.28), sc);
      dummy.updateMatrix();

      colorTmp.set('#e4f0dc').lerp(new THREE.Color('#f9fff4'), range(rng, 0.2, 0.95));
      umbrellaEntries.push({ matrix: dummy.matrix.clone(), color: colorTmp.clone() });
    }
  }

  // Surprise #1: tucked right beneath the dark underside crevice below Cluster #1 on Upper Log!
  addMiniUmbrellaCluster({ logId: 'upper', tCenter: 0.59, thetaCenter: -0.46, count: 7, baseScale: 1.02 });
  // Surprise #2: tucked deeper inside the damp shaded underside root nook of Lower Log!
  addMiniUmbrellaCluster({ logId: 'lower', tCenter: 0.395, thetaCenter: -0.56, count: 6, baseScale: 0.96 });
  // Surprise #3: tiny hidden twilight cluster nestled beneath Upper Log's right arch below Cluster #2!
  addMiniUmbrellaCluster({ logId: 'upper', tCenter: 0.805, thetaCenter: -0.42, count: 5, baseScale: 0.9 });

  const umbrellaGeo = buildUmbrellaMushroomGeo(0.42, 0.165);
  const umbrellaInst = new THREE.InstancedMesh(umbrellaGeo, umbrellaMat, umbrellaEntries.length);
  umbrellaInst.castShadow = true;
  umbrellaEntries.forEach((e, i) => {
    umbrellaInst.setMatrixAt(i, e.matrix);
    umbrellaInst.setColorAt(i, e.color);
  });
  umbrellaInst.instanceMatrix.needsUpdate = true;
  if (umbrellaInst.instanceColor) umbrellaInst.instanceColor.needsUpdate = true;
  group.add(umbrellaInst);

  // Localized bioluminescent PointLights at the 3 Mycena crevices (completely off by day,
  // casting soft moon-ivory/pale-jade pools onto nearby damp bark at night so vivid cyan stays exclusive to Lunar Moths!)
  const fungiGlowSpots = [
    { pt: getPoint('upper', 0.59, -0.46), baseInt: 2.5, radius: 6.0, phase: 0.2 },
    { pt: getPoint('lower', 0.395, -0.56), baseInt: 2.1, radius: 5.2, phase: 2.1 },
    { pt: getPoint('upper', 0.805, -0.42), baseInt: 1.9, radius: 5.0, phase: 4.0 }
  ];
  const fungiGlowLights = fungiGlowSpots.map((spot) => {
    const light = new THREE.PointLight('#a4d6be', 0.0, spot.radius, 1.45);
    light.position.copy(spot.pt.barkPos).addScaledVector(spot.pt.normal, 0.38);
    group.add(light);
    return { light, baseInt: spot.baseInt, phase: spot.phase };
  });

  const dayEmissive = new THREE.Color('#bcdcc6');
  const nightEmissive = new THREE.Color('#9ad0b8');
  const dayBaseCol = new THREE.Color('#e8f0dc');
  const nightBaseCol = new THREE.Color('#e4f2e8');

  group.userData.updateFungiGlow = (glowLevel, elapsed) => {
    const g = Math.max(0, glowLevel);
    const blend = Math.min(1, g);
    const breath = 0.88 + 0.12 * Math.sin(elapsed * 1.15);

    umbrellaMat.emissive.copy(dayEmissive).lerp(nightEmissive, blend);
    umbrellaMat.color.copy(dayBaseCol).lerp(nightBaseCol, blend * 0.75);
    umbrellaMat.emissiveIntensity = 0.14 + g * 0.78 * breath;

    for (let i = 0; i < fungiGlowLights.length; i++) {
      const item = fungiGlowLights[i];
      const localPulse = 0.86 + 0.14 * Math.sin(elapsed * 1.25 + item.phase);
      item.light.intensity = g * item.baseInt * 0.8 * localPulse;
    }
  };

  // =========================================================================
  // 4. WRAPPING WOODY ANCIENT LIANAS + SPARSE PIXEL HEART-LEAF SPRIGS
  // =========================================================================
  const heartLeafEntries = [];

  function scatterLeavesAlongCurve(curve, uStart, uEnd, nodeCount, scaleRange = [0.75, 1.25]) {
    for (let i = 0; i < nodeCount; i++) {
      const u = THREE.MathUtils.lerp(uStart, uEnd, (i + range(rng, 0.15, 0.85)) / nodeCount);
      const pt = curve.getPointAt(u);
      const tan = curve.getTangentAt(u).normalize();
      const leafPair = rng() > 0.42 ? 2 : 1;

      for (let p = 0; p < leafPair; p++) {
        const sideSign = p === 0 ? (i % 2 === 0 ? 1 : -1) : -(i % 2 === 0 ? 1 : -1);
        const sc = range(rng, scaleRange[0], scaleRange[1]);

        dummy.position.copy(pt).add(
          new THREE.Vector3(range(rng, -0.05, 0.05), range(rng, -0.04, 0.04), range(rng, -0.05, 0.05))
        );
        // Let heart leaves hang naturally outward & downward from the vine node
        const baseYaw = Math.atan2(tan.x, tan.z) + sideSign * range(rng, 0.7, 1.7);
        dummy.rotation.set(range(rng, 0.15, 0.55), baseYaw, sideSign * range(rng, 0.15, 0.48), 'YXZ');
        dummy.scale.set(sc * range(rng, 0.88, 1.15), sc * range(rng, 0.9, 1.18), sc);
        dummy.updateMatrix();

        colorTmp.set('#447c30').lerp(new THREE.Color('#a6d94f'), range(rng, 0.18, 0.88));
        heartLeafEntries.push({ matrix: dummy.matrix.clone(), color: colorTmp.clone() });
      }
    }
  }

  /**
   * Builds a woody liana that organically wraps halfway around Upper Log at both ends
   * before dropping smoothly into an asymmetric hanging catenary loop!
   */
  function addWrappingArchLiana({
    t1,
    t2,
    sag = 2.2,
    radius = 0.075,
    zShift = 0.25,
    skew = 0.55,
    leafNodes = 9,
    seed = 1.0
  }) {
    // Wrap entry points gripping Upper Log bark cleanly from shoulder down under the belly
    const pWrap1A = getPoint('upper', t1 - 0.015, Math.PI * 0.5 - 0.85).barkPos.add(new THREE.Vector3(0, 0, 0.03));
    const pWrap1B = getPoint('upper', t1, -0.25).barkPos.add(new THREE.Vector3(0, 0, 0.06));
    const pDrop1 = getPoint('upper', t1 + 0.018, -Math.PI * 0.46).barkPos.add(new THREE.Vector3(0, -0.08, zShift * 0.45));

    // Wrap exit points gripping Upper Log bark back up on the right side
    const pDrop2 = getPoint('upper', t2 - 0.018, -Math.PI * 0.44).barkPos.add(new THREE.Vector3(0, -0.08, zShift * 0.45));
    const pWrap2B = getPoint('upper', t2, -0.22).barkPos.add(new THREE.Vector3(0, 0, 0.06));
    const pWrap2A = getPoint('upper', t2 + 0.015, Math.PI * 0.5 - 0.9).barkPos.add(new THREE.Vector3(0, 0, 0.03));

    // Asymmetric hanging catenary belly points
    const mid1 = pDrop1.clone().lerp(pDrop2, skew * 0.55);
    mid1.y -= sag * 0.82;
    mid1.z += zShift;

    const midLow = pDrop1.clone().lerp(pDrop2, skew);
    midLow.y -= sag;
    midLow.z += zShift * 1.15;

    const mid2 = pDrop1.clone().lerp(pDrop2, skew + (1.0 - skew) * 0.48);
    mid2.y -= sag * 0.72;
    mid2.z += zShift * 0.85;

    const curve = new THREE.CatmullRomCurve3([
      pWrap1A,
      pWrap1B,
      pDrop1,
      mid1,
      midLow,
      mid2,
      pDrop2,
      pWrap2B,
      pWrap2A
    ]);

    const mesh = new THREE.Mesh(buildTwistedLianaGeometry(curve, radius, 46, 8, seed), lianaCatenaryMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    scatterLeavesAlongCurve(curve, 0.22, 0.78, leafNodes, [0.78, 1.24]);
    return curve;
  }

  // 1. Primary Wide Right-Arch Hanging Liana (iconic bg-02 right-arch sweeping loop!)
  const mainRightLiana = addWrappingArchLiana({
    t1: 0.615,
    t2: 0.865,
    sag: 2.55,
    radius: 0.088,
    zShift: 0.38,
    skew: 0.58,
    leafNodes: 10,
    seed: 1.4
  });

  // 2. Nested Secondary Inner Right-Arch Liana (layered double-loop depth!)
  const innerRightLiana = addWrappingArchLiana({
    t1: 0.685,
    t2: 0.925,
    sag: 1.75,
    radius: 0.062,
    zShift: -0.28,
    skew: 0.46,
    leafNodes: 7,
    seed: 5.2
  });

  // 3. Subtle Mid-Arch Shadow Loop tucked slightly behind the sunlit center (keeps sunbeam space clear!)
  addWrappingArchLiana({
    t1: 0.34,
    t2: 0.54,
    sag: 1.38,
    radius: 0.056,
    zShift: -0.52,
    skew: 0.52,
    leafNodes: 6,
    seed: 9.7
  });

  // 4. Bridging Trailing Liana: wraps Upper Log (t = 0.77) and drapes smoothly down toward Lower Log / ravine!
  const bWrap1 = getPoint('upper', 0.758, Math.PI * 0.5 - 0.85).barkPos.add(new THREE.Vector3(0, 0, 0.04));
  const bWrap2 = getPoint('upper', 0.775, -0.35).barkPos.add(new THREE.Vector3(0, -0.05, 0.14));
  const bTarget = getPoint('lower', 0.775, Math.PI * 0.5 + 0.55).barkPos.add(new THREE.Vector3(-0.3, -0.35, -0.9));
  const bMid1 = bWrap2.clone().lerp(bTarget, 0.38).add(new THREE.Vector3(0.45, -0.85, -0.35));
  const bMid2 = bWrap2.clone().lerp(bTarget, 0.74).add(new THREE.Vector3(-0.25, -0.65, -0.15));

  const bridgeCurve = new THREE.CatmullRomCurve3([bWrap1, bWrap2, bMid1, bMid2, bTarget]);
  const bridgeMesh = new THREE.Mesh(buildTwistedLianaGeometry(bridgeCurve, 0.068, 38, 7, 13.8), lianaTrailMat);
  bridgeMesh.castShadow = true;
  bridgeMesh.receiveShadow = true;
  group.add(bridgeMesh);
  scatterLeavesAlongCurve(bridgeCurve, 0.2, 0.82, 8, [0.72, 1.15]);

  // Build single InstancedMesh for all heart-shaped trailing vine leaves
  const heartLeafGeo = buildVineHeartLeafGeo(0.46, 0.54);
  const heartLeafInst = new THREE.InstancedMesh(heartLeafGeo, heartLeafMat, heartLeafEntries.length);
  heartLeafInst.castShadow = true;
  heartLeafInst.receiveShadow = true;
  heartLeafEntries.forEach((e, i) => {
    heartLeafInst.setMatrixAt(i, e.matrix);
    heartLeafInst.setColorAt(i, e.color);
  });
  heartLeafInst.instanceMatrix.needsUpdate = true;
  if (heartLeafInst.instanceColor) heartLeafInst.instanceColor.needsUpdate = true;
  group.add(heartLeafInst);

  // =========================================================================
  // 5. DELICATE BACKLIT AERIAL ROOT TENDRILS (SLENDER RAINFOREST FILAMENTS)
  // =========================================================================
  const rootAnchors = [
    // Hanging gracefully beneath Upper Log's high right canyon arch into sunlit air
    // Radii >= 0.048 ensure continuous crisp pixel-art strands without sub-pixel dashed breaks
    { pos: getPoint('upper', 0.655, -Math.PI * 0.45).barkPos, len: 2.85, rad: 0.056 },
    { pos: getPoint('upper', 0.685, -Math.PI * 0.52).barkPos, len: 2.15, rad: 0.05 },
    { pos: getPoint('upper', 0.735, -Math.PI * 0.42).barkPos, len: 3.35, rad: 0.058 },
    { pos: getPoint('upper', 0.765, -Math.PI * 0.58).barkPos, len: 2.4, rad: 0.05 },
    { pos: getPoint('upper', 0.805, -Math.PI * 0.46).barkPos, len: 3.1, rad: 0.054 },
    { pos: getPoint('upper', 0.84, -Math.PI * 0.54).barkPos, len: 2.25, rad: 0.05 },
    { pos: getPoint('upper', 0.885, -Math.PI * 0.48).barkPos, len: 2.65, rad: 0.052 },
    // Delicate fine threads dripping from the lowest curves of the hanging right lianas!
    { pos: mainRightLiana.getPointAt(0.42), len: 1.65, rad: 0.048 },
    { pos: mainRightLiana.getPointAt(0.56), len: 2.1, rad: 0.05 },
    { pos: mainRightLiana.getPointAt(0.67), len: 1.45, rad: 0.048 },
    { pos: innerRightLiana.getPointAt(0.5), len: 1.85, rad: 0.048 },
    // 2 sparse backlit threads dipping beneath Upper Log's sunlit belly to catch golden Tyndall rim light
    { pos: getPoint('upper', 0.46, -Math.PI * 0.55).barkPos, len: 1.95, rad: 0.05 },
    { pos: getPoint('upper', 0.515, -Math.PI * 0.48).barkPos, len: 1.55, rad: 0.048 }
  ];

  rootAnchors.forEach((a, idx) => {
    const rGeo = buildAerialRootGeo(a.len, a.rad, idx * 2.7 + 1.3);
    const rMesh = new THREE.Mesh(rGeo, aerialRootMat);
    rMesh.position.copy(a.pos).add(new THREE.Vector3(0, 0.05, 0));
    rMesh.castShadow = false;
    group.add(rMesh);
  });

  return group;
}
