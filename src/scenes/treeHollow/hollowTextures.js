import { fbm2D, ridged2D, noise2D } from '../../utils/noise.js';
import { makePixelCanvas, toPixelTexture, createPaletteMapper } from '../../art/pixelCanvas.js';

/**
 * Tileable ancient root-bark backdrop texture for the shadowed rear alcove & flanking roots.
 * Preserves the signature ridged2D twisting wood-fiber plates and wide (±2px) chiseled slope
 * bevels that read unmistakably as carved ancient tree bark, rendered at clean 1px texel edges
 * (no blocky 2x staircase Mixels) with only a restrained top-peak trim so it never upstages the hero.
 */
function generateAlcoveBarkTexture() {
  const w = 128;
  const h = 128;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Keeps the deep bark crevices (#181012) and rich timber ramp intact while gently curbing only
  // the brightest yellow-ochre peak (#b5794c -> #a36c43) so ancient bark reads crisp, never loud.
  const barkPalette = createPaletteMapper([
    '#181012',
    '#2c1c17',
    '#462c1e',
    '#664028',
    '#865635',
    '#a36c43'
  ]);
  const creviceMossPalette = createPaletteMapper(['#102118', '#1c3823', '#2b4f28']);

  const hField = new Float32Array(w * h);
  const mossField = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const bx = Math.cos(v * Math.PI * 2);
    const by = Math.sin(v * Math.PI * 2);

    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const ax = Math.cos(u * Math.PI * 2);
      const ay = Math.sin(u * Math.PI * 2);

      // Signature domain-warped ridged ancient wood plates broken gently by horizontal bark knuckles
      const wx = fbm2D(ax * 1.2 + 2.4, ay * 1.2 + bx * 0.7 + 4.3, 3) * 0.42;
      const plate = ridged2D(
        ax * 1.9 + wx * 1.8 + 5.8,
        ay * 1.9 + bx * 0.75 + by * 0.75 + 2.1,
        3
      );
      const cleft = ridged2D(ax * 3.1 + 11.7, ay * 3.1 + bx * 1.6 + by * 1.6 + 3.2, 2);
      const knuckle = fbm2D(ax * 1.6 + bx * 2.4 + 7.5, ay * 1.6 + by * 2.4 + 4.9, 2);

      const idx = y * w + x;
      hField[idx] = plate * 0.58 + knuckle * 0.22 - Math.pow(1.0 - cleft, 2.4) * 0.34;
      mossField[idx] = fbm2D(ax * 1.8 + 18.5, by * 1.8 + ay * 1.2 + 6.2, 3);
    }
  }

  // Keep wide ±2px directional wood-chisel bevels (halving to ±1px flattens bark ridges into mud!)
  for (let y = 0; y < h; y++) {
    const yUp = (y - 2 + h) % h;
    const yDn = (y + 2) % h;
    for (let x = 0; x < w; x++) {
      const xLt = (x - 2 + w) % w;
      const xRt = (x + 2) % w;
      const idx = y * w + x;

      const slopeY = hField[yDn * w + x] - hField[yUp * w + x];
      const slopeX = hField[y * w + xRt] - hField[y * w + xLt];
      const bevel = slopeY * 0.35 + slopeX * 0.55;

      const val = Math.max(0.0, Math.min(0.99, hField[idx] * 0.96 + 0.16 + bevel));
      const mossMask = mossField[idx];
      const rgb = mossMask > 0.78 && val < 0.30
        ? creviceMossPalette((mossMask - 0.78) * 4.2)
        : barkPalette(val);

      const i = idx * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { repeatX: 2.95, repeatY: 2.45, mipmap: true });
}

/**
 * Tileable pure decayed wood-humus & damp forest loam underbed texture.
 * Separates soil cleanly from the elevated 3D moss cushions so green/brown transitions
 * carry real height thickness and world-space Bayer cutout edges instead of flat camo paint.
 */
