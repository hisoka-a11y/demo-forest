import { createRng, range, fbm2D, ridged2D, noise2D } from '../utils/noise.js';
import { makePixelCanvas, toPixelTexture, createPaletteMapper } from './pixelCanvas.js';

/**
 * Tileable ancient furrowed bark texture (warm burnt-umber/sienna plates + cool deep crevices + mossy seams).
 * Uses deliberate 2-4px pixel-art clusters and subtle cool shadow hue-shifting instead of chaotic 1px noise,
 * with unified ~48-56 px/m texel density matching hero foliage and Lucas.
 */
function generateBarkTexture() {
  const w = 128;
  const h = 128;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // 6-step hue-shifted palette: cool espresso-plum crevices -> rich warm burnt-umber -> sunlit amber plates
  const barkPalette = createPaletteMapper([
    '#1d1314',
    '#341e19',
    '#522f1e',
    '#794628',
    '#a6673b',
    '#d49358'
  ]);
  const mossPalette = createPaletteMapper(['#1b3826', '#336231', '#5a8f3a']);

  // Quantize domain lightly to 2px plate-cluster rhythm along bark grain so ridges read as crisp pixel chunks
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

      // Broad elongated bark plates running along trunk axis u with gnarled bends
      const warp = fbm2D(ax * 1.45 + 3.1, ay * 1.45 + bx * 0.85, 3) * 0.34;
      const plate = ridged2D(
        bx * 3.1 + warp * 2.1 + 5.0,
        by * 3.1 + ax * 1.05 + ay * 1.05 + 2.3,
        3
      );
      // Clean vertical plate cracks + subtle horizontal bark-scale breaks (zero chaotic 1px static)
      const fissure = ridged2D(bx * 5.2 + 11.2, by * 5.2 + ax * 1.5, 2);
      const crossBreak = noise2D(ax * 4.2 + bx * 1.5 + 8.1, ay * 4.2 + by * 1.5 + 2.7);
      const plateBevel = ((y & 1) === 0 ? 0.032 : -0.024) * (plate > 0.42 ? 1.0 : 0.35);

      // Chunky sunlit bark plates separated by deep crisp fissures
      let val = plate * 0.68 + crossBreak * 0.16 - Math.pow(1.0 - fissure, 2.8) * 0.52 + plateBevel;
      // Gentle ordered 2x2 pixel-art cluster transition
      const bayer = (((x & 1) ^ (y & 1)) ? 0.022 : -0.022);
      val = Math.max(0, Math.min(0.99, val + bayer));

      // Cohesive mossy pockets tucked strictly inside deep shaded crevices
      const mossMask = fbm2D(bx * 1.9 + 17.0, ax * 1.9 + by * 1.3 + 8.0, 3);
      let rgb;
      if (mossMask > 0.68 && val < 0.40) {
        rgb = mossPalette((mossMask - 0.68) * 3.1);
      } else {
        rgb = barkPalette(val);
      }

      const i = (y * w + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Balanced repeat matches fallen-log UV ratio (3.8 * 3.0 / 26m ≈ 56 px/m, 2.6 / 7.2m ≈ 46 px/m)
  return toPixelTexture(canvas, { repeatX: 3.0, repeatY: 2.6, mipmap: true });
}

/**
 * Rich layered pixel-art boulder moss texture (clean pillowed pixel clusters + cool shadow shift)
 */
function generateMossTexture() {
  const w = 64;
  const h = 64;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // 6-step hue-shifted palette: cool deep pine-teal crevices -> lush woodland green -> sunlit chartreuse tips
  const palette = createPaletteMapper([
    '#163024',
    '#234a2d',
    '#376a31',
    '#568d38',
    '#80b543',
    '#b5dc5b'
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

      const clumps = fbm2D(ax * 2.2 + bx * 1.1 + 4.0, ay * 2.2 + by * 1.1 + 9.0, 3);
      const tuftRidge = ridged2D(ax * 3.8 + 1.4, by * 3.8 + ay * 2.6 + 6.2, 2);
      // Top-left bevel highlight on each 2px moss cluster for painterly pixel-art pillow volume
      const topLight = ((y & 1) === 0 ? 0.038 : -0.032) + ((x & 1) === 0 ? 0.018 : -0.014);
      const val = clumps * 0.66 + tuftRidge * 0.34 + topLight;
      const rgb = palette(val);

      const i = (y * w + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { repeatX: 5.0, repeatY: 3.5, mipmap: true });
}

/**
 * Forest floor mossy earth & leaf litter texture (crisp painterly clusters + cool deep humus shadows)
 */
function generateForestFloorTexture() {
  const w = 128;
  const h = 128;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // Restrained, cool-shifted quiet woodland floor palette ("visual silence sea" letting hero logs pop)
  const mossPal = createPaletteMapper(['#0f211c', '#183024', '#24442b', '#365c32', '#4c733a', '#688c46']);
  const earthPal = createPaletteMapper(['#111216', '#1b1a1c', '#292420', '#3b3026']);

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

      const patch = fbm2D(ax * 1.85 + 2.0, by * 1.85 + ay * 1.25 + 5.0, 3);
      const cluster = ridged2D(ax * 3.6 + 6.4, by * 3.6 + bx * 2.2 + 1.8, 2);
      // Organic cluster micro-variation (quantized to 2x2 texels, avoiding repeating 2x2 checkerboard tiles)
      const tuft = fbm2D(ax * 6.8 + bx * 2.4 + 11.2, by * 6.8 + ay * 2.1 + 3.7, 2);
      const t = patch * 0.6 + cluster * 0.28 + tuft * 0.12;
      const rgb = patch > 0.35 ? mossPal(t) : earthPal(t * 1.12);

      const i = (y * w + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // 28 repeats across 128m clearing -> 28 px/m crisp floor detail with mipmap anti-shimmer
  return toPixelTexture(canvas, { repeatX: 28, repeatY: 28, mipmap: true });
}

/**
 * Crisp pixel-art woodland fern frond (pinnate leaflets with central stem, alpha-cutout)
 */
function generateFernFrondTexture() {
  const w = 64;
  const h = 96;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const rng = createRng(402);

  const px = (x, y, color) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    ctx.fillStyle = color;
    ctx.fillRect(ix, iy, 1, 1);
  };

  // Central stem (rachis) rising from bottom (y=94) to top tip (y=4)
  for (let y = 94; y >= 5; y--) {
    const t = (94 - y) / 89;
    const cx = w * 0.5 + Math.sin(t * 2.4) * 1.5;
    const stemCol = t > 0.65 ? '#6ba43b' : t > 0.3 ? '#46742d' : '#2a4b21';
    px(cx, y, stemCol);
    if (t < 0.45) px(cx - 1, y, '#1e3819');
  }

  // Paired serrated pinnae (leaflets)
  const pairs = 15;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1); // 0 at base, 1 at tip
    const baseY = 86 - t * 77;
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.94 + 0.14);
    const len = 6 + envelope * 23;
    const angleUp = 0.28 + t * 0.38;

    for (const side of [-1, 1]) {
      const yOffset = side > 0 ? -1.5 : 0;
      const startX = w * 0.5 + Math.sin(t * 2.4) * 1.5;
      const startY = baseY + yOffset;
      const steps = Math.ceil(len * 1.4);

      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const lx = startX + side * u * len;
        const ly = startY - u * len * angleUp + u * u * 3.8 * (1 - t * 0.5);
        const leafletW = Math.max(0.8, (1.0 - u * 0.78) * (3.1 - t * 1.1));
        const serrate = Math.sin(u * 14.0 + i) > 0.15 ? 0.6 : 0;
        const halfH = Math.round(leafletW + serrate);

        for (let dy = -halfH; dy <= halfH; dy++) {
          let col;
          const shade = u * 0.55 + t * 0.45 + (dy < 0 ? 0.16 : -0.14) + (rng() - 0.5) * 0.08;
          if (shade > 0.85) col = '#c0e463';
          else if (shade > 0.66) col = '#8fc346';
          else if (shade > 0.46) col = '#609835';
          else if (shade > 0.28) col = '#3c6c2b';
          else col = '#224420';
          px(lx, ly + dy, col);
        }
      }
    }
  }

  // Crown tip leaflet
  for (let y = 2; y <= 9; y++) {
    const u = (y - 2) / 7;
    const hw = Math.round(u * 2.5);
    for (let dx = -hw; dx <= hw; dx++) {
      px(w * 0.5 + dx, y, y < 5 ? '#c6e869' : '#8ac044');
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Broad-leaf sprout blade texture (pixel art, alpha-cutout)
 * Used for both lush green sprouts and radiant sunlit lime-white hero leaves
 */
function generateBroadLeafTexture(variant = 'green') {
  const w = 48;
  const h = 64;
  const { canvas, ctx } = makePixelCanvas(w, h);

  const palettes = {
    green: ['#1d3b20', '#31602a', '#4e8a33', '#77b43e', '#a9d853', '#d4f078'],
    sunlit: ['#7cb544', '#a7da58', '#d3f47c', '#eeffad', '#faffd4', '#ffffff'],
    cyan: ['#2b788e', '#46aec7', '#75dbf0', '#aef4ff', '#dffcff', '#ffffff']
  };
  const pal = palettes[variant] || palettes.green;

  const px = (x, y, c) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    ctx.fillStyle = c;
    ctx.fillRect(x, y, 1, 1);
  };

  // Petiole stem (delicate slender botanical stem)
  for (let y = 46; y < 63; y++) {
    px(23, y, pal[0]);
    px(24, y, pal[1]);
  }

  // Sculpted pixel lance/heart leaf silhouette (graceful slender botanical proportions)
  for (let y = 4; y <= 48; y++) {
    const t = (48 - y) / 44; // 0 base -> 1 tip
    const widthProfile = Math.sin(Math.pow(t, 0.72) * Math.PI) * 13.5;
    const hw = Math.round(widthProfile);
    for (let dx = -hw; dx <= hw; dx++) {
      const x = 24 + dx;
      const nx = hw > 0 ? dx / hw : 0;
      const distEdge = 1.0 - Math.abs(nx);
      // Crisp pixel leaf vein ribs
      const vein = Math.abs(dx) <= 0 ? 0.16 : Math.sin((t * 10 - Math.abs(nx) * 3.5) * Math.PI) * 0.06;
      const tone =
        t * 0.52 +
        (dx < 0 ? 0.14 : -0.09) +
        distEdge * 0.24 +
        vein +
        (((x & 1) ^ (y & 1)) ? 0.03 : -0.03);
      const idx = Math.max(0, Math.min(pal.length - 1, Math.floor(tone * pal.length)));
      px(x, y, pal[idx]);
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Hanging moss / creeping vine curtain (pixel art, alpha-cutout)
 */
function generateHangingVineTexture() {
  const w = 64;
  const h = 96;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const rng = createRng(912);

  const colors = ['#1d381e', '#2d5528', '#467a31', '#69a03b', '#93c54b'];
  const strands = 9;

  for (let s = 0; s < strands; s++) {
    const baseX = Math.round(4 + (s / (strands - 1)) * (w - 9) + (rng() - 0.5) * 4);
    const len = Math.round(32 + rng() * 60);
    const phase = rng() * Math.PI * 2;
    const freq = 0.08 + rng() * 0.06;

    for (let y = 0; y < len; y++) {
      const t = y / len;
      const cx = Math.round(baseX + Math.sin(y * freq + phase) * 2.4);
      const thick = t < 0.22 ? 2 : t < 0.72 ? 1 : 0;

      for (let dx = -thick; dx <= thick; dx++) {
        const ix = cx + dx;
        if (ix < 0 || ix >= w) continue;
        const cIdx = Math.min(colors.length - 1, Math.max(0, Math.floor((1 - t * 0.35 + (dx < 0 ? 0.15 : -0.1) + rng() * 0.25) * 3.8)));
        ctx.fillStyle = colors[cIdx];
        ctx.fillRect(ix, y, 1, 1);
      }

      // Tiny pixel leaf buds along the vine
      if (y > 4 && y % 5 === 0) {
        const side = rng() > 0.5 ? 1 : -1;
        const lx = cx + side * 2;
        if (lx >= 1 && lx < w - 1) {
          ctx.fillStyle = rng() > 0.35 ? colors[3] : colors[4];
          ctx.fillRect(lx, y, 2, 2);
          ctx.fillStyle = colors[2];
          ctx.fillRect(lx, y + 2, 1, 1);
        }
      }
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Pixel-art canopy foliage clump texture (for foreground overhanging boughs & distant forest crowns)
 */
function generateCanopyClusterTexture() {
  const w = 64;
  const h = 64;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const rng = createRng(771);
  const pal = ['#14281b', '#203d24', '#315a2d', '#4b7e35', '#6fa53f', '#98c750'];

  // Organic cluster of overlapping pixel leaf tufts
  const tufts = 42;
  for (let i = 0; i < tufts; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * 21;
    const cx = 32 + Math.cos(a) * r;
    const cy = 32 + Math.sin(a) * r * 0.86;
    const rad = 4 + rng() * 6.5;

    for (let dy = -Math.ceil(rad); dy <= Math.ceil(rad); dy++) {
      for (let dx = -Math.ceil(rad); dx <= Math.ceil(rad); dx++) {
        const d = Math.hypot(dx, dy);
        if (d > rad + (noise2D(cx + dx, cy + dy) - 0.5) * 2.2) continue;
        const x = Math.round(cx + dx);
        const y = Math.round(cy + dy);
        if (x < 0 || x >= w || y < 0 || y >= h) continue;
        // Top-left sunlit, bottom-right deep shade
        const light = ((32 - y) / 36) * 0.48 + ((32 - x) / 48) * 0.24 + (1 - d / rad) * 0.32 + 0.36;
        const idx = Math.max(0, Math.min(pal.length - 1, Math.floor(light * pal.length)));
        ctx.fillStyle = pal[idx];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Woody bracket / shelf fungus texture for ancient log undersides
 */
function generateShelfFungusTexture() {
  const w = 32;
  const h = 32;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const pal = ['#4d311f', '#734b2e', '#9c6e44', '#c9a16d', '#ead5a7'];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - 16) / 14;
      const dy = (y - 24) / 20;
      const r = Math.hypot(dx, dy);
      if (r > 1.0 || y > 26) continue;
      const ring = Math.sin(r * 18) * 0.14;
      const val = r * 0.85 + ring;
      const idx = Math.max(0, Math.min(pal.length - 1, Math.floor(val * pal.length)));
      ctx.fillStyle = pal[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return toPixelTexture(canvas, { clamp: true });
}

/**
 * High-craft tileable velvety pixel-art moss carpet texture.
 * Uses 4D-periodic domain-warped organic moss billows + directional heightfield slope shading
 * (zero geometric circle spots, zero baked checkerboard static) so broad emerald rest planes
 * stay calm and painterly at both overview and close-up macro range.
 */
function generateMossCarpetTexture() {
  const w = 128;
  const h = 128;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  // 6-step hue-shifted moss ramp: cool deep pine-teal crevices -> lush woodland emerald -> sunlit yellow-green caps
  const palette = createPaletteMapper([
    '#142e23',
    '#1f472b',
    '#32662f',
    '#4e8a36',
    '#78b341',
    '#aed859'
  ]);

  // 1. Build 100% tileable organic domain-warped elevation field on 4D torus (broad pillows + feathered moss lobes)
  const heightField = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const bx = Math.cos(v * Math.PI * 2);
    const by = Math.sin(v * Math.PI * 2);
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const ax = Math.cos(u * Math.PI * 2);
      const ay = Math.sin(u * Math.PI * 2);

      // Gentle organic warp breaks any grid regularity so moss pillows interlock naturally
      const wx = (fbm2D(ax * 1.35 + bx * 0.85 + 2.1, ay * 1.35 + by * 0.85 + 5.3, 3) - 0.5) * 1.1;
      const wy = (fbm2D(bx * 1.35 - ay * 0.85 + 8.7, by * 1.35 + ax * 0.85 + 1.4, 3) - 0.5) * 1.1;

      // Broad calm emerald swells (balanced 4D torus projection -> 100% isotropic moss pillows)
      const macro = fbm2D(ax * 1.85 + bx * 1.25 + wx + 3.0, ay * 1.85 + by * 1.25 + wy + 7.5, 3);
      // Medium interlocking botanical moss lobes (organic silhouettes, never circular bubbles or vertical stripes)
      const lobe = fbm2D(ax * 3.4 - by * 2.1 + wx * 0.6 + 11.4, ay * 3.4 + bx * 2.1 + wy * 0.6 + 4.2, 3);
      // Subtle feathery edge tooth for crisp 1-texel hand-pixeled contour craft in close-up view
      const fuzz = ridged2D(ax * 5.8 + bx * 3.4 + 4.1, ay * 5.8 + by * 3.4 + 9.6, 2);

      heightField[y * w + x] = macro * 0.54 + lobe * 0.34 + fuzz * 0.12;
    }
  }

  // 2. Shade organically from height + directional top-left pillow bevel (broad calm mid-tones, selective bright crowns)
  for (let y = 0; y < h; y++) {
    const yUp = (y - 2 + h) % h;
    const yDn = (y + 2) % h;
    for (let x = 0; x < w; x++) {
      const xLt = (x - 2 + w) % w;
      const xRt = (x + 2) % w;
      const idx = y * w + x;
      const hC = heightField[idx];

      // Directional slope: positive when pillow faces upper-left light, negative on lower-right tuck
      const slopeY = heightField[yDn * w + x] - heightField[yUp * w + x];
      const slopeX = heightField[y * w + xRt] - heightField[y * w + xLt];
      const bevel = (slopeY * 0.55 + slopeX * 0.45) * 0.96;

      // Gently shape contrast around a calm mid-emerald plateau so sunlit crowns cluster naturally
      const shaped = Math.max(0, Math.min(0.99, (hC - 0.14) * 1.24 + bevel));
      const rgb = palette(shaped);
      const i = idx * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // 1:1 isotropic texel density matching fallen-log dimensions (27.5m / 11.7 ≈ 2.35m/tile, 11.0m / 4.8 ≈ 2.29m/tile)
  return toPixelTexture(canvas, { repeatX: 2.6, repeatY: 2.0, mipmap: true });
}

/**
 * Crisp pixel-art velvety moss micro-tuft sprite (fuzzy upright miniature moss bristles, alpha-cutout)
 */
function generateMossTuftTexture() {
  const w = 32;
  const h = 32;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const rng = createRng(7412);

  const pal = ['#1c3a1f', '#2b5526', '#42792f', '#609e38', '#88c444', '#b6e25a', '#d7f375'];

  const px = (x, y, c) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    ctx.fillStyle = c;
    ctx.fillRect(ix, iy, 1, 1);
  };

  // Base cushion mat hugging y = 26..31 so tufts root seamlessly into the moss mantle
  for (let x = 3; x <= 28; x++) {
    const edgeFade = 1.0 - Math.abs((x - 15.5) / 13.5);
    const baseH = Math.round(3 + edgeFade * 5 + rng() * 2);
    for (let dy = 0; dy < baseH; dy++) {
      const y = 31 - dy;
      const idx = Math.min(3, Math.max(0, Math.floor((dy / 7) * 3 + rng() * 0.8)));
      px(x, y, pal[idx]);
    }
  }

  // 16 tiny feathery moss gametophyte shoots rising unevenly like dense velvet fuzz
  const shoots = 16;
  for (let s = 0; s < shoots; s++) {
    const baseX = 4 + (s / (shoots - 1)) * 23 + (rng() - 0.5) * 1.8;
    const centerBias = 1.0 - Math.abs((baseX - 15.5) / 14.0);
    const height = Math.round(7 + centerBias * 14 + rng() * 6);
    const lean = ((baseX - 15.5) / 14.0) * 3.8 + (rng() - 0.5) * 2.5;

    for (let step = 0; step <= height; step++) {
      const t = step / height;
      const sx = baseX + lean * t * t + Math.sin(t * 4.0 + s) * 0.5;
      const sy = 30 - step;
      const colIdx = Math.min(pal.length - 1, Math.max(0, Math.floor(t * 5.6 + rng() * 1.1)));
      px(sx, sy, pal[colIdx]);

      // Tiny feathery moss side-bristles along upper half
      if (step > 3 && step % 2 === 0 && rng() > 0.25) {
        const side = rng() > 0.5 ? 1 : -1;
        px(sx + side, sy, pal[Math.min(pal.length - 1, colIdx)]);
      }
    }
    // Bright sunlit spore-tip pixel at crown
    const tipX = baseX + lean;
    const tipY = 30 - height;
    if (rng() > 0.35) {
      px(tipX, tipY, pal[pal.length - 1]);
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Irregular scalloped creeping/draping moss lip fringe (breaks up straight borders where moss meets bark)
 */
function generateMossEdgeRuffleTexture() {
  const w = 48;
  const h = 32;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const rng = createRng(8821);

  const pal = ['#17321d', '#244b24', '#396d2c', '#548f35', '#76b43f', '#a2d74e'];

  // Organic scalloped hanging moss lobes anchored cleanly at top y=0
  for (let x = 2; x < w - 2; x++) {
    const u = (x - 2) / (w - 4);
    const env = Math.sin(u * Math.PI);
    const scallops =
      Math.sin(u * Math.PI * 5.0 + 0.6) * 0.35 +
      Math.sin(u * Math.PI * 11.0 + 1.9) * 0.22 +
      (noise2D(x * 0.35, 3.1) - 0.5) * 0.45;
    const drop = Math.round(Math.max(0, env * (15 + scallops * 12)));

    for (let y = 0; y < drop; y++) {
      const t = y / Math.max(1, drop);
      // Skip a few edge pixels near the bottom for feathery pixel moss raggedness
      if (t > 0.78 && rng() < (t - 0.72) * 2.2) continue;
      const shade = (1.0 - t * 0.78) * 0.78 + (noise2D(x * 0.7, y * 0.7) - 0.5) * 0.35;
      const idx = Math.max(0, Math.min(pal.length - 1, Math.floor(shade * pal.length)));
      ctx.fillStyle = pal[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Hero Arching Plume Fern Frond (80x112 crisp pixel art, natural asymmetry & serrated pinnae)
 */
function generatePlumeFernTexture() {
  const w = 80;
  const h = 112;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const rng = createRng(4112);

  const px = (x, y, c) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    ctx.fillStyle = c;
    ctx.fillRect(ix, iy, 1, 1);
  };

  // Tapered central stem (rachis) with slight organic S-curve
  for (let y = 109; y >= 5; y--) {
    const t = (109 - y) / 104;
    const cx = w * 0.5 + Math.sin(t * 2.5) * 1.6;
    const col = t > 0.72 ? '#78b53e' : t > 0.35 ? '#4c8030' : '#2c4c21';
    px(cx, y, col);
    if (t < 0.48) px(cx - 1, y, '#1d3618');
    if (t < 0.16) px(cx + 1, y, '#29401d');
  }

  // 17 paired curved serrated pinnae (leaflets) with crisp pixel mid-ribs
  const pairs = 17;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const baseY = 98 - t * 88;
    const env = Math.sin(Math.pow(t, 0.68) * Math.PI * 0.94 + 0.12);
    const len = 7 + env * 30;
    const angleUp = 0.24 + t * 0.42;

    for (const side of [-1, 1]) {
      const asym = side > 0 ? 1.03 : 0.96;
      const yShift = side > 0 ? -1.8 : 0.0;
      const startX = w * 0.5 + Math.sin(t * 2.5) * 1.6;
      const startY = baseY + yShift;
      const pLen = len * asym;
      const steps = Math.ceil(pLen * 1.5);

      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const lx = startX + side * u * pLen;
        const ly = startY - u * pLen * angleUp + u * u * 4.5 * (1.0 - t * 0.45);

        // Distinct serrated sub-lobes (pinnules) along each pinna
        const lobeWave = Math.sin(u * 17.0 + i * 0.9) * 0.5 + 0.5;
        const baseW = (1.0 - u * 0.76) * (3.4 - t * 1.25);
        const halfH = Math.max(0.5, Math.round(baseW + lobeWave * 1.05 * (1.0 - u * 0.5)));

        for (let dy = -halfH; dy <= halfH; dy++) {
          let shade = u * 0.52 + t * 0.46 + (dy < 0 ? 0.18 : -0.15) + (rng() - 0.5) * 0.07;
          if (dy === 0 && u < 0.75) shade += 0.12; // subtle sunlit leaflet mid-rib
          let col;
          if (shade > 0.88) col = '#d2f070';
          else if (shade > 0.72) col = '#a4d850';
          else if (shade > 0.55) col = '#74b23c';
          else if (shade > 0.38) col = '#4a8130';
          else if (shade > 0.22) col = '#2d5724';
          else col = '#1b381b';
          px(lx, ly + dy, col);
        }
      }
    }
  }

  // Graceful pointed crown tip
  for (let y = 2; y <= 10; y++) {
    const u = (y - 2) / 8;
    const hw = Math.round(u * 2.8);
    for (let dx = -hw; dx <= hw; dx++) {
      px(w * 0.5 + dx, y, y < 5 ? '#d6f276' : '#96cf49');
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Curled Young Fiddlehead Shoot (40x56 pixel art crozier spiral with warm fuzzy stem scales!)
 */
function generateFiddleheadTexture() {
  const w = 40;
  const h = 56;
  const { canvas, ctx } = makePixelCanvas(w, h);

  const px = (x, y, c) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    ctx.fillStyle = c;
    ctx.fillRect(ix, iy, 1, 1);
  };

  // Rising tender curved stem from y=54 up to y=17
  for (let y = 54; y >= 17; y--) {
    const t = (54 - y) / 37;
    const cx = 19 - Math.sin(t * Math.PI * 0.75) * 4.5 + t * 2.0;
    const thick = t < 0.3 ? 2 : 1;
    for (let dx = -thick; dx <= thick; dx++) {
      let col;
      if (t < 0.28 && dx === thick) col = '#6f4e2a'; // tiny warm brown fiddlehead ramenta scale!
      else if (dx < 0) col = t > 0.5 ? '#b9e35d' : '#73ad3c';
      else if (dx === 0) col = t > 0.5 ? '#96cf49' : '#4e8330';
      else col = '#2c5323';
      px(cx + dx, y, col);
    }
    // Tiny fuzzy warm scales along lower stem
    if (y % 5 === 0 && t < 0.65) {
      px(cx - 2, y, '#9b7440');
      px(cx + 2, y + 1, '#7a582e');
    }
  }

  // Iconic tight coiled spiral crozier head at top!
  const centerX = 22.5;
  const centerY = 17.5;
  const steps = 110;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; // 0 outer rim -> 1 tight inner coil
    const angle = Math.PI * 0.92 - u * Math.PI * 3.15;
    const radius = 9.2 * (1.0 - u * 0.84);
    const sx = centerX + Math.cos(angle) * radius;
    const sy = centerY - Math.sin(angle) * radius;
    const thickness = u < 0.45 ? 2.1 : 1.4;

    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.hypot(dx, dy) > thickness) continue;
        // Bright sunlit tender chartreuse-lime outer coil, warm deeper emerald inner shadow
        const topLight = -dy * 0.18 + (1.0 - u) * 0.35 + (dx < 0 ? 0.14 : -0.08);
        let col;
        if (topLight > 0.42) col = '#e8fc96';
        else if (topLight > 0.24) col = '#c3ea60';
        else if (topLight > 0.06) col = '#8cc745';
        else if (topLight > -0.1) col = '#538d33';
        else col = '#2a5223';
        px(sx + dx, sy + dy, col);
      }
    }
  }

  // Dark tiny center shadow dot inside the spiral curl
  px(centerX, centerY, '#1c391b');
  px(centerX + 1, centerY, '#264922');

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Epiphytic Bird's-Nest Fern Leaf (48x88 pixel art glossy wavy strap leaf with signature dark midrib!)
 */
function generateNestFernTexture() {
  const w = 48;
  const h = 88;
  const { canvas, ctx } = makePixelCanvas(w, h);

  const px = (x, y, c) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    ctx.fillStyle = c;
    ctx.fillRect(ix, iy, 1, 1);
  };

  // Glossy lush apple-emerald palette
  const pal = ['#1a3a1d', '#2b5927', '#427f2f', '#60a339', '#88c546', '#b7e25c', '#dbf582'];

  for (let y = 4; y <= 85; y++) {
    const t = (85 - y) / 81; // 0 base -> 1 tip
    // Broad lance-strap silhouette tapering smoothly to base and gently pointed tip
    const baseEnvelope = Math.sin(Math.pow(t, 0.58) * Math.PI);
    // Natural wavy rippled margin characteristic of Bird's-Nest Fern
    const ripple = Math.sin(t * 19.0) * 1.35 * baseEnvelope;
    const hw = Math.max(1, Math.round(baseEnvelope * 14.5 + ripple));

    for (let dx = -hw; dx <= hw; dx++) {
      const x = 24 + dx;
      const nx = hw > 0 ? dx / hw : 0;

      // Iconic bold dark chocolate-espresso central midrib along lower 82% of leaf!
      if (Math.abs(dx) <= (t < 0.35 ? 1 : 0) && t < 0.86) {
        px(x, y, t < 0.45 ? '#2c1e13' : t < 0.7 ? '#4a3820' : '#4a752b');
        continue;
      }

      // Parallel fine diagonal lateral veins radiating upward from midrib
      const veinPhase = (t * 28.0 - Math.abs(nx) * 4.5) * Math.PI;
      const veinHighlight = Math.sin(veinPhase) > 0.55 ? 0.08 : -0.03;

      // Glossy sheen across curved strap blade (left-facing side catches sunlit gloss)
      const gloss = Math.exp(-Math.pow((nx + 0.34) * 2.6, 2)) * 0.24;
      const marginRippleShade = Math.cos(t * 19.0) * 0.06 * Math.abs(nx);
      const tone =
        0.22 +
        t * 0.46 +
        (1.0 - Math.abs(nx)) * 0.16 +
        gloss +
        veinHighlight +
        marginRippleShade +
        (((x & 1) ^ (y & 1)) ? 0.025 : -0.025);

      const idx = Math.max(0, Math.min(pal.length - 1, Math.floor(tone * pal.length)));
      px(x, y, pal[idx]);
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Cascading Ribbon / Cliff Fern (32x72 organic pixel-art clustered hanging trails)
 * Uses asymmetric downward-drooping diamond/teardrop leaf clusters (Slynyrd directional clusters)
 * with generous negative space so strands never read as noisy static or a uniform bead curtain!
 */
function generateRibbonFernTexture() {
  const w = 32;
  const h = 72;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const rng = createRng(5927);

  const px = (x, y, c) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    ctx.fillStyle = c;
    ctx.fillRect(ix, iy, 1, 1);
  };

  // Draw a downward-drooping asymmetric teardrop/rhombus pixel leaflet cluster
  const drawDroopingLeaflet = (ox, oy, side, len, thick, shade) => {
    const colDark = '#16301c';
    const colMid = shade > 0.5 ? '#488230' : '#2a5726';
    const colLit = shade > 0.72 ? '#aee054' : shade > 0.44 ? '#76b43c' : '#447b2f';
    const colTip = shade > 0.65 ? '#ccf072' : '#8ec848';

    for (let s = 0; s <= len; s++) {
      const u = s / Math.max(1, len);
      const lx = ox + side * s;
      // Gentle gravity droop downward toward leaflet tip
      const ly = oy + Math.floor(u * u * 2.6 + u * 0.9);
      const halfH = Math.max(0, Math.round(Math.sin(Math.pow(u, 0.72) * Math.PI) * thick));
      for (let dy = -halfH; dy <= halfH; dy++) {
        let col = colMid;
        if (dy === halfH && u > 0.25) col = colDark;
        else if (dy === -halfH && u < 0.65) col = u < 0.35 ? colTip : colLit;
        else if (dy < 0) col = colLit;
        px(lx, ly + dy, col);
      }
    }
  };

  // 2 deliberately asymmetric trails (one long sweeping lead strand + one shorter companion sprig)
  const trails = [
    { startX: 12, len: 64, amp: 3.1, freq: 0.088, phase: 0.4, scale: 1.0 },
    { startX: 23, len: 39, amp: 2.2, freq: 0.115, phase: 2.6, scale: 0.78 }
  ];

  for (const tr of trails) {
    // Organic curved woody-green stem (2px at base tapering to 1px near tip)
    for (let y = 0; y < tr.len; y++) {
      const t = y / tr.len;
      const cx = tr.startX + Math.sin(y * tr.freq + tr.phase) * tr.amp;
      px(cx, y, t < 0.4 ? '#19351e' : '#2e5c27');
      if (t < 0.55) px(cx + 1, y, '#244923');
    }

    // Irregular alternating drooping leaflets (organic rhythm, never mechanical rows!)
    let y = 5;
    let stepIdx = 0;
    while (y < tr.len - 4) {
      const t = y / tr.len;
      const cx = tr.startX + Math.sin(y * tr.freq + tr.phase) * tr.amp;
      const env = Math.sin(Math.pow(t, 0.55) * Math.PI * 0.88 + 0.22);
      const side = stepIdx % 2 === 0 ? -1 : 1;
      const len = Math.max(3, Math.round((2.6 + env * 3.4) * tr.scale + (rng() - 0.5) * 1.4));
      const thick = (1.1 + env * 0.85) * tr.scale;
      const shade = Math.min(1, Math.max(0, 0.28 + (1.0 - t * 0.38) * 0.46 + (side < 0 ? 0.1 : -0.04) + (rng() - 0.5) * 0.14));

      drawDroopingLeaflet(cx + side * 0.5, y, side, len, thick, shade);

      // Occasionally pair a smaller opposite leaflet slightly lower for botanical realism
      if (rng() > 0.42 && y + 3 < tr.len - 4) {
        const oppLen = Math.max(2, Math.round(len * range(rng, 0.6, 0.85)));
        drawDroopingLeaflet(cx - side * 0.5, y + 2, -side, oppLen, thick * 0.82, shade * 0.9);
      }

      y += Math.round(range(rng, 5.2, 8.4));
      stepIdx++;
    }

    // Tapered hanging tip cluster
    const tipX = tr.startX + Math.sin(tr.len * tr.freq + tr.phase) * tr.amp;
    drawDroopingLeaflet(tipX, tr.len - 2, 1, 2, 1.0, 0.58);
    px(tipX, tr.len, '#4c8633');
    px(tipX, tr.len + 1, '#264f25');
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Sculpted concentric-ring woody bracket fungus top & creamy pore-rim texture (48x48 pixel art)
 * Note: bottom 4px strip (v -> 0) holds pure warm pale cream-ivory for the underside spore-pore face!
 */
function generateBracketFungusTexture() {
  const w = 48;
  const h = 48;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const rng = createRng(6341);

  // Fill entire canvas with warm creamy pore-surface base (so underside UVs sample pure cream-ivory)
  ctx.fillStyle = '#efe2ba';
  ctx.fillRect(0, 0, w, h);

  // Subtle tiny pore stipple along bottom strip (y = 40..47, i.e. UV y near 0..0.16)
  for (let y = 40; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = noise2D(x * 0.9, y * 0.9);
      ctx.fillStyle = p > 0.62 ? '#f7eed0' : p > 0.3 ? '#e8d8ab' : '#d4c18f';
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Top concentric growth rings mapped across y = 0..38 (UV y = 0.2..1.0):
  // vRing = 0 at root attachment (y = 38), vRing = 1 at outer growing fan rim (y = 2)
  const pal = [
    '#2a160c', // deep roasted espresso root core
    '#432414', // dark mahogany band
    '#5e341c', // chestnut ring
    '#7c4825', // warm cinnamon ring
    '#9e6132', // amber-ochre band
    '#c48847', // sunlit golden-ochre ring
    '#e4bf7c', // pale buff transition
    '#f6ebca'  // fresh luminous cream-white growth edge!
  ];

  for (let y = 0; y <= 38; y++) {
    const r = 1.0 - y / 38.0; // 0 at root base -> 1 at outer fan rim
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      // Concentric wavy growth bands + delicate radial fibrous wood-fungus streaks
      const radialFibers = (noise2D(u * 26.0, r * 4.5) - 0.5) * 0.14;
      const ringWave = Math.sin(r * Math.PI * 7.5 + (noise2D(u * 6.0, r * 3.0) - 0.5) * 0.8) * 0.15;
      const dither = ((x & 1) ^ (y & 1)) ? 0.025 : -0.025;

      let tone;
      if (r > 0.87) {
        // Signature fresh creamy-ivory growing outer margin!
        tone = 0.88 + (r - 0.87) * 0.95 + radialFibers * 0.4;
      } else {
        tone = r * 0.82 + ringWave + radialFibers + dither + (rng() - 0.5) * 0.04;
      }

      const idx = Math.max(0, Math.min(pal.length - 1, Math.floor(tone * pal.length)));
      ctx.fillStyle = pal[idx];
      ctx.fillRect(x, y, 1, 1);
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Delicate pixel-art trailing heart-shaped vine leaf (32x36, anchored at top petiole, alpha-cutout)
 */
function generateVineHeartLeafTexture() {
  const w = 32;
  const h = 36;
  const { canvas, ctx } = makePixelCanvas(w, h);

  const pal = ['#19361d', '#285226', '#3e772e', '#5d9b37', '#87c144', '#b9e35d'];
  const px = (x, y, c) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    ctx.fillStyle = c;
    ctx.fillRect(ix, iy, 1, 1);
  };

  // Tiny slender petiole stem at top (y = 0..7)
  for (let y = 0; y <= 7; y++) {
    px(15, y, '#294822');
    px(16, y, '#3e692c');
  }

  // Heart / cordate leaf hanging downward from y=5 to pointed drip-tip at y=33
  for (let y = 5; y <= 33; y++) {
    const t = (y - 5) / 28; // 0 top lobes -> 1 pointed tip
    // Classic heart-leaf envelope: wide twin lobes near top, gracefully tapering to drip-tip
    const env = Math.sin(Math.pow(t, 0.55) * Math.PI) * 12.2 * (1.0 - t * 0.15);
    const hw = Math.round(env);
    // Heart notch right at top center (y = 5..8)
    const notchW = y <= 8 ? Math.max(0, 3 - (y - 5)) : -1;

    for (let dx = -hw; dx <= hw; dx++) {
      if (Math.abs(dx) <= notchW) continue;
      const x = 16 + dx;
      const nx = hw > 0 ? dx / hw : 0;
      const vein = Math.abs(dx) <= 0 && t < 0.82 ? 0.14 : Math.sin((t * 9.0 - Math.abs(nx) * 3.2) * Math.PI) * 0.05;
      const shade =
        0.25 +
        t * 0.34 +
        (dx < 0 ? 0.18 : -0.1) +
        (1.0 - Math.abs(nx)) * 0.18 +
        vein +
        (((x & 1) ^ (y & 1)) ? 0.03 : -0.03);
      const idx = Math.max(0, Math.min(pal.length - 1, Math.floor(shade * pal.length)));
      px(x, y, pal[idx]);
    }
  }

  return toPixelTexture(canvas, { clamp: true });
}

/**
 * Twisted aged woody-olive liana vine bark texture (64x64 tileable)
 */
function generateLianaBarkTexture() {
  const w = 64;
  const h = 64;
  const { canvas, ctx } = makePixelCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  const woodPal = createPaletteMapper(['#1b140e', '#2b2016', '#3f2e1e', '#564029', '#6e5435']);
  const olivePal = createPaletteMapper(['#1e331c', '#2e4c24', '#446b2c']);

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const twisted = (u * 3.0 + v * 1.0) * Math.PI * 2;
      const grain = ridged2D(Math.cos(twisted) * 2.2 + 2.1, Math.sin(twisted) * 2.2 + u * 6.0, 2);
      const mossBit = fbm2D(Math.cos(u * Math.PI * 2) * 1.8 + 5.0, Math.sin(v * Math.PI * 2) * 1.8 + 2.0, 3);
      const bayer = ((x & 1) * 2 + (y & 1)) * 0.03 - 0.04;
      const val = grain * 0.78 + noise2D(x * 0.4, y * 0.4) * 0.22 + bayer;
      const rgb = mossBit > 0.62 ? olivePal((mossBit - 0.62) * 2.8) : woodPal(val);

      const i = (y * w + x) * 4;
      data[i] = rgb[0];
      data[i + 1] = rgb[1];
      data[i + 2] = rgb[2];
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toPixelTexture(canvas, { repeatX: 6, repeatY: 1, mipmap: true });
}

/**
 * 2x2 Crisp Pixel-Art Fallen Woodland Leaf Sprite Atlas (64x64, 4 handcrafted 32x32 tiles)
 * Faithful to the primordial forest palette: warm golden-ochre, tender olive-lime,
 * aged cinnamon-russet, and pale honey-sage (zero jarring neon autumn reds).
 */
function generateFallenLeafAtlasTexture() {
  const size = 64;
  const { canvas, ctx } = makePixelCanvas(size, size);

  const paintTile = (ox, oy, pal, shape) => {
    const px = (lx, ly, col) => {
      const x = Math.round(lx);
      const y = Math.round(ly);
      if (x < 2 || x >= 30 || y < 2 || y >= 30) return;
      ctx.fillStyle = col;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    };

    // Tiny delicate petiole stem anchored near bottom (ly = 25..29)
    for (let y = 25; y <= 29; y++) {
      const lean = y > 27 ? 1 : 0;
      px(15 + lean, y, pal[0]);
      if (y <= 26) px(16, y, pal[1]);
    }

    const yTop = shape === 'slender' ? 2 : shape === 'tiny' ? 4 : 3;
    const yBot = 25;

    for (let y = yTop; y <= yBot; y++) {
      const t = (yBot - y) / Math.max(1, yBot - yTop); // 0 base -> 1 tip
      let halfW;
      let centerShift = Math.sin(t * Math.PI * 1.15) * 1.2;

      if (shape === 'pointed') {
        // Bold readable ovate pointed woodland leaf (crisp pixel silhouette at pixelScale=3)
        halfW = Math.sin(Math.pow(t, 0.68) * Math.PI) * 10.6;
      } else if (shape === 'slender') {
        // Graceful elongated canopy laurel leaf
        halfW = Math.sin(Math.pow(t, 0.72) * Math.PI) * 7.2;
        centerShift = Math.sin(t * Math.PI * 1.35) * 1.9;
      } else if (shape === 'russet') {
        // Broader weathered forest leaf with slight organic curl
        halfW = Math.sin(Math.pow(t, 0.6) * Math.PI) * 11.2;
        centerShift = -Math.sin(t * Math.PI) * 1.4;
      } else {
        // Delicate cordate / teardrop sprout leaf
        halfW = Math.sin(Math.pow(t, 0.54) * Math.PI) * 9.0;
        centerShift = Math.sin(t * Math.PI * 0.9) * 0.9;
      }

      const hw = Math.round(halfW);
      const cx = Math.round(15.5 + centerShift);

      for (let dx = -hw; dx <= hw; dx++) {
        // Tiny charming organic notch on the weathered russet leaf
        if (shape === 'russet' && y >= 12 && y <= 15 && dx >= hw - 2 && dx > 4) continue;

        const nx = hw > 0 ? dx / hw : 0;
        const distEdge = 1.0 - Math.abs(nx);
        const isMidrib = dx === 0 && t > 0.06 && t < 0.86;
        const vein = isMidrib
          ? -0.14
          : Math.sin((t * 8.5 - Math.abs(nx) * 2.8) * Math.PI) * 0.055;
        const dither = ((dx + y) & 1) ? 0.032 : -0.032;

        // Crisp dark 1px outer pixel rim on shadow edge for strong readability against misty background
        const isShadowRim = dx === hw && t < 0.85;
        const tone = isShadowRim
          ? 0.08
          : 0.22 +
            t * 0.44 +
            (dx < 0 ? 0.18 : -0.08) +
            distEdge * 0.2 +
            vein +
            dither;
        const idx = Math.max(0, Math.min(pal.length - 1, Math.floor(tone * pal.length)));
        px(cx + dx, y, pal[idx]);
      }
    }
  };

  // Top-left (ox=0, oy=0 -> WebGL uv offset 0, 0.5): Warm sunlit golden-ochre pointed leaf
  paintTile(0, 0, ['#4a2b12', '#7a4d1d', '#b27528', '#dfa038', '#f6cd5a', '#fff098'], 'pointed');
  // Top-right (ox=32, oy=0 -> WebGL uv offset 0.5, 0.5): Fresh sunlit olive-lime slender canopy leaf
  paintTile(32, 0, ['#23441d', '#3e7429', '#64a736', '#92cf48', '#c4ec65', '#ebff9a'], 'slender');
  // Bottom-left (ox=0, oy=32 -> WebGL uv offset 0, 0): Aged cinnamon-russet broad leaf
  paintTile(0, 32, ['#36190f', '#5c2e19', '#874523', '#b66430', '#da8844', '#f2b76e'], 'russet');
  // Bottom-right (ox=32, oy=32 -> WebGL uv offset 0.5, 0): Pale honey-sage curled leaf
  paintTile(32, 32, ['#3a5320', '#5e822d', '#8db53c', '#bddb52', '#e2f274', '#f8ffa8'], 'tiny');

  return toPixelTexture(canvas, { clamp: true });
}

export function createForestTextures() {
  return {
    bark: generateBarkTexture(),
    moss: generateMossTexture(),
    mossCarpet: generateMossCarpetTexture(),
    mossTuft: generateMossTuftTexture(),
    mossEdgeRuffle: generateMossEdgeRuffleTexture(),
    floor: generateForestFloorTexture(),
    fern: generateFernFrondTexture(),
    fernPlume: generatePlumeFernTexture(),
    fernFiddlehead: generateFiddleheadTexture(),
    fernNest: generateNestFernTexture(),
    fernRibbon: generateRibbonFernTexture(),
    bracketFungus: generateBracketFungusTexture(),
    vineHeartLeaf: generateVineHeartLeafTexture(),
    lianaBark: generateLianaBarkTexture(),
    fallenLeafAtlas: generateFallenLeafAtlasTexture(),
    leafGreen: generateBroadLeafTexture('green'),
    leafSunlit: generateBroadLeafTexture('sunlit'),
    leafCyan: generateBroadLeafTexture('cyan'),
    vine: generateHangingVineTexture(),
    canopy: generateCanopyClusterTexture(),
    fungus: generateShelfFungusTexture()
  };
}
