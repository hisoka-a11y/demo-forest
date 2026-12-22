/**
 * Pure procedural 16x16 pixel-art Field Guide species icons (zero external image assets).
 * Each sprite uses a dark silhouette outline + hue-shifted shading + crisp highlight pixels,
 * matching the 3D micro-ecology models (dewdrop, amber beetle, nocturnal lunar moth).
 */

const SPECIES_SPRITES = {
  dew: {
    palette: {
      o: '#0e2824',
      W: '#ffffff',
      L: '#ddf8f0',
      M: '#9fd8cc',
      G: '#ccefe5',
      D: '#4a887e'
    },
    grid: [
      '................',
      '.......oo.......',
      '......oLLo......',
      '......oWLo......',
      '.....oWWMMo.....',
      '.....oWWMMo.....',
      '....oLWWMMMo....',
      '....oLLMMMMo....',
      '...oLLMMMMDDo...',
      '...oLMMMMDDDo...',
      '...oMMMMDDDDo...',
      '...oMMGDDDDDo...',
      '....oGGDDDDo....',
      '.....ooDDoo.....',
      '.......oo.......',
      '................'
    ]
  },

  beetle: {
    palette: {
      o: '#26140a',
      f: '#623a1c',
      a: '#8c5a28',
      H: '#543016',
      h: '#845024',
      W: '#fff4c8',
      L: '#ffd058',
      M: '#e69a2a',
      D: '#a85c16'
    },
    grid: [
      '................',
      '....a.....a.....',
      '.....ooooo......',
      '....oHHhHHo.....',
      '..f.ooHHHoo.f...',
      '...ooMMMMMoo....',
      '..oMWLMoMLLMo...',
      '.foMLLMoMMMDo.f.',
      '..oMMMMoMMDDo...',
      '..oMMMDoMDDDo...',
      '.foMMDDoDDDDo.f.',
      '..oDDDDoDDDDo...',
      '...oDDDoDDDo....',
      '..f.ooDDDoo.f...',
      '......ooo.......',
      '................'
    ]
  },

  moth: {
    palette: {
      o: '#0c2a2e',
      B: '#1d4d48',
      a: '#88f8e4',
      W: '#e8fffb',
      L: '#78f5df',
      M: '#38c9b4',
      D: '#1d857e'
    },
    grid: [
      '................',
      '.....a...a......',
      '.ooo..oBo..ooo..',
      'oLLLo.oBo.oLLLo.',
      'oLWMLooBooLMWLo.',
      'oLMMMLoBoLMMMLo.',
      '.oMDDMoBoMDDMo..',
      '..oDDDoBoDDDo...',
      '...ooMoBoMoo....',
      '..oLMDoBoDMLo...',
      '..oMWDoBoDWMo...',
      '..oDDDoBoDDDo...',
      '...oDDoBoDDo....',
      '....oo.o.oo.....',
      '................',
      '................'
    ]
  }
};

function drawSpriteToCanvas(canvas, sprite) {
  if (!canvas || !sprite) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const { grid, palette } = sprite;
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

/**
 * Renders the 3 procedural 16x16 pixel-art icons into their HUD journal canvases.
 */
export function renderSpeciesIcons() {
  drawSpriteToCanvas(document.getElementById('icon-eco-dew'), SPECIES_SPRITES.dew);
  drawSpriteToCanvas(document.getElementById('icon-eco-beetle'), SPECIES_SPRITES.beetle);
  drawSpriteToCanvas(document.getElementById('icon-eco-moth'), SPECIES_SPRITES.moth);
}
