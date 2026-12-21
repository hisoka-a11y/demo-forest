import {
  makePixelCanvas,
  toPixelTexture,
  createPaletteMapper
} from '../../art/pixelCanvas.js';
import { fbm2D, noise2D } from '../../utils/noise.js';

function bayer2(x, y) {
  return (((x & 1) * 2 + (y & 1)) * 0.03) - 0.045;
}

function writePixel(data, w, x, y, rgb, a = 255) {
  const i = (y * w + x) * 4;
  data[i] = rgb[0];
  data[i + 1] = rgb[1];
  data[i + 2] = rgb[2];
  data[i + 3] = a;
}

/**
 * Carapace texture V3 — Authentic Phidippus regius "亮毛衬黑眼 + 额顶小黑帽"!
 * - Bright soft plush fur framing the 4 front eyes cleanly (snowy on 白佛, creamy-apricot on 橙佛!)
 * - Iconic velvety-black forehead crown beret ("小黑帽") sitting right ABOVE the eye row,
 *   visible both as a charming thick eyebrow-cap from the front (Photos 1 & 3) AND as a round
 *   plush black beret from top-down (Photo 4)!
 * - On 橙佛 (`beretDot`), paints the adorable warm peach-orange forehead spot right inside the cap!
 */
export function createCarapaceTexture(palette) {
  const w = 64;
  const h = 48;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const faceMap = createPaletteMapper(palette.faceFur);
  const backMap = createPaletteMapper(palette.headBack);
  const beretMap = createPaletteMapper(palette.beretDark);
  const dotMap = palette.beretDot ? createPaletteMapper(palette.beretDot) : null;

  for (let y = 0; y < h; y++) {
    const v = 1.0 - y / (h - 1);
    const theta = (1.0 - v) * Math.PI;
    const sinT = Math.sin(theta);
    const ny = Math.cos(theta);

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const phi = u * Math.PI * 2.0;
      const nx = -Math.cos(phi) * sinT;
      const nz = Math.sin(phi) * sinT; // +1 = +Z front face

      // Soft directional pixel-fur grain
      const fur = fbm2D(nx * 4.5 + 2.1, nz * 5.2 + ny * 3.4 + 1.7, 2);
      const hairStroke = noise2D(nx * 14.0 + 3.7, nz * 6.5 + ny * 10.0) * 0.1;
      const dither = bayer2(x, y);
      const edgeNoise = (fur - 0.5) * 0.14;

      // 1. Iconic velvety-black crown beret ("小黑帽") sitting right above the eye row!
      // Front edge curves gracefully just above the 4 eyes (ny ~ 0.36), forming a plush oval beret on top!
      const beretX = nx / 0.54;
      const beretZ = (nz - 0.24) / 0.58;
      const beretOval = Math.hypot(beretX, beretZ);
      const inBeret = ny > 0.34 + edgeNoise * 0.5 && beretOval < 1.0 + edgeNoise;

      // 2. Cute central peach/orange dot nestled inside the front of the black beret (Photo 1 橙佛!)
      let inBeretDot = false;
      if (dotMap && inBeret) {
        const dotDist = Math.hypot(nx / 0.2, (nz - 0.52) / 0.18);
        inBeretDot = dotDist < 1.0 + edgeNoise * 0.35 && ny > 0.44;
      }

      // 3. Bright fluffy face & cheeks surrounding the 4 front eyes
      const inBrightFace = nz > 0.16 + edgeNoise && ny < 0.38 + edgeNoise * 0.5 && ny > -0.68;

      // 4. Subtle cozy darker thin smile/clypeus crease right under the bright eye strip (Photo 3 charm!)
      const inCheekShade = nz > 0.55 && Math.abs(ny + 0.14) < 0.055 && Math.abs(nx) < 0.46;

      const tone = 0.44 + (fur - 0.5) * 0.24 + hairStroke + dither;
      let rgb;
      if (inBeretDot) {
        rgb = dotMap(0.35 + fur * 0.52 + dither);
      } else if (inBeret) {
        rgb = beretMap(0.28 + fur * 0.45 + dither);
      } else if (inCheekShade && palette.id === 'white') {
        rgb = backMap(0.18 + fur * 0.25 + dither);
      } else if (inBrightFace) {
        rgb = faceMap(0.42 + (fur - 0.5) * 0.28 + hairStroke + dither);
      } else {
        rgb = backMap(tone + Math.max(0, ny) * 0.18);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: false });
}

/**
 * Abdomen texture V3 — Authentic Phidippus regius markings per morph!
 * - Orange: deep velvety charcoal-black + bright curved tangerine collar + vivid orange central dot & subtle freckles!
 * - White: snowy plush fluff with subtle soft dove-grey contour around bright heart spot (Photo 4!)
 * - Silver: soft charcoal-silver velvet + crisp pale collar & heart-smiley dots!
 */
