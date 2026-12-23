import * as THREE from 'three';

/**
 * Multi-Pass HD-2D / 3D Pixel-Art Optical Rendering Pipeline:
 *
 * Pass 1 (pixelTarget):
 *   Low-resolution NearestFilter HDR scene + DepthTexture.
 *   Gives authentic razor-sharp 3D pixel-art geometry & cel-dithered textures.
 *
 * Pass 2 (bloom pyramid):
 *   Extracts bright sunlit foliage highlights (HDR > threshold) & runs wide
 *   separable Gaussian bloom for dreamy sunlit glow around the hero sprouts.
 *
 * Pass 3 (overlayTarget):
 *   High-resolution volumetric Tyndall sunbeams + depth-aware bokeh forest spores,
 *   depth-occluded against Pass 1's DepthTexture.
 *
 * Pass 3.5 (dofTarget, half-resolution):
 *   True Depth + Tilt-Shift Macro Vogel-Disc Bokeh DOF gather (6 foreground-bleed probes +
 *   28-tap golden-angle disc) evaluated at half physical resolution (~4x less fill-rate
 *   bandwidth with zero visual loss since bokeh is inherently smooth low-frequency optics).
 *
 * Pass 4 (compositePass -> screen):
 *   Full-resolution exact-pixel assembly:
 *   - Keeps the focal plane (the two fallen ancient trees & Lucas) 100% razor-sharp pixels
 *     with full-resolution depth silhouette creases & zero background bleed!
 *   - Blends seamlessly into the silky half-res optical bokeh on out-of-focus regions and
 *     near-foreground overlays.
 *   - Composites Bloom + Tyndall Sunbeams + Bokeh Spores + ACES Filmic forest grading + exact sRGB OETF.
 */
export class PixelDofPipeline {
  constructor(
    renderer,
    {
      pixelScale = 3,
      dofStrength = 1.0,
      tiltStrength = 0.38,
      bloomStrength = 0.62,
      dofScale = 0.5,
      overlayScale = 0.85
    } = {}
  ) {
    this.renderer = renderer;
    this.pixelScale = pixelScale;
    this.dofStrength = dofStrength;
    this.tiltStrength = tiltStrength;
    this.bloomStrength = bloomStrength;
    this.dofScale = dofScale;
    this.overlayScale = overlayScale;
    this.bloomThreshold = 0.72;
    this.bloomBoost = 1.0;
    this.exposure = 1.04;
    this.clearColor = new THREE.Color(0x1e3832);
    this.gradeShadow = new THREE.Vector3(-0.008, 0.007, 0.012);
    this.gradeHighlight = new THREE.Vector3(0.018, 0.014, -0.006);
    this.vignetteMin = 0.76;
    this.focusDistance = 18.5;
    this.focusRange = 6.2;
    this.sunDir = new THREE.Vector3(-0.68, 0.68, 0.22).normalize();
    this.edgeHighlightTint = new THREE.Vector3(1.05, 1.0, 0.6);
    this.celestialPresence = 1.0;
    this._sunViewDir = new THREE.Vector3();

    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.pixelStep = Math.max(1, Math.round(pixelScale));
    this.pixelWidth = 320;
    this.pixelHeight = 180;

    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this._initPasses();
  }

