import * as THREE from 'three';

/**
 * Unified 5-Stage + Continuous 24h Time-of-Day Director for the Primordial Pixel Forest.
 *
 * Design anchors:
 * - `noon` (12.5h) is 100% locked to the project's GEMINI.md Art Baseline.
 * - `dawn`, `dusk`, `night`, and `midnight` deliver four distinct HD-2D pixel-art moods
 *   driving light angle, shadow projection, sun/moonbeams, 3-tone mist, starlight,
 *   bioluminescent Mycena fungi, firefly transformation, breeze cadence, and filmic grading.
 * - Exposes both preset transitions (`TIME_PRESETS`, `lerpTimeState`) and continuous 24h
 *   evaluation (`evaluateTimeOfDay(hour24)`) ready for future real-time clock synchronization.
 */

function makeState(cfg) {
  return {
    key: cfg.key,
    hour: cfg.hour,
    sunDir: new THREE.Vector3(...cfg.sunDir).normalize(),
    sunColor: new THREE.Color(cfg.sunColor),
    sunIntensity: cfg.sunIntensity,
    hemiSky: new THREE.Color(cfg.hemiSky),
    hemiGround: new THREE.Color(cfg.hemiGround),
    hemiIntensity: cfg.hemiIntensity,
    bounceUpperColor: new THREE.Color(cfg.bounceUpperColor),
    bounceUpperIntensity: cfg.bounceUpperIntensity,
    bounceLowerColor: new THREE.Color(cfg.bounceLowerColor),
    bounceLowerIntensity: cfg.bounceLowerIntensity,
    bounceHollowColor: new THREE.Color(cfg.bounceHollowColor),
    bounceHollowIntensity: cfg.bounceHollowIntensity,
    fogLow: new THREE.Color(cfg.fogLow),
    fogHigh: new THREE.Color(cfg.fogHigh),
    fogSun: new THREE.Color(cfg.fogSun),
    fogNear: cfg.fogNear,
    fogFar: cfg.fogFar,
    rimColor: new THREE.Vector3(...cfg.rimColor),
    shadowTint: new THREE.Vector3(...cfg.shadowTint),
    skyClear: new THREE.Color(cfg.skyClear),
    starStrength: cfg.starStrength,
    beamScale: cfg.beamScale,
    beamWarmTint: new THREE.Color(cfg.beamWarmTint),
    beamTipTint: new THREE.Color(cfg.beamTipTint),
    sporeNightFactor: cfg.sporeNightFactor,
    sporeDayTint: new THREE.Color(cfg.sporeDayTint),
    sporeGlowBoost: cfg.sporeGlowBoost,
    fungiGlow: cfg.fungiGlow,
    windMultiplier: cfg.windMultiplier,
    exposure: cfg.exposure,
    bloomThreshold: cfg.bloomThreshold,
    bloomBoost: cfg.bloomBoost,
    gradeShadow: new THREE.Vector3(...cfg.gradeShadow),
    gradeHighlight: new THREE.Vector3(...cfg.gradeHighlight),
    vignetteMin: cfg.vignetteMin
  };
}

