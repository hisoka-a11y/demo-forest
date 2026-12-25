import * as THREE from 'three';

/**
 * Single volumetric skylight shaft pouring from the top opening of the tree hollow down to the floor.
 * Uses concentric tapered cones (plus a gentle view-faded core sheet) instead of edge-on crossed planes
 * so the beam stays silky and crease-free from every parallax drag angle.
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
    uMidColor: { value: new THREE.Color('#e8f5dc') },
    uEdgeColor: { value: new THREE.Color('#8ec4b0') },
    uSceneDepth: { value: null },
    uResolution: { value: new THREE.Vector2(720, 1280) },
    uCameraNear: { value: 0.3 },
    uCameraFar: { value: 60.0 }
  };

  const beamContainer = new THREE.Group();
  const downAxis = new THREE.Vector3(0, -1, 0);
  const axisVec = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const midPoint = new THREE.Vector3();

  function setEndpoints(nextTop, nextBottom) {
    axisVec.subVectors(nextBottom, nextTop);
    const len = Math.max(0.5, axisVec.length());
    dir.copy(axisVec).divideScalar(len);
    midPoint.addVectors(nextTop, nextBottom).multiplyScalar(0.5);
    beamContainer.position.copy(midPoint);
    beamContainer.quaternion.setFromUnitVectors(downAxis, dir);
    beamContainer.scale.set(1, len, 1);
  }

  const disposables = [];
  const layerControls = [];

  function createLayerMaterial({
    opacity = 0.24,
    phase = 0.0,
    stripeFreq = 3.2,
    fresnelPower = 1.65,
    isRibbon = false,
    warmBias = 1.0,
    baseTopR = 0.46,
    baseBottomR = 1.18
  }) {
    const uTopR = { value: baseTopR };
    const uBottomR = { value: baseBottomR };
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
        uStripeFreq: { value: stripeFreq },
        uFresnelPower: { value: fresnelPower },
        uIsRibbon: { value: isRibbon ? 1.0 : 0.0 },
        uWarmBias: { value: warmBias },
        uTopR,
        uBottomR
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPhase;
        uniform float uTopR;
        uniform float uBottomR;
        uniform float uIsRibbon;
        varying vec2 vUv;
        varying float vViewDepth;
        varying float vFresnel;

        void main() {
          vUv = uv;
          vec3 pos = position;

          // Taper unit-radius cone or ribbon dynamically according to top width & downward spread
          float r = mix(uBottomR, uTopR, uv.y);
          if (uIsRibbon > 0.5) {
            pos.x *= r * 2.0;
          } else {
            pos.x *= r;
            pos.z *= r;
          }

          float swayMask = 1.0 - uv.y;
          pos.x += sin(uTime * 0.32 + uPhase + uv.y * 1.4) * 0.035 * swayMask;
          pos.z += cos(uTime * 0.25 + uPhase * 1.3 + uv.y * 1.1) * 0.025 * swayMask;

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
        uniform float uStripeFreq;
        uniform float uFresnelPower;
        uniform float uIsRibbon;
        uniform float uWarmBias;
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

          // Soft occlusion against hollow ceiling rim & floor surface (no hard intersection line)
          float depthDiff = sceneLinearZ - vViewDepth;
          float softOcc = smoothstep(-0.20, 1.25, depthDiff);
          if (softOcc <= 0.001) discard;

          // Crisp top entry gradually thinning down the shaft, with soft damp-air scatter kissing the floor
          float topFeather = smoothstep(1.0, 0.90, vUv.y);
          float bottomFeather = smoothstep(0.0, 0.10, vUv.y);
          float altitudeGrad = mix(0.62, 1.32, pow(vUv.y, 0.78));
          float floorMistBloom = exp(-pow((vUv.y - 0.10) / 0.15, 2.0)) * 0.30;
          float vProfile = topFeather * bottomFeather * (altitudeGrad + floorMistBloom);

          float edgeSoft = pow(clamp(vFresnel, 0.0, 1.0), uFresnelPower);
          float streakCoord = vUv.x * 6.2831853;
          if (uIsRibbon > 0.5) {
            float dx = abs(vUv.x - 0.5) * 2.0;
            edgeSoft *= pow(smoothstep(1.0, 0.02, dx), 2.1);
            streakCoord = vUv.x * 7.5;
          }

          // Integer harmonic sub-rays mimic natural canopy-filtered sun filaments with zero wrap seam
          float drift = sin(uTime * 0.22 + uPhase) * 0.48;
          float freqA = max(1.0, floor(uStripeFreq + 0.5));
          float freqB = freqA + 2.0;
          float freqC = freqA * 2.0 + 1.0;
          float rayA = sin(streakCoord * freqA + drift + uPhase) * 0.5 + 0.5;
          float rayB = sin(streakCoord * freqB - uTime * 0.14 + uPhase * 1.9 + 1.1) * 0.5 + 0.5;
          float rayC = sin(streakCoord * freqC + uTime * 0.11 + uPhase * 2.7) * 0.5 + 0.5;
          float filaments = 0.44 + pow(rayA, 2.3) * 0.32 + pow(rayB, 3.0) * 0.22 + pow(rayC, 3.8) * 0.16;
          float breathe = 0.95 + 0.05 * sin(uTime * 0.36 + uPhase);

          // Cool misty outer edge transitioning into clean airy sunlight core (brightest along filaments)
          vec3 col = mix(uEdgeColor, uMidColor, smoothstep(0.06, 0.68, vUv.y));
          float coreLift = clamp(uWarmBias * (0.36 + 0.44 * vUv.y + 0.26 * pow(rayA * rayB, 1.4)), 0.0, 1.0);
          col = mix(col, uCoreColor, coreLift);

          float alpha = uOpacity * uIntensity * vProfile * edgeSoft * filaments * breathe * softOcc;
          alpha *= smoothstep(1.5, 4.0, vViewDepth);

          gl_FragColor = vec4(col * alpha, alpha);
        }
      `
    });
    disposables.push(mat);
    layerControls.push({ uTopR, uBottomR, baseTopR, baseBottomR });
    return mat;
  }

  // Unit-radius open cylinder shared across all 3 concentric cone layers; vertex shader tapers top/bottom live
  const unitConeGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 36, 12, true);
  disposables.push(unitConeGeo);

  // 1. Tight warm inner heart cone
  beamContainer.add(
    new THREE.Mesh(
      unitConeGeo,
      createLayerMaterial({
        opacity: 0.23,
        phase: 0.2,
        stripeFreq: 3.0,
        fresnelPower: 1.85,
        warmBias: 0.98,
        baseTopR: 0.24,
        baseBottomR: 0.68
      })
    )
  );

  // 2. Mid volumetric shaft cone
  beamContainer.add(
    new THREE.Mesh(
      unitConeGeo,
      createLayerMaterial({
        opacity: 0.21,
        phase: 1.4,
        stripeFreq: 4.0,
        fresnelPower: 1.65,
        warmBias: 0.78,
        baseTopR: 0.46,
        baseBottomR: 1.18
      })
    )
  );

  // 3. Wide soft atmospheric air halo around the shaft
  beamContainer.add(
    new THREE.Mesh(
      unitConeGeo,
      createLayerMaterial({
        opacity: 0.11,
        phase: 2.7,
        stripeFreq: 2.0,
        fresnelPower: 2.15,
        warmBias: 0.30,
        baseTopR: 0.84,
        baseBottomR: 2.12
      })
    )
  );

  // 4. Single front-facing soft core ribbon (unit width scaled live to match shaft diameter)
  const ribbonGeo = new THREE.PlaneGeometry(1.0, 1.0, 4, 12);
  disposables.push(ribbonGeo);
  beamContainer.add(
    new THREE.Mesh(
      ribbonGeo,
      createLayerMaterial({
        opacity: 0.16,
        phase: 0.9,
        stripeFreq: 3.0,
        fresnelPower: 2.4,
        isRibbon: true,
        warmBias: 0.85,
        baseTopR: 0.44,
        baseBottomR: 1.12
      })
    )
  );

  function setProfile(beamWidth = 1.0, beamSpread = 1.0) {
    const w = Math.max(0.2, beamWidth);
    const s = Math.max(0.0, beamSpread);
    for (let i = 0; i < layerControls.length; i++) {
      const layer = layerControls[i];
      const topR = layer.baseTopR * w;
      const flare = (layer.baseBottomR - layer.baseTopR) * w * s;
      layer.uTopR.value = topR;
      layer.uBottomR.value = Math.max(0.06, topR + flare);
    }
  }

  setEndpoints(topPoint, bottomPoint);
  setProfile(1.0, 1.0);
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
