import * as THREE from 'three';

/**
 * Unified Primordial Forest Breeze Field (Shared CPU + GLSL math).
 *
 * Designed for a tranquil, poetic woodland cadence ("偏幽静微风"):
 * - ~65% serene forest hush with delicate living breath
 * - ~35% soft traveling gust wave sweeping diagonally across the clearing
 *   (from upper-left canopy down-right across the two ancient logs & valley hollow)
 * - Scales smoothly from 0% (stillness) to 100% (default tranquil breeze) up to 220% (lively wind)
 */
export const WIND_DIR = new THREE.Vector2(0.88, 0.47).normalize();

/**
 * Exact CPU mirror of `sampleForestGust` in GLSL so falling leaves, resting-leaf lift-offs,
 * foliage vertex sway, canopy dappled shadows, Tyndall beams, and spores move as one world.
 */
export function sampleWindGust(worldX, worldZ, time, windIntensity = 1.0) {
  if (windIntensity <= 0.0001) return 0.0;

  const proj = worldX * WIND_DIR.x + worldZ * WIND_DIR.y;

  // Primary traveling breeze wave (~11.6s cadence, travels ~3.27 m/s along WIND_DIR)
  const p1 = proj * 0.165 - time * 0.54;
  const s1 = 0.5 + 0.5 * Math.sin(p1);
  const w1 = Math.pow(s1, 3.4);

  // Secondary slower cross-glade swell (~19s cadence) for organic non-repeating rhythm
  const p2 = proj * 0.105 - time * 0.33 + 1.85;
  const s2 = 0.5 + 0.5 * Math.sin(p2);
  const w2 = Math.pow(s2, 3.8) * 0.52;

  // Subtle ribbon-like spatial variation perpendicular to wind travel
  const perp = worldX * -WIND_DIR.y + worldZ * WIND_DIR.x;
  const ribbon = 0.82 + 0.18 * Math.sin(perp * 0.18 + time * 0.22);

  const baseHush = 0.16;
  const gust = (baseHush + (w1 * 0.88 + w2 * 0.45) * ribbon) * windIntensity;
  return Math.min(2.8, Math.max(0.0, gust));
}

/**
 * Reusable GLSL function injected into forest materials, Tyndall sunbeams, and forest spores.
 */
export const WIND_GLSL_HELPERS = /* glsl */ `
float sampleForestGust(vec2 worldXZ, float t, vec2 windDir, float windIntensity) {
  if (windIntensity <= 0.0001) return 0.0;
  float proj = dot(worldXZ, windDir);
  float p1 = proj * 0.165 - t * 0.54;
  float w1 = pow(0.5 + 0.5 * sin(p1), 3.4);
  float p2 = proj * 0.105 - t * 0.33 + 1.85;
  float w2 = pow(0.5 + 0.5 * sin(p2), 3.8) * 0.52;
  float perp = worldXZ.x * (-windDir.y) + worldXZ.y * windDir.x;
  float ribbon = 0.82 + 0.18 * sin(perp * 0.18 + t * 0.22);
  float gust = (0.16 + (w1 * 0.88 + w2 * 0.45) * ribbon) * windIntensity;
  return clamp(gust, 0.0, 2.8);
}
`;
