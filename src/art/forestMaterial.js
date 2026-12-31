import * as THREE from 'three';
import { WIND_DIR, WIND_GLSL_HELPERS } from '../atmosphere/windField.js';

/**
 * Shared per-frame uniforms keeping wind sway, canopy dapple, mist, and time-of-day
 * lighting synchronized across all forest materials without per-mesh updates.
 */
export const forestUniforms = {
  uTime: { value: 0 },
  uWindIntensity: { value: 1.0 },
  uWindDir: { value: WIND_DIR.clone() },
  uSunDir: { value: new THREE.Vector3(-0.68, 0.68, 0.22).normalize() },
  uFogLowColor: { value: new THREE.Color('#274a42') },
  uFogHighColor: { value: new THREE.Color('#a4c99e') },
  uFogSunColor: { value: new THREE.Color('#e3f0b8') },
  uFogNear: { value: 18.0 },
  uFogFar: { value: 68.0 },
  uRimColor: { value: new THREE.Vector3(1.05, 1.0, 0.6) },
  uShadowTint: { value: new THREE.Vector3(0.025, 0.055, 0.052) },
  uStarStrength: { value: 0.0 },
  uCelestialPresence: { value: 1.0 },
  uCelBlend: { value: 0.0 },
  uFocusTarget: { value: new THREE.Vector3(0, 4, 0) },
  uFocusFadeStrength: { value: 0.0 },
  uHeroPoolPos: {
    value: [
      new THREE.Vector2(0.5, -0.5),
      new THREE.Vector2(-4.4, 2.7),
      new THREE.Vector2(4.2, 0.8)
    ]
  },
  uHeroPoolParams: {
    value: [
      new THREE.Vector2(0.055, 1.15),
      new THREE.Vector2(0.09, 0.98),
      new THREE.Vector2(0.075, 0.95)
    ]
  }
};

/**
 * Updates the 3 level-configured sunlit canopy light pools shared by all forest materials.
 */
export function setForestHeroPools(pools = []) {
  for (let i = 0; i < 3; i++) {
    const p = pools[i];
    if (p) {
      forestUniforms.uHeroPoolPos.value[i].set(p.x, p.z);
      forestUniforms.uHeroPoolParams.value[i].set(p.falloff, p.gain);
    } else {
      forestUniforms.uHeroPoolPos.value[i].set(0, 0);
      forestUniforms.uHeroPoolParams.value[i].set(1.0, 0.0);
    }
  }
}

/**
 * Restores neutral shared forest shader defaults before mounting a new scene so fog, wind,
 * rim tint, shadow hue, or hero pools never bleed across multi-scene diorama transitions.
 */
export function resetForestUniforms() {
  forestUniforms.uWindIntensity.value = 0.25;
  forestUniforms.uWindDir.value.copy(WIND_DIR);
  forestUniforms.uSunDir.value.set(-0.68, 0.68, 0.22).normalize();
  forestUniforms.uFogLowColor.value.set('#040a08');
  forestUniforms.uFogHighColor.value.set('#040a08');
  forestUniforms.uFogSunColor.value.set('#10211b');
  forestUniforms.uFogNear.value = 18.0;
  forestUniforms.uFogFar.value = 68.0;
  forestUniforms.uRimColor.value.set(1.0, 0.94, 0.72);
  forestUniforms.uShadowTint.value.set(0.002, 0.004, 0.004);
  forestUniforms.uStarStrength.value = 0.0;
  forestUniforms.uCelestialPresence.value = 1.0;
  forestUniforms.uCelBlend.value = 0.0;
  forestUniforms.uFocusTarget.value.set(0, 4, 0);
  forestUniforms.uFocusFadeStrength.value = 0.0;
  setForestHeroPools([]);
}

/**
 * Extends MeshLambertMaterial with the core HD-2D forest look:
 * - Terminator-compressed Bayer cel shading & albedo-invariant shadow hue anchoring
 * - Wind-coupled dappled canopy lighting and multi-tone vertical mist
 * - World-space traveling-gust vertex sway, foliage dome normals, and dithered fades
 */
