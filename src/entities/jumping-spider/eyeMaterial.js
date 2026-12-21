import * as THREE from 'three';
import { forestUniforms } from '../../art/forestMaterial.js';

/**
 * Cartoon-Cute Pixel-Art Eye Shader for Lucas v2!
 *
 * Designed from human cuteness psychology + pixel art "做减法":
 * - Pure, deep velvety cartoon-black core (ZERO silvery 3D metallic glare or milky Bloom wash!)
 * - Crisp, friendly pixel-art double catchlights anchored cleanly on the eye front-face
 *   (big upper-left main sparkle + tiny lower-right twinkle on primary eyes, single tiny spark on side eyes)
 * - Gentle gaze parallax (`uGazeOffset`) so Lucas looks softly alive without losing his sweet expression
 * - Stays crystal-clear and luminous even in deep midnight forest lighting!
 */
export function createJumpingSpiderEyeMaterial(palette, { isPrimary = true } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFogLowColor: forestUniforms.uFogLowColor,
      uFogHighColor: forestUniforms.uFogHighColor,
      uFogNear: forestUniforms.uFogNear,
      uFogFar: forestUniforms.uFogFar,
      uEyeDeepTint: { value: new THREE.Vector3(...palette.eyeDeepTint) },
      uNightFactor: { value: 0.0 },
      uGazeOffset: { value: new THREE.Vector2(0, 0) },
      uIsPrimary: { value: isPrimary ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vLocalPos = normalize(position);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFogLowColor;
      uniform vec3 uFogHighColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec3 uEyeDeepTint;
      uniform float uNightFactor;
      uniform vec2 uGazeOffset;
      uniform float uIsPrimary;

      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;

      void main() {
        // Pure deep velvety cartoon-black base (never turns metallic grey!)
        vec3 col = vec3(0.005, 0.006, 0.009) + uEyeDeepTint * 0.14;

        // Subtle warm-soft bottom curve glow ONLY on outer edge so eye stays legible at midnight
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float edgeRim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.2);
        col += mix(uFogHighColor, vec3(0.45, 0.65, 0.72), uNightFactor) * edgeRim * 0.1;

        // Cartoon-pixel catchlights anchored on the front face of each eye (+Z local)
        // Gives the exact unmistakable "kawaii black pixel eye with crisp white sparkle" charm!
        if (vLocalPos.z > 0.15) {
          vec2 p = vLocalPos.xy - uGazeOffset * 0.08;

          // 1. Main crisp upper-left cartoon sparkle (softened pixel square/circle)
          vec2 c1 = uIsPrimary > 0.5 ? vec2(-0.27, 0.28) : vec2(-0.22, 0.24);
          vec2 d1 = abs(p - c1);
          // Chebyshev + Euclidean blend produces a charming crisp pixel-square dot!
          float dist1 = mix(length(d1), max(d1.x, d1.y), 0.45);
          float r1 = uIsPrimary > 0.5 ? 0.24 : 0.21;
          float spark1 = 1.0 - smoothstep(r1 - 0.035, r1 + 0.02, dist1);

          // 2. Tiny lower-right secondary twinkle (only on the 2 big main eyes!)
          vec2 c2 = vec2(0.29, -0.26);
          float dist2 = length(p - c2);
          float spark2 = (1.0 - smoothstep(0.105, 0.14, dist2)) * uIsPrimary;

          // Keep brightness crisp white without overflowing HDR bloom into grey fog!
          vec3 glintColor = mix(vec3(0.95, 0.97, 0.96), vec3(0.86, 0.96, 1.04), uNightFactor * 0.5);
          float power1 = uIsPrimary > 0.5 ? 0.96 : 0.72;
          col = mix(col, glintColor * power1, spark1);
          col = mix(col, glintColor * 0.86, spark2);
        }

        // Minimal atmospheric fog matching foreground hero
        float dist = length(vWorldPos - cameraPosition);
        float fFactor = clamp(smoothstep(uFogNear, uFogFar, dist) * 0.16, 0.0, 0.55);
        float hBlend = smoothstep(-2.5, 14.0, vWorldPos.y);
        vec3 mistCol = mix(uFogLowColor, uFogHighColor, hBlend);
        col = mix(col, mistCol, fFactor);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

export function syncEyeMaterialPalette(mat, palette) {
  mat.uniforms.uEyeDeepTint.value.set(...palette.eyeDeepTint);
}
