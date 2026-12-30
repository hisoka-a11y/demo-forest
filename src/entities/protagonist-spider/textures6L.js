import {
  makePixelCanvas,
  toPixelTexture,
  createPaletteMapper
} from '../../art/pixelCanvas.js';
import { fbm2D, noise2D } from '../../utils/noise.js';
import { SPIDER_6L_PALETTE } from './palette6L.js';

function bayer4(x, y) {
  const m = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5]
  ];
  return (m[y & 3][x & 3] / 16 - 0.5) * 0.11;
}

function writePixel(data, w, x, y, rgb, a = 255) {
  const i = (y * w + x) * 4;
  data[i] = rgb[0];
  data[i + 1] = rgb[1];
  data[i + 2] = rgb[2];
  data[i + 3] = a;
}

/**
 * 6L Prosoma / Carapace texture V2 (`64x48`, NearestFilter):
 * - Rich salt-and-pepper charcoal-ash brow directly above the 4 eyes (`spider1-by-gemini1.jpeg`!)
 * - Restrained warm sunlit cream crown ONLY across the upper summit (`ny > 0.72`) so the forehead
 *   never looks chalky white; outer 3D fur shells carry the bright backlit fuzzy halo
 * - Warm cinnamon-amber rings hugging the outer/lower eye edges & subtle nose-bridge fleck
 * - Deep charcoal velvet eye sockets + crisp silver-grey clypeus lip above emerald chelicerae
 */
export function createCarapaceTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 64;
  const h = 48;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const crownMap = createPaletteMapper(pal.crownCream);
  const ashMap = createPaletteMapper(pal.headAsh);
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

      // Brushed salt-and-pepper fur clustering (chunky & clean at pixelScale: 3)
      const cluster = fbm2D(nx * 4.8 + 1.7, nz * 5.0 + ny * 4.2 + 2.3, 2);
      const pepper = noise2D(nx * 13.5 + 4.1, ny * 9.5 + nz * 10.5);
      const dither = bayer4(x, y);
      const jitter = (cluster - 0.5) * 0.14;

      const absX = Math.abs(nx);

      // 1. Seamless Bayer-dithered crown blend (eliminates hard horizontal cap seam on forehead!)
      const crownBlend = Math.max(0, Math.min(1, (ny + jitter * 0.65 - 0.48) / 0.34))
        * (nz > -0.68 ? 1.0 : 0.35);

      // 2. Soft frosted salt-pepper brow directly above eyes (distinct charcoal + silver flecks)
      const inBrowSaltPepper = ny > 0.22 + jitter * 0.4 && nz > 0.12;

      // 3. Warm cinnamon-tan eye-ring blush framing the outer/lower eye edges + subtle forehead dot
      const warmEyeOuter =
        nz > 0.40 &&
        ((absX > 0.36 && absX < 0.80 && ny > -0.26 && ny < 0.22) ||
          (absX < 0.16 && ny > 0.26 && ny < 0.44 && cluster > 0.44));

      // 4. Deep dark velvet sockets directly behind the giant AME eyes
      const eyeSocketL = Math.hypot((nx + 0.30) * 1.4, (ny - 0.06) * 1.4);
      const eyeSocketR = Math.hypot((nx - 0.30) * 1.4, (ny - 0.06) * 1.4);
      const inSocket = nz > 0.70 && (eyeSocketL < 0.36 || eyeSocketR < 0.36);

      // 5. Crisp pale silver clypeus lip between AMEs and emerald chelicerae
      const inClypeus = nz > 0.66 && ny < -0.18 + jitter * 0.22 && ny > -0.42 && absX < 0.44;

      // Subtle darker slope behind temples
      const rearShade = nz < -0.28 ? 0.12 : 0.0;

      // Smooth ordered-dithered selection between salt-pepper ash and sunlit cream crown
      const useCrown = crownBlend + dither * 1.8 > 0.56;

      let rgb;
      if (inSocket) {
        rgb = ashMap(0.05 + cluster * 0.18 + dither);
      } else if (inClypeus) {
        rgb = clypeusMap(0.42 + cluster * 0.34 + dither);
      } else if (useCrown) {
        const crownLift = Math.max(0, (ny - 0.56) * 1.15);
        rgb = crownMap(0.24 + crownLift * 0.44 + (cluster - 0.5) * 0.30 + dither);
      } else if (warmEyeOuter) {
        rgb = warmMap(0.36 + (cluster - 0.5) * 0.32 + (pepper - 0.5) * 0.18 + dither);
      } else if (inBrowSaltPepper) {
        // Authentic salt-and-pepper mix rising smoothly toward the cream summit
        const spTone = 0.26 + (cluster - 0.5) * 0.42 + (pepper - 0.5) * 0.32 + crownBlend * 0.34 + dither;
        rgb = ashMap(spTone);
      } else if (ny < -0.42) {
        rgb = ashMap(0.14 + cluster * 0.20 + dither);
      } else {
        const tone = 0.36 + (cluster - 0.5) * 0.34 + (pepper - 0.5) * 0.18 + Math.max(0, ny) * 0.14 - rearShade + dither;
        rgb = ashMap(tone);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: false });
}

