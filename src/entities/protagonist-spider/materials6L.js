import * as THREE from 'three';
import { forestUniforms } from '../../art/forestMaterial.js';
import { SPIDER_6L_PALETTE } from './palette6L.js';

/**
 * Soulful Obsidian Liquid-Glass Eye Material for the 6L Hero Jumping Spider.
 *
 * Calibrated directly to `spider1-by-gemini1.jpeg` & `spider1-by-gemini2.jpeg`:
 * - Ultra-deep glossy obsidian-espresso core (stays liquid black, never grey/metallic wash)
 * - Crisp rounded sky-window catchlight on the upper-left (+ subtle lower-right secondary twinkle on AMEs)
 * - Subtle warm chestnut-amber lower-rim internal bounce crescent so the massive round globes feel
 *   like living glass marbles instead of flat matte stickers
 * - Strictly clamped below HDR Bloom threshold (`<= 0.64`) so eyes stay razor-sharp in every lighting mood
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
      uniform vec3 uSunDir;
      uniform vec3 uFogLowColor;
      uniform vec3 uFogHighColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec2 uGazeOffset;
      uniform float uIsPrimary;
      uniform float uIsLateral;

      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      varying vec3 vWorldNormal;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Deep glossy obsidian-espresso core
        vec3 col = vec3(0.008, 0.006, 0.005);

        // Subtle warm amber-chestnut lower-cornea bounce glow (living wet-marble depth)
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 3.2);
        float lowerArc = smoothstep(-0.12, -0.62, vLocalPos.y) * smoothstep(0.05, 0.65, vLocalPos.z);
        col += vec3(0.095, 0.058, 0.030) * lowerArc * (0.42 + 0.58 * fresnel);

        // Soft upper cool-sky dome sheen along outer rim so huge eyes separate cleanly in dark hollows
        float upperRim = fresnel * smoothstep(-0.1, 0.75, N.y);
        col += vec3(0.068, 0.078, 0.072) * upperRim;

        // Crisp front-face window catchlights (anchored to eye dome + subtle gaze drift)
        if (vLocalPos.z > 0.08) {
          vec2 p = vLocalPos.xy - uGazeOffset * 0.06;

          // 1. Primary upper-left rounded sky-window catchlight
          vec2 c1 = uIsPrimary > 0.5 ? vec2(-0.26, 0.28) : vec2(-0.20, 0.26);
          vec2 d1 = (p - c1) * vec2(1.0, 1.12);
          float dist1 = mix(length(d1), max(abs(d1.x), abs(d1.y)), 0.35);
          float r1 = uIsPrimary > 0.5 ? 0.20 : (uIsLateral > 0.5 ? 0.22 : 0.19);
          float spark1 = 1.0 - smoothstep(r1 - 0.04, r1 + 0.02, dist1);

          // 2. Tiny crisp lower-right secondary glint (only on giant primary AMEs)
          vec2 c2 = vec2(0.30, -0.22);
          float spark2 = (1.0 - smoothstep(0.07, 0.105, length(p - c2))) * uIsPrimary;

          // 3. Subtle view-dependent specular kiss from key light
          vec3 H = normalize(L + V);
          float spec = pow(clamp(dot(N, H), 0.0, 1.0), 44.0) * 0.20;

          // Strictly calibrated below Bloom threshold (~0.62) so eyes stay liquid black
          vec3 glintCol = vec3(0.62, 0.61, 0.57);
          float p1 = uIsPrimary > 0.5 ? 1.0 : 0.78;
          col = mix(col, glintCol * p1, spark1);
          col = mix(col, glintCol * 0.70, spark2);
          col += vec3(0.42, 0.41, 0.38) * spec * (1.0 - spark1);
        }

        // Minimal atmospheric fog matching foreground protagonist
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
 * Iridescent Emerald-Jade Chelicerae Material (`翡翠绿金属螯肢`).
 * Renders jewel-like micro-pebbled emerald-green chitin with crisp Bayer cel bands and
 * view-dependent teal-to-emerald sheen, clamped cleanly below Bloom threshold.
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
      varying vec3 vObjPos;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vObjPos = position;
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
      varying vec3 vObjPos;

      float bayer2(vec2 a) {
        a = floor(a);
        return fract(dot(a, vec2(0.5, a.y * 0.75)));
      }
      float bayer4(vec2 a) {
        return bayer2(0.5 * a) * 0.25 + bayer2(a);
      }

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        float ndl = clamp(dot(N, L) * 0.55 + 0.45, 0.0, 1.0);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), 18.0);

        // Object-space micro-pebble chitin glint (like real metallic Phidippus fangs)
        vec3 cell = floor(vObjPos * 52.0);
        float grain = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);

        float raw = clamp(ndl * 0.72 + spec * 0.55 + (grain - 0.5) * 0.14, 0.0, 1.0);
        float b = (bayer4(gl_FragCoord.xy) - 0.5) * 0.16;
        float tier = floor(clamp(raw + b, 0.0, 0.999) * 3.0) / 2.0;

        vec3 col = tier < 0.5
          ? mix(uShadowColor, uMidColor, tier * 2.0)
          : mix(uMidColor, uHighlightColor, (tier - 0.5) * 2.0);

        float edgeTeal = pow(1.0 - ndv, 2.4);
        col = mix(col, vec3(0.04, 0.24, 0.18), edgeTeal * 0.45);

        col += vec3(0.30, 0.54, 0.34) * smoothstep(0.45, 0.85, spec) * (0.65 + 0.35 * grain);
        col = min(col, vec3(0.58));

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

/**
 * 3D Pixel-Art Shell Texturing Fur Material (`多层绒毛壳层`).
 *
 * Replaces flat spiky card tufts with true volumetric curved fur shells wrapping the carapace,
 * abdomen, pedipalps, and banded legs:
 * - Outer shells extrude progressively along surface normals (longer on sunlit crown/back/cheeks,
 *   trimmed cleanly around eye sockets & flat belly) with gentle organic gravity droop.
 * - Samples deterministic 3D object-space fur bristle clusters that taper from dense plush roots
 *   to fine sunlit tips (`discard` alpha cutout), automatically inheriting the exact underlying
 *   pixel texture + backlit warm-cream silhouette rim — ZERO cactus cards, ZERO 360° edge-on artifacts!
 */
