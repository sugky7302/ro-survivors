/**
 * 淺底面板用的品質色票。DOM 樣式使用同名 CSS 變數（`--quality-<階級>-light`）。
 * 標題文字使用白色裝備卡底。帶色底的文字可補用 CSS 派生色。
 */
export const QUALITY_PALETTE_LIGHT = {
  poor: '#64748B',
  common: '#1E293B',
  uncommon: '#007A1C',
  rare: '#1D4ED8',
  epic: '#A335EE',
  legendary: '#C25100',
  artifact: '#8C4419',
  heirloom: '#0E7490',
} as const;

/**
 * 深底面板與 3D 場景用的品質色票。DOM 樣式使用 `--quality-<階級>-dark`。
 * 深色裝備卡、固定深底提示及 Three.js 標記使用此表。
 */
export const QUALITY_PALETTE_DARK = {
  poor: '#9D9D9D',
  common: '#FFFFFF',
  uncommon: '#1EFF00',
  rare: '#4D88FF',
  epic: '#C66BFF',
  legendary: '#FF8000',
  artifact: '#E6CC80',
  heirloom: '#00CCFF',
} as const;

/** 預設色票，對應淺色介面。 */
export const QUALITY_PALETTE = QUALITY_PALETTE_LIGHT;

/** 一般品質由 0 起算。粗糙低於普通，自 -1 取得。 */
export const QUALITY_ORDER = [
  'common', 'uncommon', 'rare', 'epic', 'legendary', 'artifact', 'heirloom',
] as const;

/**
 * 取得同一品質的色碼。`hex` 給淺底 DOM 使用，`hexDark` 給深底 DOM 使用，
 * `color` 是 Three.js 使用的 sRGB 數值，取深色色票以便在戰鬥場景中顯眼。
 */
export function qualityColors(rank: number): {
  readonly hex: string;
  readonly hexDark: string;
  readonly color: number;
} {
  const key = rank === -1 ? 'poor' : (QUALITY_ORDER[rank] ?? 'common');
  const hexDark = QUALITY_PALETTE_DARK[key];
  return { hex: QUALITY_PALETTE_LIGHT[key], hexDark, color: Number.parseInt(hexDark.slice(1), 16) };
}
