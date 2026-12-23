import * as THREE from 'three';
import { fbm2D, noise2D } from '../utils/noise.js';

export function makePixelCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

export function toPixelTexture(canvas, { repeatX = 1, repeatY = 1, clamp = false, mipmap = false } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  // Enable mipmaps selectively on opaque tileable surfaces to reduce distant aliasing while
  // magFilter=NearestFilter keeps in-focus pixels crisp; avoid on alpha-cutout sprites to prevent fringe thinning.
  tex.minFilter = mipmap ? THREE.NearestMipmapLinearFilter : THREE.NearestFilter;
  tex.generateMipmaps = mipmap;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function createPaletteMapper(paletteHex) {
  const rgbs = paletteHex.map(hexToRgb);
  return (t) => {
    const clamped = Math.max(0, Math.min(0.9999, t));
    const idx = Math.floor(clamped * rgbs.length);
    return rgbs[idx];
  };
}

/**
 * Subtle pixel-art dark-slate & moss-flecked pedestal top with faint calibration rings.
 */
export function createPedestalTopTexture() {
  const size = 96;
  const { canvas, ctx } = makePixelCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const slatePalette = createPaletteMapper([
    '#182420',
    '#21312b',
    '#2c4037',
    '#395245',
    '#496654'
  ]);
  const mossPalette = createPaletteMapper(['#2d4f28', '#427031', '#62983d']);

  const half = size * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const r = Math.sqrt(dx * dx + dy * dy);

      const n = fbm2D(x * 0.08 + 4.1, y * 0.08 + 1.7, 3);
      const grain = noise2D(x * 0.45, y * 0.45) * 0.14;
      const bayer = (((x & 1) * 2 + (y & 1)) * 0.025) - 0.0375;

      // Subtle radial calibration bands and cardinal ticks
      const ring1 = Math.abs(r - 0.44) < 0.018;
      const ring2 = Math.abs(r - 0.84) < 0.022;
      const axisLine = (Math.abs(dx) < 0.015 || Math.abs(dy) < 0.015) && r > 0.12 && r < 0.84;

      let rgb;
      const mossPatch = fbm2D(x * 0.11 + 19.3, y * 0.11 + 7.2, 3);
      if (r > 0.72 && mossPatch > 0.56) {
        rgb = mossPalette((mossPatch - 0.56) * 2.4);
      } else {
        let tone = 0.25 + n * 0.48 + grain + bayer;
        if (ring1 || ring2) tone += 0.22;
        else if (axisLine) tone += 0.1;
        rgb = slatePalette(tone);
      }

      const i = (y * size + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Neutral pixel-art swatch texture for the skeleton placeholder entity.
 */
export function createPlaceholderSwatchTexture() {
  const size = 32;
  const { canvas, ctx } = makePixelCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;

  const bodyPalette = createPaletteMapper([
    '#524034',
    '#6d5442',
    '#8c6d53',
    '#ae8965',
    '#cfa77d'
  ]);
  const borderColor = hexToRgb('#d8f098');

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = x === 0 || y === 0 || x === size - 1 || y === size - 1;
      const innerEdge = x === 1 || y === 1 || x === size - 2 || y === size - 2;
      const checker = ((x >> 2) + (y >> 2)) & 1;
      const dither = ((x & 1) ^ (y & 1)) * 0.04;

      let rgb;
      if (edge) {
        rgb = borderColor;
      } else if (innerEdge) {
        rgb = bodyPalette(0.12);
      } else {
        const tone = (checker ? 0.62 : 0.42) + noise2D(x * 0.4, y * 0.4) * 0.14 + dither;
        rgb = bodyPalette(tone);
      }

      const i = (y * size + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { clamp: true });
}
