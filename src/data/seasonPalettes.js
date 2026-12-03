/**
 * Four-Season Animal Crossing × Studio Ghibli Gouache Palettes (`src/data/seasonPalettes.js`).
 * Drives grass `meadowUniforms`, terrain splat tints, tree canopy uniforms, and seasonal GPU particles
 * with ZERO extra textures and ZERO extra grass/tree draw calls.
 */

export const SEASON_VISUAL_PALETTES = {
  spring: {
    id: 'spring',
    nameZh: '春 · 海樱季',
    shortZh: '春',
    icon: '🌸',
    accentHex: '#e87fa0',
    grass: {
      root: '#559c42',
      mid: '#7ac250',
      tip: '#b4e065',
      sheen: '#e6f799',
      stem: '#68b04b',
      heart: '#f68db2', // spring sakura-pink wildflower hearts!
    },
    terrainGrassTint: '#a8d96e',
    terrainGrassMix: 0.16,
    alderTint: '#ff9ec0', // dreamy vibrant spring cherry-blossom sakura pink for fluffy deciduous alder!
    alderMix: 0.92,
    coniferTint: '#e2f5d2', // fresh spring pine/fir needles
    wheatTint: '#d4e066', // spring young chartreuse-gold terraces
    winterFrost: 0.0,
    particle: {
      kind: 'petal',
      colorA: '#ffd2e1',
      colorB: '#fff0f5',
      size: 0.14,
      fallSpeed: 0.72,
      swayAmp: 0.85,
      opacity: 0.9,
    },
  },
  summer: {
    id: 'summer',
    nameZh: '夏 · 碧海季',
    shortZh: '夏',
    icon: '🌻',
    accentHex: '#2f9e8c',
    grass: {
      root: '#4b943a',
      mid: '#6eb848',
      tip: '#a6d959',
      sheen: '#dcf084',
      stem: '#5fa644',
      heart: '#f7c538', // sunlit summer daisy gold
    },
    terrainGrassTint: '#ffffff', // vibrant baseline Ghibli velvet emerald
    terrainGrassMix: 0.0,
    alderTint: '#eefae0', // lush sunlit emerald canopy
    alderMix: 0.0,
    coniferTint: '#eaf7e2',
    wheatTint: '#f5cf58', // radiant summer gold
    winterFrost: 0.0,
    particle: {
      kind: 'firefly',
      colorA: '#fff4a8',
      colorB: '#c2ffe8',
      size: 0.09,
      fallSpeed: -0.22, // gently drifts upward like warm summer motes / fireflies
      swayAmp: 1.05,
      opacity: 0.72,
    },
  },
  autumn: {
    id: 'autumn',
    nameZh: '秋 · 金穗季',
    shortZh: '秋',
    icon: '🍁',
    accentHex: '#d87634',
    grass: {
      root: '#7a7538',
      mid: '#be9444',
      tip: '#eab95a',
      sheen: '#fae090',
      stem: '#a3803c',
      heart: '#e55f44', // warm autumn cosmos coral-red
    },
    terrainGrassTint: '#dfb256', // warm honey-ochre autumn hillside meadow
    terrainGrassMix: 0.62,
    alderTint: '#f27c34', // glowing Ghibli maple orange-vermilion!
    alderMix: 0.78,
    coniferTint: '#e0d8b4', // rich olive-pine contrast
    wheatTint: '#f7be4a', // deep harvest amber-gold
    winterFrost: 0.0,
    particle: {
      kind: 'leaf',
      colorA: '#e87638',
      colorB: '#f2b846',
      size: 0.17,
      fallSpeed: 0.95,
      swayAmp: 1.15,
      opacity: 0.92,
    },
  },
  winter: {
    id: 'winter',
    nameZh: '冬 · 暖灯季',
    shortZh: '冬',
    icon: '❄️',
    accentHex: '#5c93c4',
    grass: {
      root: '#6d9492',
      mid: '#98bdbb',
      tip: '#d6e9ec',
      sheen: '#f2f9fc',
      stem: '#8cb0ad',
      heart: '#eef6fc', // snowy frost flower hearts
    },
    terrainGrassTint: '#c2dce0', // luminous frosted winter meadow
    terrainGrassMix: 0.42,
    alderTint: '#cfe6f7', // frosted snow-blue winter crown
    alderMix: 0.56,
    coniferTint: '#cde6eb', // crisp frosty coastal fir/pine
    wheatTint: '#e0d9b8', // pale winter wheat stubble
    winterFrost: 0.85,
    particle: {
      kind: 'snow',
      colorA: '#ffffff',
      colorB: '#dff0ff',
      size: 0.11,
      fallSpeed: 1.15,
      swayAmp: 0.68,
      opacity: 0.88,
    },
  },
};

export function getSeasonVisualPalette(seasonId) {
  return SEASON_VISUAL_PALETTES[seasonId] || SEASON_VISUAL_PALETTES.spring;
}
