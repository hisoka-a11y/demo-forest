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
  return (m[y & 3][x & 3] / 16 - 0.5) * 0.024;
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
 * 6L Prosoma / Carapace texture V3.2 (De-noised big clean pixel masses for `pixelScale: 3`):
 * - Clean warm dove-silver face mask (`faceFrost`) + extra-bright fur bridge/rim around AMEs
 * - Bright snowy-oat moustache (`clypeusFrost`) below AMEs
 * - Gentle biscuit-latte outer cheek warmth under ALEs
 * - Soft oat-cream crown halo on top, smooth warm ash-taupe temples & back (zero salt-pepper confetti)
 */
export function createCarapaceTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 64;
  const h = 48;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const crownMap = createPaletteMapper(pal.crownCream);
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

      // Very low-frequency soft fur modulation only (no sub-2px grain!)
      const cluster = fbm2D(nx * 2.6 + 1.7, nz * 2.8 + ny * 2.4 + 2.3, 2);
      const d = softDither(x, y);
      const jitter = (cluster - 0.5) * 0.04;
      const absX = Math.abs(nx);

      const ameDist = Math.hypot((absX - AME_CENTER.x) / AME_CENTER.rx, (ny - AME_CENTER.y) / AME_CENTER.ry);
      const aleDist = Math.hypot((absX - ALE_CENTER.x) / ALE_CENTER.rx, (ny - ALE_CENTER.y) / ALE_CENTER.ry);

      const inAmeBrightRim = nz > 0.52 && (ameDist < 1.22 || (absX < 0.14 && ny > -0.10 && ny < 0.34));
      const inOuterWarmCheek =
        nz > 0.24 &&
        !inAmeBrightRim &&
        ((aleDist < 1.35 && ny < 0.26) || (absX > 0.52 && absX < 0.86 && ny > -0.36 && ny < 0.14));

      const inClypeus = nz > 0.48 && ny < -0.05 + jitter && ny > -0.60 && absX < 0.52;
      const inFace = nz > 0.20 + jitter && ny > -0.62 && ny < 0.74 + jitter;

      const crownBlend = Math.max(0, Math.min(1, (ny + jitter - 0.44) / 0.30)) * (nz > -0.55 ? 1.0 : 0.45);
      const useCrown = crownBlend + d * 2.2 > 0.50;

      let rgb;
      if (inClypeus) {
        rgb = clypeusMap(0.58 + (cluster - 0.5) * 0.10 + d);
      } else if (inAmeBrightRim) {
        rgb = clypeusMap(0.50 + (cluster - 0.5) * 0.08 + d);
      } else if (inOuterWarmCheek) {
        rgb = warmMap(0.52 + (cluster - 0.5) * 0.10 + d);
      } else if (useCrown) {
        rgb = crownMap(0.48 + Math.max(0, ny - 0.50) * 0.42 + (cluster - 0.5) * 0.10 + d);
      } else if (inFace) {
        rgb = faceMap(0.54 + (cluster - 0.5) * 0.10 + Math.max(0, ny) * 0.08 + d);
      } else if (ny < -0.46) {
        rgb = ashMap(0.26 + (cluster - 0.5) * 0.08 + d);
      } else {
        const rearShade = nz < -0.34 ? 0.07 : 0.0;
        rgb = ashMap(0.52 + (cluster - 0.5) * 0.10 + Math.max(0, ny) * 0.14 - rearShade + d);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: false });
}

/**
 * 6L Velvety Abdomen texture V3.2 (De-noised):
 * Removed sub-2px flank streaks (`chevA/chevB`) that broke into noisy speckles at `pixelScale: 3`.
 * Keeps only two bold, readable graphic markings on smooth cocoa-taupe velvet:
 * 1) Curved creamy-silver front shoulder collar
 * 2) Clean cute dorsal oval spot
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
      const jitter = (fur - 0.5) * 0.04;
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
        rgb = creamMap(0.52 + Math.max(0, ny) * 0.18 + (fur - 0.5) * 0.08 + d);
      } else if (inMedallion) {
        rgb = creamMap(0.56 + (fur - 0.5) * 0.08 + d);
      } else if (ny < -0.36) {
        rgb = umberMap(0.24 + (fur - 0.5) * 0.08 + d);
      } else {
        rgb = umberMap(0.48 + (fur - 0.5) * 0.09 + Math.max(0, ny) * 0.14 + d);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: false });
}

/**
 * Clean 2-ring leg texture V3.2 (`24x32`, NearestFilter):
 * Smooth medium warm-taupe base with ONE crisp dark espresso band centered on each segment.
 */
export function createBandedLegTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const darkMap = createPaletteMapper(pal.legDark);
  const frostMap = createPaletteMapper(pal.legFrost);

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const d = softDither(x, y);
      const dorsalLift = Math.sin(u * Math.PI) * 0.12;
      const inMidDarkBand = v > 0.36 && v < 0.64;

      const rgb = inMidDarkBand
        ? darkMap(0.42 + dorsalLift * 0.4 + d)
        : frostMap(0.52 + dorsalLift + d);

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Clean Plush Pedipalp texture V3.2 (`24x16`, NearestFilter):
 * Smooth warm-taupe root transitioning cleanly into snowy-oat mitten tips.
 */
export function createPedipalpTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 24;
  const h = 16;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const baseMap = createPaletteMapper(pal.palpBase);
  const tipMap = createPaletteMapper(pal.palpTipFrost);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const d = softDither(x, y);

      let rgb;
      if (u > 0.44) {
        const tipLift = (u - 0.44) / 0.56;
        rgb = tipMap(0.46 + tipLift * 0.36 + d);
      } else {
        rgb = baseMap(0.46 + u * 0.30 + d);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}
