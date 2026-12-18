import * as THREE from 'three';
import { createRng, range } from '../utils/noise.js';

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

  const palette = [
    new THREE.Color('#fff9cc'), // Warm sunlit cream gold
    new THREE.Color('#f2ff9e'), // Sunlit lime-gold pollen
    new THREE.Color('#ffe89a'), // Soft amber dust mote
    new THREE.Color('#d8ffbb'), // Pale leaf-spore shimmer
    new THREE.Color('#bef8ff')  // Rare subtle dewdrop glint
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
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const uniforms = {
    uTime: { value: 0 },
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

      uniform float uTime;
      uniform float uDpr;
      uniform float uFocusDistance;
      uniform float uFocusRange;
      uniform float uDofStrength;

      varying vec3 vColor;
      varying float vBlur;
      varying float vTwinkle;
      varying float vViewDepth;

      void main() {
        vec3 p = position;
        float t = uTime * aPhase.y;

        // Lazy sunlit forest thermal upward drift + gentle horizontal breeze swirl
        p.x += sin(t * 0.55 + aPhase.x) * 0.65 + cos(t * 0.28 + p.y * 0.4) * 0.35;
        p.y += mod(uTime * 0.16 * aPhase.y + aPhase.x * 0.5, 4.4) - 2.2
             + sin(t * 0.72 + aPhase.x * 1.7) * 0.22;
        p.z += cos(t * 0.48 + aPhase.x * 1.3) * 0.52;

        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        vViewDepth = -mvPosition.z;

        // Compute optical bokeh Circle of Confusion for each drifting spore
        float distFromFocus = abs(vViewDepth - uFocusDistance);
        float coc = clamp((distFromFocus - uFocusRange * 0.48) / (uFocusRange * 1.45), 0.0, 1.0);
        // Near-foreground spores bloom slightly larger for lush macro bokeh
        if (vViewDepth < uFocusDistance) {
          coc = clamp(coc * 1.3, 0.0, 1.0);
        }
        vBlur = coc * uDofStrength;

        // Gentle organic twinkle as dust motes turn through sunbeams
        float tw = 0.55 + 0.45 * sin(uTime * aPhase.z * 1.8 + aPhase.x * 3.1);
        vTwinkle = tw * smoothstep(2.0, 4.5, vViewDepth) * smoothstep(42.0, 18.0, vViewDepth);
        vColor = aColor;

        // Crisp tiny pixel mote in focus, creamy large bokeh orb when out of focus!
        float basePx = (2.8 + aScale * 2.8) * (18.0 / max(5.0, vViewDepth));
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

      varying vec3 vColor;
      varying float vBlur;
      varying float vTwinkle;
      varying float vViewDepth;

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
        float r = length(c) * 2.0;
        if (r > 1.0) discard;

        // In-focus motes have crisp bright golden core; out-of-focus bokeh motes form
        // creamy, softly feathered translucent lens orbs (no harsh bubble edge)
        float crispCore = smoothstep(1.0, 0.14, r);
        float bokehDisc = pow(smoothstep(1.0, 0.18, r), 1.35) * 0.85;
        float shape = mix(crispCore, bokehDisc, clamp(vBlur * 1.1, 0.0, 1.0));

        // Conserve luminous energy when bokeh orb expands
        float energy = mix(0.95, 0.22, clamp(vBlur, 0.0, 1.0));
        float alpha = shape * energy * vTwinkle * occ;

        gl_FragColor = vec4(vColor * alpha * 1.3, alpha);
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
