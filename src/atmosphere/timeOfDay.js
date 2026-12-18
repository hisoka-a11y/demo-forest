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
    celestial: cfg.celestial,
    hour: cfg.hour,
    sunDir: new THREE.Vector3(...cfg.sunDir).normalize(),
    celestialPresence: cfg.celestialPresence ?? 1.0,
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
    celestial: 'sun',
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
    celestial: 'sun',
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
    celestial: 'sun',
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
    celestial: 'moon',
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
    celestial: 'moon',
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

// Strict one-way celestial handover hours (Sun sets right -> Blue Hour -> Moon rises left, and vice versa!)
const SUNRISE_HANDOVER_H = 5.25; // 05:15
const SUNSET_HANDOVER_H = 19.35; // 19:21

const SUNRISE_DIR = new THREE.Vector3(-0.94, 0.25, -0.34).normalize();
const SUNSET_DIR = new THREE.Vector3(0.95, 0.22, -0.1).normalize();
const MOONRISE_DIR = new THREE.Vector3(-0.88, 0.34, -0.34).normalize();
const MOONSET_DIR = new THREE.Vector3(0.86, 0.32, -0.34).normalize();

const SUN_ARC_STOPS = [
  { h: SUNRISE_HANDOVER_H, dir: SUNRISE_DIR },
  { h: TIME_PRESETS.dawn.hour, dir: TIME_PRESETS.dawn.sunDir },
  { h: TIME_PRESETS.noon.hour, dir: TIME_PRESETS.noon.sunDir },
  { h: TIME_PRESETS.dusk.hour, dir: TIME_PRESETS.dusk.sunDir },
  { h: SUNSET_HANDOVER_H, dir: SUNSET_DIR }
];

const MOON_ARC_STOPS = [
  { h: SUNSET_HANDOVER_H, dir: MOONRISE_DIR },
  { h: TIME_PRESETS.night.hour, dir: TIME_PRESETS.night.sunDir },
  { h: TIME_PRESETS.midnight.hour + 24, dir: TIME_PRESETS.midnight.sunDir },
  { h: SUNRISE_HANDOVER_H + 24, dir: MOONSET_DIR }
];

function sampleArcDirection(stops, hVal, outVec) {
  if (hVal <= stops[0].h) return outVec.copy(stops[0].dir);
  const last = stops[stops.length - 1];
  if (hVal >= last.h) return outVec.copy(last.dir);
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (hVal >= a.h && hVal <= b.h) {
      const f = (hVal - a.h) / Math.max(0.0001, b.h - a.h);
      return outVec.lerpVectors(a.dir, b.dir, f).normalize();
    }
  }
  return outVec.copy(last.dir);
}

/**
 * Computes strictly monotonic LEFT -> ZENITH -> RIGHT direction & smooth horizon fade-in/out
 * for whichever celestial body (Sun by day, Moon by night) holds the sky at `hour24`.
 */
function sampleCelestialRelay(hour24, outDir) {
  const h = ((hour24 % 24) + 24) % 24;
  if (h >= SUNRISE_HANDOVER_H && h < SUNSET_HANDOVER_H) {
    // Daytime Sun Arc (05:15 -> 19:21): strictly left -> upper-left -> right!
    sampleArcDirection(SUN_ARC_STOPS, h, outDir);
    const fadeIn = THREE.MathUtils.smoothstep(h, SUNRISE_HANDOVER_H, 6.15);
    const fadeOut = 1.0 - THREE.MathUtils.smoothstep(h, 18.25, SUNSET_HANDOVER_H);
    return { celestial: 'sun', presence: fadeIn * fadeOut };
  }
  // Nighttime Moon Arc (19:21 -> 05:15): strictly left -> zenith -> right!
  const hNight = h < SUNRISE_HANDOVER_H ? h + 24 : h;
  sampleArcDirection(MOON_ARC_STOPS, hNight, outDir);
  const fadeIn = THREE.MathUtils.smoothstep(hNight, SUNSET_HANDOVER_H, 20.6);
  const fadeOut = 1.0 - THREE.MathUtils.smoothstep(hNight, 27.6, SUNRISE_HANDOVER_H + 24);
  return { celestial: 'moon', presence: fadeIn * fadeOut };
}

