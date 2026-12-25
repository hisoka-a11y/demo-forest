import * as THREE from 'three';
import { createRng, range } from '../../utils/noise.js';

/**
 * Natural canopy-filtered sunlight shaft built as an asymmetric bundle of nearly-parallel
 * volumetric ribbons separated by crisp shadow slivers, paired with ultra-sparse floating dust
 * motes that illuminate ONLY while drifting inside the active sunbeam.
 *
 * Designed specifically to avoid the symmetric "flashlight cone" look:
 * - Nearly parallel by default (low spread), broken into 1 hero ribbon + 2 companion sub-rays
 *   with deliberate negative-space twig/bark shadow gaps between them
 * - Translucent, low-opacity mid-air haze so the sunlit floor stays the brightest focal jewel
 *   and dark rear root bark is never washed muddy grey
 * - Crisp tiny dust motes bridge the smooth atmospheric light with the chunky pixel floor
 */
export function createHollowSkylightBeam({
  topPoint,
  bottomPoint,
  intensity = 1.0
}) {
  const group = new THREE.Group();
  group.name = 'HollowSkylightBeam';

  const sharedUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: intensity },
    uCoreColor: { value: new THREE.Color('#fffef6') },
    uMidColor: { value: new THREE.Color('#e6f4dc') },
    uEdgeColor: { value: new THREE.Color('#86bda8') },
    uSceneDepth: { value: null },
    uResolution: { value: new THREE.Vector2(720, 1280) },
    uCameraNear: { value: 0.3 },
    uCameraFar: { value: 60.0 },
    uDpr: { value: 1.0 },
    uBeamWidth: { value: 1.0 },
    uBeamSpread: { value: 0.35 }
  };

  const beamContainer = new THREE.Group();
  const downAxis = new THREE.Vector3(0, -1, 0);
  const axisVec = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const midPoint = new THREE.Vector3();
  let currentLength = 8.0;

  const disposables = [];
  const ribbonControls = [];

  function setEndpoints(nextTop, nextBottom) {
    axisVec.subVectors(nextBottom, nextTop);
    currentLength = Math.max(0.5, axisVec.length());
    dir.copy(axisVec).divideScalar(currentLength);
    midPoint.addVectors(nextTop, nextBottom).multiplyScalar(0.5);
    beamContainer.position.copy(midPoint);
    beamContainer.quaternion.setFromUnitVectors(downAxis, dir);
    beamContainer.scale.set(1, currentLength, 1);
  }

  // ---------------------------------------------------------------------------
  // 1. VOLUMETRIC PARALLEL SUN-RIBBONS & ULTRA-FAINT ATMOSPHERIC VEIL
  // ---------------------------------------------------------------------------
  function createRibbonMaterial({
    opacity = 0.14,
    phase = 0.0,
    warmBias = 0.9,
    baseTopW = 0.55,
    baseBottomW = 0.85,
    offsetX = 0.0,
    offsetZ = 0.0,
    notchCenter = -2.0,
    notchWidth = 0.0,
    notchDepth = 0.0,
    isVeil = false
  }) {
    const uTopW = { value: baseTopW };
    const uBottomW = { value: baseBottomW };
    const uTopOffset = { value: new THREE.Vector2(offsetX, offsetZ) };
    const uBottomOffset = { value: new THREE.Vector2(offsetX, offsetZ) };

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        ...sharedUniforms,
        uOpacity: { value: opacity },
        uPhase: { value: phase },
        uWarmBias: { value: warmBias },
        uTopW,
        uBottomW,
        uTopOffset,
        uBottomOffset,
        uNotchCenter: { value: notchCenter },
        uNotchWidth: { value: notchWidth },
        uNotchDepth: { value: notchDepth },
        uIsVeil: { value: isVeil ? 1.0 : 0.0 }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPhase;
        uniform float uTopW;
        uniform float uBottomW;
        uniform vec2 uTopOffset;
        uniform vec2 uBottomOffset;
        uniform float uIsVeil;
        varying vec2 vUv;
        varying float vViewDepth;
        varying float vFresnel;

        void main() {
          vUv = uv;
          vec3 pos = position;

          float w = mix(uBottomW, uTopW, uv.y);
          vec2 off = mix(uBottomOffset, uTopOffset, uv.y);

          if (uIsVeil > 0.5) {
            pos.x = pos.x * w + off.x;
            pos.z = pos.z * w + off.y;
          } else {
            pos.x = pos.x * w + off.x;
            pos.z += off.y;
          }

          // Barely perceptible slow breeze drift in the lower air
          float swayMask = 1.0 - uv.y;
          pos.x += sin(uTime * 0.28 + uPhase + uv.y * 1.2) * 0.025 * swayMask;
          pos.z += cos(uTime * 0.22 + uPhase * 1.4 + uv.y * 1.0) * 0.018 * swayMask;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          vViewDepth = -mvPosition.z;

          vec3 viewNormal = normalize(normalMatrix * normal);
          vec3 viewDir = normalize(-mvPosition.xyz);
          vFresnel = abs(dot(viewNormal, viewDir));

          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uCoreColor;
        uniform vec3 uMidColor;
        uniform vec3 uEdgeColor;
        uniform float uOpacity;
        uniform float uPhase;
        uniform float uWarmBias;
        uniform float uNotchCenter;
        uniform float uNotchWidth;
        uniform float uNotchDepth;
        uniform float uIsVeil;
        uniform sampler2D uSceneDepth;
        uniform vec2 uResolution;
        uniform float uCameraNear;
        uniform float uCameraFar;

        varying vec2 vUv;
        varying float vViewDepth;
        varying float vFresnel;

        float linearizeDepth(float depth, float nearZ, float farZ) {
          float zNdc = depth * 2.0 - 1.0;
          return (2.0 * nearZ * farZ) / (farZ + nearZ - zNdc * (farZ - nearZ));
        }

        void main() {
          vec2 screenUv = gl_FragCoord.xy / uResolution;
          float rawSceneDepth = texture2D(uSceneDepth, screenUv).r;
          float sceneLinearZ = linearizeDepth(rawSceneDepth, uCameraNear, uCameraFar);

          // Soft occlusion against floor clearing and rear root bark
          float depthDiff = sceneLinearZ - vViewDepth;
          float softOcc = smoothstep(-0.18, 1.15, depthDiff);
          if (softOcc <= 0.001) discard;

          // Asymmetric natural vertical density:
          // - Crisp translucent entry high above (avoiding a pinched bright flashlight nozzle)
          // - Airy, legible parallel filaments through mid-air without washing out rear bark
          // - Whisper of damp floor-contact mist right where light meets moss
          float topFade = smoothstep(1.0, 0.92, vUv.y);
          float bottomFade = smoothstep(0.0, 0.09, vUv.y);
          float upperPresence = mix(0.70, 1.22, pow(vUv.y, 0.95));
          float midAirLightness = 1.0 - exp(-pow((vUv.y - 0.44) / 0.26, 2.0)) * 0.12;
          float floorKiss = exp(-pow((vUv.y - 0.10) / 0.13, 2.0)) * 0.24;
          float vProfile = topFade * bottomFade * (upperPresence * midAirLightness + floorKiss);

          float lateral = 1.0;
          float fineStreaks = 1.0;

          if (uIsVeil > 0.5) {
            lateral = pow(clamp(vFresnel, 0.0, 1.0), 2.35);
            float ang = vUv.x * 6.2831853;
            float wave = sin(ang * 2.0 + uPhase + sin(uTime * 0.18) * 0.3) * 0.5 + 0.5;
            fineStreaks = 0.65 + wave * 0.35;
          } else {
            // Soft ribbon edge feathering + strong view-angle fade so ribbons never crease edge-on
            float dx = abs(vUv.x - 0.5) * 2.0;
            float softBand = pow(smoothstep(1.0, 0.08, dx), 1.45);
            float viewSoft = pow(clamp(vFresnel, 0.0, 1.0), 1.35);
            lateral = softBand * viewSoft;

            // Parallel negative-space shadow sliver carved by an overhead twig / broken bark splinter
            if (uNotchWidth > 0.001) {
              float nDist = abs(vUv.x - uNotchCenter) / uNotchWidth;
              float shadowSliver = 1.0 - (1.0 - smoothstep(0.25, 1.0, nDist)) * uNotchDepth;
              lateral *= shadowSliver;
            }

            // Delicate parallel canopy-filtered micro-filaments shifting gently like breathing leaves
            float shift = sin(uTime * 0.20 + uPhase) * 0.35;
            float s1 = sin(vUv.x * 12.566 + shift + uPhase) * 0.5 + 0.5;
            float s2 = sin(vUv.x * 21.991 - uTime * 0.13 + uPhase * 2.3) * 0.5 + 0.5;
            fineStreaks = 0.60 + pow(s1, 2.1) * 0.26 + pow(s2, 2.8) * 0.16;
          }

          float breathe = 0.95 + 0.05 * sin(uTime * 0.32 + uPhase);

          // Translucent color ramp: cool misty sage edge -> airy daylight mid -> crisp warm-ivory core
          vec3 col = mix(uEdgeColor, uMidColor, smoothstep(0.08, 0.72, vUv.y));
          float coreWeight = clamp(uWarmBias * (0.42 + 0.42 * vUv.y) * fineStreaks, 0.0, 1.0);
          col = mix(col, uCoreColor, coreWeight);

          float alpha = uOpacity * uIntensity * vProfile * lateral * fineStreaks * breathe * softOcc;
          alpha *= smoothstep(1.5, 4.0, vViewDepth);

          gl_FragColor = vec4(col * alpha, alpha);
        }
      `
    });

    disposables.push(mat);
    ribbonControls.push({
      uTopW,
      uBottomW,
      uTopOffset,
      uBottomOffset,
      baseTopW,
      baseBottomW,
      offsetX,
      offsetZ,
      isVeil
    });
    return mat;
  }

  const ribbonGeo = new THREE.PlaneGeometry(1.0, 1.0, 6, 14);
  const veilGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 32, 10, true);
  disposables.push(ribbonGeo, veilGeo);

  // Layer 0: Ultra-whisper ambient air veil tying the parallel sub-rays together without milky fog
  beamContainer.add(
    new THREE.Mesh(
      veilGeo,
      createRibbonMaterial({
        opacity: 0.056,
        phase: 0.3,
        warmBias: 0.32,
        baseTopW: 0.96,
        baseBottomW: 1.56,
        offsetX: 0.0,
        offsetZ: -0.05,
        isVeil: true
      })
    )
  );

  // Layer 1: Primary Hero Sun-Ribbon (slightly off-center left, with a subtle carved twig shadow notch)
  const heroRib = new THREE.Mesh(
    ribbonGeo,
    createRibbonMaterial({
      opacity: 0.245,
      phase: 0.7,
      warmBias: 0.96,
      baseTopW: 1.04,
      baseBottomW: 1.62,
      offsetX: -0.08,
      offsetZ: 0.06,
      notchCenter: 0.63,
      notchWidth: 0.13,
      notchDepth: 0.64
    })
  );
  heroRib.rotation.y = 0.08;
  beamContainer.add(heroRib);

  // Layer 2: Cross-angled depth companion inside the hero ray (preserves volume on ±14° drag without creasing)
  const heroDepthRib = new THREE.Mesh(
    ribbonGeo,
    createRibbonMaterial({
      opacity: 0.13,
      phase: 2.1,
      warmBias: 0.84,
      baseTopW: 0.82,
      baseBottomW: 1.28,
      offsetX: 0.05,
      offsetZ: -0.14,
      notchCenter: 0.38,
      notchWidth: 0.14,
      notchDepth: 0.50
    })
  );
  heroDepthRib.rotation.y = -0.42;
  beamContainer.add(heroDepthRib);

  // Layer 3: Asymmetric right companion sub-ray separated by a natural dark shadow gap from the hero ribbon
  const rightRay = new THREE.Mesh(
    ribbonGeo,
    createRibbonMaterial({
      opacity: 0.18,
      phase: 3.4,
      warmBias: 0.76,
      baseTopW: 0.58,
      baseBottomW: 0.94,
      offsetX: 0.62,
      offsetZ: -0.10,
      notchCenter: -2.0,
      notchWidth: 0.0,
      notchDepth: 0.0
    })
  );
  rightRay.rotation.y = -0.18;
  beamContainer.add(rightRay);

  // Layer 4: Delicate far-left whisper sliver breaking any symmetric silhouette
  const leftSliver = new THREE.Mesh(
    ribbonGeo,
    createRibbonMaterial({
      opacity: 0.125,
      phase: 4.9,
      warmBias: 0.62,
      baseTopW: 0.36,
      baseBottomW: 0.60,
      offsetX: -0.70,
      offsetZ: -0.12
    })
  );
  leftSliver.rotation.y = 0.22;
  beamContainer.add(leftSliver);

  // ---------------------------------------------------------------------------
  // 2. BEAM-CONFINED FLOATING MICRO-MOTES (ONLY LIT INSIDE THE SUNBEAM)
  // ---------------------------------------------------------------------------
  const MOTE_COUNT = 16;
  const rng = createRng(9041);
  const motePositions = new Float32Array(MOTE_COUNT * 3);
  const moteSeeds = new Float32Array(MOTE_COUNT * 4); // x: phase, y: speed, z: size, w: orbitRadius

  for (let i = 0; i < MOTE_COUNT; i++) {
    // Distributed strictly inside the sunlit ribbon bundle corridor
    const localY = range(rng, -0.44, 0.42);
    const localX = range(rng, -0.56, 0.58);
    const localZ = range(rng, -0.26, 0.26);

    motePositions[i * 3] = localX;
    motePositions[i * 3 + 1] = localY;
    motePositions[i * 3 + 2] = localZ;

    moteSeeds[i * 4] = range(rng, 0.0, Math.PI * 2.0);
    moteSeeds[i * 4 + 1] = range(rng, 0.55, 1.35);
    moteSeeds[i * 4 + 2] = range(rng, 2.2, 4.2);
    moteSeeds[i * 4 + 3] = range(rng, 0.08, 0.26);
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 4));
  disposables.push(moteGeo);

  const moteMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      ...sharedUniforms
    },
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uDpr;
      uniform float uBeamWidth;
      uniform float uBeamSpread;
      varying float vViewDepth;
      varying float vMoteAlpha;

      void main() {
        float phase = aSeed.x;
        float speed = aSeed.y;
        float baseSize = aSeed.z;
        float driftR = aSeed.w;

        // Slow continuous buoyant upward drift wrapping seamlessly along beam height [-0.46, +0.46]
        float rawY = position.y + uTime * 0.014 * speed;
        float localY = fract(rawY + 0.5) - 0.5;
        float heightT = localY + 0.5; // 0 = bottom, 1 = top

        // Expand horizontal spread subtly along the same cone profile as the volumetric ribbons
        float profileScale = uBeamWidth * (1.0 + (1.0 - heightT) * uBeamSpread * 0.55);

        float lx = (position.x + sin(uTime * 0.34 * speed + phase) * driftR) * profileScale;
        float lz = (position.z + cos(uTime * 0.27 * speed + phase * 1.4) * driftR * 0.7) * profileScale;

        // Physically illuminate motes ONLY while they float inside the sunlit ribbon envelope;
        // drifting into dark edges outside the beam dims them invisibly into darkness.
        float halfSpan = max(0.26, 0.68 * profileScale);
        float radialNorm = abs(lx) / halfSpan;
        float insideEnvelope = 1.0 - smoothstep(0.42, 0.92, radialNorm);
        float depthEnvelope = 1.0 - smoothstep(0.22, 0.48 * max(0.7, profileScale), abs(lz));

        // Gentle glint as a tiny speck catches sunlight at a favorable angle
        float glint = 0.42 + 0.58 * pow(0.5 + 0.5 * sin(uTime * 0.85 * speed + phase * 2.1), 2.4);
        float endFade = smoothstep(0.04, 0.16, heightT) * smoothstep(0.98, 0.84, heightT);

        vMoteAlpha = insideEnvelope * depthEnvelope * glint * endFade * 0.58;

        vec4 mvPosition = modelViewMatrix * vec4(lx, localY, lz, 1.0);
        vViewDepth = -mvPosition.z;

        // Keep dust specks delicate & pixel-harmonized (never big bokeh orbs)
        gl_PointSize = clamp(baseSize * uDpr * (11.5 / max(3.5, vViewDepth)), 1.5, 6.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      uniform vec3 uCoreColor;
      uniform sampler2D uSceneDepth;
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      varying float vViewDepth;
      varying float vMoteAlpha;

      float linearizeDepth(float depth, float nearZ, float farZ) {
        float zNdc = depth * 2.0 - 1.0;
        return (2.0 * nearZ * farZ) / (farZ + nearZ - zNdc * (farZ - nearZ));
      }

      void main() {
        if (vMoteAlpha <= 0.005) discard;

        vec2 screenUv = gl_FragCoord.xy / uResolution;
        float rawSceneDepth = texture2D(uSceneDepth, screenUv).r;
        float sceneLinearZ = linearizeDepth(rawSceneDepth, uCameraNear, uCameraFar);
        float occ = smoothstep(-0.08, 0.45, sceneLinearZ - vViewDepth);
        if (occ <= 0.005) discard;

        // Crisp soft-square diamond dust glint harmonizing with the HD-2D pixel grid
        vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
        float shape = 1.0 - smoothstep(0.25, 0.95, max(p.x, p.y) * 0.72 + (p.x + p.y) * 0.28);
        float alpha = shape * vMoteAlpha * clamp(uIntensity, 0.5, 1.35) * occ;
        if (alpha <= 0.005) discard;

        gl_FragColor = vec4(uCoreColor * alpha * 1.15, alpha);
      }
    `
  });
  disposables.push(moteMat);

  const motesPoints = new THREE.Points(moteGeo, moteMat);
  motesPoints.frustumCulled = false;
  beamContainer.add(motesPoints);

  // ---------------------------------------------------------------------------
  // 3. LIVE WIDTH & SPREAD PROFILE CONTROL
  // ---------------------------------------------------------------------------
  function setProfile(beamWidth = 1.0, beamSpread = 0.35) {
    const w = Math.max(0.25, beamWidth);
    const s = Math.max(0.0, beamSpread);
    sharedUniforms.uBeamWidth.value = w;
    sharedUniforms.uBeamSpread.value = s;

    for (let i = 0; i < ribbonControls.length; i++) {
      const r = ribbonControls[i];
      const topW = r.baseTopW * w;
      const flare = (r.baseBottomW - r.baseTopW) * w * s;
      r.uTopW.value = topW;
      r.uBottomW.value = Math.max(0.08, topW + flare);

      // Keep top entry cleanly staggered; fan bottom separation proportionally with spread
      const topOffX = r.offsetX * w;
      const topOffZ = r.offsetZ * w;
      const fanScale = 1.0 + s * 0.45;
      r.uTopOffset.value.set(topOffX, topOffZ);
      r.uBottomOffset.value.set(topOffX * fanScale, topOffZ * fanScale);
    }
  }

  setEndpoints(topPoint, bottomPoint);
  setProfile(1.0, 0.35);
  group.add(beamContainer);

  function dispose() {
    for (const item of disposables) item.dispose();
  }

  return {
    group,
    uniforms: sharedUniforms,
    setEndpoints,
    setProfile,
    dispose
  };
}