export function createPixelForestMaterial({
  map = null,
  color = '#ffffff',
  emissive = '#000000',
  emissiveIntensity = 0.0,
  alphaTest = 0.0,
  side = THREE.FrontSide,
  vertexColors = false,
  windStrength = 0.0,
  windSpeed = 1.15,
  windAxis = 'up', // 'up' (base anchored), 'down' (top anchored), 'catenary' (both ends anchored along uv.x)
  subsurface = 0.0,
  dappleStrength = 0.55,
  celSteps = 4.0,
  rimStrength = 0.16,
  cameraFadeDist = 0.0,
  occluderFade = false,
  fogScale = 1.0,
  mossEdgeCutout = false,
  foliageDome = false,
  uvAtlasScale = 1.0,
  groundBlend = false,
  groundMap = null,
  groundTint = '#ffffff',
  groundTileSpan = 11.6,
  groundTileRepeat = 3.2
} = {}) {
  const mat = new THREE.MeshLambertMaterial({
    map,
    color: new THREE.Color(color),
    emissive: new THREE.Color(emissive),
    emissiveIntensity,
    alphaTest,
    side,
    vertexColors
  });

  const useAtlas = uvAtlasScale < 0.999;
  const useGroundBlend = Boolean(groundBlend && groundMap);
  const groundTintUniform = { value: new THREE.Color(groundTint) };
  if (useGroundBlend) {
    mat.userData.groundTint = groundTintUniform.value;
  }

  // Key only on compile-time GLSL branches so materials with different numeric uniforms share programs.
  mat.customProgramCacheKey = () =>
    `pixel-forest-v7-${mossEdgeCutout ? 'me1' : 'me0'}-${foliageDome ? 'fd1' : 'fd0'}-${useAtlas ? 'at1' : 'at0'}-${useGroundBlend ? 'gb1' : 'gb0'}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = forestUniforms.uTime;
    shader.uniforms.uWindIntensity = forestUniforms.uWindIntensity;
    shader.uniforms.uWindDir = forestUniforms.uWindDir;
    shader.uniforms.uSunDir = forestUniforms.uSunDir;
    shader.uniforms.uFogLowColor = forestUniforms.uFogLowColor;
    shader.uniforms.uFogHighColor = forestUniforms.uFogHighColor;
    shader.uniforms.uFogSunColor = forestUniforms.uFogSunColor;
    shader.uniforms.uFogNear = forestUniforms.uFogNear;
    shader.uniforms.uFogFar = forestUniforms.uFogFar;
    shader.uniforms.uRimColor = forestUniforms.uRimColor;
    shader.uniforms.uShadowTint = forestUniforms.uShadowTint;
    shader.uniforms.uCelestialPresence = forestUniforms.uCelestialPresence;
    shader.uniforms.uCelBlend = forestUniforms.uCelBlend;
    shader.uniforms.uFocusTarget = forestUniforms.uFocusTarget;
    shader.uniforms.uFocusFadeStrength = forestUniforms.uFocusFadeStrength;
    shader.uniforms.uHeroPoolPos = forestUniforms.uHeroPoolPos;
    shader.uniforms.uHeroPoolParams = forestUniforms.uHeroPoolParams;

    shader.uniforms.uWindStrength = { value: windStrength };
    shader.uniforms.uWindSpeed = { value: windSpeed };
    shader.uniforms.uWindMode = { value: windAxis === 'catenary' ? 2.0 : windAxis === 'down' ? 1.0 : 0.0 };
    shader.uniforms.uSubsurface = { value: subsurface };
    shader.uniforms.uDappleStrength = { value: dappleStrength };
    shader.uniforms.uCelSteps = { value: celSteps };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uCameraFadeDist = { value: cameraFadeDist };
    shader.uniforms.uOccluderFade = { value: occluderFade ? 1.0 : 0.0 };
    shader.uniforms.uFogScale = { value: fogScale };
    shader.uniforms.uMossEdgeCutout = { value: mossEdgeCutout ? 1.0 : 0.0 };
    shader.uniforms.uAtlasScale = { value: uvAtlasScale };
    if (useGroundBlend) {
      shader.uniforms.uGroundMap = { value: groundMap };
      shader.uniforms.uGroundTint = groundTintUniform;
      shader.uniforms.uGroundTileSpan = { value: groundTileSpan };
      shader.uniforms.uGroundTileRepeat = { value: groundTileRepeat };
    }

    // --- Vertex Shader ---
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindIntensity;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        uniform float uWindSpeed;
        uniform float uWindMode;
        uniform float uAtlasScale;
        ${mossEdgeCutout ? 'attribute float aMossEdge;' : ''}
        ${useAtlas ? 'attribute vec2 aAtlasOffset;' : ''}
        ${useGroundBlend ? 'attribute float aGroundBlend;\n        attribute vec3 aGroundColor;\n        varying float vGroundBlend;\n        varying vec3 vGroundColor;' : ''}
        varying float vMossEdge;
        varying vec3 vForestWorldPos;
        varying vec3 vForestWorldNormal;
        ${WIND_GLSL_HELPERS}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        ${
          useGroundBlend
            ? `vGroundBlend = aGroundBlend;
        vGroundColor = aGroundColor;
        // Normal Transfer (Terrain Normal Blending): smoothly tilt lower trunk/root normals toward
        // upward ground normal (+Y) across the contact skirt so lighting flows seamlessly across the seam.
        float gbNormT = smoothstep(0.08, 0.96, aGroundBlend);
        objectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), gbNormT));`
            : ''
        }`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        ${useAtlas ? '#ifdef USE_MAP\n  vMapUv = vMapUv * uAtlasScale + aAtlasOffset;\n#endif' : ''}`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vMossEdge = ${mossEdgeCutout ? 'aMossEdge' : '1.0'};
        vec3 forestWindDisp = vec3(0.0);
        if (uWindStrength > 0.0001 && uWindIntensity > 0.0001) {
          vec4 wBase = vec4(transformed, 1.0);
          #ifdef USE_BATCHING
            wBase = batchingMatrix * wBase;
          #endif
          #ifdef USE_INSTANCING
            wBase = instanceMatrix * wBase;
          #endif
          wBase = modelMatrix * wBase;

          float localGust = sampleForestGust(wBase.xz, uTime, uWindDir, uWindIntensity);
          vec2 windPerp = vec2(-uWindDir.y, uWindDir.x);
          float phase = wBase.x * 0.42 + wBase.z * 0.35 + wBase.y * 0.24;

          if (uWindMode > 1.5) {
            // Catenary lianas: sin(pi * uv.x) pins both trunk-wrapped ends while allowing mid-span sway.
            float span = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
            float weight = span * span;
            float slowWave = sin(uTime * uWindSpeed * 0.62 + phase);
            float push = (localGust * 0.65 + slowWave * (0.28 + localGust * 0.42));
            float cross = cos(uTime * uWindSpeed * 0.48 + phase * 1.3) * (0.20 + localGust * 0.32);
            vec2 xzDisp = (uWindDir * push + windPerp * cross) * uWindStrength * weight;
            forestWindDisp = vec3(xzDisp.x, 0.0, xzDisp.y);
          } else if (uWindMode > 0.5) {
            // Hanging strands: top-anchored (uv.y=1) with phase lag down the strand for traveling S-waves.
            float hangT = clamp(1.0 - uv.y, 0.0, 1.0);
            float weight = pow(hangT, 1.6);
            float strandPhase = uTime * uWindSpeed * 1.18 + phase - hangT * 2.55;
            float push = localGust * 0.88 + sin(strandPhase) * (0.34 + localGust * 0.64);
            float cross = cos(strandPhase * 0.82 + 1.1) * (0.24 + localGust * 0.44);
            float tipRipple = sin(uTime * uWindSpeed * 2.35 + phase * 1.9 - hangT * 4.2) * 0.14 * localGust;
            vec2 xzDisp = (uWindDir * (push + tipRipple) + windPerp * cross) * uWindStrength * weight;
            float liftY = min(0.14, abs(push) * 0.11 * uWindStrength * weight);
            forestWindDisp = vec3(xzDisp.x, liftY, xzDisp.y);
          } else {
            // Upright fronds/canopy: base-anchored (uv.y=0) with slight Y droop during lean to preserve arc length.
            float riseT = clamp(uv.y, 0.0, 1.0);
            float weight = pow(riseT, 1.85);
            float swayWave = sin(uTime * uWindSpeed * 1.08 + phase);
            float lean = localGust * (0.82 + 0.32 * swayWave) + swayWave * 0.22 * uWindIntensity;
            float cross = sin(uTime * uWindSpeed * 1.55 + phase * 1.42) * (0.20 + localGust * 0.38);
            float flutter = sin(uTime * uWindSpeed * 3.1 + phase * 2.5 + uv.x * 3.4) * 0.16 * localGust;
            vec2 xzDisp = (uWindDir * (lean + flutter) + windPerp * cross) * uWindStrength * weight;
            float droopY = -abs(lean) * 0.20 * uWindStrength * weight;
            forestWindDisp = vec3(xzDisp.x, droopY, xzDisp.y);
          }
        }`
      )
      .replace(
        '#include <project_vertex>',
        `vec4 forestWp = vec4( transformed, 1.0 );
        #ifdef USE_BATCHING
          forestWp = batchingMatrix * forestWp;
        #endif
        #ifdef USE_INSTANCING
          forestWp = instanceMatrix * forestWp;
        #endif
        forestWp = modelMatrix * forestWp;
        forestWp.xyz += forestWindDisp;
        vec4 mvPosition = viewMatrix * forestWp;
        gl_Position = projectionMatrix * mvPosition;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
          worldPosition.xyz += forestWindDisp;
        #endif
        vForestWorldPos = forestWp.xyz;

        vec3 forestWn = objectNormal;
        #ifdef USE_INSTANCING
          forestWn = mat3(instanceMatrix) * forestWn;
        #endif
        vForestWorldNormal = normalize(mat3(modelMatrix) * forestWn);`
      );

    // --- Fragment Shader ---
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindIntensity;
        uniform vec2 uWindDir;
        uniform vec3 uSunDir;
        uniform vec3 uFogLowColor;
        uniform vec3 uFogHighColor;
        uniform vec3 uFogSunColor;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform vec3 uRimColor;
        uniform vec3 uShadowTint;
        uniform float uCelestialPresence;
        uniform float uCelBlend;
        uniform vec3 uFocusTarget;
        uniform float uFocusFadeStrength;
        uniform vec2 uHeroPoolPos[3];
        uniform vec2 uHeroPoolParams[3];
        uniform float uSubsurface;
        uniform float uDappleStrength;
        uniform float uCelSteps;
        uniform float uRimStrength;
        uniform float uCameraFadeDist;
        uniform float uOccluderFade;
        uniform float uFogScale;
        uniform float uMossEdgeCutout;
        ${useGroundBlend ? 'uniform sampler2D uGroundMap;\n        uniform vec3 uGroundTint;\n        uniform float uGroundTileSpan;\n        uniform float uGroundTileRepeat;\n        varying float vGroundBlend;\n        varying vec3 vGroundColor;' : ''}
        varying float vMossEdge;
        varying vec3 vForestWorldPos;
        varying vec3 vForestWorldNormal;
        ${WIND_GLSL_HELPERS}

        float bayer4x4(vec2 p) {
          vec2 c = mod(floor(p), 4.0);
          int x = int(c.x);
          int y = int(c.y);
          int idx = y * 4 + x;
          float m = 0.0;
          if (idx == 0) m = 0.0; else if (idx == 1) m = 8.0; else if (idx == 2) m = 2.0; else if (idx == 3) m = 10.0;
          else if (idx == 4) m = 12.0; else if (idx == 5) m = 4.0; else if (idx == 6) m = 14.0; else if (idx == 7) m = 6.0;
          else if (idx == 8) m = 3.0; else if (idx == 9) m = 11.0; else if (idx == 10) m = 1.0; else if (idx == 11) m = 9.0;
          else if (idx == 12) m = 15.0; else if (idx == 13) m = 7.0; else if (idx == 14) m = 13.0; else m = 5.0;
          return (m + 0.5) / 16.0;
        }

        float canopyDapple(vec3 wp, float t) {
          // Project onto an overhead canopy plane along sunDir so ground shadows match light angle.
          vec2 proj = wp.xz - wp.y * (uSunDir.xz / max(0.25, uSunDir.y));
          float gust = sampleForestGust(proj, t, uWindDir, uWindIntensity);

          // Combine slow ambient drift with gust-coupled shift so dappled light moves with wind waves.
          float driftAmp = 0.16 + gust * 0.48;
          vec2 gustPush = uWindDir * (gust * 0.52);
          float shimmer = sin(t * 1.45 + proj.x * 0.58 - proj.y * 0.42) * gust * 0.16;
          float swayX = sin(t * 0.42 + proj.y * 0.12) * driftAmp + gustPush.x + shimmer;
          float swayZ = cos(t * 0.35 + proj.x * 0.11) * driftAmp + gustPush.y - shimmer * 0.7;
          vec2 p = proj + vec2(swayX, swayZ);

          // Hero light pools guarantee focal clearings stay illuminated despite procedural canopy shadows.
          float heroBoost = 0.0;
          for (int i = 0; i < 3; i++) {
            vec2 dPool = wp.xz - uHeroPoolPos[i];
            float pool = exp(-dot(dPool, dPool) * uHeroPoolParams[i].x) * uHeroPoolParams[i].y;
            heroBoost = max(heroBoost, pool);
          }

          float w1 = sin(p.x * 0.42 + p.y * 0.28) * cos(p.y * 0.36 - p.x * 0.21);
          float w2 = sin(p.x * 0.95 - p.y * 0.72 + t * 0.25) * 0.5;
          float forestDapple = smoothstep(-0.25, 0.58, w1 + w2 * 0.45);
          return clamp(max(forestDapple * 0.88, heroBoost), 0.18, 1.25);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${
          useGroundBlend
            ? `if (vGroundBlend > 0.004) {
          // Wide, Zero-Outline Bark-Fiber-Interlocking Terrain Blend:
          // 1) Uses 1:1 square world-space ground UVs (no horizontal shelf-streaking on steep walls).
          // 2) Gradually weathers lower yellow-ochre bark into damp root-umber BEFORE soil takeover so
          //    vertical bark ridges mellow smoothly instead of colliding head-first with a dark seam line.
          // 3) Deeply interlocks wood texture with earth: soil climbs high into dark bark fissures while
          //    weathered wood fibers reach deeply down into the humus contact apron (no dampCrease black outline!).
          vec2 gUv = vec2(
            vForestWorldPos.x / uGroundTileSpan + 0.5,
            (-vForestWorldPos.z + vForestWorldPos.y * 0.92) / uGroundTileSpan + 0.5
          ) * uGroundTileRepeat;
          vec3 groundCol = texture2D(uGroundMap, gUv).rgb * uGroundTint * vGroundColor;

          // Harmonize lower-trunk bark hue & value gently toward damp root-umber over the full skirt
          float weatherT = smoothstep(0.02, 0.78, vGroundBlend);
          float barkLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
          vec3 weatheredBark = mix(diffuseColor.rgb, groundCol * 1.10, weatherT * 0.42);
          diffuseColor.rgb = weatheredBark;

          // Quantized world-space micro-clumps & multi-scale woodland waves lock cleanly to 3D geometry
          vec3 gp = floor(vForestWorldPos * 12.0);
          float microHash = fract(sin(dot(gp, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float macroWave = sin(vForestWorldPos.x * 2.8 + vForestWorldPos.z * 2.4) * cos(vForestWorldPos.x * 1.9 - vForestWorldPos.z * 3.3) * 0.5 + 0.5;
          float clumpWave = sin(vForestWorldPos.x * 8.6 + vForestWorldPos.y * 5.8) * cos(vForestWorldPos.z * 8.2 - vForestWorldPos.x * 4.8) * 0.5 + 0.5;
          vec2 worldBayerCoord = floor(vForestWorldPos.xz * 14.0 + vForestWorldPos.y * 12.0);

          float midBand = smoothstep(0.03, 0.28, vGroundBlend) * (1.0 - smoothstep(0.80, 0.99, vGroundBlend));
          // Dark vertical bark crevices invite humus high up; proud wood ribs finger cleanly downward
          float grooveSoil = (1.0 - smoothstep(0.014, 0.095, barkLum)) * 0.42 * midBand;
          float ridgePush = smoothstep(0.055, 0.22, barkLum) * 0.34 * (1.0 - smoothstep(0.82, 0.98, vGroundBlend));
          float organicThreshold =
            macroWave * 0.40 +
            clumpWave * 0.28 +
            microHash * 0.16 +
            bayer4x4(worldBayerCoord) * 0.16;

          float effectiveMask = clamp(vGroundBlend + grooveSoil - ridgePush, 0.0, 1.0);
          float useGround = smoothstep(organicThreshold - 0.22, organicThreshold + 0.22, effectiveMask);
          // Smoothly converge to 100% exact ground color at the floor contact line (zero dark outline!)
          useGround = max(useGround, smoothstep(0.86, 0.99, vGroundBlend));

          diffuseColor.rgb = mix(diffuseColor.rgb, groundCol, useGround);
        }`
            : ''
        }`
      )
      .replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
        if (uMossEdgeCutout > 0.5 && vMossEdge < 0.96) {
          // Quantize cutout noise & Bayer matrix in world space so ragged moss borders never swim on camera pan.
          vec3 mp = floor(vForestWorldPos * 12.0);
          float microHash = fract(sin(dot(mp, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float wave = sin(vForestWorldPos.x * 4.8 + vForestWorldPos.y * 4.2) * cos(vForestWorldPos.z * 5.1 - vForestWorldPos.x * 2.9) * 0.5 + 0.5;
          float fineWave = sin(vForestWorldPos.x * 13.5 - vForestWorldPos.z * 11.2) * 0.5 + 0.5;
          vec2 worldBayerCoord = floor(vForestWorldPos.xz * 14.0 + vForestWorldPos.y * 10.0);
          float threshold = wave * 0.42 + fineWave * 0.22 + microHash * 0.18 + bayer4x4(worldBayerCoord) * 0.18;
          if (vMossEdge < threshold * 0.86) discard;
        }
        if (uCameraFadeDist > 0.01) {
          float camDist = length(vForestWorldPos - cameraPosition);
          float fadeT = smoothstep(uCameraFadeDist * 0.48, uCameraFadeDist, camDist);
          if (fadeT < bayer4x4(gl_FragCoord.xy)) discard;
        }
        if (uOccluderFade > 0.5 && uFocusFadeStrength > 0.01) {
          vec3 seg = uFocusTarget - cameraPosition;
          float segLen = length(seg);
          if (segLen > 0.45) {
            vec3 segDir = seg / segLen;
            vec3 toFrag = vForestWorldPos - cameraPosition;
            float along = dot(toFrag, segDir);
            if (along > 0.04 && along < segLen - 0.32) {
              vec3 perp = toFrag - segDir * along;
              float radial = length(perp);
              float tSeg = along / segLen;
              float coneR = mix(1.05, 0.58, tSeg);
              float occl = 1.0 - smoothstep(coneR * 0.42, coneR, radial);
              float endMask = smoothstep(0.04, 0.35, along) * (1.0 - smoothstep(segLen - 0.85, segLen - 0.32, along));
              float fadeAmt = occl * endMask * uFocusFadeStrength * 0.94;
              if (fadeAmt > 0.02 && (1.0 - fadeAmt) < bayer4x4(gl_FragCoord.xy)) discard;
            }
          }
        }`
      )
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
        ${
          foliageDome
            ? `#ifdef DOUBLE_SIDED
          // Cancel Three.js's automatic backface normal inversion so thin curved fronds share one
          // continuous radial dome normal across both sides instead of snapping into hard 3D-card seams.
          normal *= faceDirection;
          nonPerturbedNormal = normal;
        #endif`
            : ''
        }`
      )
      .replace(
        '#include <lights_lambert_pars_fragment>',
        `varying vec3 vViewPosition;
        struct LambertMaterial {
          vec3 diffuseColor;
          float specularStrength;
        };
        void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
          float rawNL = dot( geometryNormal, directLight.direction );
          float dotNL = saturate( rawNL );
          float dapple = mix(1.0, canopyDapple(vForestWorldPos, uTime), uDappleStrength * uCelestialPresence);
          float rawLit = dotNL * dapple;

          if (uCelBlend > 0.001) {
            float termDitherMask = mix(0.35, 1.0, 1.0 - smoothstep(0.45, 0.72, rawLit));
            float dither = (bayer4x4(gl_FragCoord.xy) - 0.5) * (0.48 / max(2.0, uCelSteps)) * termDitherMask;
            float litVal = saturate(rawLit + dither);
            float celIdx = floor(litVal * uCelSteps + 0.5) / uCelSteps;
            dotNL = mix(rawLit, celIdx, clamp(uCelBlend, 0.0, 1.0));
          } else {
            dotNL = rawLit;
          }

          // Backlit foliage translucency keeps thin leaves luminous against canopy light.
          if (uSubsurface > 0.001) {
            float backLit = saturate(dot(-geometryNormal, directLight.direction) * 0.55 + 0.45);
            dotNL += backLit * uSubsurface * dapple * 0.52;
          }

          vec3 irradiance = dotNL * directLight.color;
          reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
        }
        void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
          reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
        }
        #define RE_Direct RE_Direct_Lambert
        #define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert`
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        `// Top-biased grazing rim adds crisp pixel-art crown separation without lighting undersides.
        vec3 viewW = normalize(cameraPosition - vForestWorldPos);
        vec3 facingNormal = normalize(vForestWorldNormal)${foliageDome ? '' : ' * (gl_FrontFacing ? 1.0 : -1.0)'};
        float rim = pow(1.0 - saturate(dot(facingNormal, viewW)), 2.8);
        float topMask = smoothstep(-0.05, 0.45, facingNormal.y);
        float sunTop = saturate(dot(facingNormal, uSunDir) * 0.65 + 0.35) * topMask;
        vec3 warmRim = uRimColor * rim * sunTop * uRimStrength * uCelestialPresence;

        // Atmospheric floor bounce keeps dark log bellies legible instead of crushing to flat black.
        float sunFace = saturate(dot(facingNormal, uSunDir));
        float underMask = saturate(-facingNormal.y * 0.65 + 0.35) * (1.0 - sunFace * 0.75);
        vec3 bounceCol = mix(vec3(0.16, 0.22, 0.20), uFogLowColor * 0.92, 0.65);
        vec3 shadowTint = uShadowTint * (diffuseColor.rgb + bounceCol * underMask * 0.65);

        // Albedo-invariant perceptual Bayer irradiance stepping (active when uCelBlend > 0):
        // quantizes the 3D spotlight/point-light irradiance field into crisp pixel-art bands while
        // keeping hand-crafted pixel textures untouched and allowing smooth HDR when uCelBlend = 0.
        float diffuseLum = max(0.06, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
        vec3 directDiff = reflectedLight.directDiffuse;
        if (uCelBlend > 0.001) {
          float directLuma = dot(directDiff, vec3(0.2126, 0.7152, 0.0722));
          float irrad = directLuma / diffuseLum;
          if (irrad > 0.004) {
            float steps = max(2.0, uCelSteps);
            float pIrrad = sqrt(clamp(irrad / 1.85, 0.0, 1.35));
            float bd = (bayer4x4(gl_FragCoord.xy) - 0.5) * (0.78 / steps);
            float qP = floor(max(0.0, pIrrad + bd) * steps + 0.5) / steps;
            float qIrrad = (qP * qP) * 1.85;
            vec3 quantDiff = directDiff * (qIrrad / irrad);
            directDiff = mix(directDiff, quantDiff, clamp(uCelBlend, 0.0, 1.0));
          }
        }

        // Shared shadow hue anchor: divides out albedo so dark sunlit bark keeps its warm hue while
        // genuine cast/self-shadows converge gently toward the atmospheric mist color. Blend weight
        // stays conservative so low-sun dawn/dusk foliage retains chromatic richness rather than greying out.
        vec3 shadowBase = directDiff + reflectedLight.indirectDiffuse + shadowTint;
        float directIrrad = dot(directDiff, vec3(0.2126, 0.7152, 0.0722)) / diffuseLum;
        float deepShadow = (1.0 - smoothstep(0.08, 0.42, directIrrad)) * (1.0 - sunFace * 0.48);
        float shadowLuma = dot(shadowBase, vec3(0.2126, 0.7152, 0.0722));
        float anchorLum = max(0.02, dot(uFogLowColor, vec3(0.2126, 0.7152, 0.0722)));
        vec3 shadowAnchorCol = uFogLowColor * (shadowLuma / anchorLum);
        float anchorBlend = deepShadow * 0.18 * clamp(uFogScale, 0.25, 1.0);
        vec3 unifiedLit = mix(shadowBase, shadowAnchorCol, anchorBlend);

        vec3 outgoingLight = unifiedLit + warmRim + totalEmissiveRadiance;`
      )
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        {
          float dist = length(vForestWorldPos - cameraPosition);
          float fFactor = smoothstep(uFogNear, uFogFar, dist) * uFogScale;
          fFactor = clamp(fFactor, 0.0, 0.94);
          float hBlend = smoothstep(-2.5, 14.0, vForestWorldPos.y);
          vec3 mistCol = mix(uFogLowColor, uFogHighColor, hBlend);
          vec3 rayDir = normalize(vForestWorldPos - cameraPosition);
          float sunAlign = pow(saturate(dot(rayDir, uSunDir)), 3.2);
          mistCol = mix(mistCol, uFogSunColor, sunAlign * 0.58 * hBlend);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, mistCol, fFactor);
        }`
      );
  };

  return mat;
}