export function cloneTimeState(src) {
  return {
    key: src.key,
    celestial: src.celestial,
    hour: src.hour,
    sunDir: src.sunDir.clone(),
    celestialPresence: src.celestialPresence,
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
  out.celestial = src.celestial;
  out.hour = src.hour;
  out.sunDir.copy(src.sunDir);
  out.celestialPresence = src.celestialPresence;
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

export function lerpTimeState(out, a, b, t, { relayCrossCelestial = true } = {}) {
  const k = THREE.MathUtils.clamp(t, 0, 1);
  out.key = k < 0.5 ? a.key : b.key;
  out.hour = THREE.MathUtils.lerp(a.hour, b.hour, k);

  const isRelay = relayCrossCelestial && a.celestial && b.celestial && a.celestial !== b.celestial;

  if (isRelay) {
    // Sun <-> Moon manual preset relay: outgoing body continues setting/fading to 0 at k=0.5,
    // then incoming body rises fresh on the left and blooms in smoothly — NEVER sweeps backwards!
    if (k < 0.5) {
      const p = k * 2.0; // 0 -> 1
      const fade = 1.0 - THREE.MathUtils.smoothstep(p, 0.0, 1.0);
      const setTarget = a.celestial === 'sun' ? SUNSET_DIR : MOONSET_DIR;
      out.celestial = a.celestial;
      out.sunDir.lerpVectors(a.sunDir, setTarget, p * 0.45).normalize();
      out.celestialPresence = a.celestialPresence * fade;
      out.sunColor.copy(a.sunColor);
      out.sunIntensity = a.sunIntensity * fade;
      out.beamScale = a.beamScale * fade;
      out.beamWarmTint.copy(a.beamWarmTint);
      out.beamTipTint.copy(a.beamTipTint);
    } else {
      const p = (k - 0.5) * 2.0; // 0 -> 1
      const fade = THREE.MathUtils.smoothstep(p, 0.0, 1.0);
      const riseStart = b.celestial === 'sun' ? SUNRISE_DIR : MOONRISE_DIR;
      out.celestial = b.celestial;
      out.sunDir.lerpVectors(riseStart, b.sunDir, 0.55 + p * 0.45).normalize();
      out.celestialPresence = b.celestialPresence * fade;
      out.sunColor.copy(b.sunColor);
      out.sunIntensity = b.sunIntensity * fade;
      out.beamScale = b.beamScale * fade;
      out.beamWarmTint.copy(b.beamWarmTint);
      out.beamTipTint.copy(b.beamTipTint);
    }
  } else {
    // Same celestial body (Sun -> Sun or Moon -> Moon): continuous overhead glide!
    out.celestial = k < 0.5 ? a.celestial : b.celestial;
    out.sunDir.lerpVectors(a.sunDir, b.sunDir, k).normalize();
    out.celestialPresence = THREE.MathUtils.lerp(a.celestialPresence, b.celestialPresence, k);
    out.sunColor.copy(a.sunColor).lerp(b.sunColor, k);
    out.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, k);
    out.beamScale = THREE.MathUtils.lerp(a.beamScale, b.beamScale, k);
    out.beamWarmTint.copy(a.beamWarmTint).lerp(b.beamWarmTint, k);
    out.beamTipTint.copy(a.beamTipTint).lerp(b.beamTipTint, k);
  }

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

export function getClosestTimeKey(hour24) {
  const h = ((hour24 % 24) + 24) % 24;
  if (h >= 4.0 && h < 9.5) return 'dawn';
  if (h >= 9.5 && h < 15.5) return 'noon';
  if (h >= 15.5 && h < 19.6) return 'dusk';
  if (h >= 19.6 && h < 23.0) return 'night';
  return 'midnight';
}

export function formatHour24(hour24) {
  const h = ((hour24 % 24) + 24) % 24;
  const totalMins = Math.floor(h * 60);
  const hh = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Evaluates a continuous 24-hour clock value [0, 24) cleanly across the 5 curated keyframes,
 * ready for uniform time flow or future real-time synchronization (`new Date()`).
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

  const rawT = THREE.MathUtils.clamp(rel / Math.max(0.001, span), 0, 1);
  const smoothT = THREE.MathUtils.smoothstep(rawT, 0, 1);
  // Mostly linear for uniform time progression with gentle C1 corner softening across keyframes
  const t = THREE.MathUtils.lerp(rawT, smoothT, 0.3);
  lerpTimeState(out, prev, next, t, { relayCrossCelestial: false });

  // Override celestial direction, beam intensity & light color with strict one-way Sun <-> Moon relay!
  const relay = sampleCelestialRelay(h, out.sunDir);
  out.celestial = relay.celestial;
  out.celestialPresence = relay.presence;

  // Keep beam & directional light color faithful to whichever celestial body is active
  if (relay.celestial === 'sun') {
    if (h >= TIME_PRESETS.dusk.hour) {
      out.sunColor.copy(TIME_PRESETS.dusk.sunColor);
      out.beamWarmTint.copy(TIME_PRESETS.dusk.beamWarmTint);
      out.beamTipTint.copy(TIME_PRESETS.dusk.beamTipTint);
      out.sunIntensity = TIME_PRESETS.dusk.sunIntensity * relay.presence;
      out.beamScale = TIME_PRESETS.dusk.beamScale * relay.presence;
    } else if (h < TIME_PRESETS.dawn.hour) {
      out.sunColor.copy(TIME_PRESETS.dawn.sunColor);
      out.beamWarmTint.copy(TIME_PRESETS.dawn.beamWarmTint);
      out.beamTipTint.copy(TIME_PRESETS.dawn.beamTipTint);
      out.sunIntensity = TIME_PRESETS.dawn.sunIntensity * relay.presence;
      out.beamScale = TIME_PRESETS.dawn.beamScale * relay.presence;
    } else {
      out.sunIntensity *= relay.presence;
      out.beamScale *= relay.presence;
    }
  } else {
    if (h >= SUNSET_HANDOVER_H && h < TIME_PRESETS.night.hour) {
      out.sunColor.copy(TIME_PRESETS.night.sunColor);
      out.beamWarmTint.copy(TIME_PRESETS.night.beamWarmTint);
      out.beamTipTint.copy(TIME_PRESETS.night.beamTipTint);
      out.sunIntensity = TIME_PRESETS.night.sunIntensity * relay.presence;
      out.beamScale = TIME_PRESETS.night.beamScale * relay.presence;
    } else if (h >= TIME_PRESETS.midnight.hour && h < SUNRISE_HANDOVER_H) {
      out.sunColor.copy(TIME_PRESETS.midnight.sunColor);
      out.beamWarmTint.copy(TIME_PRESETS.midnight.beamWarmTint);
      out.beamTipTint.copy(TIME_PRESETS.midnight.beamTipTint);
      out.sunIntensity = TIME_PRESETS.midnight.sunIntensity * relay.presence;
      out.beamScale = TIME_PRESETS.midnight.beamScale * relay.presence;
    } else {
      out.sunIntensity *= relay.presence;
      out.beamScale *= relay.presence;
    }
  }

  out.hour = h;
  out.key = getClosestTimeKey(h);
  return out;
}
