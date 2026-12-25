import { fbm2D, ridged2D, noise2D } from '../../utils/noise.js';
import { makePixelCanvas, toPixelTexture, createPaletteMapper } from '../../art/pixelCanvas.js';

/**
 * Tileable ancient root-bark backdrop texture for the shadowed rear alcove.
 * Quantized to 2px pixel clusters with cool espresso-plum crevices warming into aged burnt-umber
 * ridges so 85-90% of the wall stays hushed in darkness while floor bounce reveals tactile bark grain.
 */
function generateAlcoveBarkTexture() {
  const w = 128;
  const h = 128;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const barkPalette = createPaletteMapper([
    '#160f11',
    '#2a1b17',
    '#442a1d',
    '#663e27',
    '#8e5936',
    '#b67849'
  ]);
  const creviceMossPalette = createPaletteMapper(['#142a1f', '#254a2b', '#3d6b32']);

  for (let y = 0; y < h; y++) {
    const qy = (y & ~1) + 0.5;
    const v = qy / h;
    for (let x = 0; x < w; x++) {
      const qx = (x & ~1) + 0.5;
      const u = qx / w;

      const ax = Math.cos(u * Math.PI * 2);
      const ay = Math.sin(u * Math.PI * 2);
      const bx = Math.cos(v * Math.PI * 2);
      const by = Math.sin(v * Math.PI * 2);

      // Vertical gnarled bark ridges with organic twist along height
      const warp = fbm2D(ax * 1.5 + 2.4, ay * 1.5 + bx * 0.8 + 4.3, 3) * 0.36;
      const plate = ridged2D(
        ax * 4.0 + warp * 2.4 + 5.8,
        ay * 4.0 + bx * 0.9 + by * 0.9 + 2.1,
        3
      );
      const fissure = ridged2D(ax * 6.4 + 11.7, ay * 6.4 + bx * 1.15 + 3.2, 2);
      const crossFiber = noise2D(ax * 2.8 + bx * 2.6 + 7.5, ay * 2.8 + by * 2.6 + 4.9);
      const bevel = ((x & 1) === 0 ? 0.025 : -0.021) * (plate > 0.44 ? 1.0 : 0.35);

      let val = plate * 0.65 + crossFiber * 0.15 - Math.pow(1.0 - fissure, 2.5) * 0.50 + bevel;
      const bayer = ((x & 1) ^ (y & 1)) ? 0.016 : -0.016;
      val = Math.max(0, Math.min(0.99, val + bayer));

      const mossMask = fbm2D(ax * 2.0 + 18.5, by * 2.0 + ay * 1.3 + 6.2, 3);
      const rgb = mossMask > 0.74 && val < 0.34
        ? creviceMossPalette((mossMask - 0.74) * 3.6)
        : barkPalette(val);

      const i = (y * w + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { repeatX: 4.2, repeatY: 3.4, mipmap: true });
}

/**
 * Tileable sanctuary floor texture blending decayed wood-humus with quiet damp velvet moss.
 * Quantized to 2px pixel clusters with restrained saturation so the overhead light pool
 * reads warm and organic against the surrounding darkness.
 */
function generateHollowFloorTexture() {
  const w = 128;
  const h = 128;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const humusPalette = createPaletteMapper([
    '#100b0c',
    '#1e1412',
    '#322119',
    '#4c3222',
    '#69462d',
    '#865c3b'
  ]);
  const mossPalette = createPaletteMapper([
    '#0e1d16',
    '#183121',
    '#274a28',
    '#3d662e',
    '#5a8336',
    '#7ba044'
  ]);

  for (let y = 0; y < h; y++) {
    const qy = (y & ~1) + 0.5;
    const v = qy / h;
    for (let x = 0; x < w; x++) {
      const qx = (x & ~1) + 0.5;
      const u = qx / w;

      const ax = Math.cos(u * Math.PI * 2);
      const ay = Math.sin(u * Math.PI * 2);
      const bx = Math.cos(v * Math.PI * 2);
      const by = Math.sin(v * Math.PI * 2);

      const patch = fbm2D(ax * 2.1 + 3.2, by * 2.1 + ay * 1.3 + 7.4, 3);
      const clump = ridged2D(ax * 3.8 + 8.1, by * 3.8 + bx * 2.1 + 2.6, 2);
      const fine = fbm2D(ax * 6.8 + bx * 2.4 + 14.0, by * 6.8 + ay * 2.5 + 5.3, 2);
      const topBevel = ((y & 1) === 0 ? 0.024 : -0.020);

      const val = Math.max(0, Math.min(0.99, patch * 0.52 + clump * 0.30 + fine * 0.18 + topBevel));
      const mossCoverage = fbm2D(ax * 1.7 + bx * 0.95 + 21.0, ay * 1.7 + by * 0.95 + 11.0, 3);
      const rgb = mossCoverage > 0.51 ? mossPalette(val) : humusPalette(val * 1.04);

      const i = (y * w + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { repeatX: 4.2, repeatY: 4.2, mipmap: true });
}

export function createHollowTextures() {
  return {
    alcoveBark: generateAlcoveBarkTexture(),
    hollowFloor: generateHollowFloorTexture()
  };
}
