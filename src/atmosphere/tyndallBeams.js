import * as THREE from 'three';
import { WIND_DIR, WIND_GLSL_HELPERS } from './windField.js';

/**
 * Volumetric animated golden Tyndall sunbeams slanting diagonally through the
 * primordial forest canopy.
 *
 * Combines tapered volumetric light cones with crossed multi-ray sunlit curtains
 * so slanted golden shafts remain crisp, luminous, and smoothly volumetric from
 * every camera orbit angle, gently swaying as overhead canopy foliage shifts.
 */
export function createTyndallBeams({ sunDir }) {
  const group = new THREE.Group();
  group.name = 'TyndallSunbeams';

  const sharedUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1.15 },
    uTimeScale: { value: 1.0 },
    uTimeWarmColor: { value: new THREE.Color('#fff2b6') },
    uTimeTipColor: { value: new THREE.Color('#d6f498') },
    uWindIntensity: { value: 1.0 },
    uWindDir: { value: WIND_DIR.clone() },
    uSceneDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.5 },
    uCameraFar: { value: 130.0 }
  };

  // Sunbeams descend opposite to sunDir (updated dynamically as time-of-day moves sun/moon!)
  const rayDownDir = sunDir.clone().negate().normalize();
  const downAxis = new THREE.Vector3(0, -1, 0);
  const beamNodes = [];

  function createShaftMaterial({
    opacity = 0.32,
    phase = 0.0,
    stripeFreq = 3.5,
    isRibbon = false,
    coolMix = 0.0
  }) {
    return new THREE.ShaderMaterial({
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
        uIsRibbon: { value: isRibbon ? 1.0 : 0.0 },
        uCoolMix: { value: coolMix }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uWindIntensity;
        uniform vec2 uWindDir;
        uniform float uPhase;
        varying vec2 vUv;
        varying float vViewDepth;
        varying float vFresnel;
        varying float vGust;
        ${WIND_GLSL_HELPERS}

        void main() {
          vUv = uv;
          vec3 pos = position;

          vec4 worldBase = modelMatrix * vec4(pos, 1.0);
          float localGust = sampleForestGust(worldBase.xz, uTime, uWindDir, uWindIntensity);
          vGust = localGust;

          // Gentle organic forest-canopy breeze sway synced to the traveling wind wave
          float swayMask = 1.0 - uv.y * 0.65;
          float amp = 0.25 + localGust * 0.72;
          float sway = (sin(uTime * 0.45 + uPhase + uv.y * 1.3) * 0.42
                     + cos(uTime * 0.28 + uPhase * 1.7) * 0.22) * amp;
          pos.x += sway * swayMask;
          pos.z += cos(uTime * 0.36 + uPhase * 1.3) * 0.26 * amp * swayMask;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          vViewDepth = -mvPosition.z;

          vec3 viewNormal = normalize(normalMatrix * normal);
          vec3 viewDir = normalize(-mvPosition.xyz);
          // Smooth volumetric silhouette falloff
          vFresnel = pow(abs(dot(viewNormal, viewDir)), 1.18);

          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uTimeScale;
        uniform vec3 uTimeWarmColor;
        uniform vec3 uTimeTipColor;
        uniform float uOpacity;
        uniform float uPhase;
        uniform float uStripeFreq;
        uniform float uIsRibbon;
        uniform float uCoolMix;
        uniform sampler2D uSceneDepth;
        uniform vec2 uResolution;
        uniform float uCameraNear;
        uniform float uCameraFar;

        varying vec2 vUv;
        varying float vViewDepth;
        varying float vFresnel;
        varying float vGust;

        float linearizeDepth(float depth, float nearZ, float farZ) {
          float zNdc = depth * 2.0 - 1.0;
          return (2.0 * nearZ * farZ) / (farZ + nearZ - zNdc * (farZ - nearZ));
        }

        void main() {
          vec2 screenUv = gl_FragCoord.xy / uResolution;
          float rawSceneDepth = texture2D(uSceneDepth, screenUv).r;
          float sceneLinearZ = linearizeDepth(rawSceneDepth, uCameraNear, uCameraFar);

          // Soft volumetric occlusion & smooth blending where sunbeam kisses mossy logs/ground
          float depthDiff = sceneLinearZ - vViewDepth;
          float softOcc = smoothstep(-0.35, 3.0, depthDiff);
          if (softOcc <= 0.001) discard;

          // Smooth longitudinal attenuation: brighter aloft, gently feathering near ground landing
          float vFade = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.68, vUv.y);

          // Horizontal feathering for flat ribbons vs continuous wrap for cones
          float hEdge = 1.0;
          float streakCoord = vUv.x * 6.2831853;
          if (uIsRibbon > 0.5) {
            float dx = abs(vUv.x - 0.5) * 2.0;
            hEdge = pow(smoothstep(1.0, 0.06, dx), 1.45);
            streakCoord = vUv.x * 9.0;
          }

          // Distinct animated internal Tyndall sub-rays drifting gently as overhead leaves shift in gusts
          float canopyShift = sin(uTime * 0.34 + uPhase) * (0.75 + vGust * 0.85) + vGust * 0.42;
          float rayA = sin(streakCoord * uStripeFreq + canopyShift + uPhase) * 0.5 + 0.5;
          float rayB = sin(streakCoord * (uStripeFreq * 1.85) - uTime * 0.22 + vGust * 0.55 + uPhase * 2.3) * 0.5 + 0.5;
          float rayProfile = 0.42 + pow(rayA, 1.8) * 0.46 + pow(rayB, 2.2) * 0.28;
          float breathe = 0.88 + 0.12 * sin(uTime * 0.52 + uPhase) + vGust * 0.04;

          vec3 warmCol = mix(uTimeWarmColor, uTimeTipColor, uCoolMix * 0.25);
          vec3 tipCol = mix(uTimeTipColor, vec3(0.72, 0.88, 0.76) * max(0.45, uTimeScale), uCoolMix * 0.35);
          vec3 col = mix(tipCol, warmCol, smoothstep(0.08, 0.82, vUv.y));
          float alpha = uOpacity * uIntensity * uTimeScale * vFade * hEdge * vFresnel * rayProfile * breathe * softOcc;

          // Fade gracefully if camera gets extremely close to a shaft
          alpha *= smoothstep(1.8, 5.5, vViewDepth);

          gl_FragColor = vec4(col * alpha, alpha);
        }
      `
    });
  }

  function addSunbeam({
    landingPoint,
    length = 32,
    topRadius = 1.4,
    bottomRadius = 3.2,
    opacity = 0.3,
    phase = 0,
    stripeFreq = 3.5,
    coolMix = 0.0
  }) {
    const beamContainer = new THREE.Group();

    // 1. Volumetric tapered outer cone
    const coneGeo = new THREE.CylinderGeometry(topRadius, bottomRadius, length, 24, 10, true);
    const coneMat = createShaftMaterial({ opacity: opacity * 0.72, phase, stripeFreq, isRibbon: false, coolMix });
    beamContainer.add(new THREE.Mesh(coneGeo, coneMat));

    // 2. Two crossed slanted multi-ray light ribbons for unmistakable golden god-ray streaks!
    const ribbonW = (topRadius + bottomRadius) * 1.05;
    const ribbonGeo = new THREE.PlaneGeometry(ribbonW, length, 4, 10);
    const ribMatA = createShaftMaterial({ opacity: opacity * 0.92, phase: phase + 0.8, stripeFreq: stripeFreq * 0.85, isRibbon: true, coolMix });
    const ribA = new THREE.Mesh(ribbonGeo, ribMatA);
    beamContainer.add(ribA);

    const ribMatB = createShaftMaterial({ opacity: opacity * 0.75, phase: phase + 2.3, stripeFreq: stripeFreq * 1.1, isRibbon: true, coolMix });
    const ribB = new THREE.Mesh(ribbonGeo, ribMatB);
    ribB.rotation.y = Math.PI * 0.5;
    beamContainer.add(ribB);

    const node = { container: beamContainer, landingPoint: landingPoint.clone(), length };
    beamNodes.push(node);
    group.add(beamContainer);
  }

  function setSunDirection(dir) {
    rayDownDir.copy(dir).negate().normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(downAxis, rayDownDir);
    for (let i = 0; i < beamNodes.length; i++) {
      const node = beamNodes[i];
      node.container.position.copy(node.landingPoint).addScaledVector(rayDownDir, -node.length * 0.44);
      node.container.quaternion.copy(q);
    }
  }

  // 1. PRIMARY HERO SUNBEAM: bathes the expanded sunlit sprout sanctuary atop Upper Colossal Log (Tree B)
  addSunbeam({
    landingPoint: new THREE.Vector3(0.9, 4.65, -0.85),
    length: 35,
    topRadius: 1.75,
    bottomRadius: 4.15,
    opacity: 0.32,
    phase: 0.4,
    stripeFreq: 3.0
  });

  // 2. SECONDARY HERO SUNBEAM: slices onto the expanded sunlit terrace of Lower Colossal Log (Tree A left-mid)
  addSunbeam({
    landingPoint: new THREE.Vector3(-5.2, 2.25, 3.2),
    length: 33,
    topRadius: 1.25,
    bottomRadius: 3.05,
    opacity: 0.25,
    phase: 2.1,
    stripeFreq: 2.8
  });

  // 3. VALLEY HOLLOW SUNBEAM: pours through the arch onto the glowing sunlit mossy glade below-right
  addSunbeam({
    landingPoint: new THREE.Vector3(5.0, -1.6, 0.8),
    length: 35,
    topRadius: 1.15,
    bottomRadius: 2.8,
    opacity: 0.22,
    phase: 3.7,
    stripeFreq: 3.2
  });

  // 4. PRIMORDIAL BACKDROP SHAFTS: slanting dramatically between the distant misty giant tree trunks!
  addSunbeam({
    landingPoint: new THREE.Vector3(-8.8, 1.6, -10.5),
    length: 40,
    topRadius: 1.9,
    bottomRadius: 4.5,
    opacity: 0.24,
    phase: 1.3,
    stripeFreq: 2.6,
    coolMix: 0.6
  });

  addSunbeam({
    landingPoint: new THREE.Vector3(2.4, 2.0, -13.5),
    length: 42,
    topRadius: 2.1,
    bottomRadius: 4.9,
    opacity: 0.25,
    phase: 4.9,
    stripeFreq: 2.5,
    coolMix: 0.6
  });

  addSunbeam({
    landingPoint: new THREE.Vector3(10.8, 1.2, -9.5),
    length: 38,
    topRadius: 1.6,
    bottomRadius: 3.8,
    opacity: 0.2,
    phase: 5.8,
    stripeFreq: 3.0,
    coolMix: 0.65
  });

  addSunbeam({
    landingPoint: new THREE.Vector3(-3.2, 2.8, -5.5),
    length: 32,
    topRadius: 0.95,
    bottomRadius: 2.2,
    opacity: 0.2,
    phase: 2.9,
    stripeFreq: 3.6,
    coolMix: 0.2
  });

  setSunDirection(sunDir);

  return {
    group,
    uniforms: sharedUniforms,
    setSunDirection
  };
}