function generateHollowHumusTexture() {
  const w = 128;
  const h = 128;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const loamPalette = createPaletteMapper([
    '#0f0b0c',
    '#1c1312',
    '#2e1f19',
    '#452e21',
    '#5f402c',
    '#7a543a'
  ]);
  const mulchPalette = createPaletteMapper([
    '#140e0d',
    '#241814',
    '#3a261c',
    '#563826',
    '#754e33',
    '#946643'
  ]);

  const hField = new Float32Array(w * h);
  const mulchField = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const bx = Math.cos(v * Math.PI * 2);
    const by = Math.sin(v * Math.PI * 2);

    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const ax = Math.cos(u * Math.PI * 2);
      const ay = Math.sin(u * Math.PI * 2);

      const broad = fbm2D(ax * 1.9 + 3.2, by * 1.9 + ay * 1.2 + 7.4, 3);
      const clod = ridged2D(ax * 3.1 + 8.1, by * 3.1 + bx * 1.8 + 2.6, 2);
      const fleck = noise2D(ax * 4.4 + bx * 2.1 + 12.0, by * 4.4 + ay * 2.0 + 5.1);

      const idx = y * w + x;
      hField[idx] = broad * 0.56 + clod * 0.28 + fleck * 0.16;
      mulchField[idx] = fbm2D(ax * 1.6 + bx * 1.1 + 19.3, ay * 1.6 + by * 1.1 + 9.4, 3);
    }
  }

  for (let y = 0; y < h; y++) {
    const yUp = (y - 2 + h) % h;
    const yDn = (y + 2) % h;
    for (let x = 0; x < w; x++) {
      const xLt = (x - 2 + w) % w;
      const xRt = (x + 2) % w;
      const idx = y * w + x;

      const slopeY = hField[yDn * w + x] - hField[yUp * w + x];
      const slopeX = hField[y * w + xRt] - hField[y * w + xLt];
      const bevel = slopeY * 0.42 + slopeX * 0.34;
      const val = Math.max(0.0, Math.min(0.99, hField[idx] + bevel));

      const rgb = mulchField[idx] > 0.52 ? mulchPalette(val * 1.02) : loamPalette(val);
      const i = idx * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { repeatX: 3.2, repeatY: 3.2, mipmap: true });
}

/**
 * Seamless velvety moss carpet texture matching `baseline/diorama-v1` craft.
 * Uses 4D-torus domain-warped elevation quantized to 2px clusters with directional
 * height-slope shading (zero noisy checkerboard on lit cushion plateaus).
 */
function generateHollowMossTexture() {
  const w = 128;
  const h = 128;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const palette = createPaletteMapper([
    '#0a1712',
    '#12281c',
    '#1e3d24',
    '#2f562b',
    '#477032',
    '#66903f'
  ]);

  const heightField = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const bx = Math.cos(v * Math.PI * 2);
    const by = Math.sin(v * Math.PI * 2);
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const ax = Math.cos(u * Math.PI * 2);
      const ay = Math.sin(u * Math.PI * 2);

      const wx = (fbm2D(ax * 1.35 + bx * 0.85 + 2.1, ay * 1.35 + by * 0.85 + 5.3, 3) - 0.5) * 1.1;
      const wy = (fbm2D(bx * 1.35 - ay * 0.85 + 8.7, by * 1.35 + ax * 0.85 + 1.4, 3) - 0.5) * 1.1;

      const macro = fbm2D(ax * 1.85 + bx * 1.25 + wx + 3.0, ay * 1.85 + by * 1.25 + wy + 7.5, 3);
      const lobe = fbm2D(ax * 3.4 - by * 2.1 + wx * 0.6 + 11.4, ay * 3.4 + bx * 2.1 + wy * 0.6 + 4.2, 3);
      const fuzz = ridged2D(ax * 5.8 + bx * 3.4 + 4.1, ay * 5.8 + by * 3.4 + 9.6, 2);

      heightField[y * w + x] = macro * 0.54 + lobe * 0.34 + fuzz * 0.12;
    }
  }

  for (let y = 0; y < h; y++) {
    const yUp = (y - 2 + h) % h;
    const yDn = (y + 2) % h;
    for (let x = 0; x < w; x++) {
      const xLt = (x - 2 + w) % w;
      const xRt = (x + 2) % w;
      const idx = y * w + x;
      const hC = heightField[idx];

      const slopeY = heightField[yDn * w + x] - heightField[yUp * w + x];
      const slopeX = heightField[y * w + xRt] - heightField[y * w + xLt];
      const bevel = (slopeY * 0.50 + slopeX * 0.42) * 0.82;

      const shaped = Math.max(0.0, Math.min(0.99, (hC - 0.16) * 1.12 + bevel));
      const rgb = palette(shaped);
      const i = idx * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { repeatX: 2.8, repeatY: 2.8, mipmap: true });
}