export const TIME_PRESETS = {
  // 清晨 (06:30): Low slanting dewy apricot-jade dawn rays + thick misty valley fog + hushed morning breeze
  dawn: makeState({
    key: 'dawn',
    hour: 6.5,
    sunDir: [-0.86, 0.42, -0.26],
    sunColor: '#ffe0be',
    sunIntensity: 2.2,
    hemiSky: '#a4d8d4',
    hemiGround: '#243e38',
    hemiIntensity: 1.32,
    bounceUpperColor: '#d8f6d2',
    bounceUpperIntensity: 1.05,
    bounceLowerColor: '#c0ebd0',
    bounceLowerIntensity: 0.72,
    bounceHollowColor: '#92dbb0',
    bounceHollowIntensity: 0.88,
    fogLow: '#335d5c',
    fogHigh: '#c4dfd6',
    fogSun: '#ffe6c6',
    fogNear: 13.5,
    fogFar: 54.0,
    rimColor: [1.14, 0.96, 0.78],
    shadowTint: [0.032, 0.068, 0.072],
    skyClear: '#274848',
    starStrength: 0.05,
    beamScale: 1.08,
    beamWarmTint: '#ffe3bc',
    beamTipTint: '#c6f0d8',
    sporeNightFactor: 0.06,
    sporeDayTint: '#e8fff4',
    sporeGlowBoost: 0.88,
    fungiGlow: 0.05,
    windMultiplier: 0.75,
    exposure: 1.02,
    bloomThreshold: 0.68,
    bloomBoost: 1.08,
    gradeShadow: [-0.006, 0.012, 0.018],
    gradeHighlight: [0.022, 0.012, 0.002],
    vignetteMin: 0.78
  }),

  // 正午 (12:30): 100% LOCKED TO GEMINI.md ART BASELINE!
  noon: makeState({
    key: 'noon',
    hour: 12.5,
    sunDir: [-0.68, 0.68, 0.22],
    sunColor: '#fff0c0',
    sunIntensity: 2.65,
    hemiSky: '#92d2a8',
    hemiGround: '#223626',
    hemiIntensity: 1.25,
    bounceUpperColor: '#e8ffa8',
    bounceUpperIntensity: 1.45,
    bounceLowerColor: '#dcf898',
    bounceLowerIntensity: 0.95,
    bounceHollowColor: '#a6e46a',
    bounceHollowIntensity: 1.15,
    fogLow: '#274a42',
    fogHigh: '#a4c99e',
    fogSun: '#e3f0b8',
    fogNear: 18.0,
    fogFar: 68.0,
    rimColor: [1.05, 1.0, 0.6],
    shadowTint: [0.025, 0.055, 0.052],
    skyClear: '#1e3832',
    starStrength: 0.0,
    beamScale: 1.0,
    beamWarmTint: '#fff2b6',
    beamTipTint: '#d6f498',
    sporeNightFactor: 0.0,
    sporeDayTint: '#ffffff',
    sporeGlowBoost: 1.0,
    fungiGlow: 0.0,
    windMultiplier: 1.0,
    exposure: 1.04,
    bloomThreshold: 0.72,
    bloomBoost: 1.0,
    gradeShadow: [-0.008, 0.007, 0.012],
    gradeHighlight: [0.018, 0.014, -0.006],
    vignetteMin: 0.76
  }),

  // 黄昏 (18:00): Dramatic opposite-angle molten amber sunset rays + plum-indigo twilight shadows + brisker evening breeze
  dusk: makeState({
    key: 'dusk',
    hour: 18.0,
    sunDir: [0.82, 0.46, 0.08],
    sunColor: '#ff9b52',
    sunIntensity: 2.95,
    hemiSky: '#b87a7e',
    hemiGround: '#241d30',
    hemiIntensity: 1.06,
    bounceUpperColor: '#ffb96a',
    bounceUpperIntensity: 1.35,
    bounceLowerColor: '#e69756',
    bounceLowerIntensity: 0.95,
    bounceHollowColor: '#96a850',
    bounceHollowIntensity: 0.76,
    fogLow: '#2b2438',
    fogHigh: '#a26b62',
    fogSun: '#ffb464',
    fogNear: 15.5,
    fogFar: 60.0,
    rimColor: [1.28, 0.72, 0.34],
    shadowTint: [0.042, 0.026, 0.058],
    skyClear: '#221a2b',
    starStrength: 0.1,
    beamScale: 1.2,
    beamWarmTint: '#ffad58',
    beamTipTint: '#f2ce74',
    sporeNightFactor: 0.24,
    sporeDayTint: '#ffd89e',
    sporeGlowBoost: 1.15,
    fungiGlow: 0.24,
    windMultiplier: 1.25,
    exposure: 1.02,
    bloomThreshold: 0.62,
    bloomBoost: 1.16,
    gradeShadow: [0.01, -0.004, 0.022],
    gradeHighlight: [0.034, 0.01, -0.016],
    vignetteMin: 0.72
  }),

  // 夜晚 (21:15): Crisp silvery-cyan moonrise beams + canopy stars + waking bioluminescent Mycena & fireflies
  night: makeState({
    key: 'night',
    hour: 21.25,
    sunDir: [-0.46, 0.78, -0.38],
    sunColor: '#a6d2ff',
    sunIntensity: 1.5,
    hemiSky: '#4a7ba8',
    hemiGround: '#11222a',
    hemiIntensity: 0.94,
    bounceUpperColor: '#569aa8',
    bounceUpperIntensity: 0.56,
    bounceLowerColor: '#427f8c',
    bounceLowerIntensity: 0.42,
    bounceHollowColor: '#3a8c84',
    bounceHollowIntensity: 0.58,
    fogLow: '#112532',
    fogHigh: '#39627a',
    fogSun: '#8ec4e2',
    fogNear: 15.5,
    fogFar: 56.0,
    rimColor: [0.58, 0.94, 1.2],
    shadowTint: [0.015, 0.038, 0.06],
    skyClear: '#0c1b26',
    starStrength: 0.76,
    beamScale: 0.68,
    beamWarmTint: '#9ad6ff',
    beamTipTint: '#64bcc6',
    sporeNightFactor: 0.84,
    sporeDayTint: '#a6e8ff',
    sporeGlowBoost: 1.45,
    fungiGlow: 0.82,
    windMultiplier: 0.62,
    exposure: 0.96,
    bloomThreshold: 0.48,
    bloomBoost: 1.32,
    gradeShadow: [-0.01, 0.004, 0.022],
    gradeHighlight: [-0.004, 0.014, 0.026],
    vignetteMin: 0.66
  }),

  // 午夜 (00:30): Deep hushed sanctuary — faint zenith moonshine, pixel starfield, glowing Mycena & firefly symphony
  midnight: makeState({
    key: 'midnight',
    hour: 0.5,
    sunDir: [0.24, 0.88, -0.38],
    sunColor: '#78b0ec',
    sunIntensity: 0.98,
    hemiSky: '#2f5882',
    hemiGround: '#0a161e',
    hemiIntensity: 0.74,
    bounceUpperColor: '#3a8a9c',
    bounceUpperIntensity: 0.4,
    bounceLowerColor: '#2d7082',
    bounceLowerIntensity: 0.3,
    bounceHollowColor: '#2a9288',
    bounceHollowIntensity: 0.5,
    fogLow: '#091522',
    fogHigh: '#1d3c56',
    fogSun: '#5c92ba',
    fogNear: 13.5,
    fogFar: 50.0,
    rimColor: [0.44, 0.88, 1.18],
    shadowTint: [0.012, 0.03, 0.056],
    skyClear: '#060f18',
    starStrength: 1.2,
    beamScale: 0.46,
    beamWarmTint: '#78c4fa',
    beamTipTint: '#48aebc',
    sporeNightFactor: 1.0,
    sporeDayTint: '#8cd8ff',
    sporeGlowBoost: 1.72,
    fungiGlow: 1.3,
    windMultiplier: 0.45,
    exposure: 0.88,
    bloomThreshold: 0.42,
    bloomBoost: 1.46,
    gradeShadow: [-0.01, 0.002, 0.024],
    gradeHighlight: [-0.006, 0.016, 0.028],
    vignetteMin: 0.58
  })
};

