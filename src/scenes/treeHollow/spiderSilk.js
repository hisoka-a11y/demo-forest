import * as THREE from 'three';

/**
 * Backlit micro-scale jumping-spider dragline silk threads rendered in `overlayScene`.
 *
 * Ecological & HD-2D art principles:
 * - Jumping spiders do not spin orb webs; 2 ultra-sparse, asymmetric catenary anchor/dragline
 *   strands immediately signal "a tiny jumping spider lives here" while foreshadowing future
 *   silk-hammock nesting.
 * - Rendered as screen-space anti-aliased thin Gaussian ribbons in the high-res `overlay` pass
 *   (hair-thin backlit gossamer contrasting against chunky `pixelScale: 3` bark and roots) and
 *   depth-occluded against `pixelTarget.depthTexture`.
 * - Strictly obeys single-source lighting: 100% invisible in darkness, illuminating ONLY where
 *   crossing the active skylight sunbeam bundle, synced to all 4 mood palettes and live sliders.
 */
function buildSilkStrandGeometry({
  start,
  end,
  sag = 0.26,
  segs = 64
}) {
  const vertCount = (segs + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const tangents = new Float32Array(vertCount * 3);
  const sides = new Float32Array(vertCount);
  const ts = new Float32Array(vertCount);
  const indices = [];

  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const p = new THREE.Vector3();
  const pPrev = new THREE.Vector3();
  const pNext = new THREE.Vector3();
  const tang = new THREE.Vector3();

  function samplePoint(t, out) {
    out.lerpVectors(a, b, t);
    out.y -= 4.0 * t * (1.0 - t) * sag;
    return out;
  }

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    samplePoint(t, p);
    samplePoint(Math.max(0.0, t - 0.01), pPrev);
    samplePoint(Math.min(1.0, t + 0.01), pNext);
    tang.subVectors(pNext, pPrev).normalize();

    const base = i * 2;
    for (let s = 0; s < 2; s++) {
      const idx = base + s;
      positions[idx * 3] = p.x;
      positions[idx * 3 + 1] = p.y;
      positions[idx * 3 + 2] = p.z;
      tangents[idx * 3] = tang.x;
      tangents[idx * 3 + 1] = tang.y;
      tangents[idx * 3 + 2] = tang.z;
      sides[idx] = s === 0 ? -1.0 : 1.0;
      ts[idx] = t;
    }
  }

  for (let i = 0; i < segs; i++) {
    const a0 = i * 2;
    const b0 = a0 + 1;
    const a1 = a0 + 2;
    const b1 = a0 + 3;
    indices.push(a0, a1, b0);
    indices.push(b0, a1, b1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aTangent', new THREE.BufferAttribute(tangents, 3));
  geo.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
  geo.setAttribute('aT', new THREE.BufferAttribute(ts, 1));
  geo.setIndex(indices);
  return geo;
}

export function createHollowSpiderSilk() {
  const group = new THREE.Group();
  group.name = 'HollowSpiderSilk';

  const sharedUniforms = {
    uTime: { value: 0 },
    uCoreColor: { value: new THREE.Color('#fffef6') },
    uMidColor: { value: new THREE.Color('#e6f4dc') },
    uIntensity: { value: 1.0 },
    uBeamOrigin: { value: new THREE.Vector3(-0.78, 7.9, -0.82) },
    uBeamDir: { value: new THREE.Vector3(0.11, -0.98, 0.11).normalize() },
    uBeamWidth: { value: 1.70 },
    uSceneDepth: { value: null },
    uResolution: { value: new THREE.Vector2(720, 1280) },
    uCameraNear: { value: 0.3 },
    uCameraFar: { value: 60.0 },
    uDpr: { value: 1.0 }
  };

  const disposables = [];

  function createSilkMaterial({
    opacity = 0.34,
    halfWidthPx = 2.0,
    swayAmp = 0.032,
    swaySpeed = 0.55,
    phase = 0.4,
    beadT = -1.0
  }) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        ...sharedUniforms,
        uOpacity: { value: opacity },
        uHalfWidthPx: { value: halfWidthPx },
        uSwayAmp: { value: swayAmp },
        uSwaySpeed: { value: swaySpeed },
        uPhase: { value: phase },
        uBeadT: { value: beadT }
      },
      vertexShader: `
        attribute vec3 aTangent;
        attribute float aSide;
        attribute float aT;

        uniform float uTime;
        uniform float uHalfWidthPx;
        uniform float uSwayAmp;
        uniform float uSwaySpeed;
        uniform float uPhase;
        uniform vec2 uResolution;

        varying float vCross;
        varying float vT;
        varying float vViewDepth;
        varying vec3 vWorldPos;

        void main() {
          // Gentle slow sanctuary air-current drift pinned cleanly at both anchor ends
          float pin = sin(aT * 3.14159265);
          float driftA = sin(uTime * uSwaySpeed + uPhase + aT * 2.4);
          float driftB = cos(uTime * (uSwaySpeed * 0.63) + uPhase * 1.9 - aT * 1.7);
          vec3 sway = vec3(
            driftB * 0.35,
            driftA * 0.45 + driftB * 0.20,
            driftA * 0.90
          ) * uSwayAmp * pin;

          vec3 wp = (modelMatrix * vec4(position + sway, 1.0)).xyz;
          vec3 wpNext = (modelMatrix * vec4(position + sway + aTangent * 0.06, 1.0)).xyz;

          vec4 mvPos = viewMatrix * vec4(wp, 1.0);
          vec4 clipPos = projectionMatrix * mvPos;
          vec4 clipNext = projectionMatrix * (viewMatrix * vec4(wpNext, 1.0));

          vec2 ndcPos = clipPos.xy / max(0.0001, clipPos.w);
          vec2 ndcNext = clipNext.xy / max(0.0001, clipNext.w);
          vec2 dirPx = (ndcNext - ndcPos) * uResolution;
          float lenPx = max(0.0001, length(dirPx));
          vec2 perpPx = vec2(-dirPx.y, dirPx.x) / lenPx;

          // Keep gossamer thread hair-thin across both mobile and high-DPI desktop viewports
          float pxScale = max(1.0, uResolution.y / 600.0);
          float halfW = uHalfWidthPx * pxScale;
          clipPos.xy += (perpPx * aSide * halfW * 2.0 / max(vec2(1.0), uResolution)) * clipPos.w;

          vCross = aSide;
          vT = aT;
          vViewDepth = -mvPos.z;
          vWorldPos = wp;

          gl_Position = clipPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCoreColor;
        uniform vec3 uMidColor;
        uniform float uIntensity;
        uniform float uOpacity;
        uniform float uPhase;
        uniform float uBeadT;
        uniform vec3 uBeamOrigin;
        uniform vec3 uBeamDir;
        uniform float uBeamWidth;
        uniform sampler2D uSceneDepth;
        uniform vec2 uResolution;
        uniform float uCameraNear;
        uniform float uCameraFar;

        varying float vCross;
        varying float vT;
        varying float vViewDepth;
        varying vec3 vWorldPos;

        float linearizeDepth(float depth, float nearZ, float farZ) {
          float zNdc = depth * 2.0 - 1.0;
          return (2.0 * nearZ * farZ) / (farZ + nearZ - zNdc * (farZ - nearZ));
        }

        void main() {
          // Depth occlusion against overhanging dark crevice & rear roots
          vec2 screenUv = gl_FragCoord.xy / max(vec2(1.0), uResolution);
          float rawDepth = texture2D(uSceneDepth, screenUv).r;
          float sceneLinearZ = linearizeDepth(rawDepth, uCameraNear, uCameraFar);
          float softOcc = smoothstep(-0.10, 0.35, sceneLinearZ - vViewDepth);
          if (softOcc <= 0.002) discard;

          // Hair-fine anti-aliased Gaussian filament profile (crisp ~0.8px core + whisper diffraction halo)
          float c2 = vCross * vCross;
          float core = exp(-c2 * 9.5);
          float halo = exp(-c2 * 2.2) * 0.24;
          float crossProfile = core + halo;
          if (crossProfile < 0.004) discard;

          // Strictly illuminate ONLY while passing through the active skylight sunbeam bundle
          vec3 toFrag = vWorldPos - uBeamOrigin;
          float along = dot(toFrag, uBeamDir);
          vec3 closest = uBeamOrigin + uBeamDir * along;
          float dx = vWorldPos.x - closest.x;
          float dz = vWorldPos.z - closest.z;

          float bw = max(0.35, uBeamWidth);
          float heroCenter = -0.08 * bw;
          float rightCenter = 0.62 * bw;
          float heroBeam = exp(-pow((dx - heroCenter) / (0.22 * bw), 2.0));
          float rightBeam = exp(-pow((dx - rightCenter) / (0.17 * bw), 2.0)) * 0.65;
          float depthGate = exp(-pow(dz / (0.85 * bw), 2.0));
          // Raise power slightly so silk truly vanishes in the inter-beam shadow gap & outer darkness
          float beamLit = pow(clamp((heroBeam + rightBeam) * depthGate, 0.0, 1.0), 1.35);

          // Taper smoothly before anchor endpoints so threads dissolve organically into shadow
          float endFade = smoothstep(0.02, 0.18, vT) * (1.0 - smoothstep(0.82, 0.98, vT));

          // Slow traveling silk sheen along subtle fiber twist
          float sheenWave = sin(vT * 14.0 - uTime * 0.58 + uPhase) * 0.5 + 0.5;
          float microSheen = 0.68 + 0.32 * pow(sheenWave, 2.2);

          // Optional single microscopic backlit dew/speck catch inside the sunbeam (strictly restrained)
          float bead = 0.0;
          if (uBeadT > 0.0) {
            float db = (vT - uBeadT) / 0.012;
            float shimmer = 0.80 + 0.20 * sin(uTime * 1.45 + uPhase);
            bead = exp(-db * db) * exp(-c2 * 3.8) * 0.42 * shimmer;
          }

          float alpha = (crossProfile * microSheen + bead) * beamLit * endFade * uOpacity * uIntensity * softOcc;
          if (alpha <= 0.002) discard;

          vec3 col = mix(uMidColor, uCoreColor, clamp(core * 0.82 + bead, 0.0, 1.0));
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `
    });
    disposables.push(mat);
    return mat;
  }

  // 1. Primary gossamer dragline sweeping diagonally across the upper-mid skylight air pocket:
  //    invisible in darkness & shadow gaps, glinting delicately ONLY where piercing the hero sunbeam
  //    and catching a brief whisper echo across the secondary right ray.
  const heroGeo = buildSilkStrandGeometry({
    start: [-1.48, 4.22, 0.08],
    end: [1.22, 3.20, 0.24],
    sag: 0.21,
    segs: 68
  });
  disposables.push(heroGeo);
  const heroMesh = new THREE.Mesh(
    heroGeo,
    createSilkMaterial({
      opacity: 0.30,
      halfWidthPx: 1.75,
      swayAmp: 0.032,
      swaySpeed: 0.52,
      phase: 0.6,
      beadT: 0.375
    })
  );
  heroMesh.name = 'HeroGossamerDragline';
  heroMesh.frustumCulled = false;
  group.add(heroMesh);

  // 2. Shorter, higher whisper anchor filament emerging from beneath the craggy upper-right brow
  //    (top ~10-14%), catching a brief backlit glint across the right sub-ray before vanishing in shadow.
  const upperGeo = buildSilkStrandGeometry({
    start: [1.08, 4.56, 0.42],
    end: [-0.20, 3.92, -0.18],
    sag: 0.15,
    segs: 48
  });
  disposables.push(upperGeo);
  const upperMesh = new THREE.Mesh(
    upperGeo,
    createSilkMaterial({
      opacity: 0.22,
      halfWidthPx: 1.65,
      swayAmp: 0.022,
      swaySpeed: 0.64,
      phase: 2.7,
      beadT: -1.0
    })
  );
  upperMesh.name = 'UpperCreviceSilkAnchor';
  upperMesh.frustumCulled = false;
  group.add(upperMesh);

  function setBeamAxis(origin, dir, beamWidth = 1.70) {
    sharedUniforms.uBeamOrigin.value.copy(origin);
    sharedUniforms.uBeamDir.value.copy(dir).normalize();
    sharedUniforms.uBeamWidth.value = beamWidth;
  }

  function setMood({ coreColor, midColor, intensity = 1.0 }) {
    if (coreColor) sharedUniforms.uCoreColor.value.set(coreColor);
    if (midColor) sharedUniforms.uMidColor.value.set(midColor);
    sharedUniforms.uIntensity.value = intensity;
  }

  function setVisible(visible) {
    group.visible = Boolean(visible);
  }

  function dispose() {
    for (const item of disposables) item.dispose();
  }

  return {
    group,
    uniforms: sharedUniforms,
    setBeamAxis,
    setMood,
    setVisible,
    dispose
  };
}
