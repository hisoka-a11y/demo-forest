import {
  makePixelCanvas,
  toPixelTexture,
  createPaletteMapper
} from '../../art/pixelCanvas.js';
import { fbm2D } from '../../utils/noise.js';
import { SPIDER_6L_PALETTE } from './palette6L.js';

// Minimal texture-side dither avoids double-dithering moiré against the screen-space Bayer cel shader
function softDither(x, y) {
  const m = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5]
  ];
  return (m[y & 3][x & 3] / 16 - 0.5) * 0.022;
}

function writePixel(data, w, x, y, rgb, a = 255) {
  const i = (y * w + x) * 4;
  data[i] = rgb[0];
  data[i + 1] = rgb[1];
  data[i + 2] = rgb[2];
  data[i + 3] = a;
}

// Normalized unit-sphere anchors synced with non-overlapping `o O O o` eyes in `index.js`
const AME_CENTER = { x: 0.33, y: 0.13, rx: 0.30, ry: 0.35 };
const ALE_CENTER = { x: 0.74, y: 0.19, rx: 0.16, ry: 0.19 };

/**
 * 6L Prosoma / Carapace texture V4 (Painterly Woodland Pixel Masses):
 * - Warm tea-taupe plush crown hood (`crownCap`) over the upper & rear dome unifies the head with
 *   the cocoa abdomen and cures the "bald smooth cream plastic egg" look.
 * - Chunky 2–3px scalloped oat-cream brow fringe ("绒毛刘海") feathers softly between the warm crown
 *   and the bright warm dove-oat eye mask (`faceFrost`) + creamy-oat moustache (`clypeusFrost`).
 * - Cohesive warm cinnamon temple sweep flows from behind ALE smoothly into the rear crown hood
 *   (no isolated cheek blotch).
 */
export function createCarapaceTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 64;
  const h = 48;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const capMap = createPaletteMapper(pal.crownCap);
  const crownTuftMap = createPaletteMapper(pal.crownCream);
  const ashMap = createPaletteMapper(pal.headAsh);
  const faceMap = createPaletteMapper(pal.faceFrost);
  const warmMap = createPaletteMapper(pal.eyeWarmRing);
  const clypeusMap = createPaletteMapper(pal.clypeusFrost);

  for (let y = 0; y < h; y++) {
    const v = 1.0 - y / (h - 1);
    const theta = (1.0 - v) * Math.PI;
    const sinT = Math.sin(theta);
    const ny = Math.cos(theta);

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const phi = u * Math.PI * 2.0;
      const nx = -Math.cos(phi) * sinT;
      const nz = Math.sin(phi) * sinT; // +1 = front face (+Z)

      // Broad organic fur cluster modulation (2-4px painterly clumps, zero sub-pixel salt/pepper)
      const macroClump = fbm2D(nx * 2.4 + 1.7, nz * 2.6 + ny * 2.2 + 2.3, 2);
      const tuftWave = Math.sin(nx * 9.5 + 0.35) * 0.048 + Math.cos(nx * 5.2 - nz * 3.1) * 0.028;
      const d = softDither(x, y);
      const jitter = (macroClump - 0.5) * 0.045;
      const absX = Math.abs(nx);

      const ameDist = Math.hypot((absX - AME_CENTER.x) / AME_CENTER.rx, (ny - AME_CENTER.y) / AME_CENTER.ry);
      const aleDist = Math.hypot((absX - ALE_CENTER.x) / ALE_CENTER.rx, (ny - ALE_CENTER.y) / ALE_CENTER.ry);

      // Clean bright oat facial bridge & moustache immediately framing the giant black AMEs
      const inAmeBrightRim = nz > 0.52 && (ameDist < 1.18 || (absX < 0.14 && ny > -0.10 && ny < 0.30));
      const inClypeus = nz > 0.48 && ny < -0.05 + jitter && ny > -0.60 && absX < 0.50;

      // Chunky scalloped brow-fringe boundary separating bright face mask from warm tea-taupe crown hood
      const browLineY = 0.38 + tuftWave - absX * 0.14 + jitter;
      const inBrowFringe =
        nz > 0.28 &&
        ny >= browLineY - 0.08 &&
        ny < browLineY + 0.13 &&
        absX < 0.72;

      // Warm tea-taupe plush crown hood spanning upper dome and sweeping down the rear carapace
      const hoodLineY = nz > 0.10 ? browLineY + 0.11 : 0.16 + jitter;
      const inCrownHood = ny >= hoodLineY;

      // Cohesive warm-cinnamon temple sweep wrapping smoothly from behind ALE into the rear hood
      const inTempleSweep =
        !inAmeBrightRim &&
        !inClypeus &&
        !inCrownHood &&
        absX > 0.56 &&
        nz > -0.22 &&
        nz < 0.58 &&
        ny > -0.34 &&
        ny < 0.38 + jitter &&
        (aleDist < 1.48 || (absX > 0.68 && nz < 0.34));

      const inFace = nz > 0.20 + jitter && ny > -0.62 && ny < browLineY + 0.06;

      let rgb;
      if (inClypeus) {
        rgb = clypeusMap(0.56 + (macroClump - 0.5) * 0.12 + d);
      } else if (inAmeBrightRim) {
        rgb = clypeusMap(0.46 + (macroClump - 0.5) * 0.10 + d);
      } else if (inBrowFringe) {
        // Soft sunlit oat-taupe "bangs" feathering organically into the tea-taupe hood
        const tuftLift = 0.44 + (macroClump - 0.5) * 0.18 + Math.max(0, 0.55 - absX) * 0.14;
        rgb = crownTuftMap(tuftLift + d);
      } else if (inCrownHood) {
        // Smooth painterly warm tea-taupe velvet hood (stays cleanly within crownCap tones so overhead
        // Tree Hollow spotlights never punch pale blotches into the top of the head)
        const crestGlow = Math.max(0, ny - 0.68) * 0.34 * (nz > -0.35 ? 1.0 : 0.35);
        const rearDeepen = nz < -0.25 ? 0.14 : 0.0;
        rgb = capMap(0.48 + crestGlow + (macroClump - 0.5) * 0.18 - rearDeepen + d);
      } else if (inTempleSweep) {
        rgb = warmMap(0.48 + (macroClump - 0.5) * 0.14 + Math.max(0, ny) * 0.10 + d);
      } else if (inFace) {
        rgb = faceMap(0.54 + (macroClump - 0.5) * 0.12 + Math.max(0, ny) * 0.08 + d);
      } else if (ny < -0.46) {
        rgb = ashMap(0.24 + (macroClump - 0.5) * 0.08 + d);
      } else {
        const rearShade = nz < -0.34 ? 0.10 : 0.0;
        rgb = ashMap(0.50 + (macroClump - 0.5) * 0.12 + Math.max(0, ny) * 0.14 - rearShade + d);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: false });
}

