import * as THREE from 'three';
import { createRng, range, ridged2D } from '../utils/noise.js';
import { createPixelForestMaterial, forestUniforms } from '../art/forestMaterial.js';
import { getForestGroundHeight } from './forestTerrain.js';

/**
 * Builds an arched, slightly cupped 3D fern frond geometry (reused for instanced forest ferns)
 */
function buildFernFrondGeo(length = 1.85, width = 0.96, arch = 0.45) {
  const geo = new THREE.PlaneGeometry(width, length, 2, 6);
  const pos = geo.attributes.position;
  const normals = new Float32Array(pos.count * 3);
  const nTmp = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i) + length * 0.5;
    const t = Math.max(0, Math.min(1, y / length));
    const droopZ = Math.pow(t, 1.55) * length * arch;
    const archY = Math.sin(t * Math.PI * 0.78) * length * 0.85;
    const cup = Math.abs(x) * 0.14 * (1 - t * 0.35);
    const vy = archY + cup;
    pos.setXYZ(i, x, vy, droopZ);

    // Base-anchored upward dome normal (t3ssel8r ground-foliage grounding): blends whole
    // ground fern rosette smoothly with the quiet forest floor without card-angle shimmer
    nTmp.set(x * 0.22, vy + length * 0.65, droopZ * 0.42).normalize();
    normals[i * 3] = nTmp.x;
    normals[i * 3 + 1] = nTmp.y;
    normals[i * 3 + 2] = nTmp.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geo;
}

/**
 * Builds a single buttressed primordial giant tree trunk geometry (with flared roots and bark ridges)
 */
function buildGiantTreeTrunkGeo(height = 28, baseRadius = 1.8, seed = 1.0) {
  const radialSegs = 16;
  const heightSegs = 18;
  const geo = new THREE.CylinderGeometry(baseRadius * 0.56, baseRadius, height, radialSegs, heightSegs, true);
  geo.translate(0, height * 0.5, 0);

  const pos = geo.attributes.position;
  const cols = [];

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = y / height;
    const ang = Math.atan2(z, x);

    // Flared primordial buttress roots near base (integer frequency 3.0 -> seamless at +/-PI!)
    const buttress = Math.pow(Math.max(0, 1.0 - t * 3.8), 2.3) * (0.42 + 0.58 * Math.pow(Math.sin(ang * 3.0 + seed) * 0.5 + 0.5, 1.8));
    // Vertical bark fluting
    const flute = (ridged2D(Math.cos(ang) * 2.2 + seed, Math.sin(ang) * 2.2 + t * 3.5, 2) - 0.5) * 0.2;
    // Slight organic sway/lean in trunk
    const bendX = Math.sin(t * 2.1 + seed) * 0.85 * t;
    const bendZ = Math.cos(t * 1.8 + seed * 1.3) * 0.75 * t;

    const scaleR = 1.0 + buttress + flute;
    x = x * scaleR + bendX;
    z = z * scaleR + bendZ;
    pos.setXYZ(i, x, y, z);

    // Subtle mossy dark green base blending into weathered warm ancient brown higher up
    const mossBase = Math.max(0, 1.0 - t * 4.5);
    const shade = 0.62 + t * 0.32;
    cols.push(
      THREE.MathUtils.lerp(shade * 0.92, 0.42, mossBase * 0.65),
      THREE.MathUtils.lerp(shade * 0.82, 0.58, mossBase * 0.65),
      THREE.MathUtils.lerp(shade * 0.72, 0.36, mossBase * 0.65)
    );
  }

  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a crossed foliage card cluster (3 intersecting tilted quads) for volumetric pixel canopy crowns
 */
