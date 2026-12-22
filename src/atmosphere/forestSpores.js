import * as THREE from 'three';
import { createRng, range } from '../utils/noise.js';
import { WIND_DIR, WIND_GLSL_HELPERS } from './windField.js';

/**
 * Daytime floating forest light dust / sunlit pollen spores.
 *
 * Features optical depth-of-field bokeh sizing:
 * - Spores in the focal plane (hovering over the two fallen ancient trees)
 *   render as crisp tiny golden sparkling motes.
 * - Spores closer to the camera (foreground) or farther back (background)
 *   naturally bloom into dreamy translucent golden bokeh circles!
 */
export function createForestSpores({ count = 420 } = {}) {
  const rng = createRng(6190);

  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const phases = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const fireflies = new Float32Array(count); // <0.44: pulsing warm gold firefly, <0.72: warm honey pollen, >=0.72: daytime-only dust

  const palette = [
    new THREE.Color('#fff9cc'), // Warm sunlit cream gold
    new THREE.Color('#f2ff9e'), // Sunlit lime-gold pollen
    new THREE.Color('#ffe89a'), // Soft amber dust mote
    new THREE.Color('#f4f6b8'), // Warm pale leaf-pollen shimmer
    new THREE.Color('#fff0b8')  // Soft warm pearl mote (cyan is reserved for interactive moths)
  ];

  for (let i = 0; i < count; i++) {
    let x, y, z;
    const band = rng();

    if (band < 0.45) {
      // Focal zone: drifting directly around & above the two fallen ancient trees and sunlit sprouts!
      x = range(rng, -9.5, 9.5);
      y = range(rng, -0.4, 7.6);
      z = range(rng, -3.5, 5.2);
    } else if (band < 0.72) {
      // Mid-to-background sunbeam shafts & mossy valley hollow
      x = range(rng, -15.5, 15.5);
      y = range(rng, -1.2, 11.0);
      z = range(rng, -15.0, -2.5);
    } else {
      // Foreground macro-bokeh air space closer to the camera!
      x = range(rng, -10.0, 10.0);
      y = range(rng, 0.6, 10.5);
      z = range(rng, 5.5, 13.8);
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    scales[i] = range(rng, 0.55, 1.45);
    phases[i * 3] = range(rng, 0, Math.PI * 2);
    phases[i * 3 + 1] = range(rng, 0.35, 1.15); // drift speed
    phases[i * 3 + 2] = range(rng, 0.4, 1.3);   // twinkle speed

    // Mostly warm sunlit gold/lime pollen, ~8% subtle dew-cyan flecks
    const colIdx = rng() < 0.08 ? 4 : Math.floor(rng() * 4);
    const c = palette[colIdx];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    fireflies[i] = rng();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aFirefly', new THREE.BufferAttribute(fireflies, 1));

  const uniforms = {
    uTime: { value: 0 },
    uWindIntensity: { value: 1.0 },
    uWindDir: { value: WIND_DIR.clone() },
    uNightFactor: { value: 0.0 },
    uDayTint: { value: new THREE.Color('#ffffff') },
    uGlowBoost: { value: 1.0 },
    uDpr: { value: 1.0 },
    uFocusDistance: { value: 18.5 },
    uFocusRange: { value: 6.2 },
    uDofStrength: { value: 1.0 },
    uSceneDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.5 },
    uCameraFar: { value: 130.0 }
  };

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false, // Soft depth check via uSceneDepth
    blending: THREE.AdditiveBlending,
    uniforms,
    vertexShader: `
      attribute float aScale;
      attribute vec3 aPhase;
      attribute vec3 aColor;
      attribute float aFirefly;

      uniform float uTime;
      uniform float uWindIntensity;
      uniform vec2 uWindDir;
      uniform float uNightFactor;
      uniform vec3 uDayTint;
      uniform float uGlowBoost;
      uniform float uDpr;
      uniform float uFocusDistance;
      uniform float uFocusRange;
      uniform float uDofStrength;

      varying vec3 vColor;
      varying float vBlur;
      varying float vTwinkle;
      varying float vViewDepth;
      varying float vGlowBoost;
      ${WIND_GLSL_HELPERS}

      void main() {
        vec3 p = position;
        float t = uTime * aPhase.y;

        bool isFirefly = aFirefly < 0.44;
        bool isHoneySpore = aFirefly >= 0.44 && aFirefly < 0.72;

        // Lazy sunlit forest thermal upward drift during quiet hush
        float fireflyWander = isFirefly ? uNightFactor : 0.0;
        p.x += sin(t * 0.55 + aPhase.x) * (0.48 + fireflyWander * 0.55) + cos(t * 0.28 + p.y * 0.4) * 0.26;
        float thermalRise = mix(mod(uTime * 0.16 * aPhase.y + aPhase.x * 0.5, 4.4) - 2.2, sin(t * 0.45 + aPhase.x * 2.3) * 1.15, fireflyWander);
        p.y += thermalRise + sin(t * 0.72 + aPhase.x * 1.7) * (0.22 + fireflyWander * 0.25);
        p.z += cos(t * 0.48 + aPhase.x * 1.3) * (0.42 + fireflyWander * 0.48);

        // Coupled to the traveling forest breeze: gentle downwind glide & helical lift when a gust passes!
        float gust = sampleForestGust(p.xz, uTime, uWindDir, uWindIntensity);
        vec2 windPerp = vec2(-uWindDir.y, uWindDir.x);
        float swirl = sin(t * 1.15 + aPhase.x * 2.1) * 0.42 * gust;
        float glide = gust * (1.15 + 0.35 * sin(aPhase.x));
        p.xz += uWindDir * glide + windPerp * swirl;
        p.y += gust * 0.28 * sin(t * 0.9 + aPhase.x * 1.4);

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        vViewDepth = -mvPosition.z;

        // Compute optical bokeh Circle of Confusion for each drifting spore/firefly
        float distFromFocus = abs(vViewDepth - uFocusDistance);
        float coc = clamp((distFromFocus - uFocusRange * 0.48) / (uFocusRange * 1.45), 0.0, 1.0);
        if (vViewDepth < uFocusDistance) {
          coc = clamp(coc * 1.3, 0.0, 1.0);
        }
        vBlur = coc * uDofStrength;

        // Daytime organic twinkle vs nocturnal rhythmic breathing woodland fireflies!
        float dayTw = 0.55 + 0.45 * sin(uTime * aPhase.z * 1.8 + aPhase.x * 3.1);
        float depthFade = smoothstep(2.0, 4.5, vViewDepth) * smoothstep(42.0, 18.0, vViewDepth);

        float nightPulse = 0.0;
        vec3 nightCol = aColor;
        float sizeBoost = 1.0;

        if (isFirefly) {
          // Warm amber-gold firefly pulse; bright aqua-cyan is left exclusively to lunar moths
          float pulseWave = 0.5 + 0.5 * sin(uTime * (0.55 + aPhase.z * 0.65) + aPhase.x * 5.7);
          nightPulse = 0.08 + pow(pulseWave, 3.4) * 1.3;
          nightCol = mix(vec3(1.0, 0.76, 0.26), vec3(1.0, 0.93, 0.5), aFirefly / 0.44);
          sizeBoost = 1.0 + uNightFactor * (0.22 + pow(pulseWave, 2.4) * 0.4);
        } else if (isHoneySpore) {
          // Warm honey-lime pollen motes (distinct from moth cyan and dew silver-white)
          float sporeWave = 0.45 + 0.55 * sin(uTime * (0.8 + aPhase.z * 0.9) + aPhase.x * 4.1);
          nightPulse = 0.16 + sporeWave * 0.46;
          nightCol = mix(vec3(0.92, 0.9, 0.38), vec3(1.0, 0.84, 0.38), (aFirefly - 0.44) / 0.28);
          sizeBoost = 1.0 + uNightFactor * 0.05;
        } else {
          nightPulse = 0.05;
          nightCol = vec3(0.9, 0.74, 0.46);
        }

        vTwinkle = mix(dayTw, nightPulse, uNightFactor) * depthFade;
        vColor = mix(aColor * uDayTint, nightCol, uNightFactor);
        vGlowBoost = uGlowBoost * (isFirefly ? mix(1.0, 1.25, uNightFactor) : 1.0);

        // Crisp delicate daytime pollen mote in focus (never competing with Lucas/dewdrops),
        // expanding into creamy bokeh orb when out of focus or pulsing as a nocturnal firefly!
        float daySizeScale = mix(0.76, 1.0, uNightFactor);
        float basePx = (2.6 + aScale * 2.5) * sizeBoost * daySizeScale * (18.0 / max(5.0, vViewDepth));
        float bokehExpand = 1.0 + vBlur * 3.1;
        gl_PointSize = clamp(basePx * bokehExpand * uDpr, 2.0, 34.0 * uDpr);

        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uSceneDepth;
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform float uNightFactor;

      varying vec3 vColor;
      varying float vBlur;
      varying float vTwinkle;
      varying float vViewDepth;
      varying float vGlowBoost;

      float linearizeDepth(float depth, float nearZ, float farZ) {
        float zNdc = depth * 2.0 - 1.0;
        return (2.0 * nearZ * farZ) / (farZ + nearZ - zNdc * (farZ - nearZ));
      }

      void main() {
        vec2 screenUv = gl_FragCoord.xy / uResolution;
        float rawDepth = texture2D(uSceneDepth, screenUv).r;
        float sceneZ = linearizeDepth(rawDepth, uCameraNear, uCameraFar);

        // Soft occlusion behind fallen trees & giant trunks
        float occ = smoothstep(-0.3, 0.65, sceneZ - vViewDepth);
        if (occ <= 0.001) discard;

        vec2 c = gl_PointCoord - 0.5;
        float rCircle = length(c) * 2.0;
        float rSquare = max(abs(c.x), abs(c.y)) * 2.0;
        float blurT = clamp(vBlur * 1.15, 0.0, 1.0);
        // In-focus motes read as crisp pixel-art squares/diamonds; out-of-focus dissolve into circular bokeh orbs!
        float rMetric = mix(mix(rSquare, rCircle, 0.25), rCircle, smoothstep(0.08, 0.45, blurT));
        if (rMetric > 1.0) discard;

        float crispPixel = 1.0 - smoothstep(0.62, 0.96, rMetric);
        float bokehDisc = pow(smoothstep(1.0, 0.18, rCircle), 1.35) * 0.85;
        float shape = mix(crispPixel, bokehDisc, blurT);

        // Conserve luminous energy; keep daytime in-focus dust motes whisper-soft so they never steal focus from Lucas
        float baseEnergy = mix(0.56, 0.92, uNightFactor);
        float energy = mix(baseEnergy, 0.22, clamp(vBlur, 0.0, 1.0));
        float alpha = shape * energy * vTwinkle * occ;

        float lumGain = mix(1.04, 1.32, uNightFactor);
        gl_FragColor = vec4(vColor * alpha * lumGain * vGlowBoost, alpha);
      }
    `
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.name = 'ForestSpores';

  return {
    points,
    uniforms
  };
}