export function createAbdomenTexture(palette) {
  const w = 64;
  const h = 48;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const darkMap = createPaletteMapper(palette.abdDark);
  const midMap = createPaletteMapper(palette.abdMid);
  const markMap = createPaletteMapper(palette.abdMark);
  const isWhiteMorph = palette.id === 'white';
  const isOrangeMorph = palette.id === 'orange';

  for (let y = 0; y < h; y++) {
    const v = 1.0 - y / (h - 1);
    const theta = (1.0 - v) * Math.PI;
    const sinT = Math.sin(theta);
    const ny = Math.cos(theta);

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const phi = u * Math.PI * 2.0;
      const nx = -Math.cos(phi) * sinT;
      const nz = Math.sin(phi) * sinT; // +1 toward head, -1 toward tail

      const fur = fbm2D(nx * 4.4 + 3.1, nz * 4.8 + ny * 3.0 + 5.7, 2);
      const hairStroke = noise2D(nx * 12.0 + 1.5, nz * 7.0 + ny * 9.0) * 0.1;
      const dither = bayer2(x, y);
      const jitter = (fur - 0.5) * 0.09;

      // 1. Curved bright basal collar wrapping snugly across front upper abdomen (Photo 1!)
      const basalBand =
        ny > -0.02 &&
        Math.abs(nz - (0.52 - nx * nx * 0.44)) < 0.155 + jitter * 0.5 &&
        Math.abs(nx) < 0.86;

      // 2. Iconic bright central heart/oval dorsal spot (Photo 1 orange dot / Photo 4 white triangle!)
      const cx = Math.abs(nx);
      const cz = nz + 0.06;
      const heartDist = Math.hypot(cx * 1.04, (cz - cx * 0.24) * 1.12);
      const centerSpot = ny > 0.34 && heartDist < 0.235 + jitter * 0.4;

      // 3. Cute twin lower-rear dots (or subtle orange speckles on 橙佛!)
      const dotL = Math.hypot((nx - 0.24) * 1.25, (nz + 0.42) * 1.18);
      const dotR = Math.hypot((nx + 0.24) * 1.25, (nz + 0.42) * 1.18);
      const rearDots = ny > 0.14 && (dotL < 0.13 + jitter * 0.3 || dotR < 0.13 + jitter * 0.3);

      // Subtle dark outline accents around the white heart on 白佛 (Photo 4 delicate speckles!)
      const whiteHeartHalo =
        isWhiteMorph &&
        ny > 0.3 &&
        ((heartDist >= 0.235 && heartDist < 0.295 && fur > 0.48) ||
          (dotL < 0.12 && fur > 0.5) ||
          (dotR < 0.12 && fur > 0.5));

      // Subtle scattered orange-gold flecks between collar and central spot on 橙佛 (Photo 1!)
      const orangeFreckle =
        isOrangeMorph &&
        ny > 0.25 &&
        nz < 0.34 &&
        nz > -0.35 &&
        Math.abs(nx) < 0.52 &&
        noise2D(nx * 18.0 + 4.1, nz * 18.0 + 2.3) > 0.77;

      const tone = 0.4 + (fur - 0.5) * 0.26 + hairStroke + dither;
      let rgb;
      if (basalBand || centerSpot || (!isWhiteMorph && rearDots) || orangeFreckle) {
        rgb = markMap(0.4 + fur * 0.46 + dither);
      } else if (whiteHeartHalo) {
        rgb = darkMap(0.12 + fur * 0.28 + dither);
      } else if (ny < -0.34) {
        rgb = darkMap(0.35 + fur * 0.32 + dither);
      } else if (ny > 0.04) {
        rgb = midMap(tone + ny * 0.2);
      } else {
        rgb = darkMap(tone * 0.92);
      }

      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: false });
}

/**
 * Plush fuzzy leg texture with gentle natural banding (cozy & authentic per morph).
 */
export function createLegTexture(palette) {
  const w = 16;
  const h = 32;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const baseMap = createPaletteMapper(palette.legBase);
  const bandMap = createPaletteMapper(palette.legBand);

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // 0 = base, 1 = ankle
    const isSoftBand = (v > 0.44 && v < 0.6) || v < 0.1;

    for (let x = 0; x < w; x++) {
      const n = noise2D(x * 0.65 + 3.1, y * 0.55 + 1.9);
      const d = bayer2(x, y);
      const tone = 0.4 + (n - 0.5) * 0.3 + d;
      const rgb = isSoftBand ? bandMap(0.34 + n * 0.42 + d) : baseMap(tone);
      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Ultra-soft plush mitten texture for the inward-folded "揣手手" pedipalps!
 */
export function createMittenTexture(palette) {
  const w = 16;
  const h = 16;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const furMap = createPaletteMapper(palette.mittenFur);

  for (let y = 0; y < h; y++) {
    const tipLift = 1.0 - y / (h - 1);
    for (let x = 0; x < w; x++) {
      const n = noise2D(x * 0.75 + 5.1, y * 0.75 + 2.4);
      const d = bayer2(x, y);
      const rgb = furMap(0.3 + tipLift * 0.4 + n * 0.24 + d);
      writePixel(data, w, x, y, rgb);
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}