function buildFoliageClusterGeo(size = 3.2) {
  const geometries = [];
  const angles = [
    [0, 0, 0],
    [0.24, Math.PI / 3, 0.15],
    [-0.22, -Math.PI / 3, -0.14],
    [Math.PI * 0.38, 0.4, 0]
  ];
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vertOffset = 0;

  for (const [rx, ry, rz] of angles) {
    const p = new THREE.PlaneGeometry(size, size);
    p.rotateX(rx);
    p.rotateY(ry);
    p.rotateZ(rz);
    const pos = p.attributes.position;
    const nor = p.attributes.normal;
    const uv = p.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      // Spherical-ish upward-biased normals so pixel canopy lights up like cohesive clouds of leaves!
      const n = new THREE.Vector3(pos.getX(i), pos.getY(i) + size * 0.38, pos.getZ(i)).normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push(uv.getX(i), uv.getY(i));
    }
    const idx = p.index;
    for (let i = 0; i < idx.count; i++) {
      indices.push(idx.getX(i) + vertOffset);
    }
    vertOffset += pos.count;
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
 * Creates a primordial sunlit misty forest sky dome behind the distant forest canopy
 * with subtle crisp pixel-art stars peeking through the tree crowns at night & midnight.
 */
export function createForestSkyDome() {
  const skyGeo = new THREE.SphereGeometry(95, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: forestUniforms.uTime,
      uSunDir: forestUniforms.uSunDir,
      uLowColor: forestUniforms.uFogLowColor,
      uMidColor: forestUniforms.uFogHighColor,
      uSunColor: forestUniforms.uFogSunColor,
      uStarStrength: forestUniforms.uStarStrength,
      uCelestialPresence: forestUniforms.uCelestialPresence
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uLowColor;
      uniform vec3 uMidColor;
      uniform vec3 uSunColor;
      uniform float uStarStrength;
      uniform float uCelestialPresence;
      varying vec3 vWorldDir;

      float starHash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = smoothstep(-0.08, 0.55, d.y);
        vec3 col = mix(uLowColor * 0.85, uMidColor * 1.15, h);
        vec3 sunN = normalize(uSunDir);
        float sunGlow = pow(max(0.0, dot(d, sunN)), 3.0) * uCelestialPresence;
        float sunCore = pow(max(0.0, dot(d, sunN)), 16.0) * uCelestialPresence;
        col = mix(col, uSunColor * 1.25, sunGlow * 0.65);
        col += mix(vec3(1.15, 1.12, 0.85), uSunColor * 1.35, clamp(uStarStrength, 0.0, 1.0)) * sunCore * (0.7 - uStarStrength * 0.25);

        // Crisp quantized pixel-art stars peeking through upper canopy openings at night & midnight
        if (uStarStrength > 0.005 && d.y > -0.06) {
          float az = atan(d.x, d.z);
          float el = asin(clamp(d.y, -1.0, 1.0));
          vec2 starGrid = vec2(az * 46.0, el * 46.0);
          vec2 cell = floor(starGrid);
          vec2 local = fract(starGrid);
          float rnd = starHash(cell);

          if (rnd > 0.956) {
            // Keep stars razor-sharp 1-pixel gems centered cleanly inside the grid cell
            vec2 center = vec2(0.3 + starHash(cell + 17.1) * 0.4, 0.3 + starHash(cell + 31.7) * 0.4);
            float dist = length(local - center);
            float starSize = rnd > 0.990 ? 0.28 : 0.20;
            float dotMask = step(dist, starSize);
            float twinkle = 0.55 + 0.45 * sin(uTime * (1.2 + rnd * 2.4) + rnd * 62.83);
            float elevMask = smoothstep(-0.06, 0.14, d.y);
            // Soft cool silver-white, pale moon-blue, and rare warm starlight tints
            float hueSeed = starHash(cell + 53.9);
            vec3 starCol = hueSeed > 0.82
              ? vec3(1.0, 0.94, 0.78)
              : hueSeed > 0.35
                ? vec3(0.84, 0.95, 1.05)
                : vec3(0.72, 0.92, 1.15);
            float bright = (rnd > 0.990 ? 1.55 : 0.95) * dotMask * twinkle * elevMask * uStarStrength;
            col += starCol * bright;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.name = 'PrimordialSkyDome';
  return mesh;
}

/**
 * Builds:
 * 1. Background primordial giant trees & misty forest sea ("远景林海")
 * 2. Lush woodland ferns & undergrowth carpeting the forest floor and sunlit hollow
 * 3. Near-camera foreground framing branches, overhanging leafy twigs & mossy ferns ("前景苔藓植被与树枝遮挡")
 */
export function createForestCanopyAndFlora(textures) {
  const group = new THREE.Group();
  group.name = 'PrimordialForestCanopyAndFlora';
  const rng = createRng(8042);

  // Materials
  const giantBarkMat = createPixelForestMaterial({
    map: textures.bark,
    color: '#a89c8e',
    vertexColors: true,
    dappleStrength: 0.36,
    celSteps: 4.0,
    rimStrength: 0.08,
    cameraFadeDist: 7.5
  });

  const canopyMat = createPixelForestMaterial({
    map: textures.canopy,
    color: '#a2bc94',
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    windStrength: 0.14,
    windSpeed: 0.9,
    subsurface: 0.32,
    dappleStrength: 0.44,
    celSteps: 4.0,
    rimStrength: 0.08,
    cameraFadeDist: 7.5
  });

  // Foreground framing foliage & branches get smooth near-camera Bayer dither fade if camera flies right into them
  const fgBarkMat = createPixelForestMaterial({
    map: textures.bark,
    color: '#7c6654',
    vertexColors: true,
    dappleStrength: 0.35,
    celSteps: 3.0,
    rimStrength: 0.08,
    cameraFadeDist: 3.6,
    occluderFade: true,
    fogScale: 0.45
  });

  const fgCanopyMat = createPixelForestMaterial({
    map: textures.canopy,
    color: '#7fb257',
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    windStrength: 0.13,
    windSpeed: 1.05,
    subsurface: 0.32,
    dappleStrength: 0.45,
    celSteps: 4.0,
    rimStrength: 0.12,
    cameraFadeDist: 3.8,
    occluderFade: true,
    fogScale: 0.4
  });

  const fgVineMat = createPixelForestMaterial({
    map: textures.vine,
    color: '#88ba5b',
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    windStrength: 0.17,
    windSpeed: 1.0,
    windAxis: 'down',
    subsurface: 0.3,
    dappleStrength: 0.45,
    celSteps: 3.0,
    rimStrength: 0.1,
    cameraFadeDist: 3.6,
    occluderFade: true,
    fogScale: 0.4
  });

  const floorFernMat = createPixelForestMaterial({
    map: textures.fern,
    color: '#96b48c',
    alphaTest: 0.44,
    side: THREE.DoubleSide,
    windStrength: 0.1,
    windSpeed: 1.2,
    subsurface: 0.22,
    dappleStrength: 0.55,
    celSteps: 4.0,
    rimStrength: 0.06,
    cameraFadeDist: 2.8,
    occluderFade: true,
    foliageDome: true
  });

  const bgVineMat = createPixelForestMaterial({
    map: textures.vine,
    color: '#a9ce86',
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    windStrength: 0.18,
    windSpeed: 0.85,
    windAxis: 'down',
    subsurface: 0.28,
    dappleStrength: 0.4,
    celSteps: 3.0,
    rimStrength: 0.08
  });

  // =========================================================================
  // 1. PRIMORDIAL GIANT TREES (MIDGROUND CATHEDRAL + DEEP FOREST SEA)
  // =========================================================================
  const trunkVariants = [
    buildGiantTreeTrunkGeo(30, 1.8, 1.2),
    buildGiantTreeTrunkGeo(32, 2.2, 4.7),
    buildGiantTreeTrunkGeo(26, 1.4, 8.3)
  ];

  // Curated hero background giant trunks echoing bg-02's iconic towering backdrop
  const heroBackTrees = [
    { x: -14.0, z: -12.2, s: 1.28, v: 1, rot: 0.4 },
    { x: -8.0, z: -15.5, s: 1.08, v: 0, rot: 1.8 },
    { x: -1.4, z: -15.2, s: 1.48, v: 1, rot: 2.7 },
    { x: 5.8, z: -16.2, s: 1.22, v: 0, rot: 0.9 },
    { x: 13.8, z: -11.8, s: 1.35, v: 1, rot: 4.1 },
    // Flanking primordial giants framing far left & far right edges (like the right border trunk in bg-02!)
    { x: 16.8, z: -2.4, s: 1.26, v: 0, rot: 3.4 },
    { x: -17.4, z: -3.2, s: 1.32, v: 1, rot: 2.2 },
    { x: -18.8, z: 5.5, s: 1.12, v: 2, rot: 5.0 }
  ];

  const allTreeSpecs = [...heroBackTrees];

  // Mid & Deep Forest Sea Rings:
  // Dense cathedral forest behind & flanking the clearing; keep the front viewing amphitheater
  // (z > 4 within radius < 39) wide open so NO giant trunk ever blocks the elevated camera presets!
  for (let i = 0; i < 68; i++) {
    const ang = (i / 68) * Math.PI * 2 + range(rng, -0.045, 0.045);
    const sinA = Math.sin(ang);
    // Front viewing hemisphere (z > 0): push trunks well behind camera orbit radius (>= 39m)
    const isFrontHemisphere = sinA > 0.12;
    const minRad = isFrontHemisphere ? 40.0 : 18.5;
    const maxRad = isFrontHemisphere ? 54.0 : 49.0;
    const rad = range(rng, minRad, maxRad);
    const x = Math.cos(ang) * rad;
    const z = sinA * rad;
    const s = range(rng, 0.78, 1.68) * (rad > 30 ? 1.15 : 1.0);
    allTreeSpecs.push({ x, z, s, v: i % trunkVariants.length, rot: range(rng, 0, Math.PI * 2) });
  }

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  const canopyEntries = [];
  const bgVineEntries = [];

  for (let v = 0; v < trunkVariants.length; v++) {
    const subset = allTreeSpecs.filter((t) => t.v === v);
    const inst = new THREE.InstancedMesh(trunkVariants[v], giantBarkMat, subset.length);
    // Distant cathedral trunks receive shadow/mist without polluting focal hero shadow map
    inst.castShadow = false;
    inst.receiveShadow = true;

    subset.forEach((t, idx) => {
      const gy = getForestGroundHeight(t.x, t.z);
      dummy.position.set(t.x, gy - 1.2, t.z);
      dummy.rotation.set(range(rng, -0.05, 0.05), t.rot, range(rng, -0.05, 0.05));
      dummy.scale.set(t.s, t.s * range(rng, 0.9, 1.2), t.s);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);

      // Slight warm/cool tonal variety across distant forest trunks
      const dist = Math.hypot(t.x, t.z);
      cTmp.set('#b79f89').lerp(new THREE.Color('#869a87'), THREE.MathUtils.clamp((dist - 16) / 30, 0, 0.65));
      inst.setColorAt(idx, cTmp);

      // Populate high canopy foliage clouds & mid-trunk bushes around each primordial giant
      const crownCount = dist < 24 ? 4 : 3;
      for (let c = 0; c < crownCount; c++) {
        const ca = range(rng, 0, Math.PI * 2);
        const cr = range(rng, 1.8, 5.2) * t.s;
        const cy = gy + range(rng, 11.5, 21.5) * t.s;
        dummy.position.set(t.x + Math.cos(ca) * cr, cy, t.z + Math.sin(ca) * cr);
        dummy.rotation.set(range(rng, -0.25, 0.25), range(rng, 0, Math.PI * 2), range(rng, -0.25, 0.25));
        const cs = range(rng, 1.45, 2.75) * t.s;
        dummy.scale.set(cs, cs * 0.78, cs);
        dummy.updateMatrix();
        cTmp.set('#4c7c3b').lerp(new THREE.Color('#a4cf64'), range(rng, 0.1, 0.85));
        canopyEntries.push({ matrix: dummy.matrix.clone(), color: cTmp.clone() });
      }

      // Low lush bush clusters nestled around base roots of midground/background giants
      const bushCount = dist < 26 ? 3 : 2;
      for (let b = 0; b < bushCount; b++) {
        const ba = range(rng, 0, Math.PI * 2);
        const br = range(rng, 1.6, 3.8) * t.s;
        const bx = t.x + Math.cos(ba) * br;
        const bz = t.z + Math.sin(ba) * br;
        const bgy = getForestGroundHeight(bx, bz);
        dummy.position.set(bx, bgy + range(rng, 0.8, 2.2), bz);
        dummy.rotation.set(range(rng, -0.2, 0.2), range(rng, 0, Math.PI * 2), range(rng, -0.2, 0.2));
        const bs = range(rng, 0.85, 1.85);
        dummy.scale.set(bs, bs * 0.72, bs);
        dummy.updateMatrix();
        cTmp.set('#284c2c').lerp(new THREE.Color('#5a8444'), range(rng, 0.1, 0.7));
        canopyEntries.push({ matrix: dummy.matrix.clone(), color: cTmp.clone() });
      }

      // Long hanging moss/vine curtains on midground trees
      if (dist < 28 && rng() > 0.28) {
        const va = range(rng, 0, Math.PI * 2);
        dummy.position.set(t.x + Math.cos(va) * 2.2 * t.s, gy + range(rng, 8.5, 14.5), t.z + Math.sin(va) * 2.2 * t.s);
        dummy.rotation.set(0, range(rng, 0, Math.PI * 2), 0);
        dummy.scale.set(range(rng, 1.4, 2.6), range(rng, 2.2, 4.4), 1);
        dummy.updateMatrix();
        cTmp.set('#55873e').lerp(new THREE.Color('#95c45c'), range(rng, 0.2, 0.8));
        bgVineEntries.push({ matrix: dummy.matrix.clone(), color: cTmp.clone() });
      }
    });

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  }

  // Additional dense midground shrub mounds directly behind the clearing (z = -6 to -15) so backdrop is lush foliage sea!
  for (let i = 0; i < 48; i++) {
    const x = range(rng, -24, 24);
    const z = range(rng, -22, -6.5);
    const gy = getForestGroundHeight(x, z);
    dummy.position.set(x, gy + range(rng, 0.9, 3.0), z);
    dummy.rotation.set(range(rng, -0.2, 0.2), range(rng, 0, Math.PI * 2), range(rng, -0.2, 0.2));
    const s = range(rng, 0.9, 2.1);
    dummy.scale.set(s, s * 0.74, s);
    dummy.updateMatrix();
    const sunSpot = Math.exp(-Math.pow((x - 1.0) / 8.5, 2));
    cTmp.set('#25462a').lerp(new THREE.Color('#648e48'), sunSpot * 0.55 + range(rng, 0.05, 0.25));
    canopyEntries.push({ matrix: dummy.matrix.clone(), color: cTmp.clone() });
  }

  const canopyGeo = buildFoliageClusterGeo(3.2);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, canopyEntries.length);
  canopyInst.castShadow = false;
  canopyInst.receiveShadow = true;
  canopyEntries.forEach((e, i) => {
    canopyInst.setMatrixAt(i, e.matrix);
    canopyInst.setColorAt(i, e.color);
  });
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  group.add(canopyInst);

  const bgVineGeo = new THREE.PlaneGeometry(1.8, 2.8, 2, 5);
  bgVineGeo.translate(0, -1.4, 0);
  const bgVineInst = new THREE.InstancedMesh(bgVineGeo, bgVineMat, bgVineEntries.length);
  bgVineEntries.forEach((e, i) => {
    bgVineInst.setMatrixAt(i, e.matrix);
    bgVineInst.setColorAt(i, e.color);
  });
  bgVineInst.instanceMatrix.needsUpdate = true;
  if (bgVineInst.instanceColor) bgVineInst.instanceColor.needsUpdate = true;
  group.add(bgVineInst);

  // =========================================================================
  // 2. LUSH WOODLAND FERNS ACROSS VALLEY FLOOR, SUNLIT HOLLOW & FOREGROUND BANKS
  // =========================================================================
  const fernGeo = buildFernFrondGeo(1.9, 0.98, 0.45);
  const fernInstances = [];

  const pushGroundFernRosette = (x, z, scale = 1.0, frondCount = 7, colorHexA = '#457c2f', colorHexB = '#a7d752', yBoost = 0) => {
    const gy = getForestGroundHeight(x, z) + yBoost;
    const baseYaw = range(rng, 0, Math.PI * 2);
    for (let f = 0; f < frondCount; f++) {
      const yaw = baseYaw + (f / frondCount) * Math.PI * 2 + range(rng, -0.22, 0.22);
      const pitch = range(rng, 0.25, 0.68);
      const sc = scale * range(rng, 0.72, 1.18);
      dummy.position.set(x, gy - 0.08, z);
      dummy.rotation.set(pitch, yaw, range(rng, -0.15, 0.15), 'YXZ');
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      cTmp.set(colorHexA).lerp(new THREE.Color(colorHexB), range(rng, 0.1, 0.9));
      fernInstances.push({ matrix: dummy.matrix.clone(), color: cTmp.clone() });
    }
  };

  // A. Quiet mossy valley hollow underneath Tree B's arch (restrained pockets preserving dark negative space!)
  const gladeFerns = [
    [4.6, 1.4, 0.92],
    [7.8, 0.9, 1.08],
    [5.8, -1.6, 0.94]
  ];
  for (const [fx, fz, fs] of gladeFerns) {
    pushGroundFernRosette(fx, fz, fs, 5, '#2b4f2c', '#628e42');
  }

  // B. Foreground mossy fern banks framing outer corners without overcrowding the lower visual-rest zone
  const fgFerns = [
    // Bottom-left restrained foreground fern bank
    [-9.8, 11.4, 1.75, 7],
    [-6.9, 13.0, 1.55, 6],
    [-12.0, 9.6, 1.65, 6],
    // Bottom-right restrained foreground fern bank
    [9.8, 10.8, 1.75, 7],
    [6.9, 12.9, 1.5, 6],
    [11.8, 9.0, 1.6, 6]
  ];
  for (const [fx, fz, fs, cnt] of fgFerns) {
    pushGroundFernRosette(fx, fz, fs, cnt, '#1b3824', '#466e36', 0.12);
  }

  // C. Sparse, quiet woodland fern islands around outer clearing & tree roots (keeps central valley calm)
  for (let i = 0; i < 34; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = range(rng, 7.6, 22.0);
    const fx = Math.cos(ang) * rad;
    const fz = Math.sin(ang) * rad;
    const sc = range(rng, 0.68, 1.24);
    pushGroundFernRosette(fx, fz, sc, Math.floor(range(rng, 4, 6)), '#224028', '#527a3c');
  }

  const floorFernInst = new THREE.InstancedMesh(fernGeo, floorFernMat, fernInstances.length);
  floorFernInst.castShadow = false;
  floorFernInst.receiveShadow = true;
  fernInstances.forEach((e, i) => {
    floorFernInst.setMatrixAt(i, e.matrix);
    floorFernInst.setColorAt(i, e.color);
  });
  floorFernInst.instanceMatrix.needsUpdate = true;
  if (floorFernInst.instanceColor) floorFernInst.instanceColor.needsUpdate = true;
  group.add(floorFernInst);

  // =========================================================================
  // 3. FOREGROUND OVERHANGING CAMERA-EDGE BRANCHES & HANGING CANOPY TWIGS
  //    (Provides authentic foreground tree-branch occlusion + macro bokeh depth!)
  // =========================================================================
  const fgGroup = new THREE.Group();
  fgGroup.name = 'ForegroundFramingBoughs';

  const fgCanopyMatrices = [];
  const fgVineMatrices = [];

  const addFramingBough = (points, radiusStart, radiusEnd, foliageCount, vineCount) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const tubeSegs = 22;
    const radSegs = 8;
    const tube = new THREE.TubeGeometry(curve, tubeSegs, 1.0, radSegs, false);
    const pos = tube.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const pCenter = new THREE.Vector3();
    for (let i = 0; i <= tubeSegs; i++) {
      const t = i / tubeSegs;
      curve.getPointAt(t, pCenter);
      const rad = THREE.MathUtils.lerp(radiusStart, radiusEnd, t);
      for (let j = 0; j <= radSegs; j++) {
        const idx = i * (radSegs + 1) + j;
        if (idx >= pos.count) continue;
        const vx = pos.getX(idx) - pCenter.x;
        const vy = pos.getY(idx) - pCenter.y;
        const vz = pos.getZ(idx) - pCenter.z;
        const d = Math.hypot(vx, vy, vz) || 1;
        pos.setXYZ(idx, pCenter.x + (vx / d) * rad, pCenter.y + (vy / d) * rad, pCenter.z + (vz / d) * rad);
        const shade = 0.44 + (vy / d) * 0.2;
        cols[idx * 3] = shade;
        cols[idx * 3 + 1] = shade * 0.92;
        cols[idx * 3 + 2] = shade * 0.8;
      }
    }
    tube.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    tube.computeVertexNormals();
    const bMesh = new THREE.Mesh(tube, fgBarkMat);
    fgGroup.add(bMesh);

    // Leafy clusters clinging to the overhanging bough
    for (let k = 0; k < foliageCount; k++) {
      const t = range(rng, 0.22, 0.98);
      const pt = curve.getPointAt(t);
      dummy.position.set(
        pt.x + range(rng, -1.1, 1.1),
        pt.y + range(rng, -0.5, 0.85),
        pt.z + range(rng, -0.8, 0.8)
      );
      dummy.rotation.set(range(rng, -0.3, 0.3), range(rng, 0, Math.PI * 2), range(rng, -0.3, 0.3));
      const sc = range(rng, 0.72, 1.35);
      dummy.scale.set(sc, sc * 0.72, sc);
      dummy.updateMatrix();
      fgCanopyMatrices.push(dummy.matrix.clone());
    }

    // Delicate trailing vines hanging slightly from the foreground overhanging bough
    for (let v = 0; v < vineCount; v++) {
      const t = range(rng, 0.32, 0.94);
      const pt = curve.getPointAt(t);
      dummy.position.set(pt.x + range(rng, -0.35, 0.35), pt.y - 0.1, pt.z + range(rng, -0.35, 0.35));
      dummy.rotation.set(0, range(rng, -0.5, 0.5), 0);
      dummy.scale.set(range(rng, 0.85, 1.25), range(rng, 0.95, 1.85), 1.0);
      dummy.updateMatrix();
      fgVineMatrices.push(dummy.matrix.clone());
    }
  };

  // Upper-left foreground overhanging canopy branch (gently kisses outer top-left frame in soft bokeh!)
  addFramingBough(
    [
      new THREE.Vector3(-13.8, 14.8, 16.5),
      new THREE.Vector3(-9.8, 13.7, 17.6),
      new THREE.Vector3(-6.4, 13.1, 18.2),
      new THREE.Vector3(-4.2, 13.5, 18.0)
    ],
    0.42,
    0.11,
    7,
    4
  );

  // Upper-right foreground overhanging canopy branch (shifted outside default overview frustum
  // so it no longer blurs into a dark blot behind the top-right toolbar while still framing orbits)
  addFramingBough(
    [
      new THREE.Vector3(18.0, 17.8, 14.4),
      new THREE.Vector3(14.8, 16.7, 15.2),
      new THREE.Vector3(12.1, 16.0, 15.6),
      new THREE.Vector3(10.3, 15.9, 15.3)
    ],
    0.34,
    0.09,
    5,
    2
  );

  // Low outer-left mossy foreground bough (frames bottom-left edge softly when orbiting)
  addFramingBough(
    [
      new THREE.Vector3(-16.2, 4.6, 12.6),
      new THREE.Vector3(-12.2, 3.6, 13.6),
      new THREE.Vector3(-9.2, 2.8, 14.2)
    ],
    0.4,
    0.12,
    4,
    2
  );

  // Low outer-right mossy foreground bough (frames bottom-right edge softly)
  addFramingBough(
    [
      new THREE.Vector3(16.4, 4.8, 12.2),
      new THREE.Vector3(12.4, 3.8, 13.4),
      new THREE.Vector3(9.6, 2.9, 14.0)
    ],
    0.38,
    0.12,
    4,
    2
  );

  const fgCanopyGeo = buildFoliageClusterGeo(2.35);
  const fgCanopyInst = new THREE.InstancedMesh(fgCanopyGeo, fgCanopyMat, fgCanopyMatrices.length);
  fgCanopyMatrices.forEach((m, i) => fgCanopyInst.setMatrixAt(i, m));
  fgCanopyInst.instanceMatrix.needsUpdate = true;
  fgGroup.add(fgCanopyInst);

  const fgVineGeo = new THREE.PlaneGeometry(1.3, 2.2, 2, 5);
  fgVineGeo.translate(0, -1.1, 0);
  const fgVineInst = new THREE.InstancedMesh(fgVineGeo, fgVineMat, fgVineMatrices.length);
  fgVineMatrices.forEach((m, i) => fgVineInst.setMatrixAt(i, m));
  fgVineInst.instanceMatrix.needsUpdate = true;
  fgGroup.add(fgVineInst);

  group.add(fgGroup);

  return group;
}