/**
 * 6L Velvety Abdomen texture V2 (`64x48`, NearestFilter):
 * Matches `spider1-by-gemini2.jpeg` cleanly:
 * - Predominantly rich velvety cocoa-umber body
 * - Crisp curved silver-cream basal collar strictly hugging the front shoulder & curving down sides
 * - Distinct separated small creamy oval dorsal spot on mid-back + 2 subtle pale flank chevrons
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

      const fur = fbm2D(nx * 4.6 + 3.2, nz * 5.0 + ny * 3.6 + 5.1, 2);
      const streak = noise2D(nx * 10.5 + 1.3, nz * 8.5 + ny * 6.5) * 0.14;
      const dither = bayer4(x, y);
      const jitter = (fur - 0.5) * 0.09;

      const absX = Math.abs(nx);

      // 1. Crisp curved silver-cream front shoulder collar (clearly separated from dorsal spot!)
      const collarCenterZ = 0.62 - absX * absX * 0.54;
      const inCollar =
        ny > -0.18 &&
        Math.abs(nz - collarCenterZ) < 0.135 + jitter * 0.45 &&
        absX < 0.88;

      // 2. Small distinct creamy oval dorsal spot centered on mid-rear back (seen peeking in side ref!)
      const medalDist = Math.hypot(absX * 1.35, (nz + 0.18) * 1.15);
      const inMedallion = ny > 0.54 && medalDist < 0.19 + jitter * 0.35;

      // 3. Subtle pale-tan diagonal flank bars (visible along cocoa-umber side in side ref!)
      const chevA =
        ny > -0.10 &&
        ny < 0.48 &&
        absX > 0.44 &&
        Math.abs(nz - (-0.06 - (absX - 0.44) * 0.62)) < 0.062 + jitter * 0.30;
      const chevB =
        ny > -0.14 &&
        ny < 0.40 &&
        absX > 0.38 &&
        Math.abs(nz - (-0.42 - (absX - 0.38) * 0.52)) < 0.056 + jitter * 0.28;

      // 4. Tiny paired rear dots above spinnerets
      const rearDot =
        ny > 0.18 &&
        Math.hypot((absX - 0.22) * 1.5, (nz + 0.58) * 1.4) < 0.10 + jitter * 0.25;

      // Dark cocoa velvet shadow lip directly behind the bright front collar
      const collarEdgeDark =
        ny > -0.08 &&
        nz < collarCenterZ - 0.11 &&
        nz > collarCenterZ - 0.25 &&
        absX < 0.86;

      const tone = 0.36 + (fur - 0.5) * 0.30 + streak + dither;
      let rgb;
      if (inCollar) {
        rgb = creamMap(0.40 + Math.max(0, ny) * 0.22 + (fur - 0.5) * 0.26 + dither);
      } else if (inMedallion) {
        rgb = creamMap(0.46 + (fur - 0.5) * 0.24 + dither);
      } else if (rearDot) {
        rgb = creamMap(0.26 + (fur - 0.5) * 0.24 + dither);
      } else if (chevA || chevB) {
        rgb = creamMap(0.10 + (fur - 0.5) * 0.24 + dither);
      } else if (collarEdgeDark) {
        rgb = umberMap(0.14 + fur * 0.22 + dither);
      } else if (ny < -0.34) {
        rgb = umberMap(0.12 + fur * 0.20 + dither);
      } else {
        rgb = umberMap(tone + Math.max(0, ny) * 0.16);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: false });
}

/**
 * Banded fuzzy leg texture V2 (`24x32`, NearestFilter):
 * Cozy charcoal-espresso cuffs + warm silver-taupe fuzz rings (avoids harsh black/white zebra contrast).
 */