const CHRONO_KEYS = ['midnight', 'dawn', 'noon', 'dusk', 'night'];

export function cloneTimeState(src) {
  return {
    key: src.key,
    hour: src.hour,
    sunDir: src.sunDir.clone(),
    sunColor: src.sunColor.clone(),
    sunIntensity: src.sunIntensity,
    hemiSky: src.hemiSky.clone(),
    hemiGround: src.hemiGround.clone(),
    hemiIntensity: src.hemiIntensity,
    bounceUpperColor: src.bounceUpperColor.clone(),
    bounceUpperIntensity: src.bounceUpperIntensity,
    bounceLowerColor: src.bounceLowerColor.clone(),
    bounceLowerIntensity: src.bounceLowerIntensity,
    bounceHollowColor: src.bounceHollowColor.clone(),
    bounceHollowIntensity: src.bounceHollowIntensity,
    fogLow: src.fogLow.clone(),
    fogHigh: src.fogHigh.clone(),
    fogSun: src.fogSun.clone(),
    fogNear: src.fogNear,
    fogFar: src.fogFar,
    rimColor: src.rimColor.clone(),
    shadowTint: src.shadowTint.clone(),
    skyClear: src.skyClear.clone(),
    starStrength: src.starStrength,
    beamScale: src.beamScale,
    beamWarmTint: src.beamWarmTint.clone(),
    beamTipTint: src.beamTipTint.clone(),
    sporeNightFactor: src.sporeNightFactor,
    sporeDayTint: src.sporeDayTint.clone(),
    sporeGlowBoost: src.sporeGlowBoost,
    fungiGlow: src.fungiGlow,
    windMultiplier: src.windMultiplier,
    exposure: src.exposure,
    bloomThreshold: src.bloomThreshold,
    bloomBoost: src.bloomBoost,
    gradeShadow: src.gradeShadow.clone(),
    gradeHighlight: src.gradeHighlight.clone(),
    vignetteMin: src.vignetteMin
  };
}