/**
 * 6L Velvety Abdomen texture V4 (Cohesive Woodland Cocoa Velvet + Soft Oat Collar/Spot):
 * Clean large graphic pixel masses with subtle warm directional fur-clump depth.
 */
export function createAbdomenTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 64;
  const h = 48;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const umberMap = createPaletteMapper(pal.abdUmber);
  const creamMap = createPaletteMapper(pal.abdCream);

  for (let y = 0; y < h; y++) {
    const v = 1.0 - y / (h - 1);
    const theta = (1.0 - v) * Math.PI;
    const sinT = Math.sin(theta);
    const ny = Math.cos(theta);

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const phi = u * Math.PI * 2.0;
      const nx = -Math.cos(phi) * sinT;
      const nz = Math.sin(phi) * sinT; // +1 toward prosoma, -1 toward spinnerets

      const fur = fbm2D(nx * 2.6 + 3.2, nz * 2.8 + ny * 2.4 + 5.1, 2);
      const d = softDither(x, y);
      const jitter = (fur - 0.5) * 0.045;
      const absX = Math.abs(nx);

      const collarCenterZ = 0.60 - absX * absX * 0.50;
      const inCollar =
        ny > -0.14 &&
        Math.abs(nz - collarCenterZ) < 0.145 + jitter * 0.4 &&
        absX < 0.86;

      const medalDist = Math.hypot(absX * 1.28, (nz + 0.16) * 1.12);
      const inMedallion = ny > 0.50 && medalDist < 0.21 + jitter * 0.3;

      let rgb;
      if (inCollar) {
        rgb = creamMap(0.50 + Math.max(0, ny) * 0.18 + (fur - 0.5) * 0.10 + d);
      } else if (inMedallion) {
        rgb = creamMap(0.54 + (fur - 0.5) * 0.10 + d);
      } else if (ny < -0.36) {
        rgb = umberMap(0.24 + (fur - 0.5) * 0.08 + d);
      } else {
        rgb = umberMap(0.48 + (fur - 0.5) * 0.12 + Math.max(0, ny) * 0.15 + d);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: false });
}

/**
 * Plush Banded Leg texture V4 (`24x32`, NearestFilter):
 * Warm mid-taupe fur with a soft-shouldered warm dark-cocoa band (feathered by warm cinnamon
 * transition edges + subtle organic wave so legs read as fuzzy tabby fur, never black tape).
 */
export function createBandedLegTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const darkMap = createPaletteMapper(pal.legDark);
  const warmMap = createPaletteMapper(pal.legWarmJoint);
  const frostMap = createPaletteMapper(pal.legFrost);

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const d = softDither(x, y);
      const dorsalLift = Math.sin(u * Math.PI) * 0.14;
      const organicWave = Math.sin(u * Math.PI * 4.0) * 0.025;
      const bandV = v + organicWave;

      let rgb;
      if (bandV > 0.39 && bandV < 0.61) {
        rgb = darkMap(0.46 + dorsalLift * 0.45 + d);
      } else if ((bandV > 0.31 && bandV <= 0.39) || (bandV >= 0.61 && bandV < 0.69)) {
        rgb = warmMap(0.44 + dorsalLift * 0.6 + d);
      } else {
        rgb = frostMap(0.50 + dorsalLift + d);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Cozy Plush Pedipalp texture V4 (`24x16`, NearestFilter):
 * Warm taupe cheek root -> subtle cinnamon mid-knuckle -> soft warm-oat fuzzy mitten brush tip.
 */
export function createPedipalpTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 24;
  const h = 16;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const baseMap = createPaletteMapper(pal.palpBase);
  const warmMap = createPaletteMapper(pal.palpKneeWarm);
  const tipMap = createPaletteMapper(pal.palpTipFrost);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const d = softDither(x, y);

      let rgb;
      if (u > 0.50) {
        const tipLift = (u - 0.50) / 0.50;
        rgb = tipMap(0.46 + tipLift * 0.34 + d);
      } else if (u > 0.28) {
        rgb = warmMap(0.46 + (u - 0.28) * 0.6 + d);
      } else {
        rgb = baseMap(0.42 + u * 0.35 + d);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}
