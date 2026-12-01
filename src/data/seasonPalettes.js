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
      root: '#2f722d',
      mid: '#57a836',
      tip: '#9dd64b',
      sheen: '#dcf282',
      stem: '#529c36',
      heart: '#f68db2', // spring sakura-pink wildflower hearts!
    },
    terrainGrassTint: '#98cc64',
    terrainGrassMix: 0.14,
    alderTint: '#f28ca8', // spring cherry-blossom sakura pink remap for deciduous alder!
    alderMix: 0.44,
    coniferTint: '#d8f0c8', // fresh spring pine/fir needles
    wheatTint: '#c8d658', // spring young chartreuse-gold terraces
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
      root: '#266624',
      mid: '#4b992b',
      tip: '#8ec939',
      sheen: '#cde86b',
      stem: '#48902c',
      heart: '#f7c538', // sunlit summer daisy gold
    },
    terrainGrassTint: '#ffffff', // vibrant baseline Ghibli emerald
    terrainGrassMix: 0.0,
    alderTint: '#e6f5d4', // lush sunlit emerald canopy
    alderMix: 0.0,
    coniferTint: '#e2f4da',
    wheatTint: '#f2c84c', // radiant summer gold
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
      root: '#5e5a24',
      mid: '#a87d2e',
      tip: '#e0a943',
      sheen: '#f6d57a',
      stem: '#8e6c2b',
      heart: '#e55f44', // warm autumn cosmos coral-red
    },
    terrainGrassTint: '#d6a446', // warm honey-ochre autumn hillside meadow
    terrainGrassMix: 0.64,
    alderTint: '#e86828', // glowing Ghibli maple orange-vermilion!
    alderMix: 0.80,
    coniferTint: '#d8cfa6', // rich olive-pine contrast
    wheatTint: '#f5b43c', // deep harvest amber-gold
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
      root: '#3d635d',
      mid: '#6c968d',
      tip: '#b8d3ce',
      sheen: '#e6f2f5',
      stem: '#648b84',
      heart: '#eef6fc', // snowy frost flower hearts
    },
    terrainGrassTint: '#9ec0bc', // cool frosted pastel sage
    terrainGrassMix: 0.30,
    alderTint: '#b8d0dc', // frosted silver-birch winter crown
    alderMix: 0.45,
    coniferTint: '#b5d4ce', // crisp frosty coastal fir/pine
    wheatTint: '#d8cfa6', // pale winter wheat stubble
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