export function copyTimeState(out, src) {
  out.key = src.key;
  out.hour = src.hour;
  out.sunDir.copy(src.sunDir);
  out.sunColor.copy(src.sunColor);
  out.sunIntensity = src.sunIntensity;
  out.hemiSky.copy(src.hemiSky);
  out.hemiGround.copy(src.hemiGround);
  out.hemiIntensity = src.hemiIntensity;
  out.bounceUpperColor.copy(src.bounceUpperColor);
  out.bounceUpperIntensity = src.bounceUpperIntensity;
  out.bounceLowerColor.copy(src.bounceLowerColor);
  out.bounceLowerIntensity = src.bounceLowerIntensity;
  out.bounceHollowColor.copy(src.bounceHollowColor);
  out.bounceHollowIntensity = src.bounceHollowIntensity;
  out.fogLow.copy(src.fogLow);
  out.fogHigh.copy(src.fogHigh);
  out.fogSun.copy(src.fogSun);
  out.fogNear = src.fogNear;
  out.fogFar = src.fogFar;
  out.rimColor.copy(src.rimColor);
  out.shadowTint.copy(src.shadowTint);
  out.skyClear.copy(src.skyClear);
  out.starStrength = src.starStrength;
  out.beamScale = src.beamScale;
  out.beamWarmTint.copy(src.beamWarmTint);
  out.beamTipTint.copy(src.beamTipTint);
  out.sporeNightFactor = src.sporeNightFactor;
  out.sporeDayTint.copy(src.sporeDayTint);
  out.sporeGlowBoost = src.sporeGlowBoost;
  out.fungiGlow = src.fungiGlow;
  out.windMultiplier = src.windMultiplier;
  out.exposure = src.exposure;
  out.bloomThreshold = src.bloomThreshold;
  out.bloomBoost = src.bloomBoost;
  out.gradeShadow.copy(src.gradeShadow);
  out.gradeHighlight.copy(src.gradeHighlight);
  out.vignetteMin = src.vignetteMin;
  return out;
}

