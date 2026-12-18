import * as THREE from 'three';

/**
 * Shared live uniforms updated every frame so every pixel-art forest material
 * stays synchronized on wind sway, animated dappled canopy sunlight, and mist.
 */
export const forestUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-0.68, 0.68, 0.22).normalize() },
  uFogLowColor: { value: new THREE.Color('#274a42') },
  uFogHighColor: { value: new THREE.Color('#a4c99e') },
  uFogSunColor: { value: new THREE.Color('#e3f0b8') },
  uFogNear: { value: 18.0 },
  uFogFar: { value: 68.0 }
};

/**
 * Creates a Three.js MeshLambertMaterial customized via onBeforeCompile for:
 * 1. Hand-pixeled cel-shading bands with 4x4 Bayer ordered dithering
 * 2. Animated dappled sunlight filtering down through overhead primordial canopy
 * 3. Subtle warm rim & foliage subsurface translucency
 * 4. Multi-tone vertical + sun-scattered primordial forest mist
 * 5. Optional vertex wind sway (foliage, ferns, hanging vines)
 * 6. Optional near-camera dither fade (so foreground framing boughs never clip harshly)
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
  fogScale = 1.0,
  mossEdgeCutout = false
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

  const cacheKey = [
    windStrength.toFixed(2),
    windAxis,
    subsurface.toFixed(2),
    dappleStrength.toFixed(2),
    celSteps.toFixed(1),
    rimStrength.toFixed(2),
    cameraFadeDist.toFixed(2),
    fogScale.toFixed(2),
    mossEdgeCutout ? 'me1' : 'me0'
  ].join('|');

  mat.customProgramCacheKey = () => `pixel-forest-${cacheKey}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = forestUniforms.uTime;
    shader.uniforms.uSunDir = forestUniforms.uSunDir;
    shader.uniforms.uFogLowColor = forestUniforms.uFogLowColor;
    shader.uniforms.uFogHighColor = forestUniforms.uFogHighColor;
    shader.uniforms.uFogSunColor = forestUniforms.uFogSunColor;
    shader.uniforms.uFogNear = forestUniforms.uFogNear;
    shader.uniforms.uFogFar = forestUniforms.uFogFar;

    shader.uniforms.uWindStrength = { value: windStrength };
    shader.uniforms.uWindSpeed = { value: windSpeed };
    shader.uniforms.uWindMode = { value: windAxis === 'catenary' ? 2.0 : windAxis === 'down' ? 1.0 : 0.0 };
    shader.uniforms.uSubsurface = { value: subsurface };
    shader.uniforms.uDappleStrength = { value: dappleStrength };
    shader.uniforms.uCelSteps = { value: celSteps };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uCameraFadeDist = { value: cameraFadeDist };
    shader.uniforms.uFogScale = { value: fogScale };
    shader.uniforms.uMossEdgeCutout = { value: mossEdgeCutout ? 1.0 : 0.0 };

    // --- Vertex Shader ---
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform float uWindSpeed;
        uniform float uWindMode;
        ${mossEdgeCutout ? 'attribute float aMossEdge;' : ''}
        varying float vMossEdge;
        varying vec3 vForestWorldPos;
        varying vec3 vForestWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vMossEdge = ${mossEdgeCutout ? 'aMossEdge' : '1.0'};
        if (uWindStrength > 0.0001) {
          vec4 wBase = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wBase = instanceMatrix * wBase;
          #endif
          wBase = modelMatrix * wBase;
          float weight = 0.0;
          if (uWindMode > 1.5) {
            // Pinned cleanly at both ends (uv.x = 0 and 1), sways gracefully across hanging middle!
            weight = sin(clamp(uv.x, 0.0, 1.0) * 3.14159265);
          } else if (uWindMode > 0.5) {
            weight = clamp(1.0 - uv.y, 0.0, 1.0);
          } else {
            weight = clamp(uv.y, 0.0, 1.0);
          }
          weight = weight * weight;
          float phase = wBase.x * 0.45 + wBase.z * 0.37 + wBase.y * 0.22;
          float gust = sin(uTime * uWindSpeed + phase) + 0.45 * sin(uTime * uWindSpeed * 1.93 + phase * 1.7);
          transformed.x += gust * uWindStrength * weight;
          transformed.z += cos(uTime * uWindSpeed * 0.84 + phase * 1.3) * uWindStrength * 0.55 * weight;
        }`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 forestWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          forestWp = instanceMatrix * forestWp;
        #endif
        forestWp = modelMatrix * forestWp;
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
        uniform vec3 uSunDir;
        uniform vec3 uFogLowColor;
        uniform vec3 uFogHighColor;
        uniform vec3 uFogSunColor;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform float uSubsurface;
        uniform float uDappleStrength;
        uniform float uCelSteps;
        uniform float uRimStrength;
        uniform float uCameraFadeDist;
        uniform float uFogScale;
        uniform float uMossEdgeCutout;
        varying float vMossEdge;
        varying vec3 vForestWorldPos;
        varying vec3 vForestWorldNormal;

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
          // Project world position along sun direction onto canopy shadow plane
          vec2 proj = wp.xz - wp.y * (uSunDir.xz / max(0.25, uSunDir.y));
          float swayX = sin(t * 0.42 + proj.y * 0.12) * 0.45;
          float swayZ = cos(t * 0.35 + proj.x * 0.11) * 0.45;
          vec2 p = proj + vec2(swayX, swayZ);

          // Main hero sunbeam shafts stay bright over the two fallen ancient trees & hollow
          float heroPool1 = exp(-dot(wp.xz - vec2(0.5, -0.5), wp.xz - vec2(0.5, -0.5)) * 0.055);
          float heroPool2 = exp(-dot(wp.xz - vec2(-4.4, 2.7), wp.xz - vec2(-4.4, 2.7)) * 0.09);
          float hollowPool = exp(-dot(wp.xz - vec2(4.2, 0.8), wp.xz - vec2(4.2, 0.8)) * 0.075);

          float w1 = sin(p.x * 0.42 + p.y * 0.28) * cos(p.y * 0.36 - p.x * 0.21);
          float w2 = sin(p.x * 0.95 - p.y * 0.72 + t * 0.25) * 0.5;
          float forestDapple = smoothstep(-0.25, 0.58, w1 + w2 * 0.45);
          return clamp(max(forestDapple * 0.88, max(heroPool1 * 1.15, max(heroPool2 * 0.98, hollowPool * 0.95))), 0.18, 1.25);
        }`
      )
      .replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
        if (uMossEdgeCutout > 0.5 && vMossEdge < 0.96) {
          // Organic pixel-art ragged creeping moss border into bark fissures!
          vec3 mp = floor(vForestWorldPos * 12.0);
          float microHash = fract(sin(dot(mp, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float wave = sin(vForestWorldPos.x * 4.8 + vForestWorldPos.y * 4.2) * cos(vForestWorldPos.z * 5.1 - vForestWorldPos.x * 2.9) * 0.5 + 0.5;
          float fineWave = sin(vForestWorldPos.x * 13.5 - vForestWorldPos.z * 11.2) * 0.5 + 0.5;
          float threshold = wave * 0.42 + fineWave * 0.22 + microHash * 0.16 + bayer4x4(gl_FragCoord.xy) * 0.20;
          if (vMossEdge < threshold * 0.86) discard;
        }
        if (uCameraFadeDist > 0.01) {
          float camDist = length(vForestWorldPos - cameraPosition);
          float fadeT = smoothstep(uCameraFadeDist * 0.48, uCameraFadeDist, camDist);
          if (fadeT < bayer4x4(gl_FragCoord.xy)) discard;
        }`
      )
      .replace(
        'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
        `float rawNL = dot( geometryNormal, directLight.direction );
        float dotNL = saturate( rawNL );
        float dither = (bayer4x4(gl_FragCoord.xy) - 0.5) * (0.65 / max(2.0, uCelSteps));
        float dapple = mix(1.0, canopyDapple(vForestWorldPos, uTime), uDappleStrength);
        float litVal = saturate(dotNL * dapple + dither);
        // Painterly quantized pixel-art light bands
        float celNL = floor(litVal * uCelSteps + 0.35) / uCelSteps;
        dotNL = mix(dotNL * dapple, celNL, 0.78);
        // Warm translucent leaf scatter when backlit or sun-grazed
        if (uSubsurface > 0.001) {
          float backLit = saturate(dot(-geometryNormal, directLight.direction) * 0.55 + 0.45);
          dotNL += backLit * uSubsurface * dapple * 0.52;
        }`
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        `// Warm sun-kissed top-edge pixel rim on moss & bark
        vec3 viewW = normalize(cameraPosition - vForestWorldPos);
        vec3 facingNormal = normalize(vForestWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        float rim = pow(1.0 - saturate(dot(facingNormal, viewW)), 2.8);
        float topMask = smoothstep(-0.05, 0.45, facingNormal.y);
        float sunTop = saturate(dot(facingNormal, uSunDir) * 0.65 + 0.35) * topMask;
        vec3 warmRim = vec3(1.05, 1.0, 0.6) * rim * sunTop * uRimStrength;

        // Subtle cool-teal depth lift in deep shadows so dark bark never crushes to flat black
        vec3 shadowTint = vec3(0.025, 0.055, 0.052) * diffuseColor.rgb;
        vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + shadowTint + warmRim + totalEmissiveRadiance;`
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
