/**
 * 淺底面板用的品質色票。DOM 樣式使用同名 CSS 變數（`--quality-<階級>-light`）。
 * 數值偏深，確保在 #f0f3fa 上清楚可讀。
 */
export const QUALITY_PALETTE_LIGHT = {
  poor: '#64748B',
  common: '#1E293B',
  uncommon: '#15803D',
  rare: '#1D4ED8',
  epic: '#7E22CE',
  legendary: '#C2410C',
  artifact: '#9A6700',
  heirloom: '#0E7490',
} as const;

/**
 * 深底面板與 3D 場景用的品質色票。DOM 樣式使用 `--quality-<階級>-dark`。
 * 數值偏亮，確保在 #151c2d 與戰鬥地面上清楚可見。
 */
export const QUALITY_PALETTE_DARK = {
  poor: '#8E9BAE',
  common: '#E2E8F0',
  uncommon: '#34D399',
  rare: '#38BDF8',
  epic: '#C084FC',
  legendary: '#FB923C',
  artifact: '#E5C07B',
  heirloom: '#22D3EE',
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