/**
 * 32x32 weathered dry beech/chestnut-khaki fallen leaf (alpha-cutout micro-scale anchor).
 * Stays muted and non-amber so it never collides with interactive beetle collectible hues.
 */
function generateDryCurledLeafTexture() {
  const size = 32;
  const { canvas, ctx } = makePixelCanvas(size, size);
  const pal = ['#24160e', '#3d2617', '#5c3b22', '#7d5531', '#9c7142', '#b88e58'];

  const px = (x, y, col) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 1 || ix >= size - 1 || iy < 1 || iy >= size - 1) return;
    ctx.fillStyle = col;
    ctx.fillRect(ix, iy, 1, 1);
  };

  // Short petiole stem at base (canvas y=26..29 -> WebGL uv.y near 0)
  for (let y = 26; y <= 29; y++) {
    const lean = y > 27 ? -1 : 0;
    px(15 + lean, y, pal[0]);
    if (y === 26) px(16, y, pal[1]);
  }

  const yTop = 4;
  const yBot = 26;
  for (let y = yTop; y <= yBot; y++) {
    const t = (yBot - y) / (yBot - yTop); // 0 stem base -> 1 pointed tip
    const env = Math.sin(Math.pow(t, 0.64) * Math.PI) * 9.8;
    const hw = Math.round(env);
    const cx = 15.5 + Math.sin(t * Math.PI * 1.15) * 1.1;

    for (let dx = -hw; dx <= hw; dx++) {
      // Tiny weathered margin tear/notch on the right side for organic storytelling
      if (y >= 12 && y <= 14 && dx >= hw - 2 && dx > 3) continue;

      const nx = hw > 0 ? dx / hw : 0;
      const isMidrib = dx === 0 && t > 0.08 && t < 0.88;
      const isSideVein =
        (Math.abs((t - 0.28) - Math.abs(nx) * 0.26) < 0.038 ||
          Math.abs((t - 0.52) - Math.abs(nx) * 0.25) < 0.038 ||
          Math.abs((t - 0.74) - Math.abs(nx) * 0.22) < 0.035) &&
        Math.abs(nx) < 0.82;
      const isShadowRim = dx === hw && t < 0.90;

      let tone;
      if (isShadowRim) {
        tone = 0.04;
      } else if (isMidrib) {
        tone = t > 0.6 ? 0.26 : 0.14;
      } else {
        const lightBias = dx < 0 ? 0.14 : -0.07;
        const veinDip = isSideVein ? -0.10 : 0.0;
        const subtleGrain = (noise2D((cx + dx) * 0.45, y * 0.45) - 0.5) * 0.12;
        tone = 0.26 + t * 0.42 + lightBias + (1.0 - Math.abs(nx)) * 0.16 + veinDip + subtleGrain;
      }

      const idx = Math.max(0, Math.min(pal.length - 1, Math.floor(tone * pal.length)));
      px(cx + dx, y, pal[idx]);
    }
  }

  return toPixelTexture(canvas, { clamp: true, mipmap: false });
}

export function createHollowTextures() {
  return {
    alcoveBark: generateAlcoveBarkTexture(),
    hollowHumus: generateHollowHumusTexture(),
    hollowMoss: generateHollowMossTexture(),
    dryLeaf: generateDryCurledLeafTexture()
  };
}