  _createTarget(w, h, { nearest = false, withDepth = false } = {}) {
    const filter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
    const rt = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: filter,
      magFilter: filter,
      generateMipmaps: false,
      depthBuffer: withDepth,
      stencilBuffer: false
    });
    if (withDepth) {
      const depthTex = new THREE.DepthTexture(Math.max(1, w), Math.max(1, h), THREE.UnsignedIntType);
      depthTex.format = THREE.DepthFormat;
      depthTex.minFilter = THREE.NearestFilter;
      depthTex.magFilter = THREE.NearestFilter;
      rt.depthTexture = depthTex;
    }
    return rt;
  }

  _initPasses() {
    this.pixelTarget = this._createTarget(320, 180, { nearest: true, withDepth: true });
    this.bloomTargetA = this._createTarget(160, 90, { nearest: false, withDepth: false });
    this.bloomTargetB = this._createTarget(160, 90, { nearest: false, withDepth: false });
    this.overlayTarget = this._createTarget(640, 360, { nearest: false, withDepth: false });
    this.dofTarget = this._createTarget(480, 270, { nearest: false, withDepth: false });

    const baseVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;

    const sharedDofMathGlsl = `
      float linearizeDepth(float depth) {
        float zNdc = depth * 2.0 - 1.0;
        return (2.0 * uCameraNear * uCameraFar) / (uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear));
      }

      // Signed Circle-of-Confusion: negative = near foreground, 0 = razor-sharp focal plane, positive = far forest
      float computeSignedCoC(float linearZ, vec2 uv) {
        float halfBand = uFocusRange * 0.52;
        float diff = linearZ - uFocusDistance;
        float depthCoC = 0.0;

        if (diff < -halfBand) {
          // Near foreground mosses & overhanging tree branches blur smoothly into creamy macro bokeh
          float nearT = (-diff - halfBand) / max(1.0, uFocusDistance * 0.32);
          // In close-up macro view (focusDistance < 6m), cap extreme foreground smear so nearby moss stays readable
          float closeCap = mix(0.62, 1.0, smoothstep(2.4, 7.5, uFocusDistance));
          depthCoC = -clamp(nearT, 0.0, closeCap);
        } else if (diff > halfBand) {
          // Distant primordial forest sea dissolves into dreamy deep bokeh
          float farT = (diff - halfBand) / max(2.0, uFocusRange * 2.1);
          depthCoC = clamp(farT, 0.0, 1.0);
        }

        // Subtle Tilt-Shift miniature lens assist near extreme top/bottom of frame
        float vDist = abs(uv.y - 0.50);
        float tiltMask = smoothstep(0.23, 0.50, vDist) * uTiltStrength;
        if (abs(depthCoC) < tiltMask) {
          float signHint = diff < 0.0 ? -1.0 : 1.0;
          // Protect the crisp focal fallen ancient trees in the center focal band
          float heroProtect = smoothstep(0.0, halfBand * 0.8, abs(diff));
          depthCoC = mix(depthCoC, signHint * tiltMask, heroProtect * 0.85);
        }

        return depthCoC * uDofStrength;
      }
    `;

    // --- Pass 2A: HDR Bright-Pass Extraction ---
    this.bloomExtractMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: this.pixelTarget.texture },
        uThreshold: { value: 0.72 },
        uKnee: { value: 0.35 }
      },
      vertexShader: baseVert,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uThreshold;
        uniform float uKnee;
        varying vec2 vUv;

        void main() {
          vec3 col = texture2D(tDiffuse, vUv).rgb;
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float soft = clamp((lum - uThreshold + uKnee) / (2.0 * uKnee + 0.0001), 0.0, 1.0);
          soft = soft * soft;
          float contrib = max(soft * uKnee, lum - uThreshold) / max(lum, 0.0001);
          gl_FragColor = vec4(col * max(0.0, contrib), 1.0);
        }
      `
    });
    this.bloomExtractScene = new THREE.Scene();
    this.bloomExtractScene.add(new THREE.Mesh(this.quadGeo, this.bloomExtractMat));

    // --- Pass 2B: Separable 9-tap Gaussian Blur ---
    this.blurMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        uDirection: { value: new THREE.Vector2(1, 0) },
        uTexelSize: { value: new THREE.Vector2(1 / 320, 1 / 180) }
      },
      vertexShader: baseVert,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uDirection;
        uniform vec2 uTexelSize;
        varying vec2 vUv;

        void main() {
          vec2 stepUv = uDirection * uTexelSize;
          vec3 acc = texture2D(tDiffuse, vUv).rgb * 0.2270270;
          acc += texture2D(tDiffuse, vUv + stepUv * 1.3846154).rgb * 0.3162162;
          acc += texture2D(tDiffuse, vUv - stepUv * 1.3846154).rgb * 0.3162162;
          acc += texture2D(tDiffuse, vUv + stepUv * 3.2307692).rgb * 0.0702703;
          acc += texture2D(tDiffuse, vUv - stepUv * 3.2307692).rgb * 0.0702703;
          gl_FragColor = vec4(acc, 1.0);
        }
      `
    });
    this.blurScene = new THREE.Scene();
    this.blurScene.add(new THREE.Mesh(this.quadGeo, this.blurMat));

    // --- Pass 3.5: Half-Resolution True Depth + Tilt-Shift Macro Vogel-Disc Bokeh Gather ---
    this.dofMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tPixelScene: { value: this.pixelTarget.texture },
        tSceneDepth: { value: this.pixelTarget.depthTexture },
        uPixelRes: { value: new THREE.Vector2(320, 180) },
        uCameraNear: { value: 0.5 },
        uCameraFar: { value: 130.0 },
        uFocusDistance: { value: this.focusDistance },
        uFocusRange: { value: this.focusRange },
        uDofStrength: { value: this.dofStrength },
        uTiltStrength: { value: this.tiltStrength }
      },
      vertexShader: baseVert,
      fragmentShader: `
        uniform sampler2D tPixelScene;
        uniform sampler2D tSceneDepth;
        uniform vec2 uPixelRes;
        uniform float uCameraNear;
        uniform float uCameraFar;
        uniform float uFocusDistance;
        uniform float uFocusRange;
        uniform float uDofStrength;
        uniform float uTiltStrength;

        varying vec2 vUv;

        ${sharedDofMathGlsl}

        void main() {
          vec2 pixelUv = clamp(vUv, 0.0005, 0.9995);
          vec3 sharpCol = texture2D(tPixelScene, pixelUv).rgb;
          float centerZ = linearizeDepth(texture2D(tSceneDepth, pixelUv).r);
          float centerSignedCoC = computeSignedCoC(centerZ, pixelUv);
          float centerCoC = abs(centerSignedCoC);

          float aspect = uPixelRes.x / max(1.0, uPixelRes.y);
          float maxRadius = 0.022;
          vec2 aspectScale = vec2(1.0 / aspect, 1.0);

          // 6 fast probes for near-foreground bokeh bleeding softly over crisp focal trees
          float nearBleedCoC = 0.0;
          for (int p = 0; p < 6; p++) {
            float a = float(p) * 1.0471975;
            vec2 probeUv = clamp(pixelUv + vec2(cos(a), sin(a)) * aspectScale * maxRadius * 0.75 * uDofStrength, 0.001, 0.999);
            float pz = linearizeDepth(texture2D(tSceneDepth, probeUv).r);
            float pCoC = computeSignedCoC(pz, probeUv);
            if (pCoC < -0.10 && pz < centerZ - 0.8) {
              nearBleedCoC = max(nearBleedCoC, -pCoC);
            }
          }

          float nearBleed = nearBleedCoC * 0.88;
          float gatherCoC = max(centerCoC, nearBleed);
          vec3 bokehCol = sharpCol;

          if (gatherCoC > 0.018) {
            const int TAPS = 28;
            const float GOLDEN_ANGLE = 2.39996323;

            vec3 colAcc = sharpCol * 0.85;
            float weightAcc = 0.85;

            for (int i = 1; i <= TAPS; i++) {
              float fi = float(i);
              float r = sqrt(fi / float(TAPS)) * gatherCoC * maxRadius;
              float theta = fi * GOLDEN_ANGLE;
              vec2 offset = vec2(cos(theta), sin(theta)) * r * aspectScale;
              vec2 sampleUv = clamp(pixelUv + offset, 0.001, 0.999);

              vec3 sCol = texture2D(tPixelScene, sampleUv).rgb;
              float sZ = linearizeDepth(texture2D(tSceneDepth, sampleUv).r);
              float sSigned = computeSignedCoC(sZ, sampleUv);
              float sCoC = abs(sSigned);

              float w = 1.0;
              if (sZ > centerZ + 0.65) {
                // Prevent blurry far background from bleeding halos onto sharp foreground edges!
                w = smoothstep(0.0, 0.25, centerCoC) * clamp(sCoC / max(0.05, gatherCoC), 0.0, 1.0);
              } else if (sZ < centerZ - 0.65) {
                // Allow blurry near foreground branches/ferns to bleed softly over sharper hero trees!
                w = smoothstep(0.04, 0.35, -sSigned) * 1.15;
              } else {
                w = clamp(sCoC / max(0.05, gatherCoC), 0.25, 1.0);
              }

              // Subtle photographic bokeh highlight sparkle boost on distant sunlit leaves
              float lum = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
              float bokehHighlight = 1.0 + smoothstep(0.55, 1.4, lum) * 0.65 * sCoC;
              w *= bokehHighlight;

              colAcc += sCol * w;
              weightAcc += w;
            }

            bokehCol = colAcc / max(0.0001, weightAcc);
          }

          // Store gathered bokeh color in RGB and near-foreground bleed CoC in A
          gl_FragColor = vec4(bokehCol, nearBleed);
        }
      `
    });
    this.dofScene = new THREE.Scene();
    this.dofScene.add(new THREE.Mesh(this.quadGeo, this.dofMat));

    // --- Pass 4: Final Full-Res Exact-Pixel + Half-Res Bokeh + Sunbeam/Spore/Bloom Composite ---
    this.compositeMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tPixelScene: { value: this.pixelTarget.texture },
        tSceneDepth: { value: this.pixelTarget.depthTexture },
        tDof: { value: this.dofTarget.texture },
        tBloom: { value: this.bloomTargetA.texture },
        tOverlay: { value: this.overlayTarget.texture },
        uResolution: { value: new THREE.Vector2(1280, 720) },
        uPixelRes: { value: new THREE.Vector2(320, 180) },
        uPixelStep: { value: 3.0 },
        uCameraNear: { value: 0.5 },
        uCameraFar: { value: 130.0 },
        uFocusDistance: { value: this.focusDistance },
        uFocusRange: { value: this.focusRange },
        uDofStrength: { value: this.dofStrength },
        uTiltStrength: { value: this.tiltStrength },
        uBloomStrength: { value: this.bloomStrength },
        uEdgeStrength: { value: 0.16 },
        uSunScreenDir: { value: new THREE.Vector2(-0.707, 0.707) },
        uEdgeHighlightTint: { value: this.edgeHighlightTint.clone() },
        uCelestialPresence: { value: this.celestialPresence },
        uExposure: { value: this.exposure },
        uGradeShadow: { value: this.gradeShadow.clone() },
        uGradeHighlight: { value: this.gradeHighlight.clone() },
        uVignetteMin: { value: this.vignetteMin }
      },
      vertexShader: baseVert,
      fragmentShader: `
        uniform sampler2D tPixelScene;
        uniform sampler2D tSceneDepth;
        uniform sampler2D tDof;
        uniform sampler2D tBloom;
        uniform sampler2D tOverlay;
        uniform vec2 uResolution;
        uniform vec2 uPixelRes;
        uniform float uPixelStep;
        uniform float uCameraNear;
        uniform float uCameraFar;
        uniform float uFocusDistance;
        uniform float uFocusRange;
        uniform float uDofStrength;
        uniform float uTiltStrength;
        uniform float uBloomStrength;
        uniform float uEdgeStrength;
        uniform vec2 uSunScreenDir;
        uniform vec3 uEdgeHighlightTint;
        uniform float uCelestialPresence;
        uniform float uExposure;
        uniform vec3 uGradeShadow;
        uniform vec3 uGradeHighlight;
        uniform float uVignetteMin;

        varying vec2 vUv;

        ${sharedDofMathGlsl}

        vec3 acesFilm(vec3 x) {
          const float a = 2.51;
          const float b = 0.03;
          const float c = 2.43;
          const float d = 0.59;
          const float e = 0.14;
          return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }

        // Exact IEC 61966-2-1 linear -> sRGB OETF transfer
        vec3 linearToSrgb(vec3 c) {
          vec3 clamped = clamp(c, 0.0, 1.0);
          vec3 low = clamped * 12.92;
          vec3 high = 1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055;
          return mix(low, high, step(vec3(0.0031308), clamped));
        }

        void main() {
          // Exact integer-multiple pixel mapping: every pixelTarget texel occupies exactly uPixelStep x uPixelStep physical pixels
          vec2 gridSize = uPixelRes * uPixelStep;
          vec2 pad = (gridSize - uResolution) * 0.5;
          vec2 pixelUv = clamp((gl_FragCoord.xy + pad) / gridSize, 0.0005, 0.9995);

          vec3 sharpCol = texture2D(tPixelScene, pixelUv).rgb;
          float centerZ = linearizeDepth(texture2D(tSceneDepth, pixelUv).r);
          float centerCoC = abs(computeSignedCoC(centerZ, pixelUv));

          // Dual-channel 1px pixel-art edge craft on sharp in-focus hero elements (t3ssel8r):
          //   1. Distance-adaptive dark contact crease where a deeper surface tucks behind a closer object
          //   2. Sun-directional 1px convex crest micro-highlight strictly on sunlit ridges & overhangs
          //      (never brightens dark shadowed log bellies, dark boulders, or Lucas's pure-black eyes!)
          if (centerCoC < 0.25 && uEdgeStrength > 0.001) {
            vec2 pxStep = 1.0 / uPixelRes;
            float zR = linearizeDepth(texture2D(tSceneDepth, pixelUv + vec2(pxStep.x, 0.0)).r);
            float zU = linearizeDepth(texture2D(tSceneDepth, pixelUv + vec2(0.0, pxStep.y)).r);
            float zL = linearizeDepth(texture2D(tSceneDepth, pixelUv - vec2(pxStep.x, 0.0)).r);
            float zD = linearizeDepth(texture2D(tSceneDepth, pixelUv - vec2(0.0, pxStep.y)).r);
            float sharpFactor = 1.0 - smoothstep(0.0, 0.25, centerCoC);

            // Channel 1: Restrained contact crease on far edge tucked behind closer object
            float minN = min(min(zR, zU), min(zL, zD));
            float creaseThresh = mix(0.14, 0.45, smoothstep(4.0, 22.0, centerZ));
            float crease = smoothstep(creaseThresh, creaseThresh * 4.2, centerZ - minN);
            sharpCol *= 1.0 - crease * uEdgeStrength * 0.72 * sharpFactor;

            // Channel 2: Sun-directional 1px convex micro-highlight (silhouettes + sharp internal ridges)
            float dR = zR - centerZ;
            float dL = zL - centerZ;
            float dU = zU - centerZ;
            float dD = zD - centerZ;
            vec2 sun2 = uSunScreenDir;
            float sunJumpX = sun2.x > 0.0 ? max(0.0, dR) * sun2.x : max(0.0, dL) * (-sun2.x);
            float sunJumpY = sun2.y > 0.0 ? max(0.0, dU) * sun2.y : max(0.0, dD) * (-sun2.y);
            float rimThresh = mix(0.20, 0.62, smoothstep(4.0, 22.0, centerZ));
            float sunSilhouette = smoothstep(rimThresh, rimThresh * 3.6, sunJumpX + sunJumpY);

            // 1px perspective-invariant internal convex ridge curvature (0 on flat planes & gentle rock bevels)
            float pxWorld = max(0.008, centerZ * 0.0022);
            float cap = pxWorld * 6.0;
            float cX = (clamp(dL, -cap, cap) + clamp(dR, -cap, cap)) * 0.5 / pxWorld;
            float cY = (clamp(dD, -cap, cap) + clamp(dU, -cap, cap)) * 0.5 / pxWorld;
            float ridgeX = (dL > 0.0 && dR > 0.0) ? max(0.0, cX) : 0.0;
            float ridgeY = (dD > 0.0 && dU > 0.0) ? max(0.0, cY) : 0.0;
            float convexRidge = smoothstep(0.62, 2.0, max(ridgeX, ridgeY));

            float pxLuma = dot(sharpCol, vec3(0.2126, 0.7152, 0.0722));
            // Keep deep shadows, dark valley boulders & Lucas's pitch-black eyes 100% untouched
            float litProtect = smoothstep(0.045, 0.20, pxLuma);
            float convexHighlight = max(sunSilhouette * 0.92, convexRidge * 0.68) * litProtect * uCelestialPresence;
            vec3 edgeLift = sharpCol * (0.55 + uEdgeHighlightTint * 0.52);
            sharpCol += edgeLift * convexHighlight * uEdgeStrength * 0.85 * sharpFactor;
          }

          // Recombine razor-sharp full-res focal pixels with silky half-res Vogel-Disc bokeh
          vec3 finalScene = sharpCol;
          if (uDofStrength > 0.01) {
            vec4 dofSample = texture2D(tDof, pixelUv);
            // Full-res centerCoC guarantees zero far-bokeh bleed onto sharp silhouettes,
            // while dofSample.a preserves creamy near-foreground bokeh bleeding over hero logs!
            float gatherCoC = max(centerCoC, dofSample.a);
            if (gatherCoC > 0.018) {
              float blendT = smoothstep(0.018, 0.14, gatherCoC);
              finalScene = mix(sharpCol, dofSample.rgb, blendT);
            }
          }

          // Add warm sunlit foliage Bloom + silky volumetric Tyndall Sunbeams + Bokeh Spores
          vec3 bloom = texture2D(tBloom, pixelUv).rgb * uBloomStrength;
          vec3 overlay = texture2D(tOverlay, pixelUv).rgb;

          vec3 hdr = finalScene + bloom + overlay;

          // Rich primordial forest filmic color grade (dynamically adapted per time-of-day)
          hdr *= uExposure;
          vec3 mapped = acesFilm(hdr);

          // Split-toning: warm sunlit / sunset / moonlit highlights & deep emerald / plum / indigo shadows
          float luma = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
          mapped += uGradeShadow * (1.0 - smoothstep(0.0, 0.42, luma));
          mapped += uGradeHighlight * smoothstep(0.48, 0.95, luma);

          // Delicate optical macro lens vignette
          float aspect = uResolution.x / max(1.0, uResolution.y);
          vec2 vigPos = (vUv - 0.5) * vec2(aspect * 0.62, 1.0);
          float vig = 1.0 - smoothstep(0.42, 0.96, dot(vigPos, vigPos));
          mapped *= mix(uVignetteMin, 1.0, vig);

          gl_FragColor = vec4(linearToSrgb(mapped), 1.0);
        }
      `
    });
    this.compositeScene = new THREE.Scene();
    this.compositeScene.add(new THREE.Mesh(this.quadGeo, this.compositeMat));
  }

  resize(cssWidth, cssHeight, dpr) {
    this.width = Math.max(1, Math.floor(cssWidth));
    this.height = Math.max(1, Math.floor(cssHeight));
    this.dpr = Math.min(2, dpr || 1);

    const drawW = Math.floor(this.width * this.dpr);
    const drawH = Math.floor(this.height * this.dpr);

    // Compute exact integer-step low-res pixel grid (eliminates uneven pixel column/row widths!)
    const pixelStep = Math.max(1, Math.round(this.pixelScale * this.dpr));
    const pw = Math.max(160, Math.ceil(drawW / pixelStep));
    const ph = Math.max(100, Math.ceil(drawH / pixelStep));
    this.pixelStep = pixelStep;
    this.pixelWidth = pw;
    this.pixelHeight = ph;

    this.pixelTarget.setSize(pw, ph);
    if (this.pixelTarget.depthTexture) {
      this.pixelTarget.depthTexture.image.width = pw;
      this.pixelTarget.depthTexture.image.height = ph;
      this.pixelTarget.depthTexture.needsUpdate = true;
    }

    // Bloom pyramid sized at half of pixelTarget (lower fill-rate + wider silky halo!)
    const bw = Math.max(96, Math.round(pw * 0.5));
    const bh = Math.max(64, Math.round(ph * 0.5));
    this.bloomTargetA.setSize(bw, bh);
    this.bloomTargetB.setSize(bw, bh);

    // High-res overlay buffer matching the exact pixel-grid aspect for zero-drift depth occlusion
    const gridW = pw * pixelStep;
    const gridH = ph * pixelStep;
    const ow = Math.max(320, Math.round(gridW * this.overlayScale));
    const oh = Math.max(200, Math.round(gridH * this.overlayScale));
    this.overlayTarget.setSize(ow, oh);

    // Half-res optical bokeh buffer (exact grid aspect, ~4x lower fill-rate with identical silky bokeh)
    const dw = Math.max(240, Math.round(gridW * this.dofScale));
    const dh = Math.max(150, Math.round(gridH * this.dofScale));
    this.dofTarget.setSize(dw, dh);

    this.dofMat.uniforms.uPixelRes.value.set(pw, ph);
    this.compositeMat.uniforms.uResolution.value.set(drawW, drawH);
    this.compositeMat.uniforms.uPixelRes.value.set(pw, ph);
    this.compositeMat.uniforms.uPixelStep.value = pixelStep;
    this.blurMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
  }

  getAspect() {
    return this.pixelWidth / Math.max(1, this.pixelHeight);
  }

  setPixelScale(scale) {
    this.pixelScale = scale;
    this.resize(this.width, this.height, this.dpr);
  }

  setQuality({ dofScale, overlayScale } = {}) {
    let changed = false;
    if (typeof dofScale === 'number' && dofScale !== this.dofScale) {
      this.dofScale = dofScale;
      changed = true;
    }
    if (typeof overlayScale === 'number' && overlayScale !== this.overlayScale) {
      this.overlayScale = overlayScale;
      changed = true;
    }
    if (changed) {
      this.resize(this.width, this.height, this.dpr);
    }
  }

  render(worldScene, overlayScene, camera, overlaySyncFns = []) {
    const renderer = this.renderer;
    const prevToneMapping = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;

    // 1. Render crisp low-res pixelated HDR world + DepthTexture
    renderer.setRenderTarget(this.pixelTarget);
    renderer.setClearColor(this.clearColor, 1);
    renderer.clear(true, true, false);
    renderer.render(worldScene, camera);

    // 2. Bloom extract + 2-stage separable wide Gaussian blur
    this.bloomExtractMat.uniforms.tDiffuse.value = this.pixelTarget.texture;
    this.bloomExtractMat.uniforms.uThreshold.value = this.bloomThreshold;
    renderer.setRenderTarget(this.bloomTargetA);
    renderer.render(this.bloomExtractScene, this.quadCamera);

    const bw = this.bloomTargetA.width;
    const bh = this.bloomTargetA.height;
    for (let pass = 0; pass < 2; pass++) {
      const spread = pass === 0 ? 1.05 : 1.95;
      this.blurMat.uniforms.uTexelSize.value.set(spread / bw, spread / bh);

      this.blurMat.uniforms.tDiffuse.value = this.bloomTargetA.texture;
      this.blurMat.uniforms.uDirection.value.set(1, 0);
      renderer.setRenderTarget(this.bloomTargetB);
      renderer.render(this.blurScene, this.quadCamera);

      this.blurMat.uniforms.tDiffuse.value = this.bloomTargetB.texture;
      this.blurMat.uniforms.uDirection.value.set(0, 1);
      renderer.setRenderTarget(this.bloomTargetA);
      renderer.render(this.blurScene, this.quadCamera);
    }

    // 3. Render high-res volumetric Tyndall sunbeams + optical bokeh spores
    //    depth-occluded against pixelTarget.depthTexture
    const ow = this.overlayTarget.width;
    const oh = this.overlayTarget.height;
    for (const sync of overlaySyncFns) {
      sync({
        depthTexture: this.pixelTarget.depthTexture,
        overlayWidth: ow,
        overlayHeight: oh,
        cameraNear: camera.near,
        cameraFar: camera.far,
        focusDistance: this.focusDistance,
        focusRange: this.focusRange,
        dofStrength: this.dofStrength,
        dpr: this.dpr
      });
    }

    renderer.setRenderTarget(this.overlayTarget);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.render(overlayScene, camera);

    // 3.5. Half-resolution optical Vogel-Disc Bokeh gather (skipped cleanly when DOF = 0%)
    if (this.dofStrength > 0.01) {
      const du = this.dofMat.uniforms;
      du.tPixelScene.value = this.pixelTarget.texture;
      du.tSceneDepth.value = this.pixelTarget.depthTexture;
      du.uCameraNear.value = camera.near;
      du.uCameraFar.value = camera.far;
      du.uFocusDistance.value = this.focusDistance;
      du.uFocusRange.value = this.focusRange;
      du.uDofStrength.value = this.dofStrength;
      du.uTiltStrength.value = this.tiltStrength;
      renderer.setRenderTarget(this.dofTarget);
      renderer.render(this.dofScene, this.quadCamera);
    }

    // 4. Final full-res composite: Sharp Pixel Crease + Half-Res Bokeh + Bloom + Sunbeams + Filmic Grade
    const cu = this.compositeMat.uniforms;
    cu.tPixelScene.value = this.pixelTarget.texture;
    cu.tSceneDepth.value = this.pixelTarget.depthTexture;
    cu.tDof.value = this.dofTarget.texture;
    cu.tBloom.value = this.bloomTargetA.texture;
    cu.tOverlay.value = this.overlayTarget.texture;
    cu.uCameraNear.value = camera.near;
    cu.uCameraFar.value = camera.far;
    cu.uFocusDistance.value = this.focusDistance;
    cu.uFocusRange.value = this.focusRange;
    cu.uDofStrength.value = this.dofStrength;
    cu.uTiltStrength.value = this.tiltStrength;
    cu.uBloomStrength.value = this.bloomStrength * this.bloomBoost;
    this._sunViewDir.copy(this.sunDir).transformDirection(camera.matrixWorldInverse);
    const sLen = Math.hypot(this._sunViewDir.x, this._sunViewDir.y);
    if (sLen > 0.05) {
      cu.uSunScreenDir.value.set(this._sunViewDir.x / sLen, this._sunViewDir.y / sLen);
    } else {
      cu.uSunScreenDir.value.set(0.0, 1.0);
    }
    cu.uEdgeHighlightTint.value.copy(this.edgeHighlightTint);
    cu.uCelestialPresence.value = this.celestialPresence;
    cu.uExposure.value = this.exposure;
    cu.uGradeShadow.value.copy(this.gradeShadow);
    cu.uGradeHighlight.value.copy(this.gradeHighlight);
    cu.uVignetteMin.value = this.vignetteMin;

    renderer.setRenderTarget(null);
    renderer.render(this.compositeScene, this.quadCamera);

    renderer.toneMapping = prevToneMapping;
  }

  dispose() {
    this.pixelTarget.dispose();
    this.bloomTargetA.dispose();
    this.bloomTargetB.dispose();
    this.overlayTarget.dispose();
    this.dofTarget.dispose();
    this.quadGeo.dispose();
    this.bloomExtractMat.dispose();
    this.blurMat.dispose();
    this.dofMat.dispose();
    this.compositeMat.dispose();
  }
}