export function lerpTimeState(out, a, b, t) {
  const k = THREE.MathUtils.clamp(t, 0, 1);
  out.key = k < 0.5 ? a.key : b.key;
  out.hour = THREE.MathUtils.lerp(a.hour, b.hour, k);

  // Smooth overhead sun/moon arc interpolation (sunDir.y is always positive, never passes through zero)
  out.sunDir.lerpVectors(a.sunDir, b.sunDir, k).normalize();

  out.sunColor.copy(a.sunColor).lerp(b.sunColor, k);
  out.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, k);
  out.hemiSky.copy(a.hemiSky).lerp(b.hemiSky, k);
  out.hemiGround.copy(a.hemiGround).lerp(b.hemiGround, k);
  out.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, k);

  out.bounceUpperColor.copy(a.bounceUpperColor).lerp(b.bounceUpperColor, k);
  out.bounceUpperIntensity = THREE.MathUtils.lerp(a.bounceUpperIntensity, b.bounceUpperIntensity, k);
  out.bounceLowerColor.copy(a.bounceLowerColor).lerp(b.bounceLowerColor, k);
  out.bounceLowerIntensity = THREE.MathUtils.lerp(a.bounceLowerIntensity, b.bounceLowerIntensity, k);
  out.bounceHollowColor.copy(a.bounceHollowColor).lerp(b.bounceHollowColor, k);
  out.bounceHollowIntensity = THREE.MathUtils.lerp(a.bounceHollowIntensity, b.bounceHollowIntensity, k);

  out.fogLow.copy(a.fogLow).lerp(b.fogLow, k);
  out.fogHigh.copy(a.fogHigh).lerp(b.fogHigh, k);
  out.fogSun.copy(a.fogSun).lerp(b.fogSun, k);
  out.fogNear = THREE.MathUtils.lerp(a.fogNear, b.fogNear, k);
  out.fogFar = THREE.MathUtils.lerp(a.fogFar, b.fogFar, k);

  out.rimColor.lerpVectors(a.rimColor, b.rimColor, k);
  out.shadowTint.lerpVectors(a.shadowTint, b.shadowTint, k);
  out.skyClear.copy(a.skyClear).lerp(b.skyClear, k);
  out.starStrength = THREE.MathUtils.lerp(a.starStrength, b.starStrength, k);

  out.beamScale = THREE.MathUtils.lerp(a.beamScale, b.beamScale, k);
  out.beamWarmTint.copy(a.beamWarmTint).lerp(b.beamWarmTint, k);
  out.beamTipTint.copy(a.beamTipTint).lerp(b.beamTipTint, k);

  out.sporeNightFactor = THREE.MathUtils.lerp(a.sporeNightFactor, b.sporeNightFactor, k);
  out.sporeDayTint.copy(a.sporeDayTint).lerp(b.sporeDayTint, k);
  out.sporeGlowBoost = THREE.MathUtils.lerp(a.sporeGlowBoost, b.sporeGlowBoost, k);

  out.fungiGlow = THREE.MathUtils.lerp(a.fungiGlow, b.fungiGlow, k);
  out.windMultiplier = THREE.MathUtils.lerp(a.windMultiplier, b.windMultiplier, k);

  out.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, k);
  out.bloomThreshold = THREE.MathUtils.lerp(a.bloomThreshold, b.bloomThreshold, k);
  out.bloomBoost = THREE.MathUtils.lerp(a.bloomBoost, b.bloomBoost, k);
  out.gradeShadow.lerpVectors(a.gradeShadow, b.gradeShadow, k);
  out.gradeHighlight.lerpVectors(a.gradeHighlight, b.gradeHighlight, k);
  out.vignetteMin = THREE.MathUtils.lerp(a.vignetteMin, b.vignetteMin, k);
  return out;
}

/**
 * Evaluates a continuous 24-hour clock value [0, 24) cleanly across the 5 curated keyframes,
 * ready for future real-time synchronization (`new Date()`).
 */
export function evaluateTimeOfDay(hour24, out = cloneTimeState(TIME_PRESETS.noon)) {
  const h = ((hour24 % 24) + 24) % 24;
  const stops = CHRONO_KEYS.map((k) => TIME_PRESETS[k]);

  let prev = stops[stops.length - 1];
  let next = stops[0];
  let span = (next.hour + 24) - prev.hour;
  let rel = h >= prev.hour ? h - prev.hour : h + 24 - prev.hour;

  for (let i = 0; i < stops.length - 1; i++) {
    if (h >= stops[i].hour && h < stops[i + 1].hour) {
      prev = stops[i];
      next = stops[i + 1];
      span = next.hour - prev.hour;
      rel = h - prev.hour;
      break;
    }
  }

  const t = THREE.MathUtils.smoothstep(rel / Math.max(0.001, span), 0, 1);
  return lerpTimeState(out, prev, next, t);
}