export function createFurShellMaterial6L({
  map,
  shellLevel = 0.5,        // normalized height in (0..1]
  shellLength = 0.028,     // world-unit max fur length
  strandDensity = 34.0,    // 3D bristle clusters per unit (chunky & clean at pixelScale: 3)
  crownBoost = 0.45,       // extra plush fluff atop upper dome / back
  eyeMask = false,         // keeps front eye plane trimmed cleanly on carapace
  droop = 0.22,            // gentle natural gravity droop at outer tips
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
        // Plush crown & dorsal fluff boost; calm flat underside so fur never clips turntable
        float topBoost = 1.0 + smoothstep(0.15, 0.85, n.y) * uCrownBoost;
        float bellyTrim = smoothstep(-0.82, -0.25, n.y);
        float mask = topBoost * bellyTrim;

        // Trim front ocular zone on carapace so giant obsidian eyes sit crystal clear
        if (uEyeMask > 0.5) {
          float frontFace = smoothstep(0.08, 0.17, position.z);
          float eyeBand = (1.0 - smoothstep(0.06, 0.14, abs(position.y - 0.015)))
                        * (1.0 - smoothstep(0.12, 0.20, abs(position.x)));
          mask *= 1.0 - frontFace * eyeBand * 0.88;
        }

        vFurMask = mask;
        float h = uShellLevel;
        vec3 displaced = position + n * (h * uShellLength * mask);
        // Gentle downward fluff drape on outer tips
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

      float bayer2(vec2 a) {
        a = floor(a);
        return fract(dot(a, vec2(0.5, a.y * 0.75)));
      }
      float bayer4(vec2 a) {
        return bayer2(0.5 * a) * 0.25 + bayer2(a);
      }

      void main() {
        if (vFurMask < 0.16) discard;

        // Deterministic 3D object-space fur bristle clusters (zero UV seam distortion!)
        vec3 p = vObjPos * uStrandDensity;
        vec3 cell = floor(p);
        vec3 f = fract(p) - 0.5;

        vec3 rnd = hash33(cell);
        vec3 jitterOffset = (rnd - 0.5) * 0.34;
        float dist = length(f - jitterOffset);

        // Varied bristle heights create organic shaggy backlit silhouette tips without isolated confetti
        float strandHeight = mix(0.42, 1.02, hash31(cell + 17.3));
        if (uShellLevel > strandHeight) discard;

        // Taper each plush cluster smoothly while staying chunky enough to link across low-res pixels
        float t = clamp(uShellLevel / max(0.05, strandHeight), 0.0, 1.0);
        float maxRadius = mix(0.62, 0.24, pow(t, 0.85));
        if (dist > maxRadius) discard;

        vec3 baseCol = texture2D(uMap, vUv).rgb;
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Soft plush wrap lighting + 4-tier Bayer cel quantization matching core body
        float ndl = clamp(dot(N, L) * 0.58 + 0.42, 0.0, 1.0);
        float b = (bayer4(gl_FragCoord.xy) - 0.5) * 0.12;
        float cel = floor(clamp(ndl + b, 0.0, 0.999) * 4.0) / 3.0;

        // Root-to-tip self-occlusion & warm backlit silhouette fuzz halo (front & side refs)
        float rootAO = mix(0.54, 1.08, uShellLevel);
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.1);
        float topBacklight = smoothstep(-0.05, 0.85, N.y) * 0.55 + fresnel * 0.65;

        vec3 lit = baseCol * mix(0.34, 1.05, cel) * rootAO;
        // Outer sunlit fur tips shift gracefully toward warm backlit silver-cream
        vec3 tipTint = mix(baseCol * 1.25, uTipHaloColor, 0.58);
        lit = mix(lit, tipTint, clamp(uShellLevel * topBacklight * 0.52, 0.0, 0.68));
        lit += uRimColor * fresnel * uShellLevel * 0.11;

        // Clamp strictly below Bloom threshold so fur halo stays crisp & velvety (zero milky glow!)
        lit = min(lit, vec3(0.60));

        float viewDist = length(vWorldPos - cameraPosition);
        float fFactor = clamp(smoothstep(uFogNear, uFogFar, viewDist) * 0.16, 0.0, 0.45);
        vec3 mistCol = mix(uFogLowColor, uFogHighColor, smoothstep(-2.0, 12.0, vWorldPos.y));
        lit = mix(lit, mistCol, fFactor);

        gl_FragColor = vec4(lit, 1.0);
      }
    `
  });
}