export function createBandedLegTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 24;
  const h = 32;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const darkMap = createPaletteMapper(pal.legDark);
  const frostMap = createPaletteMapper(pal.legFrost);
  const warmMap = createPaletteMapper(pal.legWarmJoint);

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 = distal tip (UV v=1), 1 = proximal base (UV v=0)
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n = noise2D(x * 0.58 + 2.1, y * 0.52 + 4.3);
      const streak = noise2D(x * 0.95 + 7.2, y * 0.24 + 1.1) * 0.16;
      const d = bayer4(x, y);
      const jitter = (n - 0.5) * 0.08;

      const frostBandA = v > 0.20 + jitter && v < 0.42 + jitter;
      const frostBandB = v > 0.68 + jitter && v < 0.84 + jitter;
      const warmRing = v > 0.42 + jitter && v < 0.52 + jitter && n > 0.34;
      const dorsalLift = Math.sin(u * Math.PI) * 0.14;

      let rgb;
      if (frostBandA || frostBandB) {
        rgb = frostMap(0.32 + dorsalLift + (n - 0.5) * 0.30 + streak + d);
      } else if (warmRing) {
        rgb = warmMap(0.36 + (n - 0.5) * 0.26 + d);
      } else {
        rgb = darkMap(0.24 + dorsalLift * 0.6 + (n - 0.5) * 0.26 + streak + d);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Curved Tube Pedipalp texture V2 (`24x16`, NearestFilter):
 * TubeGeometry maps `u = 0` at the cheek shoulder -> `u = 1` at the lower-inner brush tip!
 * - `u ∈ [0.00, 0.34]`: dark salt-and-pepper cheek shoulder
 * - `u ∈ [0.34, 0.58]`: warm cinnamon-amber patella knee touch (right beside the emerald fangs!)
 * - `u ∈ [0.58, 1.00]`: lush snowy-frosty brush tip curving gently inward (`spider1-by-gemini1.jpeg`!)
 */
export function createPedipalpTexture6L(pal = SPIDER_6L_PALETTE) {
  const w = 24;
  const h = 16;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const baseMap = createPaletteMapper(pal.palpBase);
  const kneeMap = createPaletteMapper(pal.palpKneeWarm);
  const tipMap = createPaletteMapper(pal.palpTipFrost);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1); // 0 = shoulder root, 1 = lower fuzzy brush tip
      const n = noise2D(x * 0.55 + 1.4, y * 0.72 + 3.2);
      const streak = noise2D(x * 0.30 + 5.2, y * 1.15 + 0.7) * 0.16;
      const d = bayer4(x, y);
      const jitter = (n - 0.5) * 0.08;

      let rgb;
      if (u > 0.56 + jitter) {
        const tipLift = (u - 0.56) / 0.44;
        rgb = tipMap(0.28 + tipLift * 0.48 + (n - 0.5) * 0.24 + streak + d);
      } else if (u > 0.30 + jitter) {
        rgb = kneeMap(0.36 + (n - 0.5) * 0.30 + d);
      } else {
        rgb = baseMap(0.30 + (n - 0.5) * 0.28 + d);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}
