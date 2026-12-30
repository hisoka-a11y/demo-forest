import * as THREE from 'three';
import { forestUniforms } from '../../art/forestMaterial.js';
import { SPIDER_6L_PALETTE } from './palette6L.js';

/**
 * Glossy Pure-Obsidian Jumping Spider Eye Material V3.2 (`深邃纯黑水润大眼`).
 *
 * Item 4 optimizations:
 * - Zero muddy brown lower-cornea glow: pure deep obsidian-black core (`#040405`).
 * - View-space (`nView`) pixel-crisp catchlight projection so every visible eye (`AME`, `ALE`, `PLE`)
 *   holds its lively upper-left sparkle from Front, 3/4, Side, AND high-angle In-Game views.
 * - Derivative (`fwidth`) minimum-pixel clamp guarantees at least a `2×2` to `3×3` logical-pixel
 *   primary catchlight even at full `远景实机` distance (`pixelScale: 3`), while auto-hiding the tiny
 *   secondary twinkle at far distance so it never turns into 1px flicker noise.
 * - Strictly clamped below Bloom threshold (`<= 0.65`) per `GEMINI.md`.
 */
export function createObsidianEyeMaterial6L({ isPrimary = true, isLateral = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: forestUniforms.uSunDir,
      uFogLowColor: forestUniforms.uFogLowColor,
      uFogHighColor: forestUniforms.uFogHighColor,
      uFogNear: forestUniforms.uFogNear,
      uFogFar: forestUniforms.uFogFar,
      uGazeOffset: { value: new THREE.Vector2(0, 0) },
      uIsPrimary: { value: isPrimary ? 1.0 : 0.0 },
      uIsLateral: { value: isLateral ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uFogLowColor;
      uniform vec3 uFogHighColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec2 uGazeOffset;
      uniform float uIsPrimary;
      uniform float uIsLateral;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Pure deep velvety obsidian-black core (zero brown bloodshot lower bounce!)
        vec3 col = vec3(0.004, 0.0045, 0.0055);

        // Whisper-subtle outer glass contour sheen so protruding cornea separates from dark backgrounds in side view
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float upperRim = pow(1.0 - ndv, 4.5) * smoothstep(-0.15, 0.85, N.y);
        col += vec3(0.045, 0.052, 0.050) * upperRim;

        // View-space eye disc coordinates keep catchlights round & well-placed across 360° & high-pitch cameras
        vec3 nView = normalize((viewMatrix * vec4(N, 0.0)).xyz);
        if (nView.z > 0.12) {
          vec2 p = nView.xy - uGazeOffset * 0.055;
          float px = max(fwidth(p.x), fwidth(p.y));

          // 1. Primary upper-left rounded-pixel catchlight:
          //    Capped at <= 0.315 so at full Tree Hollow portrait distance (~4-5px eye width) the glint
          //    stays a crisp jewel highlight instead of flooding 50% of the dark obsidian iris white!
          vec2 c1 = uIsPrimary > 0.5 ? vec2(-0.26, 0.28) : vec2(-0.22, 0.24);
          vec2 d1 = abs(p - c1);
          float dist1 = mix(length(d1), max(d1.x, d1.y), 0.42);
          float minPxRadius = uIsPrimary > 0.5 ? px * 0.88 : (uIsLateral > 0.5 ? px * 0.66 : px * 0.72);
          float baseRadius = uIsPrimary > 0.5 ? 0.235 : 0.210;
          float maxRadius = uIsPrimary > 0.5 ? 0.310 : 0.275;
          float r1 = clamp(max(baseRadius, minPxRadius), baseRadius, maxRadius);
          float edge1 = max(0.008, px * 0.30);
          float spark1 = 1.0 - smoothstep(r1 - edge1, r1 + edge1, dist1);

          // 2. Secondary lower-right twinkle on primary AMEs (fades cleanly at Tree Hollow distance)
          float showSecondary = uIsPrimary * (1.0 - smoothstep(0.15, 0.21, px));
          vec2 c2 = vec2(0.30, -0.26);
          float r2 = max(0.092, px * 0.62);
          float spark2 = (1.0 - smoothstep(r2 - edge1, r2 + edge1, length(p - c2))) * showSecondary;

          // Crisp warm-ivory catchlight strictly below Bloom threshold (0.60-0.68)
          vec3 glintCol = vec3(0.61, 0.59, 0.55);
          float p1 = uIsPrimary > 0.5 ? 1.0 : 0.84;
          col = mix(col, glintCol * p1, spark1);
          col = mix(col, glintCol * 0.76, spark2);
        }

        float dist = length(vWorldPos - cameraPosition);
        float fFactor = clamp(smoothstep(uFogNear, uFogFar, dist) * 0.14, 0.0, 0.45);
        vec3 mistCol = mix(uFogLowColor, uFogHighColor, smoothstep(-2.0, 12.0, vWorldPos.y));
        col = mix(col, mistCol, fFactor);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

/**
 * 1-Pixel Plush Eyelid Socket Rim Material (`1像素浅色眼圈描边`).
 *
 * Rendered on a slightly expanded `THREE.BackSide` socket shell seated at the base of each eye:
 * - Front-facing pure-black eye dome occludes the interior completely, leaving a crisp ~1-pixel
 *   light plush fur collar separating every black eye from the face fur and from adjacent eyes.
 * - Recessed slightly along local `-Z` so in 90° side profile it hugs the furry socket base
 *   naturally without wrapping across the protruding glassy cornea in mid-air.
 */
export function createEyeRimMaterial6L(
  pal = SPIDER_6L_PALETTE,
  {
    baseColor = pal.clypeusFrost[2],
    minFloor = 0.55,
    maxLum = 0.50,
    frontClipZ = 0.30
  } = {}
) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uSunDir: forestUniforms.uSunDir,
      uBaseColor: { value: new THREE.Color(baseColor) },
      uMinFloor: { value: minFloor },
      uMaxLum: { value: maxLum },
      uFrontClipZ: { value: frontClipZ },
      uFogLowColor: forestUniforms.uFogLowColor,
      uFogHighColor: forestUniforms.uFogHighColor,
      uFogNear: forestUniforms.uFogNear,
      uFogFar: forestUniforms.uFogFar
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalDir;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vLocalDir = normalize(position);
        // Flip inverted BackSide normal outward so lighting matches surrounding face fur
        vWorldNormal = normalize(mat3(modelMatrix) * (-normal));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uBaseColor;
      uniform float uMinFloor;
      uniform float uMaxLum;
      uniform float uFrontClipZ;
      uniform vec3 uFogLowColor;
      uniform vec3 uFogHighColor;
      uniform float uFogNear;
      uniform float uFogFar;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalDir;

      void main() {
        // Clip the protruding front hemisphere so the socket collar hugs the fur base
        // and never spills stray bright 1px flecks around protruding eyes in side/3/4 profile!
        if (vLocalDir.z > uFrontClipZ) discard;

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunDir);

        float ndl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
        float tier = floor(ndl * 3.0) / 2.0;
        vec3 col = uBaseColor * mix(uMinFloor, 0.96, tier);
        col = min(col, vec3(uMaxLum));

        float dist = length(vWorldPos - cameraPosition);
        float fFactor = clamp(smoothstep(uFogNear, uFogFar, dist) * 0.14, 0.0, 0.45);
        vec3 mistCol = mix(uFogLowColor, uFogHighColor, smoothstep(-2.0, 12.0, vWorldPos.y));
        col = mix(col, mistCol, fFactor);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

/**
 * Quiet Deep-Jade Chelicerae Material (`深墨翠绿低调小螯肢`).
 */
export function createEmeraldCheliceraMaterial6L(pal = SPIDER_6L_PALETTE) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: forestUniforms.uSunDir,
      uShadowColor: { value: new THREE.Color(pal.cheliceraShadow) },
      uMidColor: { value: new THREE.Color(pal.cheliceraMid) },
      uHighlightColor: { value: new THREE.Color(pal.cheliceraHighlight) }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uShadowColor;
      uniform vec3 uMidColor;
      uniform vec3 uHighlightColor;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        float ndl = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), 20.0);
        float tier = floor(clamp(ndl * 0.78 + spec * 0.35, 0.0, 0.999) * 3.0) / 2.0;

        vec3 col = tier < 0.5
          ? mix(uShadowColor, uMidColor, tier * 2.0)
          : mix(uMidColor, uHighlightColor, (tier - 0.5) * 2.0);

        col = min(col, vec3(0.34));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

/**
 * De-Noised Silhouette-Halo 3D Fur Shell Material V3.2 (`纯轮廓逆光绒毛壳`).
 *
 * Item 3 optimizations:
 * - Only 1-2 compact outer layers with low `strandDensity` (~15) so tufts are chunky (>= 2px)
 *   and connected cleanly to the body — zero isolated floating 1px confetti specks!
 * - Grazing-angle `rimGate` fades out interior shells where `dot(N, V)` faces the camera,
 *   completely eliminating circular polka-dot / cauliflower blotches across the forehead, cheeks,
 *   and side abdomen while preserving a soft, warm backlit plush contour halo from all 360° angles.
 */
export function createFurShellMaterial6L({
  map,
  shellLevel = 0.5,
  shellLength = 0.012,
  strandDensity = 15.0,
  crownBoost = 0.25,
  eyeMask = false,
  droop = 0.10,
  tipHaloColor = SPIDER_6L_PALETTE.furTipHalo
}) {
  return new THREE.ShaderMaterial({
    side: THREE.FrontSide,
    uniforms: {
      uMap: { value: map },
      uSunDir: forestUniforms.uSunDir,
      uRimColor: forestUniforms.uRimColor,
      uFogLowColor: forestUniforms.uFogLowColor,
      uFogHighColor: forestUniforms.uFogHighColor,
      uFogNear: forestUniforms.uFogNear,
      uFogFar: forestUniforms.uFogFar,
      uShellLevel: { value: shellLevel },
      uShellLength: { value: shellLength },
      uStrandDensity: { value: strandDensity },
      uCrownBoost: { value: crownBoost },
      uEyeMask: { value: eyeMask ? 1.0 : 0.0 },
      uDroop: { value: droop },
      uTipHaloColor: { value: new THREE.Color(tipHaloColor) }
    },
    vertexShader: /* glsl */ `
      uniform float uShellLevel;
      uniform float uShellLength;
      uniform float uCrownBoost;
      uniform float uEyeMask;
      uniform float uDroop;

      varying vec2 vUv;
      varying vec3 vObjPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFurMask;

      void main() {
        vUv = uv;
        vObjPos = position;

        vec3 n = normalize(normal);
        float topBoost = 1.0 + smoothstep(0.15, 0.85, n.y) * uCrownBoost;
        float bellyTrim = smoothstep(-0.75, -0.18, n.y);
        float mask = topBoost * bellyTrim;

        if (uEyeMask > 0.5) {
          // Exact symmetric 3D clearance around AME, ALE, and PLE sockets in carapace local space
          // (carapaceMesh sits at z = +0.055 inside bodyRoot), preventing silhouette fur tufts from
          // poking stray bright 1px flecks through/around the protruding small side eyes!
          vec3 symP = vec3(abs(position.x), position.y, position.z);
          float clearAme = smoothstep(0.072, 0.104, length(symP - vec3(0.075, 0.024, 0.161)));
          float clearAle = smoothstep(0.040, 0.068, length(symP - vec3(0.182, 0.036, 0.111)));
          float clearPle = smoothstep(0.036, 0.062, length(symP - vec3(0.168, 0.098, -0.031)));
          mask *= clearAme * clearAle * clearPle;
        }

        vFurMask = mask;
        float h = uShellLevel;
        vec3 displaced = position + n * (h * uShellLength * mask);
        displaced.y -= h * h * uShellLength * uDroop * (1.0 - abs(n.y) * 0.65);

        vec4 wp = modelMatrix * vec4(displaced, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uSunDir;
      uniform vec3 uRimColor;
      uniform vec3 uFogLowColor;
      uniform vec3 uFogHighColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uShellLevel;
      uniform float uStrandDensity;
      uniform vec3 uTipHaloColor;

      varying vec2 vUv;
      varying vec3 vObjPos;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying float vFurMask;

      float hash31(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      vec3 hash33(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
      }

      void main() {
        if (vFurMask < 0.18) discard;

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(N, V), 0.0, 1.0);

        // Silhouette-only grazing gate: keeps interior surfaces clean while forming broad connected
        // scalloped wool contour clumps (>=2px wide, zero detached 1px white dandruff ticks!).
        if (ndv > 0.30) discard;
        float rimFade = 1.0 - smoothstep(0.16, 0.30, ndv);

        vec3 p = vObjPos * uStrandDensity;
        vec3 cell = floor(p);
        vec3 f = fract(p) - 0.5;

        vec3 rnd = hash33(cell);
        vec3 jitterOffset = (rnd - 0.5) * 0.18;
        float dist = length(f - jitterOffset);

        float strandHeight = mix(0.72, 1.05, hash31(cell + 17.3));
        if (uShellLevel > strandHeight) discard;

        // Broad overlapping wool-clump radius eliminates 1px isolated floating confetti specks
        float t = clamp(uShellLevel / max(0.08, strandHeight), 0.0, 1.0);
        float maxRadius = mix(0.88, 0.66, pow(t, 0.75)) * mix(0.76, 1.0, rimFade);
        if (dist > maxRadius) discard;

        vec3 baseCol = texture2D(uMap, vUv).rgb;
        vec3 L = normalize(uSunDir);

        float ndl = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);
        float cel = floor(clamp(ndl, 0.0, 0.999) * 4.0) / 3.0;

        float fresnel = pow(1.0 - ndv, 1.8);
        float topBacklight = smoothstep(-0.05, 0.85, N.y) * 0.38 + fresnel * 0.62;
        float sunGate = mix(0.32, 1.0, cel);

        vec3 shadowBase = baseCol * vec3(0.28, 0.31, 0.30);
        vec3 lit = mix(shadowBase, baseCol * 0.98, cel);
        vec3 tipTint = mix(baseCol * 1.12, uTipHaloColor, 0.42);
        lit = mix(lit, tipTint, clamp(uShellLevel * topBacklight * sunGate * 0.56, 0.0, 0.58));
        lit += uRimColor * fresnel * uShellLevel * sunGate * 0.07;

        // Strictly below Tree Hollow Bloom threshold across all moods
        lit = min(lit, vec3(0.42));

        float viewDist = length(vWorldPos - cameraPosition);
        float fFactor = clamp(smoothstep(uFogNear, uFogFar, viewDist) * 0.16, 0.0, 0.45);
        vec3 mistCol = mix(uFogLowColor, uFogHighColor, smoothstep(-2.0, 12.0, vWorldPos.y));
        lit = mix(lit, mistCol, fFactor);

        gl_FragColor = vec4(lit, 1.0);
      }
    `
  });
}
